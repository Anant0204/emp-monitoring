process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
// Full project + task flow over real HTTP against the real backend and an in-memory database.
const path = require('path');
const root = require('path').join(__dirname, '..') + '/';
process.env.JWT_SECRET = 'flow-test-secret';
process.env.BREVO_API_KEY = '';
process.env.DATABASE_URL = 'mysql://fake:fake@127.0.0.1:1/fake';

const stub = (resolved, exports) => { require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports }; };
// never read the real .env
stub(require.resolve(root + 'node_modules/dotenv'), { config: () => ({}) });

// ---------------- in-memory database ----------------
let seq = 0;
const db = {};
const rows = (m) => (db[m] ||= []);
const REL = {
    employee: { team: ['one', 'team', 'teamId'], user: ['back1', 'user', 'employeeId'], agent: ['back1', 'agent', 'employeeId'] },
    user: { employee: ['one', 'employee', 'employeeId'] },
    project: { assignments: ['many', 'projectAssignment', 'projectId'], tasks: ['many', 'task', 'projectId'], timeLogs: ['many', 'projectTimeLog', 'projectId'], manager: ['one', 'employee', 'managerId'] },
    projectAssignment: { employee: ['one', 'employee', 'employeeId'], project: ['one', 'project', 'projectId'] },
    task: { project: ['one', 'project', 'projectId'], employee: ['one', 'employee', 'employeeId'], createdBy: ['one', 'employee', 'createdById'], subtasks: ['many', 'taskSubtask', 'taskId'], comments: ['many', 'taskComment', 'taskId'], timeLogs: ['many', 'taskTimeLog', 'taskId'] },
    taskComment: { author: ['one', 'user', 'authorId'] },
    taskTimeLog: { task: ['one', 'task', 'taskId'], employee: ['one', 'employee', 'employeeId'] },
    activityLog: { task: ['one', 'task', 'taskId'] }
};
const related = (model, row, key) => {
    const [kind, target, fk] = REL[model][key];
    if (kind === 'one') return rows(target).find((r) => r.id === row[fk]) || null;
    if (kind === 'back1') return rows(target).find((r) => r[fk] === row.id) || null;
    return rows(target).filter((r) => r[fk] === row.id);
};
const matches = (model, row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true;
    if (k === 'OR') return v.some((w) => matches(model, row, w));
    if (k === 'AND') return [].concat(v).every((w) => matches(model, row, w));
    if (REL[model]?.[k]) {
        const target = REL[model][k][1];
        const r = related(model, row, k);
        if (v && v.some) return r.some((x) => matches(target, x, v.some));
        return !!r && matches(target, r, v.is || v);
    }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v) return v.in.includes(row[k]);
        if ('not' in v) return row[k] !== v.not;
        return true;
    }
    return (row[k] ?? null) === v;
});
const shape = (model, row, args = {}) => {
    if (!row) return null;
    const out = { ...row };
    const spec = { ...(args.include || {}), ...(args.select || {}) };
    for (const [k, v] of Object.entries(spec)) {
        if (!v) continue;
        if (k === '_count') {
            out._count = Object.fromEntries(Object.keys(v.select).map((rel) => [rel, related(model, row, rel).length]));
        } else if (REL[model]?.[k]) {
            const target = REL[model][k][1];
            const r = related(model, row, k);
            const nested = v === true ? {} : v;
            out[k] = Array.isArray(r) ? r.map((x) => shape(target, x, nested)) : shape(target, r, nested);
        }
    }
    // like Prisma, `select` returns only the chosen fields
    if (args.select) return Object.fromEntries(Object.keys(args.select).filter((k) => args.select[k]).map((k) => [k, out[k]]));
    return out;
};
const DEFAULTS = {
    task: { status: 'BACKLOG', priority: 'MEDIUM', employeeId: null, createdById: null },
    project: { status: 'ACTIVE', managerId: null, billableRate: 0, budget: 0 },
    taskSubtask: { isDone: false },
    taskTimeLog: { isRunning: true, duration: 0 }
};
const clean = (model, data) => {
    const out = {};
    for (const [k, v] of Object.entries(data)) {
        if (v === undefined) continue;
        if (v && v.connect) out[REL[model]?.[k]?.[2] || `${k}Id`] = v.connect.id; else out[k] = v;
    }
    return out;
};
const insert = (model, data) => {
    const row = { id: `${model}-${++seq}`, createdAt: new Date(), updatedAt: new Date(), ...DEFAULTS[model], ...clean(model, data) };
    rows(model).push(row);
    return row;
};
const api = (model) => {
    const find = (a = {}) => rows(model).filter((r) => matches(model, r, a.where));
    const sum = (list) => ({ duration: list.reduce((t, r) => t + (r.duration || 0), 0) });
    return {
        findUnique: async (a) => shape(model, find(a)[0], a),
        findFirst: async (a) => shape(model, find(a)[0], a),
        findMany: async (a = {}) => find(a).map((r) => shape(model, r, a)),
        count: async (a) => find(a).length,
        aggregate: async (a) => ({ _sum: sum(find(a)) }),
        groupBy: async (a) => [...new Set(find(a).map((r) => JSON.stringify(a.by.map((k) => r[k] ?? null))))].map((key) => ({
            ...Object.fromEntries(a.by.map((k, i) => [k, JSON.parse(key)[i]])),
            _sum: sum(find(a).filter((r) => JSON.stringify(a.by.map((k) => r[k] ?? null)) === key))
        })),
        create: async (a) => shape(model, insert(model, a.data), a),
        createMany: async (a) => { a.data.forEach((d) => insert(model, d)); return { count: a.data.length }; },
        update: async (a) => { const r = find(a)[0]; Object.assign(r, clean(model, a.data), { updatedAt: new Date() }); return shape(model, r, a); },
        updateMany: async (a) => { const l = find(a); l.forEach((r) => Object.assign(r, a.data)); return { count: l.length }; },
        delete: async (a) => { const r = find(a)[0]; db[model] = rows(model).filter((x) => x !== r); return r; },
        deleteMany: async (a) => { const l = find(a); db[model] = rows(model).filter((x) => !l.includes(x)); return { count: l.length }; }
    };
};
const prisma = new Proxy({
    $transaction: async (x) => (typeof x === 'function' ? x(prisma) : Promise.all(x)),
    $queryRaw: async () => [], $queryRawUnsafe: async () => [], $executeRawUnsafe: async () => 0
}, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : api(k)) });
stub(require.resolve(root + 'src/config/db'), prisma);

