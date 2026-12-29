// A manager sees, edits and assigns the own team only, and never sees pay. Agent tokens renew. Real routes, in-memory DB.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
Object.assign(process.env, { JWT_SECRET: 'manager-team-test', DATABASE_URL: 'mysql://stub@127.0.0.1:1/none' });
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
stub('config/db.js', db);
stub('socket/server.js', { getIO: () => null, updateSessionStatus: () => {} });
stub('modules/auth/invitation.service.js', { sendInvitation: async () => ({}), sendEmployeeAgentInvitation: async () => ({}) });

const jwt = require('jsonwebtoken');
const { generateToken } = require(root + 'utils/jwt');
const { signAgentToken } = require(root + 'utils/agentToken');
const express = require('express');
const app = express();
app.use(express.json());
for (const [url, file] of [['/employees', 'employees/employees'], ['/timesheets', 'timesheets/timesheets'], ['/projects', 'projects/projects'],
    ['/tasks', 'tasks/tasks'], ['/payroll', 'payroll/payroll'], ['/salary', 'salary/salary'], ['/agent', 'agent/agent']]) {
    app.use(url, require(root + 'modules/' + file + '.routes'));
}
app.use(require(root + 'middlewares/error.middleware'));

let passed = 0, failed = 0;
const say = console.log;
console.log = console.warn = console.error = () => {};
const check = (name, ok, extra) => { if (ok) passed += 1; else failed += 1; say(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra).slice(0, 700)}`}`); };
const PAY = /dailyRate|hourlyRate|overtimePay|totalPay|password/i;
const ids = (list) => (list || []).map((e) => e.employeeId || e.id).sort().join();

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    await add('organization', [{ id: 'o1', legalName: 'Studio', timeZone: 'UTC', currency: 'INR', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' }]);
    await add('team', [{ id: 'T1', name: 'One', organizationId: 'o1' }, { id: 'T2', name: 'Two', organizationId: 'o1' }]);
    const person = (id, role, teamId) => ({ id, fullName: id, email: `${id}@test.local`, role, teamId, organizationId: 'o1', status: 'ACTIVE', dailyRate: 4000, hourlyRate: 0, payRateType: 'DAILY' });
    await add('employee', [person('admin', 'ADMIN', null), person('mgr', 'MANAGER', 'T1'), person('peer', 'MANAGER', 'T1'), person('loose', 'MANAGER', null),
        person('asha', 'EMPLOYEE', 'T1'), person('meena', 'EMPLOYEE', 'T1'), person('ravi', 'EMPLOYEE', 'T2'), person('noteam', 'EMPLOYEE', null)]);
    await add('project', [{ id: 'villa', name: 'Villa', organizationId: 'o1', status: 'ACTIVE' }]);
    await add('projectAssignment', [{ projectId: 'villa', employeeId: 'asha' }, { projectId: 'villa', employeeId: 'ravi' }]);
    await add('timesheet', ['asha', 'ravi'].map((employeeId) => ({ id: 'ts-' + employeeId, organizationId: 'o1', employeeId, weekStart: '2026-03-02', status: 'SUBMITTED', totalMinutes: 0, regularMinutes: 0, overtimeMinutes: 0, totalPay: 8000, submittedAt: new Date() })));

    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const send = async (token, method, url, body) => {
        const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
        const text = await res.text();
        let json = {}; try { json = JSON.parse(text); } catch { /* CSV */ }
        return { ...json, status: res.status, text };
    };
    const call = (who, ...rest) => send(generateToken({ userId: 'u-' + who, employeeId: who }), ...rest);
    let r;

    say('--- timesheets');
    const week = '/timesheets/week?week_start=2026-03-02';
    r = await call('mgr', 'GET', week);
    check('a manager gets the timesheets of the own team only', r.status === 200 && ids(r.data) === 'asha,meena', r);
    check('without rate and pay', !PAY.test(r.text) && r.data?.[0]?.payableDays !== undefined, r);
    r = await call('loose', 'GET', week);
    check('a manager without a team gets nobody', r.status === 200 && r.data.length === 0, r);
    check('and cannot open anybody', (await call('loose', 'GET', week + '&employee_id=asha')).status === 403 && (await call('loose', 'GET', week + '&employee_id=noteam')).status === 403);
    r = await call('loose', 'GET', week + '&employee_id=loose');
    check('but opens their own, with their own pay', r.status === 200 && r.data.dailyRate === 4000, r);
    check('a manager cannot open another team or another manager', (await call('mgr', 'GET', week + '&employee_id=ravi')).status === 403 && (await call('mgr', 'GET', week + '&employee_id=peer')).status === 403);
    r = await call('mgr', 'GET', week + '&employee_id=asha');
    check('a manager opens one person of the team, without pay', r.status === 200 && !PAY.test(r.text), r);
    r = await call('mgr', 'GET', '/timesheets/approvals/queue');
    check('approval list: own team only, without pay', ids(r.data) === 'asha' && !PAY.test(r.text), r);
    r = await call('loose', 'GET', '/timesheets/approvals/queue');
    check('approval list of a manager without a team is empty', r.status === 200 && r.data.length === 0, r);
    const csv = '/timesheets/export-csv?week_start=2026-03-02';
    r = await call('mgr', 'GET', csv);
    check('CSV of a manager: own team, no pay columns, rows match the header', r.status === 200 && /asha/.test(r.text) && !/ravi|Rate|Pay \(|4000/.test(r.text)
        && new Set(r.text.split('\n').map((l) => l.split(',').length)).size === 1, r.text);
    check('CSV of a manager without a team has only the header', (await call('loose', 'GET', csv)).text.split('\n').length === 1);
    r = await call('admin', 'GET', csv);
    check('CSV of the admin still has everybody and the pay', /ravi/.test(r.text) && /Daily Rate/.test(r.text) && /Total Pay/.test(r.text) && /4000\.00/.test(r.text), r.text);
    r = await call('admin', 'GET', week);
    check('the admin still sees rate and pay', r.data?.length === 7 && r.data.every((t) => t.dailyRate === 4000 && t.totalPay !== undefined), r);
    r = await call('asha', 'GET', week);
    check('an employee still sees their own pay', r.status === 200 && r.data.dailyRate === 4000, r);
    for (const [m, u] of [['GET', '/approvals/queue'], ['POST', '/ts-asha/approve'], ['POST', '/ts-asha/reject'], ['POST', '/ts-asha/reopen'], ['POST', '/bulk-approve'], ['GET', '/export-csv']]) {
        r = await call('asha', m, '/timesheets' + u, m === 'POST' ? {} : undefined);
        check(`an employee cannot use ${m} ${u}`, r.status === 403, r);
    }
    r = await call('mgr', 'POST', '/timesheets/ts-asha/approve', {});
    check('a manager approves the own team, the answer has no pay', r.status === 200 && !PAY.test(r.text)
        && (await db.timesheet.findUnique({ where: { id: 'ts-asha' } })).status === 'APPROVED', r);
    check('but not another team', (await call('mgr', 'POST', '/timesheets/ts-ravi/approve', {})).status === 403);

    say('--- employees');
    r = await call('mgr', 'GET', '/employees');
    check('the list has the own team only, without pay', ids(r.data) === 'asha,meena' && !PAY.test(r.text), r);
    r = await call('admin', 'GET', '/employees');
    check('the admin has everybody with pay', r.data?.length === 8 && r.data[0].dailyRate === 4000, r);
    r = await call('mgr', 'GET', '/employees/asha');
    check('one person of the team, without pay', r.status === 200 && !PAY.test(r.text), r);
    check('not a person of another team, nor another manager', (await call('mgr', 'GET', '/employees/ravi')).status === 403 && (await call('mgr', 'GET', '/employees/peer')).status === 403);
    r = await call('mgr', 'GET', '/employees/mgr');
    check('own profile has own pay', r.status === 200 && r.data.dailyRate === 4000, r);
    check('a manager cannot edit another team', (await call('mgr', 'PUT', '/employees/ravi', { fullName: 'Hacked' })).status === 403 && (await db.employee.findUnique({ where: { id: 'ravi' } })).fullName === 'ravi');
    r = await call('mgr', 'PUT', '/employees/asha', { fullName: 'Asha', teamId: 'T1', dailyRate: 0, hourlyRate: 9 });
    const asha = await db.employee.findUnique({ where: { id: 'asha' } });
    check('a manager edits the name; the pay stays as it was', r.status === 200 && asha.fullName === 'Asha' && asha.dailyRate === 4000 && asha.hourlyRate === 0 && !PAY.test(r.text), { r, asha });
    check('a manager cannot move a person to another team', (await call('mgr', 'PUT', '/employees/asha', { teamId: 'T2' })).status === 403 && (await call('mgr', 'PUT', '/employees/asha', { teamId: null })).status === 403);
    r = await call('admin', 'PUT', '/employees/meena', { dailyRate: 5000 });
    check('the admin still sets the pay', r.status === 200 && r.data.dailyRate === 5000, r);
    r = await call('mgr', 'POST', '/employees', { fullName: 'New Person', email: 'new@test.local', teamId: 'T2', dailyRate: 9999 });
    const added = await db.employee.findUnique({ where: { email: 'new@test.local' } });
    check('a new person of a manager comes into the own team, without a rate', r.status === 201 && added.teamId === 'T1' && added.dailyRate === 0, { r, added });
    check('a manager without a team cannot add people', (await call('loose', 'POST', '/employees', { fullName: 'Nobody', email: 'no@test.local' })).status === 403);

    say('--- projects and tasks');
    const members = async () => (await db.projectAssignment.findMany({ where: { projectId: 'villa' } })).map((a) => a.employeeId).sort().join();
    check('a manager cannot put another team on a new project', (await call('mgr', 'POST', '/projects', { name: 'P', employeeIds: ['asha', 'ravi'] })).status === 403 && (await db.project.count()) === 1);
    check('nor through assign', (await call('mgr', 'POST', '/projects/assign', { projectId: 'villa', employeeIds: ['noteam'] })).status === 403);
    check('nor by editing', (await call('mgr', 'PUT', '/projects/villa', { name: 'Villa', employeeIds: ['asha', 'ravi', 'noteam'] })).status === 403 && await members() === 'asha,ravi');
    r = await call('mgr', 'PUT', '/projects/villa', { name: 'Villa', employeeIds: ['meena'] });
    check('own people are changed, the person of the other team stays', r.status === 200 && await members() === 'meena,ravi', { r, now: await members() });
    r = await call('mgr', 'PUT', '/projects/villa', { name: 'Villa 2' });
    check('an edit without people keeps them', r.status === 200 && await members() === 'meena,ravi', r);
    r = await call('mgr', 'POST', '/projects', { name: 'Mine', employeeIds: ['asha', 'mgr'] });
    check('a project with the own team and oneself works', r.status === 201, r);
    r = await call('admin', 'PUT', '/projects/villa', { name: 'Villa', employeeIds: ['asha', 'ravi', 'noteam'] });
    check('the admin still adds anybody', r.status === 200 && await members() === 'asha,noteam,ravi', r);
    check('a manager cannot give a task to another team', (await call('mgr', 'POST', '/tasks', { name: 'T', projectId: 'villa', employeeId: 'ravi' })).status === 403);
    await add('task', [{ id: 'plan', name: 'Plan', projectId: 'villa', employeeId: 'asha', createdById: 'mgr', organizationId: 'o1', status: 'BACKLOG', updatedAt: new Date() },
        { id: 'old', name: 'Old', projectId: 'villa', employeeId: 'ravi', createdById: 'mgr', organizationId: 'o1', status: 'BACKLOG', updatedAt: new Date() }]);
    check('nor move one there', (await call('mgr', 'PATCH', '/tasks/plan', { employeeId: 'ravi' })).status === 403);
    r = await call('mgr', 'PATCH', '/tasks/plan', { name: 'Plan 2', employeeId: 'meena' });
    check('inside the team it works, the answer has no pay', r.status === 200 && r.data.employeeId === 'meena' && r.data.employee.fullName === 'meena' && !PAY.test(r.text), r);
    r = await call('mgr', 'PATCH', '/tasks/old', { name: 'Old 2', employeeId: 'ravi' });
    check('a task that is already with another team can still be edited', r.status === 200, r);

    say('--- payroll');
    for (const u of ['/payroll/summary', '/payroll/records', '/payroll/invoices', '/salary/payslips?month=2026-03', '/salary/payslips/asha/2026-03', '/salary/employees/asha']) {
        check(`a manager cannot open ${u}`, (await call('mgr', 'GET', u)).status === 403);
    }
    check('a manager cannot email a payslip', (await call('mgr', 'POST', '/payroll/email-slip', { employeeId: 'asha' })).status === 403);
    check('a manager still has their own payslips', (await call('mgr', 'GET', '/salary/my-payslips')).status === 200);
    r = await call('admin', 'GET', '/salary/payslips?month=2026-03');
    check('the admin still has the payslips', r.status === 200, r);

    say('--- agent token');
    await add('agent', [{ id: 'g1', employeeId: 'asha', deviceId: 'DEV', status: 'active', lastSeen: new Date() }]);
    const days = (token) => { const t = jwt.decode(token); return Math.round((t.exp - t.iat) / 86400); };
    const old = signAgentToken('asha', 'DEV', { renews: false });
    check('an agent that renews gets 30 days, an older one keeps 365', days(signAgentToken('asha', 'DEV')) === 30 && days(old) === 365);
    r = await send(old, 'POST', '/agent/renew-token', {});
    check('the agent renews: a new 30 day token', r.status === 200 && days(r.data.token) === 30, r);
    check('and the new token works', (await send(r.data?.token, 'POST', '/agent/renew-token', {})).status === 200);
    const key = require('crypto').createHmac('sha256', process.env.JWT_SECRET).update('agent-token').digest('hex');
    check('an expired token is refused', (await send(jwt.sign({ employeeId: 'asha', deviceId: 'DEV' }, key, { expiresIn: -10 }), 'POST', '/agent/renew-token', {})).status === 401);
    check('a login token cannot get an agent token', (await call('asha', 'POST', '/agent/renew-token', {})).status === 403);
    await db.agent.update({ where: { id: 'g1' }, data: { status: 'rejected' } });
    check('a rejected agent cannot renew', (await send(old, 'POST', '/agent/renew-token', {})).status === 401);

    server.close();
    say(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
