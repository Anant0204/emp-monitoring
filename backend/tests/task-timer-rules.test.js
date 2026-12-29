process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let db;
const reset = () => {
    db = {
        task: { id: 't1', employeeId: 'e1', status: 'BACKLOG', organizationId: 'o1', updatedAt: new Date(), project: { id: 'p1', name: 'P' } },
        logs: [], attendance: true, projectTime: 0, activity: 0, entrySeconds: 0, deleted: false, updated: null, projects: []
    };
};
const match = (row, where) => Object.entries(where).every(([k, v]) => k === 'task' || row[k] === v);
const prisma = {
    task: {
        findUnique: async () => ({ ...db.task }),
        findFirst: async () => ({ ...db.task }),
        update: async ({ data }) => { Object.assign(db.task, data); return { ...db.task }; },
        deleteMany: async () => {}
    },
    employee: { findUnique: async () => ({ id: 'e1', status: 'ACTIVE', organizationId: 'o1' }) },
    attendance: { findFirst: async () => (db.attendance ? { id: 'a' } : null) },
    projectTimeEntry: { count: async () => 0, create: async () => ({}), groupBy: async () => (db.entrySeconds ? [{ taskId: 't1', projectId: 'p1', source: 'AGENT', _sum: { duration: db.entrySeconds } }] : []) },
    organization: { findUnique: async () => ({ timeZone: 'UTC' }) },
    idleSession: { findMany: async () => [] },
    taskTimeLog: {
        findMany: async ({ where }) => db.logs.filter(l => match(l, where)),
        create: async ({ data }) => { const l = { id: 'l' + db.logs.length, duration: 0, ...data }; db.logs.push(l); return l; },
        updateMany: async ({ where, data }) => { const hit = db.logs.filter(l => match(l, where)); hit.forEach(l => Object.assign(l, data)); return { count: hit.length }; },
        aggregate: async ({ where }) => ({ _sum: { duration: db.logs.filter(l => match(l, where)).reduce((a, l) => a + l.duration, 0) } }),
        count: async () => db.logs.length
    },
    activityLog: { aggregate: async () => ({ _sum: { duration: db.activity } }), count: async () => (db.activity ? 1 : 0) },
    projectTimeLog: { aggregate: async () => ({ _sum: { duration: db.projectTime } }), count: async () => (db.projectTime ? 1 : 0) },
    projectAssignment: { deleteMany: async () => {}, createMany: async () => {}, create: async () => { throw new Error('auto-assign happened'); } },
    project: {
        findMany: async () => db.projects,
        delete: async () => { db.deleted = true; return { organizationId: 'o1' }; },
        update: async ({ data }) => { db.updated = data; return {}; },
        findUnique: async () => ({ id: 'p1', name: 'P', organizationId: 'o1', assignments: [], tasks: [], timeLogs: [], _count: { tasks: 0 }, budget: 5 })
    },
    $transaction: async (fn) => fn(prisma),
    $executeRawUnsafe: async () => {}
};
stub('config/db', prisma);
stub('socket/server', { getIO: () => null });

const tasks = require(path.join(root, 'modules/tasks/tasks.service'));
const controller = require(path.join(root, 'modules/tasks/tasks.controller'));
const projects = require(path.join(root, 'modules/projects/projects.service'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const setStatus = async (role, status, employeeId = 'e1') => {
    let code;
    const res = { status(c) { code = c; return this; }, json() { return this; } };
    await controller.updateTaskStatus({ params: { id: 't1' }, body: { status }, user: { role, employeeId } }, res);
    return code;
};
const fails = async (p) => { try { await p; return null; } catch (e) { return e; } };

(async () => {
    reset();
    check('employee moves own task forward', await setStatus('EMPLOYEE', 'IN_OPERATIONS') === 200);
    check('employee cannot move back', await setStatus('EMPLOYEE', 'BACKLOG') === 403);
    check('employee can reach QA', await setStatus('EMPLOYEE', 'QUALITY_ASSURANCE') === 200);
    check('employee cannot finalize', await setStatus('EMPLOYEE', 'FINALIZED') === 403);
    check('manager can send back', await setStatus('MANAGER', 'IN_OPERATIONS') === 200);
    check('other employee blocked', await setStatus('EMPLOYEE', 'QUALITY_ASSURANCE', 'e2') === 403);
    check('invalid status rejected', await setStatus('ADMIN', 'DONE') === 400);

    reset(); db.attendance = false;
    check('timer needs clock-in', /clocked in/.test((await fails(tasks.startTimer('t1', 'e1', 'o1')))?.message));
    reset(); db.task.employeeId = null;
    check('unassigned task cannot be timed', (await fails(tasks.startTimer('t1', 'e1', 'o1')))?.statusCode === 403);
    reset(); db.entrySeconds = 100;
    const started = await tasks.startTimer('t1', 'e1', 'o1');
    check('start moves Backlog to In Operations', db.task.status === 'IN_OPERATIONS');
    check('start returns earlier time', started.priorSeconds === 100);
    await setStatus('ADMIN', 'FINALIZED');
    check('finalize stops running timer', db.logs.every(l => !l.isRunning));
    check('finalized task cannot be timed', /finalized/.test((await fails(tasks.startTimer('t1', 'e1', 'o1')))?.message));

    reset();
    check('employee with no project gets none', (await projects.getProjects('o1', { employeeId: 'e1' })).length === 0);
    db.projectTime = 60;
    check('project with time is not deleted', (await fails(projects.deleteProject('p1')))?.statusCode === 400 && !db.deleted);
    reset(); db.activity = 60;
    check('old web-timer time also blocks delete', !!(await fails(projects.deleteProject('p1'))) && !db.deleted);
    reset();
    await projects.deleteProject('p1');
    check('empty project can be deleted', db.deleted);
    await projects.updateProject('p1', { name: 'New' });
    check('omitted budget/rate are kept', db.updated.budget === undefined && db.updated.billableRate === undefined);
    await projects.updateProject('p1', { name: 'New', budget: 0, billRate: 12 });
    check('sent values are saved', db.updated.budget === 0 && db.updated.billableRate === 12);
    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
