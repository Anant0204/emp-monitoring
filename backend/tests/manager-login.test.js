process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
// Runs the real backend against an in-memory fake database. No .env, no DB connection.
const path = require('path');
const fs = require('fs');
const Module = require('module');
const PROJECT = require('path').resolve(__dirname, '..', '..').replace(/\\/g, '/');
const bcrypt = require(PROJECT + '/backend/node_modules/bcrypt');

const hash = bcrypt.hashSync('secret123', 4);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ORG_A = id(1), ORG_B = id(2);
const [ADMIN, MGR, EMP, EMP2, ADMINB, EMPB, MGR2, OLD] = [11, 12, 13, 14, 15, 16, 17, 18].map(id);
const T1 = id(50), T2 = id(51);
const emp = (eid, org, role, email, extra = {}) => ({ id: eid, organizationId: org, role, email, fullName: email, status: 'ACTIVE', teamId: null, ...extra });
const db = {
    employee: [emp(ADMIN, ORG_A, 'ADMIN', 'admin@a.com'), emp(MGR, ORG_A, 'MANAGER', 'mgr@a.com', { teamId: T1 }), emp(EMP, ORG_A, 'EMPLOYEE', 'emp@a.com', { teamId: T1 }),
        emp(EMP2, ORG_A, 'EMPLOYEE', 'emp2@a.com', { teamId: T2 }), emp(ADMINB, ORG_B, 'ADMIN', 'admin@b.com'), emp(EMPB, ORG_B, 'EMPLOYEE', 'emp@b.com'),
        emp(MGR2, ORG_A, 'MANAGER', 'mgr2@a.com'), emp(OLD, ORG_A, 'MANAGER', 'old@a.com', { status: 'DEACTIVATED' })],
    agent: [{ id: id(31), employeeId: EMP, deviceId: 'DEV-1', status: 'pending', lastSeen: new Date() },
        { id: id(32), employeeId: ADMIN, deviceId: 'DEV-2', status: 'active', lastSeen: new Date() },
        { id: id(33), employeeId: EMPB, deviceId: 'DEV-3', status: 'active', lastSeen: new Date() }],
    team: [{ id: T1, organizationId: ORG_A, name: 'Team 1' }, { id: T2, organizationId: ORG_A, name: 'Team 2' }]
};
db.user = db.employee.map((e, i) => ({ id: id(100 + i), employeeId: e.id, email: e.email, role: e.role, password: hash }));

const writes = [];
const relation = (model, row, key) => {
    if (key === 'employee') return db.employee.find((e) => e.id === row.employeeId) || null;
    if (key === 'agent') return db.agent.find((a) => a.employeeId === row.id) || null;
    if (key === 'user') return db.user.find((u) => u.employeeId === row.id) || null;
    return undefined;
};
const matches = (model, row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return v.some((w) => matches(model, row, w));
    if (v === undefined) return true;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('is' in v) { const r = relation(model, row, k); return !!r && matches(k, r, v.is); }
        if ('in' in v) return v.in.includes(row[k]);
        if ('not' in v) return row[k] !== v.not;
        return true;
    }
    return row[k] === v;
});
const withRelations = (model, row) => row && ({
    ...row,
    employee: model === 'employee' ? undefined : relation(model, row, 'employee'),
    ...(model === 'employee' ? { user: relation(model, row, 'user'), agent: relation(model, row, 'agent') } : {})
});
const modelApi = (model) => {
    const rows = () => (db[model] ||= []);
    const find = (a = {}) => rows().filter((r) => matches(model, r, a.where));
    const write = (op, a) => writes.push({ model, op, args: a });
    return {
        findUnique: async (a) => withRelations(model, find(a)[0]) || null,
        findFirst: async (a) => withRelations(model, find(a)[0]) || null,
        findMany: async (a) => find(a).map((r) => withRelations(model, r)),
        count: async (a) => find(a).length,
        aggregate: async () => ({ _sum: {} }),
        groupBy: async () => [],
        create: async (a) => { write('create', a); const r = { id: id(900 + writes.length), ...a.data }; rows().push(r); return withRelations(model, r); },
        createMany: async (a) => { write('createMany', a); return { count: 1 }; },
        update: async (a) => { write('update', a); return withRelations(model, { ...find(a)[0], ...a.data }); },
        updateMany: async (a) => { write('updateMany', a); return { count: 1 }; },
        upsert: async (a) => { write('upsert', a); return withRelations(model, { ...(find(a)[0] || a.create), ...a.update }); },
        delete: async (a) => { write('delete', a); return find(a)[0]; },
        deleteMany: async (a) => { write('deleteMany', a); return { count: 1 }; }
    };
};
const prisma = new Proxy({
    $transaction: async (x) => (typeof x === 'function' ? x(prisma) : Promise.all(x)),
    $queryRaw: async () => [], $queryRawUnsafe: async () => [], $executeRawUnsafe: async () => 0
}, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : modelApi(k)) });

const realLoad = Module._load;
Module._load = function (request, ...rest) {
    if (request === '@prisma/client') return { PrismaClient: function () { return prisma; } };
    if (request === 'dotenv') return { config: () => ({}) };
    return realLoad.call(this, request, ...rest);
};
Object.assign(process.env, { JWT_SECRET: 'test-secret', DATABASE_URL: 'mysql://stub@127.0.0.1:1/none' });
const log = console.log;
console.log = console.warn = console.error = () => {};

