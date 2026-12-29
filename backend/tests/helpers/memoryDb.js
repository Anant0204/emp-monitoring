// A small in-memory stand-in for Prisma, for tests that need related records.
const rows = {};
const table = (m) => (rows[m] ||= []);
// [model, foreign key] = many; 'model' = one, through <name>Id
const REL = {
    project: { assignments: ['projectAssignment', 'projectId'], tasks: ['task', 'projectId'], phases: ['phase', 'projectId'], manager: 'employee' },
    projectAssignment: { employee: 'employee' },
    task: { project: 'project', employee: 'employee', timeLogs: ['taskTimeLog', 'taskId'] },
    taskTimeLog: { task: 'task' },
    projectTimeEntry: { employee: 'employee', project: 'project', phase: 'phase', task: 'task' },
    timesheet: { employee: 'employee', approvals: ['timesheetApproval', 'timesheetId'] },
    employee: { team: 'team', agent: ['agent', 'employeeId'] },
    user: { employee: 'employee' },
    agent: { employee: 'employee' },
    auditLog: { user: 'employee' },
    invoice: { items: ['invoiceItem', 'invoiceId'] },
};
const DEFAULTS = {
    projectTimeEntry: { status: 'DRAFT', billable: true, costRate: null, invoiceId: null, startTime: null, endTime: null, reviewNote: null },
    invoice: { status: 'DRAFT' },
    taskTimeLog: { isRunning: true, endTime: null, duration: 0 },
    idleSession: { idleEndTime: null, employeeResponse: null },
};
const cmp = (v) => (v instanceof Date ? v.getTime() : v ?? null);
const OPS = {
    not: (a, b) => cmp(a) !== cmp(b), in: (a, b) => b.some((x) => cmp(x) === cmp(a)),
    gte: (a, b) => a != null && cmp(a) >= cmp(b), gt: (a, b) => a != null && cmp(a) > cmp(b),
    lte: (a, b) => a != null && cmp(a) <= cmp(b), lt: (a, b) => a != null && cmp(a) < cmp(b),
};
const match = (model, row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v === undefined) return true; // like Prisma
    if (k === 'OR') return v.some((w) => match(model, row, w));
    if (k.includes('_')) return match(model, row, v); // a compound key: { a_b: { a, b } }
    const rel = REL[model]?.[k];
    if (Array.isArray(rel)) return table(rel[0]).some((r) => r[rel[1]] === row.id && match(rel[0], r, v.some || v.is));
    if (rel) { const r = table(rel).find((x) => x.id === row[k + 'Id']); return !!r && match(rel, r, v); }
    if (v && typeof v === 'object' && !(v instanceof Date)) return Object.entries(v).every(([op, x]) => OPS[op](row[k], x));
    return cmp(row[k]) === cmp(v);
});
const shape = (model, row, { include, select } = {}) => {
    if (!row) return null;
    const out = { ...row };
    for (const [k, v] of Object.entries({ ...include, ...select })) {
        if (k === '_count') out._count = Object.fromEntries(Object.keys(v.select).map((c) => [c, table(REL[model][c][0]).filter((r) => r[REL[model][c][1]] === row.id).length]));
        const rel = REL[model]?.[k];
        if (Array.isArray(rel)) out[k] = table(rel[0]).filter((r) => r[rel[1]] === row.id && match(rel[0], r, v.where)).map((r) => shape(rel[0], r, v === true ? {} : v));
        else if (rel) out[k] = shape(rel, table(rel).find((x) => x.id === row[k + 'Id']), v === true ? {} : v);
    }
    return select ? Object.fromEntries(Object.keys(select).map((k) => [k, out[k]])) : out;
};
const find = (m, { where, orderBy } = {}) => {
    const found = table(m).filter((r) => match(m, r, where));
    for (const order of [].concat(orderBy || []).reverse()) {
        const [[key, dir]] = Object.entries(order);
        found.sort((a, b) => (cmp(a[key]) > cmp(b[key]) ? 1 : cmp(a[key]) < cmp(b[key]) ? -1 : 0) * (dir === 'desc' ? -1 : 1));
    }
    return found;
};
const one = (m, where) => {
    const row = find(m, { where })[0];
    if (!row) throw Object.assign(new Error('Record not found'), { code: 'P2025' });
    return row;
};
let seq = 0;
const model = (m) => ({
    findMany: async (a = {}) => find(m, a).map((r) => shape(m, r, a)),
    findFirst: async (a = {}) => shape(m, find(m, a)[0], a),
    findUnique: async (a) => shape(m, find(m, a)[0], a),
    count: async (a = {}) => find(m, a).length,
    aggregate: async (a) => ({ _sum: { duration: find(m, a).reduce((s, r) => s + r.duration, 0) || null } }),
    groupBy: async (a) => {
        const groups = new Map();
        for (const r of find(m, a)) {
            const key = JSON.stringify(a.by.map((k) => r[k] ?? null));
            if (!groups.has(key)) groups.set(key, { ...Object.fromEntries(a.by.map((k) => [k, r[k] ?? null])), _sum: { duration: 0 } });
            groups.get(key)._sum.duration += r.duration;
        }
        return [...groups.values()];
    },
    create: async (a) => {
        const row = { id: `${m}-${++seq}`, createdAt: new Date(), ...DEFAULTS[m], ...a.data };
        for (const [k, rel] of Object.entries(REL[m] || {})) {
            if (!row[k]?.create) continue;
            const children = row[k].create;
            delete row[k];
            for (const child of children) await model(rel[0]).create({ data: { ...child, [rel[1]]: row.id } });
        }
        table(m).push(row);
        return shape(m, row, a);
    },
    update: async (a) => shape(m, Object.assign(one(m, a.where), a.data), a),
    updateMany: async (a) => { const found = find(m, a); found.forEach((r) => Object.assign(r, a.data)); return { count: found.length }; },
    upsert: async (a) => (find(m, a)[0] ? model(m).update({ where: a.where, data: a.update, include: a.include }) : model(m).create({ data: a.create, include: a.include })),
    createMany: async (a) => { for (const data of a.data) await model(m).create({ data }); return { count: a.data.length }; },
    delete: async (a) => { const row = one(m, a.where); rows[m] = table(m).filter((r) => r !== row); return row; },
    deleteMany: async (a) => { rows[m] = table(m).filter((r) => !match(m, r, a.where)); return {}; },
});
// One transaction at a time; a failed one is undone
let queue = Promise.resolve();
const transaction = (fn) => {
    if (Array.isArray(fn)) return Promise.all(fn);
    const result = queue.then(async () => {
        const before = Object.fromEntries(Object.entries(rows).map(([m, list]) => [m, list.map((r) => ({ ...r }))]));
        try { return await fn(db); } catch (e) { Object.keys(rows).forEach((m) => { rows[m] = before[m] || []; }); throw e; }
    });
    queue = result.catch(() => {});
    return result;
};
const db = new Proxy({
    $transaction: transaction,
    $executeRawUnsafe: async () => 1,
    $queryRaw: async () => [],
}, { get: (t, k) => (k in t || typeof k !== 'string' ? t[k] : model(k)) });

module.exports = db;
