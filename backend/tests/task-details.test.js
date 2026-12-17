process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

// Tiny Prisma-like matcher: supports OR, `not`, nested employee relation
const matches = (row, where) => Object.entries(where).every(([key, value]) => {
    if (value === undefined) return true;
    if (key === 'OR') return value.some(w => matches(row, w));
    if (value && typeof value === 'object' && 'not' in value) return row[key] !== value.not;
    if (value && typeof value === 'object') return !!row[key] && matches(row[key], value);
    return row[key] === value;
});

let db;
const reset = (over = {}) => {
    db = {
        task: { id: 't1', name: 'T', status: 'IN_OPERATIONS', organizationId: 'o1', employeeId: 'e1', createdById: 'boss', employee: { role: 'EMPLOYEE', teamId: 'team1' }, updatedAt: new Date(), ...over },
        subtasks: [], comments: [], created: null
    };
};
const prisma = {
    employee: {
        findUnique: async ({ where }) => (where.id === 'm1' ? { teamId: 'team1' } : where.id === 'm2' ? { teamId: 'team2' } : { status: 'ACTIVE' })
    },
    task: {
        findFirst: async ({ where }) => (matches(db.task, where) ? { ...db.task } : null),
        findUnique: async () => ({ ...db.task, subtasks: db.subtasks, comments: db.comments }),
        update: async ({ data }) => { Object.assign(db.task, data); return { ...db.task }; },
        create: async ({ data }) => { db.created = data; return { id: 'n1' }; }
    },
    taskSubtask: {
        create: async ({ data }) => db.subtasks.push({ id: 's' + db.subtasks.length, isDone: false, ...data }),
        updateMany: async ({ where, data }) => { const l = db.subtasks.filter(s => matches(s, where)); l.forEach(s => Object.assign(s, data)); return { count: l.length }; },
        deleteMany: async ({ where }) => { const n = db.subtasks.length; db.subtasks = db.subtasks.filter(s => !matches(s, where)); return { count: n - db.subtasks.length }; }
    },
    taskComment: { create: async ({ data }) => db.comments.push({ id: 'c' + db.comments.length, createdAt: new Date(), ...data }) },
    taskTimeLog: { findMany: async () => [] },
    $executeRawUnsafe: async () => {}
};
stub('config/db', prisma);
stub('socket/server', { getIO: () => null });
const tasks = require(path.join(root, 'modules/tasks/tasks.service'));
const details = require(path.join(root, 'modules/tasks/tasks.details.service'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const code = async (p) => { try { await p; return 200; } catch (e) { return e.statusCode || 500; } };
const admin = { role: 'ADMIN', userId: 'ua', employeeId: 'a1' };
const manager = { role: 'MANAGER', userId: 'um', employeeId: 'm1' };
const otherManager = { role: 'MANAGER', userId: 'um2', employeeId: 'm2' };
const owner = { role: 'EMPLOYEE', userId: 'ue', employeeId: 'e1' };
const stranger = { role: 'EMPLOYEE', userId: 'ue2', employeeId: 'e2' };

(async () => {
    reset();
    check('owner, team manager and admin can view', await code(details.getDetails('t1', owner)) === 200 && await code(details.getDetails('t1', manager)) === 200 && await code(details.getDetails('t1', admin)) === 200);
    check('other employee cannot view', await code(details.getDetails('t1', stranger)) === 404);
    check('other team manager cannot view', await code(details.getDetails('t1', otherManager)) === 404);
    reset({ createdById: 'm2' });
    check('manager sees a task they created', await code(details.getDetails('t1', otherManager)) === 200);
    check('employee without profile sees nothing', await code(details.getDetails('t1', { role: 'EMPLOYEE' })) === 404);

    reset();
    check('employee cannot add subtask', await code(details.addSubtask('t1', owner, 'x')) === 403);
    await details.addSubtask('t1', manager, ' Step 1 ');
    check('manager adds subtask', db.subtasks[0].title === 'Step 1');
    check('owner ticks subtask', await code(details.setSubtaskDone('t1', 's0', owner, true)) === 200 && db.subtasks[0].isDone);
    check('stranger cannot tick', await code(details.setSubtaskDone('t1', 's0', stranger, false)) === 404);
    check('empty subtask rejected', await code(details.addSubtask('t1', manager, '  ')) === 400);
    await details.addComment('t1', owner, 'Done');
    check('owner comments as themselves', db.comments[0].authorId === 'ue');
    check('stranger cannot comment', await code(details.addComment('t1', stranger, 'hi')) === 404);

    check('review needs QA status', await code(details.review('t1', manager, 'approve')) === 400);
    reset({ status: 'QUALITY_ASSURANCE' });
    check('employee cannot review', await code(details.review('t1', owner, 'approve')) === 403);
    check('send back needs a comment', await code(details.review('t1', manager, 'reject', ' ')) === 400 && db.task.status === 'QUALITY_ASSURANCE');
    await details.review('t1', manager, 'reject', 'Fix colour');
    check('send back moves to In Operations', db.task.status === 'IN_OPERATIONS' && db.comments.length === 1);
    reset({ status: 'QUALITY_ASSURANCE' });
    await details.review('t1', manager, 'approve', '');
    check('approve finalizes', db.task.status === 'FINALIZED');
    check('finalized subtasks are locked', await code(details.addSubtask('t1', manager, 'x')) === 400);

    reset();
    await tasks.createTask({ name: 'N', projectId: 'p1', description: ' Hello ', estimatedHours: 8, createdById: 'hacker' }, 'o1', 'm1');
    check('create saves description, estimate, real creator', db.created.description === 'Hello' && db.created.estimatedHours === 8 && db.created.createdBy.connect.id === 'm1');
    check('negative estimate rejected', await code(tasks.createTask({ name: 'N', projectId: 'p1', estimatedHours: -1 }, 'o1', 'm1')) === 400);
    check('manager scope never matches everything', (await tasks.managerScope(undefined)).every(w => !('createdById' in w)));
    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
