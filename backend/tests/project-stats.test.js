// The Projects columns over real HTTP: tracked, billable, phase used, budget used, and who may see them (in-memory DB).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'project-stats-test';
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
// never read the real .env
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
const db = require('./helpers/memoryDb');
const sent = [];
stub('config/db.js', db);
stub('socket/server.js', { getIO: () => ({ to: (room) => ({ emit: (event, data) => sent.push([room, event, data]) }) }) });

const { generateToken } = require(root + 'utils/jwt');
const { hourlyCostOf } = require(root + 'utils/hourlyCost');
const express = require('express');
const app = express();
app.use(express.json());
app.use('/projects', require(root + 'modules/projects/projects.routes'));
app.use('/project-time', require(root + 'modules/project-time/projectTime.routes'));

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    await add('organization', [{ id: 'o1', legalName: 'Studio', timeZone: 'UTC', currency: 'INR', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' }]);
    await add('team', [{ id: 'T1', name: 'One', organizationId: 'o1' }]);
    const person = (id, role, pay = {}) => ({ id, fullName: id, email: `${id}@test.local`, role, teamId: role === 'ADMIN' ? null : 'T1', organizationId: 'o1', status: 'ACTIVE', dailyRate: 0, payRateType: 'DAILY', ...pay });
    await add('employee', [person('admin', 'ADMIN'), person('mgr', 'MANAGER'), person('asha', 'EMPLOYEE', { dailyRate: 4000 }),
        person('ravi', 'EMPLOYEE', { payRateType: 'MONTHLY' }), person('nopay', 'EMPLOYEE')]);
    await add('salaryStructure', [{ organizationId: 'o1', employeeId: 'ravi', effectiveFrom: new Date('2026-01-01T00:00:00Z'), basic: 30000, hra: 14000 }]);
    await add('project', [{ id: 'villa', name: 'Villa', organizationId: 'o1', budget: 20000, billableRate: 1500, status: 'ACTIVE', managerId: 'mgr' },
        { id: 'plain', name: 'Plain', organizationId: 'o1', budget: 0, billableRate: 0, status: 'ACTIVE', managerId: 'mgr' }]);
    await add('projectAssignment', ['asha', 'ravi', 'nopay'].map((employeeId) => ({ projectId: 'villa', employeeId })));
    await add('phase', [{ id: 'concept', name: 'Concept', projectId: 'villa', organizationId: 'o1', plannedHours: 10, status: 'COMPLETED', sortOrder: 0 },
        { id: 'schematic', name: 'Schematic', projectId: 'villa', organizationId: 'o1', plannedHours: 40, status: 'IN_PROGRESS', sortOrder: 1 }]);
    const entry = (employeeId, phaseId, hours, more = {}) => ({ organizationId: 'o1', employeeId, projectId: 'villa', phaseId, date: new Date('2026-03-03T00:00:00Z'), duration: hours * 3600, source: 'MANUAL', status: 'SUBMITTED', description: 'Work', ...more });
    await add('projectTimeEntry', [entry('asha', 'concept', 9), entry('asha', 'schematic', 8), entry('asha', 'schematic', 2, { billable: false }), entry('ravi', 'schematic', 10)]);

    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const call = async (who, method, url, body) => {
        const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${generateToken({ userId: `u-${who}`, employeeId: who })}` };
        const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers, body: body && JSON.stringify(body) });
        return { status: res.status, ...(await res.json()) };
    };
    const project = async (who, id = 'villa') => (await call(who, 'GET', '/projects')).data?.find((p) => p.id === id);
    const review = (employeeId, hours, decision = 'APPROVED') => call('admin', 'POST', '/project-time/review', { employeeId, weekStart: '2026-03-02', decision, minutes: hours * 60, reason: 'Check' });
    const h = (seconds) => seconds / 3600;
    let p, r;

    // Hourly cost
    check('daily pay 4000 / 8 hours = 500', (await hourlyCostOf('o1', 'asha', '2026-03-08')) === 500);
    check('monthly pay 44000 / 22 working days / 8 hours = 250', (await hourlyCostOf('o1', 'ravi', '2026-03-08')) === 250, await hourlyCostOf('o1', 'ravi', '2026-03-08'));
    check('no pay: no cost instead of 0', (await hourlyCostOf('o1', 'nopay', '2026-03-08')) === null);

    p = await project('admin');
    check('submitted time is pending', h(p.time.pendingSeconds) === 29 && p.time.approvedSeconds === 0 && p.labourCost === 0 && p.budgetUsed === 0, p);

    r = await review('asha', 19);
    check('the week is approved', r.status === 200, r);
    check('open screens are told to reload', sent.some(([room, event]) => room === 'org_o1' && event === 'project:update'));
    p = await project('admin');
    check('tracked = approved, billable leaves out non-billable', h(p.time.approvedSeconds) === 19 && h(p.time.billableSeconds) === 17 && h(p.time.pendingSeconds) === 10, p.time);
    check('phase used shows the phase in progress, not the finished one', p.time.phaseUsed.name === 'Schematic' && p.time.phaseUsed.percent === 25, p.time.phaseUsed);
    check('19h x 500 = 9500 of 20000 = 48%', p.labourCost === 9500 && p.budgetUsed === 48 && p.costMissing === false, p);

    await db.employee.update({ where: { id: 'asha' }, data: { dailyRate: 8000 } });
    check('a later raise does not change approved time', (await project('admin')).labourCost === 9500);
    await review('ravi', 10);
    p = await project('admin');
    check('monthly paid person is added: 9500 + 10 x 250 = 12000, 60%', p.labourCost === 12000 && p.budgetUsed === 60, p);
    check('breakdown has one line per phase and person', p.time.lines.length === 3 && h(p.time.lines.find((l) => l.employeeId === 'ravi').approvedSeconds) === 10, p.time.lines);

    // Who sees what
    p = await project('mgr');
    check('a manager sees hours but no cost or budget', h(p.time.approvedSeconds) === 29 && !/labourCost|budget|costMissing|costRate|billRate|billableRate/i.test(JSON.stringify(p)), p);
    p = await project('asha');
    check('an employee sees only their own hours by phase', h(p.time.approvedSeconds) === 19 && p.time.lines.every((l) => l.employeeId === 'asha')
        && h(p.time.phases.find((x) => x.id === 'schematic').approvedSeconds) === 10, p.time);
    check('an employee sees no cost, budget or phase used', !/labourCost|budget|costMissing|costRate|billRate|billableRate/i.test(JSON.stringify(p)) && p.time.phaseUsed === null, p);
    r = await call('asha', 'GET', '/project-time?from=2026-03-02&to=2026-03-08');
    check('the saved cost is not in the timesheet answer', r.data.entries.length === 3 && !/costRate/i.test(JSON.stringify(r)), r);

    // Reopen, missing pay, no budget
    r = await call('admin', 'POST', '/project-time/reopen', { employeeId: 'ravi', weekStart: '2026-03-02', reason: 'Wrong phase' });
    p = await project('admin');
    check('reopened time is a draft again, not pending, and leaves the cost', r.status === 200 && p.labourCost === 9500
        && h(p.time.draftSeconds) === 10 && p.time.pendingSeconds === 0
        && (await db.projectTimeEntry.findMany({ where: { employeeId: 'ravi' } })).every((e) => e.costRate === null), p);
    await add('projectTimeEntry', [entry('nopay', null, 3)]);
    await review('nopay', 3);
    p = await project('admin');
    check('time of a person without pay is counted, and the cost is marked incomplete', h(p.time.approvedSeconds) === 22 && p.labourCost === 9500 && p.costMissing === true, p);
    check('time without a phase has its own row', p.time.phases.some((x) => x.id === null && x.name === 'No phase' && h(x.approvedSeconds) === 3), p.time.phases);
    p = await project('admin', 'plain');
    check('no budget and no phases: nothing to show, not 0%', p.budgetUsed === null && p.time.phaseUsed === null && p.time.approvedSeconds === 0, p);

    // Every status has its own figure: 2h draft + 3h submitted + 1h rejected is 3h pending, not 6h
    await add('projectTimeEntry', [entry('asha', null, 2, { projectId: 'plain', status: 'DRAFT' }), entry('asha', null, 3, { projectId: 'plain' }),
        entry('asha', null, 1, { projectId: 'plain', status: 'REJECTED' }), entry('asha', null, 4, { projectId: 'plain', status: 'APPROVED' })]);
    p = await project('admin', 'plain');
    const split = (t) => [t.approvedSeconds, t.pendingSeconds, t.draftSeconds, t.rejectedSeconds].map(h).join();
    check('pending is only submitted time, draft and rejected are apart', split(p.time) === '4,3,2,1', p.time);
    check('the phase row and the person row have the same split', split(p.time.phases.find((x) => x.id === null)) === '4,3,2,1'
        && split(p.time.lines[0]) === '4,3,2,1', p.time);

    r = await call('admin', 'PUT', '/projects/villa', { name: 'Villa 2', budget: 9500 });
    check('an edited project comes back with its figures', r.status === 200 && r.data.budgetUsed === 100 && h(r.data.time.approvedSeconds) === 22, r);

    server.close();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