// ---------------- people ----------------
const jwt = require(root + 'node_modules/jsonwebtoken');
const team = insert('team', { name: 'Dev', organizationId: 'org1' });
const person = (name, role) => {
    const e = insert('employee', { fullName: name, email: `${name}@t.com`.toLowerCase(), role, status: 'ACTIVE', organizationId: 'org1', teamId: role === 'ADMIN' ? null : team.id });
    const u = insert('user', { email: e.email, role, employeeId: e.id, name });
    return { ...e, token: jwt.sign({ userId: u.id, employeeId: e.id, email: e.email, role, organizationId: 'org1' }, process.env.JWT_SECRET) };
};
const admin = person('Admin', 'ADMIN'), manager = person('Manager', 'MANAGER'), e1 = person('E1', 'EMPLOYEE'), e2 = person('E2', 'EMPLOYEE');

// ---------------- the flow ----------------
const app = require(root + 'src/app');
let base, pass = 0, fail = 0;
const call = async (who, method, url, body) => {
    const res = await fetch(base + url, { method, headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const json = await res.json().catch(() => ({}));
    return { code: res.status, data: json.data, message: json.message };
};
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };

(async () => {
    const server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
    const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

    let r = await call(admin, 'POST', '/projects', { name: 'Website', clientName: 'ABC Traders', status: 'ACTIVE', startDate: day(-10), dueDate: day(10), managerId: manager.id, budget: 500, billRate: 10, employeeIds: [e1.id] });
    check('1. Admin creates project with client, deadline, manager', r.code === 201 && r.data.clientName === 'ABC Traders' && r.data.managerName === 'Manager', r);
    const projectId = r.data.id;

    r = await call(e1, 'GET', '/projects');
    check('2. E1 sees the project', r.data.length === 1 && r.data[0].status === 'ACTIVE', r);
    r = await call(e2, 'GET', '/projects');
    check('3. E2 sees no project (no auto-assign)', r.data.length === 0, r);
    r = await call(e1, 'POST', '/projects', { name: 'x' });
    check('4. Employee cannot create a project', r.code === 403, r);

    r = await call(manager, 'POST', '/tasks', { name: 'Login page', projectId, employeeId: e1.id, description: 'Email and password form', estimatedHours: 8, dueDate: day(0), status: 'BACKLOG' });
    check('5. Manager creates and assigns task', r.code === 201 && r.data.estimatedHours === 8, r);
    const taskId = r.data.id;

    let detail;
    for (const title of ['Form', 'Validation', 'Testing']) detail = await call(manager, 'POST', `/tasks/${taskId}/subtasks`, { title });
    check('6. Manager adds 3 subtasks', detail.data?.subtasks.length === 3, detail);

    r = await call(e1, 'GET', '/tasks');
    check('7. E1 sees task with 0/3 subtasks', r.data.length === 1 && r.data[0].subtaskCount === 3 && r.data[0].subtaskDone === 0, r);
    r = await call(e2, 'GET', `/tasks/${taskId}/details`);
    check('8. E2 cannot open the task', r.code === 404, r);

    r = await call(e1, 'POST', `/tasks/${taskId}/timer/start`, {});
    check('9. Timer refused without clock-in', r.code === 400 && /clocked in/.test(r.message), r);
    insert('attendance', { employeeId: e1.id, clockIn: new Date(), clockOut: null });
    r = await call(e1, 'POST', `/tasks/${taskId}/timer/start`, {});
    check('10. Timer starts after clock-in', r.code === 201, r);
    r = await call(e1, 'GET', '/tasks');
    check('11. Task moved to In Operations by itself', r.data[0].status === 'IN_OPERATIONS', r);
    rows('taskTimeLog')[0].startTime = new Date(Date.now() - 120000); // pretend 2 minutes passed
    r = await call(e1, 'GET', '/tasks/timer/active');
    check('12. Refresh still shows the running timer', r.data.active && r.data.session.elapsedSeconds >= 120, r);
    r = await call(e1, 'POST', '/tasks/timer/stop', {});
    const listed = await call(manager, 'GET', '/tasks');
    check('13. Stop saves 2 minutes, not double', r.code === 200 && listed.data[0].actualSeconds >= 120 && listed.data[0].actualSeconds < 125, listed.data);

    r = await call(e1, 'PATCH', `/tasks/${taskId}/subtasks/${detail.data.subtasks[0].id}`, { isDone: true });
    check('14. E1 ticks a subtask (1/3)', r.data?.subtasks.filter((s) => s.isDone).length === 1, r);
    r = await call(e1, 'POST', `/tasks/${taskId}/comments`, { message: 'Form is ready' });
    check('15. E1 comments, name is shown', r.data?.comments[0]?.author === 'E1', r);

    r = await call(e1, 'PATCH', `/tasks/${taskId}/status`, { status: 'QUALITY_ASSURANCE' });
    check('16. E1 moves task to Quality Assurance', r.code === 200, r);
    r = await call(e1, 'PATCH', `/tasks/${taskId}/status`, { status: 'FINALIZED' });
    check('17. E1 cannot finalize own task', r.code === 403, r);
    r = await call(manager, 'GET', '/tasks');
    check('18. Manager card: 1 waiting for review', r.data.filter((t) => t.status === 'QUALITY_ASSURANCE').length === 1, r);
    r = await call(manager, 'POST', `/tasks/${taskId}/review`, { decision: 'reject', message: '' });
    check('19. Send Back needs a comment', r.code === 400, r);
    r = await call(manager, 'POST', `/tasks/${taskId}/review`, { decision: 'reject', message: 'Change button colour' });
    check('20. Send Back returns it to In Operations', r.data?.status === 'IN_OPERATIONS' && r.data.comments.length === 2, r);
    await call(e1, 'PATCH', `/tasks/${taskId}/status`, { status: 'QUALITY_ASSURANCE' });
    r = await call(manager, 'POST', `/tasks/${taskId}/review`, { decision: 'approve' });
    check('21. Approve finalizes the task', r.data?.status === 'FINALIZED', r);

    r = await call(admin, 'GET', '/projects');
    check('22. Project shows 100% progress and tracked time', r.data[0].progress === 100 && r.data[0].totalSeconds >= 120, r.data);
    r = await call(admin, 'DELETE', `/projects/${projectId}`);
    check('23. Project with recorded time cannot be deleted', r.code === 400, r);
    r = await call(admin, 'PUT', `/projects/${projectId}`, { name: 'Website v2' });
    check('24. Renaming keeps client, budget and manager', r.data?.clientName === 'ABC Traders' && r.data.totalCosts === '500.00' && r.data.managerName === 'Manager', r);
    r = await call(manager, 'GET', '/projects');
    check('25. Manager card: 1 project of their own', r.data.filter((p) => p.managerId === manager.id).length === 1, r);

    // money and other people's tasks are hidden from employees
    await call(manager, 'POST', '/tasks', { name: 'Other work', projectId, employeeId: e2.id });
    r = await call(e1, 'GET', '/projects');
    const mine = r.data[0];
    check('26. Employee gets no budget or bill rate', !("billRate" in mine) && !("billableRate" in mine) && !("totalCosts" in mine), mine);
    check('27. Employee sees only own tasks in the project', mine.tasks === 1 && mine.tasksData.length === 1 && mine.tasksData[0].employeeId === e1.id, mine);
    r = await call(admin, 'GET', '/projects');
    check('28. Admin still sees money and all tasks', r.data[0].totalCosts === '500.00' && r.data[0].billRate === 10 && r.data[0].tasks === 2, r.data);
    r = await call(e1, 'GET', '/activity/timeline');
    check('29. Timeline sends no project costs to employee', r.code === 200 && r.data.projectsSummary.projectsList.length === 0 && r.data.projectsSummary.totalBillableCost === null, r);
    // a manager changes only the tasks in their own list
    const otherTeam = insert('team', { name: 'Sales', organizationId: 'org1' });
    const e3 = person('E3', 'EMPLOYEE');
    rows('employee').find((x) => x.id === e3.id).teamId = otherTeam.id;
    const foreign = (await call(admin, 'POST', '/tasks', { name: 'Sales task', projectId, employeeId: e3.id })).data.id;
    r = await call(manager, 'PATCH', `/tasks/${foreign}/status`, { status: 'FINALIZED' });
    check('30. Manager cannot change status of another team task', r.code === 403, r);
    r = await call(manager, 'PATCH', `/tasks/${foreign}`, { name: 'Changed' });
    check('31. Manager cannot edit another team task', r.code === 403, r);
    r = await call(manager, 'DELETE', `/tasks/${foreign}`);
    check('32. Manager cannot delete another team task', r.code === 403 && rows('task').some((t) => t.id === foreign && t.name === 'Sales task'), r);
    r = await call(manager, 'POST', '/tasks', { name: 'For sales', projectId, employeeId: e3.id });
    check('32b. Manager cannot give a task to another team', r.code === 403, r);
    const own = (await call(manager, 'POST', '/tasks', { name: 'For sales', projectId, employeeId: e1.id })).data.id;
    await call(admin, 'PATCH', `/tasks/${own}`, { employeeId: e3.id });
    r = await call(manager, 'PATCH', `/tasks/${own}`, { name: 'Renamed' });
    check('33. Manager can change a task they created', r.code === 200, r);
    r = await call(admin, 'PATCH', `/tasks/${foreign}/status`, { status: 'IN_OPERATIONS' });
    check('34. Admin can change any task', r.code === 200, r);

    // the bill rate is per hour, and only an admin sees or sets the rate and the budget
    const MONEY = ['billRate', 'billableRate', 'budget', 'totalCosts'];
    const noMoney = (o) => !!o && MONEY.every((k) => !(k in o));
    r = await call(manager, 'GET', '/projects');
    check('35. Manager gets no bill rate or budget', r.data.length > 0 && r.data.every(noMoney) && r.data[0].tasks > 0, r.data);
    r = await call(manager, 'PUT', `/projects/${projectId}`, { name: 'Website v3', billRate: 0, budget: 0 });
    check('36. Manager edit works and returns no money', r.code === 200 && r.data.projectName === 'Website v3' && noMoney(r.data), r);
    r = (await call(admin, 'GET', '/projects')).data.find((p) => p.id === projectId);
    check('37. Manager edit keeps the rate and budget of the admin', r.billRate === 10 && r.totalCosts === '500.00', r);
    r = await call(manager, 'POST', '/projects', { name: 'By manager', billRate: 999, budget: 999 });
    const byManager = rows('project').find((p) => p.name === 'By manager');
    check('38. Manager can create a project but not set its money', r.code === 201 && noMoney(r.data) && byManager.billableRate === 0 && byManager.budget === 0, r);
    r = await call(manager, 'POST', '/tasks', { name: 'Money check', projectId, employeeId: e1.id });
    check('39. A new task does not carry the project money', r.code === 201 && r.data.project.name === 'Website v3' && noMoney(r.data.project), r.data);
    r = await call(manager, 'PATCH', `/tasks/${r.data.id}`, { name: 'Money check 2' });
    check('40. An edited task does not carry the project money', r.code === 200 && r.data.project.id === projectId && noMoney(r.data.project), r.data);

    const villa = (await call(admin, 'POST', '/projects', { name: 'Villa', billRate: 1500 })).data;
    const villaTask = insert('task', { name: 'Plan', projectId: villa.id, employeeId: e1.id, organizationId: 'org1' });
    insert('projectTimeEntry', { projectId: villa.id, taskId: villaTask.id, employeeId: e1.id, source: 'TIMER', status: 'DRAFT', duration: 40 * 3600 });
    r = (await call(admin, 'GET', '/activity/timeline')).data.projectsSummary;
    const villaRow = r.projectsList.find((p) => p.id === villa.id);
    check('41. 40 hours at 1500 per hour = 60,000', villa.billRate === 1500 && /60,000/.test(villaRow.costFormatted), villaRow);
    r = (await call(manager, 'GET', '/activity/timeline')).data.projectsSummary;
    check('42. Manager timeline has hours but no amounts', r.totalBillableCost === null && r.projectsList.length > 0 && r.projectsList.every((p) => !('costFormatted' in p) && p.hoursFormatted), r);
    console.log(`${pass} passed, ${fail} failed`);
    server.close();
    process.exit(fail ? 1 : 0);
})();
