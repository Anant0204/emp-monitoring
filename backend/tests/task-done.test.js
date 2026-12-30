// Mark Done: employee confirms finished work in Quality Assurance; admin is told; no restarting the timer until sent back.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const code = async (p) => { try { await p; return 200; } catch (e) { return e.statusCode || 500; } };

let task, notes, stopped;
const reset = (over = {}) => {
    task = { id: 't1', name: 'Login API', status: 'QUALITY_ASSURANCE', organizationId: 'o1', employeeId: 'e1', completedAt: null, completedById: null, ...over };
    notes = []; stopped = 0;
};
const matches = (row, where) => Object.entries(where).every(([k, v]) => v === undefined || row[k] === v);
stub('config/db', {
    task: {
        findFirst: async ({ where }) => (matches(task, where) ? { ...task } : null),
        findUnique: async () => ({ ...task }),
        update: async ({ data }) => { Object.assign(task, data); return { ...task }; }
    },
    employee: { findUnique: async () => ({ fullName: 'clay', status: 'ACTIVE' }) },
    taskTimeLog: { findMany: async () => { stopped++; return []; } },
    notification: { create: async ({ data }) => { notes.push(data); return { id: 'n', ...data }; } },
    taskComment: { create: async () => ({}) },
    $executeRawUnsafe: async () => {},
    attendance: { findFirst: async () => ({ id: 'a1' }) },
    $transaction: async (fn) => fn({ taskTimeLog: { findMany: async () => [], create: async ({ data }) => data } })
});
stub('socket/server', { getIO: () => null, emitToManagers: () => {} });
const tasks = require(root + 'modules/tasks/tasks.service');
const details = require(root + 'modules/tasks/tasks.details.service');

const owner = { role: 'EMPLOYEE', userId: 'u1', employeeId: 'e1' };
const stranger = { role: 'EMPLOYEE', userId: 'u2', employeeId: 'e2' };
const admin = { role: 'ADMIN', userId: 'ua', employeeId: 'a1' };

(async () => {
    reset();
    check('owner can mark done in QA', await code(details.markDone('t1', owner)) === 200 && !!task.completedAt && task.completedById === 'e1');
    check('admin is told (staff-only notice, no target)', notes.length === 1 && notes[0].title === 'Task completed' && !notes[0].targetUserId && JSON.parse(notes[0].metadata).audience === 'staff');
    check('running timers are stopped', stopped >= 1);
    check('marking done twice is refused', await code(details.markDone('t1', owner)) === 400);

    reset();
    check('another employee cannot mark it done', await code(details.markDone('t1', stranger)) === 404 && !task.completedAt);
    check('admin cannot mark done for the employee', await code(details.markDone('t1', admin)) === 403);
    reset({ status: 'IN_OPERATIONS' });
    check('must be in Quality Assurance first', await code(details.markDone('t1', owner)) === 400 && !task.completedAt);

    reset({ completedAt: new Date() });
    check('employee cannot restart the timer on a done task', await code(tasks.startTimer('t1', 'e1', 'o1', 'WEB', 'EMPLOYEE')) === 400);

    reset({ completedAt: new Date(), completedById: 'e1' });
    await tasks.updateTaskStatus('t1', 'IN_OPERATIONS');
    check('sending the task back clears Done', task.completedAt === null && task.completedById === null);
    reset({ completedAt: new Date(), completedById: 'e1' });
    await tasks.updateTaskStatus('t1', 'FINALIZED');
    check('finalizing keeps the Done record', !!task.completedAt);

    reset({ completedAt: new Date() });
    await details.review('t1', admin, 'reject', 'Fix the bug');
    check('reject sends it back and tells the employee', task.status === 'IN_OPERATIONS' && task.completedAt === null && notes.some(n => n.targetUserId === 'e1' && n.title === 'Task sent back'));
    reset();
    await details.review('t1', admin, 'approve', '');
    check('approve finalizes and tells the employee', task.status === 'FINALIZED' && notes.some(n => n.targetUserId === 'e1' && n.title === 'Task approved'));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
