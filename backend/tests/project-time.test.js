// Project time tests over real HTTP: hand-typed time, who may see and change it, and the delete guards (in-memory DB stub).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'project-time-test';
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

// never read the real .env
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };

// DB-START
const rows = {};
const table = (m) => (rows[m] ||= []);
const REL = {
    project: { assignments: ['projectAssignment', 'projectId'], tasks: ['task', 'projectId'], phases: ['phase', 'projectId'] },
    projectTimeEntry: { employee: 'employee', project: 'project', phase: 'phase', task: 'task' },
};
const cmp = (v) => (v instanceof Date ? v.getTime() : v ?? null);
const match = (model, row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true; // like Prisma
    if (k === 'OR') return v.some((w) => match(model, row, w));
    const rel = REL[model]?.[k];
    if (Array.isArray(rel)) return table(rel[0]).some((r) => r[rel[1]] === row.id && match(rel[0], r, v.some));
    if (rel) { const r = table(rel).find((x) => x.id === row[k + 'Id']); return !!r && match(rel, r, v); }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        return Object.entries(v).every(([op, x]) => ({ not: cmp(row[k]) !== cmp(x), gte: cmp(row[k]) >= cmp(x), lte: cmp(row[k]) <= cmp(x) })[op]);
    }
    return cmp(row[k]) === cmp(v);
});
const shape = (model, row, { include, select } = {}) => {
    if (!row) return null;
    const out = { ...row };
    for (const [k, v] of Object.entries({ ...include, ...select })) {
        const rel = REL[model]?.[k];
        if (Array.isArray(rel)) out[k] = table(rel[0]).filter((r) => r[rel[1]] === row.id && match(rel[0], r, v.where));
        else if (rel) out[k] = table(rel).find((x) => x.id === row[k + 'Id']) || null;
    }
    return select ? Object.fromEntries(Object.keys(select).map((k) => [k, out[k]])) : out;
};
let seq = 0;
const model = (m) => ({
    findMany: async (a = {}) => table(m).filter((r) => match(m, r, a.where)).map((r) => shape(m, r, a)),
    findFirst: async (a = {}) => shape(m, table(m).find((r) => match(m, r, a.where)), a),
    findUnique: async (a) => shape(m, table(m).find((r) => match(m, r, a.where)), a),
    count: async (a = {}) => table(m).filter((r) => match(m, r, a.where)).length,
    aggregate: async (a) => ({ _sum: { duration: table(m).filter((r) => match(m, r, a.where)).reduce((s, r) => s + r.duration, 0) || null } }),
    create: async (a) => { const r = { id: `${m}-${++seq}`, createdAt: new Date(), ...a.data }; table(m).push(r); return shape(m, r, a); },
    update: async (a) => { const r = table(m).find((x) => x.id === a.where.id); Object.assign(r, a.data); return shape(m, r, a); },
    updateMany: async (a) => { table(m).filter((r) => match(m, r, a.where)).forEach((r) => Object.assign(r, a.data)); return {}; },
    delete: async (a) => { const i = table(m).findIndex((r) => r.id === a.where.id); return table(m).splice(i, 1)[0]; },
    deleteMany: async (a) => { rows[m] = table(m).filter((r) => !match(m, r, a.where)); return {}; },
});
const db = new Proxy({ $transaction: async (fn) => fn(db), $executeRawUnsafe: async () => 1 }, { get: (t, k) => (k in t || typeof k !== 'string' ? t[k] : model(k)) });
stub('config/db.js', db);
// DB-END
stub('socket/server.js', { getIO: () => null });