const SRC = PROJECT + '/backend/src';
const app = require(SRC + '/app');
const { initSocketServer } = require(SRC + '/socket/server');
const { generateToken } = require(SRC + '/utils/jwt');
const { signUploadUrls } = require(SRC + '/utils/signedUploads');
const ioClient = require(PROJECT + '/frontend/node_modules/socket.io-client');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else { fail++; log('  FAIL', name, info); } };

(async () => {
    const server = app.listen(0);
    initSocketServer(server);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tok = (eid) => { const u = db.user.find((x) => x.employeeId === eid); const e = db.employee.find((x) => x.id === eid);
        return generateToken({ userId: u.id, role: u.role, employeeId: eid, organizationId: e.organizationId }); };
    const T = { admin: tok(ADMIN), mgr: tok(MGR), emp: tok(EMP), adminB: tok(ADMINB) };

    const call = async (method, url, token, body, headers = {}) => {
        const res = await fetch(base + url, { method, redirect: 'manual',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
            body: body ? JSON.stringify(body) : undefined });
        const text = await res.text();
        let json; try { json = JSON.parse(text); } catch (e) { json = {}; }
        return { status: res.status, json, text };
    };
    const expect = async (name, want, method, url, token, body, headers) => {
        const r = await call(method, url, token, body, headers);
        const ok = want === 'allowed' ? ![401, 403, 404].includes(r.status) : r.status === want && !/^Route /.test(r.json.message || '');
        check(name, ok, `-> ${r.status} ${r.text.slice(0, 120)}`);
        return r;
    };
    log('1. manager login');
    const login = (email, password) => call('POST', '/api/auth/login', null, { email, password });
    const ok = await login('mgr@a.com', 'secret123');
    check('manager logs in', ok.status === 200, `-> ${ok.status} ${ok.text.slice(0, 150)}`);
    const mt = ok.json.data?.token;
    check('login returns a token', typeof mt === 'string' && mt.split('.').length === 3);
    check('login says role MANAGER', JSON.stringify(ok.json.data).includes('MANAGER'));
    await expect('wrong password refused', 401, 'POST', '/api/auth/login', null, { email: 'mgr@a.com', password: 'nope1234' });
    await expect('unknown email refused', 401, 'POST', '/api/auth/login', null, { email: 'nobody@a.com', password: 'secret123' });
    await expect('deactivated manager cannot log in', 403, 'POST', '/api/auth/login', null, { email: 'old@a.com', password: 'secret123' });
    const noTeam = await login('mgr2@a.com', 'secret123');
    check('manager without a team can still log in', noTeam.status === 200, `-> ${noTeam.status}`);
    await expect('login token opens /me', 200, 'GET', '/api/auth/me', mt);
    await expect('no token refused', 401, 'GET', '/api/auth/me');

    log('2. what a manager can do');
    const list = await expect('manager sees employees page data', 200, 'GET', '/api/employees', T.mgr);
    const ids = (list.json.data || []).map((e) => e.id);
    check('list has the employees of the own team only', ids.includes(EMP) && !ids.includes(EMP2), ids.join());
    check('list hides admin and managers', !ids.includes(ADMIN) && !ids.includes(MGR) && !ids.includes(MGR2), ids.join());
    check('list hides other company', !ids.includes(EMPB));
    const mgr2Token = tok(MGR2);
    const noTeamList = await expect('manager without a team gets an answer', 200, 'GET', '/api/employees', mgr2Token);
    check('manager without a team sees nobody', Array.isArray(noTeamList.json.data) && noTeamList.json.data.length === 0, noTeamList.text.slice(0, 120));
    const adminList = await expect('admin sees the employees page data', 200, 'GET', '/api/employees', T.admin);
    check('admin still sees everybody of the company', [EMP, EMP2, MGR, MGR2].every(i => (adminList.json.data || []).some(e => e.id === i)));
    await expect('manager sees teams', 200, 'GET', '/api/teams', T.mgr);
    const agents = await expect('manager sees agent list', 200, 'GET', '/api/agent/list', T.mgr);
    await expect('manager approves a pending agent', 200, 'PATCH', `/api/agent/status/${id(31)}`, T.mgr, { status: 'active' });
    await expect('manager revokes an agent', 200, 'PATCH', `/api/agent/status/${id(31)}`, T.mgr, { status: 'rejected' });
    await expect('bad agent status refused', 400, 'PATCH', `/api/agent/status/${id(31)}`, T.mgr, { status: 'banana' });

    log('3. what a manager cannot do');
    await expect('employee cannot approve agents', 403, 'PATCH', `/api/agent/status/${id(31)}`, T.emp, { status: 'active' });
    await expect('manager cannot touch admin agent', 403, 'PATCH', `/api/agent/status/${id(32)}`, T.mgr, { status: 'rejected' });
    await expect('manager cannot touch other company agent', 404, 'PATCH', `/api/agent/status/${id(33)}`, T.mgr, { status: 'rejected' });
    await expect('manager cannot see other company employee', 404, 'GET', `/api/employees/${EMPB}`, T.mgr);
    await expect('manager cannot switch currency', 403, 'POST', '/api/currency/switch', T.mgr, { currency: 'USD' });
    await expect('manager blocked from email reports', 403, 'GET', '/api/email-reports', T.mgr);
    await expect('employee cannot list agents', 403, 'GET', '/api/agent/list', T.emp);

    log(`\n${pass} passed, ${fail} failed`);
    server.close();
    process.exit(fail ? 1 : 0);
})();