const { generateToken } = require(root + 'utils/jwt');
const express = require('express');
const app = express();
app.use(express.json());
app.use('/project-time', require(root + 'modules/project-time/projectTime.routes'));

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };
const dayFromNow = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    await add('organization', [{ id: 'o1', legalName: 'Studio', timeZone: 'UTC' }, { id: 'o2', legalName: 'Other', timeZone: 'UTC' }]);
    await add('team', [{ id: 'T1', name: 'One', organizationId: 'o1' }, { id: 'T2', name: 'Two', organizationId: 'o1' }]);
    const person = (id, role, teamId, organizationId = 'o1') => ({ id, fullName: id, email: `${id}@test.local`, role, teamId, organizationId, status: 'ACTIVE' });
    await add('employee', [person('admin', 'ADMIN', null), person('mgr', 'MANAGER', 'T1'), person('loose', 'MANAGER', null),
        person('asha', 'EMPLOYEE', 'T1'), person('ravi', 'EMPLOYEE', 'T2'), person('other', 'EMPLOYEE', null, 'o2')]);
    await add('project', [{ id: 'villa', name: 'Villa', organizationId: 'o1' }, { id: 'office', name: 'Office', organizationId: 'o1', managerId: 'mgr' },
        { id: 'plain', name: 'Plain', organizationId: 'o1' }, { id: 'foreign', name: 'Foreign', organizationId: 'o2' }]);
    await add('projectAssignment', [{ projectId: 'villa', employeeId: 'asha' }, { projectId: 'plain', employeeId: 'asha' }, { projectId: 'villa', employeeId: 'ravi' }]);
    await add('phase', [{ id: 'concept', name: 'Concept', projectId: 'villa', organizationId: 'o1' }, { id: 'schematic', name: 'Schematic', projectId: 'villa', organizationId: 'o1' },
        { id: 'officePhase', name: 'Office phase', projectId: 'office', organizationId: 'o1' }]);
    await add('task', [{ id: 'plan', name: 'Plan', projectId: 'villa', phaseId: 'schematic', employeeId: 'asha', organizationId: 'o1' },
        { id: 'free', name: 'Free', projectId: 'villa', phaseId: null, employeeId: 'asha', organizationId: 'o1' },
        { id: 'raviTask', name: 'Ravi task', projectId: 'villa', phaseId: null, employeeId: 'ravi', organizationId: 'o1' }]);

    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const call = async (who, method, url, body) => {
        const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${generateToken({ userId: `u-${who}`, employeeId: who })}` };
        const res = await fetch(`http://127.0.0.1:${server.address().port}/project-time${url}`, { method, headers, body: body && JSON.stringify(body) });
        return { status: res.status, ...(await res.json()) };
    };
    const today = dayFromNow(0);
    const base = { date: today, projectId: 'villa', phaseId: 'concept', minutes: 90, description: 'Site visit' };
    const week = `?from=${dayFromNow(-6)}&to=${today}`;
    let r;

    // Adding
    r = await call('asha', 'POST', '', base);
    const first = r.data;
    check('an employee adds time to their project', r.status === 201 && first.minutes === 90 && first.date === today && first.phase.id === 'concept', r);
    check('new time is manual and billable', first.source === 'MANUAL' && first.billable === true && first.employee.id === 'asha', first);
    r = await call('asha', 'POST', '', { ...base, minutes: 30, billable: false, phaseId: null, taskId: 'plan' });
    check('a task gives its phase; non-billable is kept', r.status === 201 && r.data.phase.id === 'schematic' && r.data.billable === false, r);
    r = await call('asha', 'POST', '', { ...base, projectId: 'plain', phaseId: '', minutes: 15 });
    check('a project without phases needs no phase', r.status === 201 && r.data.phase === null, r);

    const refused = async (name, who, body, status, text) => {
        const res = await call(who, 'POST', '', { ...base, ...body });
        check(`refused: ${name}`, res.status === status && (!text || res.message.includes(text)), res);
    };
    await refused('future date', 'asha', { date: dayFromNow(2) }, 400, 'future');
    await refused('a date that does not exist', 'asha', { date: '2026-02-31' }, 400, 'does not exist');
    await refused('no time', 'asha', { minutes: 0 }, 400, 'Enter the time');
    await refused('no description', 'asha', { description: '  ' }, 400, 'what was done');
    await refused('no phase on a project with phases', 'asha', { phaseId: null }, 400, 'Choose a phase');
    await refused('phase of another project', 'asha', { phaseId: 'officePhase' }, 400, 'another project');
    await refused('task of another phase', 'asha', { taskId: 'plan' }, 400, 'another phase');
    await refused("someone else's task", 'asha', { taskId: 'raviTask' }, 403, 'own tasks');
    await refused('a project the person is not on', 'asha', { projectId: 'office', phaseId: 'officePhase' }, 403, 'own projects');
    await refused('a project of another organization', 'asha', { projectId: 'foreign' }, 404);
    await refused('an employee for someone else', 'asha', { employeeId: 'ravi' }, 403);
    await refused('a manager for a team member', 'mgr', { employeeId: 'asha' }, 403, 'your own time');
    await refused('more than 24 hours in a day', 'asha', { minutes: 22 * 60 }, 400, '21h 45m is left');
    r = await call('mgr', 'POST', '', { ...base, projectId: 'office', phaseId: 'officePhase' });
    check('a manager adds own time to a project they manage', r.status === 201, r);
    r = await call('admin', 'POST', '', { ...base, employeeId: 'ravi', minutes: 60 });
    const ravis = r.data;
    check('an admin adds time for an employee', r.status === 201 && ravis.employee.id === 'ravi', r);
    check('and it is in the audit log', (await db.auditLog.count({ where: { action: 'Project time added' } })) === 1);

    // Seeing
    const people = async (who, query = '') => { const res = await call(who, 'GET', week + query); return res.data ? [...new Set(res.data.entries.map((e) => e.employee.id))].sort().join() : res.status; };
    r = await call('asha', 'GET', week);
    check('totals and billable minutes', r.data.totalMinutes === 135 && r.data.billableMinutes === 105, r.data);
    check('an employee sees only their own time', (await people('asha')) === 'asha');
    check('a manager sees their own and the team', (await people('mgr')) === 'asha,mgr', await people('mgr'));
    check('a manager cannot see another team by asking for it', (await people('mgr', '&employeeId=ravi')) === '');
    check('a manager without a team sees nobody else', (await people('loose')) === '');
    check('an admin sees everyone', (await people('admin')) === 'asha,mgr,ravi');
    check('an employee cannot ask for another person', (await people('asha', '&employeeId=ravi')) === 403);
    check('project filter', (await call('admin', 'GET', `${week}&projectId=plain`)).data.totalMinutes === 15);
    check('a list needs its dates, at most 93 days', (await call('asha', 'GET', '')).status === 400 && (await call('asha', 'GET', '?from=2020-01-01&to=2026-01-01')).status === 400);
    r = await call('asha', 'GET', '/options');
    check('the form offers own projects and own tasks', r.data.today === today && r.data.projects.map((p) => p.id).sort().join() === 'plain,villa'
        && r.data.projects.find((p) => p.id === 'villa').tasks.map((t) => t.id).sort().join() === 'free,plan', r.data);
    check('no money in the answer', !/billableRate|budget|hourlyRate/i.test(JSON.stringify(r)));

    // Changing
    r = await call('asha', 'PUT', `/${first.id}`, { ...base, minutes: 23 * 60, billable: false });
    check('editing does not count the old hours of the same entry twice', r.status === 200 && r.data.minutes === 1380 && r.data.billable === false, r);
    check('the total of the day stays within 24 hours on edit', (await call('asha', 'PUT', `/${first.id}`, { ...base, minutes: 1440 })).status === 400);
    check("an employee cannot change someone else's time", (await call('asha', 'PUT', `/${ravis.id}`, base)).status === 403 && (await call('asha', 'DELETE', `/${ravis.id}`)).status === 403);
    check("a manager can see but not change the team's time", (await call('mgr', 'PUT', `/${first.id}`, base)).status === 403 && (await call('mgr', 'DELETE', `/${first.id}`)).status === 403);
    check('another organization finds nothing', (await call('other', 'PUT', `/${first.id}`, base)).status === 404 && (await call('other', 'DELETE', `/${first.id}`)).status === 404);

    const timer = await db.projectTimeEntry.create({ data: { organizationId: 'o1', employeeId: 'asha', projectId: 'villa', phaseId: 'concept', date: new Date(`${dayFromNow(-1)}T00:00:00Z`), duration: 3600, source: 'TIMER', billable: true } });
    r = await call('asha', 'PUT', `/${timer.id}`, { ...base, minutes: 600, phaseId: 'schematic', description: 'Drawing', billable: false });
    check('timer time: phase, description and billable change, hours and date do not', r.status === 200 && r.data.minutes === 60 && r.data.date === dayFromNow(-1)
        && r.data.phase.id === 'schematic' && r.data.description === 'Drawing' && r.data.billable === false, r);
    check('timer time: the phase must be of the same project', (await call('asha', 'PUT', `/${timer.id}`, { phaseId: 'officePhase', description: 'Drawing', billable: true })).status === 400);
    check('timer time cannot be deleted', (await call('asha', 'DELETE', `/${timer.id}`)).status === 400);

    // Recorded time protects its project, phase and task
    const message = (promise) => promise.then(() => 'deleted', (e) => e.message);
    const phases = require(root + 'modules/phases/phases.service');
    const tasks = require(root + 'modules/tasks/tasks.service');
    const projects = require(root + 'modules/projects/projects.service');
    check('a phase with time cannot be deleted', (await message(phases.deletePhase('o1', 'schematic'))).includes('recorded time'));
    check('a task with time cannot be deleted', (await message(tasks.deleteTask('plan'))).includes('recorded work'));
    check('a project with time cannot be deleted', (await message(projects.deleteProject('plain'))).includes('recorded time'));
    check('a task without time can be deleted', (await message(tasks.deleteTask('raviTask'))) === 'deleted');

    r = await call('asha', 'DELETE', `/${first.id}`);
    check('an employee deletes their own typed time', r.status === 200 && (await db.projectTimeEntry.count({ where: { id: first.id } })) === 0, r);

    server.close();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
