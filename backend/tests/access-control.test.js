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
const [ADMIN, MGR, EMP, EMP2, ADMINB, EMPB, INVITED] = [11, 12, 13, 14, 15, 16, 17].map(id);

const emp = (eid, org, role, email) => ({ id: eid, organizationId: org, role, email, fullName: email, status: 'ACTIVE', teamId: null });
const db = {
    employee: [emp(ADMIN, ORG_A, 'ADMIN', 'admin@a.com'), emp(MGR, ORG_A, 'MANAGER', 'mgr@a.com'), emp(EMP, ORG_A, 'EMPLOYEE', 'emp@a.com'),
        emp(EMP2, ORG_A, 'EMPLOYEE', 'emp2@a.com'), emp(ADMINB, ORG_B, 'ADMIN', 'admin@b.com'), emp(EMPB, ORG_B, 'EMPLOYEE', 'emp@b.com'),
        emp(INVITED, ORG_A, 'EMPLOYEE', 'new@a.com')],
    agent: [{ id: id(30), employeeId: EMP, deviceId: 'DEV-1', status: 'active', lastSeen: new Date() }],
    screenshot: [{ id: id(40), employeeId: EMP2, organizationId: ORG_A, imageUrl: '/uploads/screenshots/a.jpeg', blurred: false },
        { id: id(41), employeeId: EMPB, organizationId: ORG_B, imageUrl: '/uploads/screenshots/b.jpeg', blurred: false }],
    team: [{ id: id(50), organizationId: ORG_B, name: 'B team' }],
    project: [{ id: id(60), organizationId: ORG_B, name: 'B project' }],
    goal: [{ id: id(70), organizationId: ORG_B, title: 'B goal' }],
    invitationToken: [{ id: id(80), token: 'good-token', email: 'new@a.com', role: 'EMPLOYEE', organizationId: ORG_A, expiresAt: new Date(Date.now() + 1e7) }]
};
db.user = db.employee.filter((e) => e.id !== INVITED).map((e, i) => ({ id: id(100 + i), employeeId: e.id, email: e.email, role: e.role, password: hash }));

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

    log('1. agent tokens');
    const forged = Buffer.from(`${EMP}:DEV-1:INSIGHTFUL`).toString('base64');
    await expect('forged old token rejected', 401, 'GET', '/api/agent/status', forged);
    await expect('check-device needs auth', 401, 'GET', '/api/agent/check-device/DEV-1');
    const reg = await expect('registration with correct password', 200, 'POST', '/api/agent/register', null, { email: 'emp@a.com', password: 'secret123', deviceId: 'DEV-1' });
    const agentToken = reg.json.data?.token;
    check('signed token issued', (agentToken || '').split('.').length === 3);
    await expect('agent token works', 200, 'GET', '/api/agent/status', agentToken);
    await expect('agent token is not a user login', 401, 'GET', '/api/employees', agentToken);
    await expect('check-device with own token', 200, 'GET', '/api/agent/check-device/DEV-1', agentToken);
    await expect('agent logs own activity', 200, 'POST', '/api/agent/activity', null, { employeeId: EMP, data: { activeApp: 'code', idleTime: 0 } }, { 'x-agent-auth': agentToken });
    await expect('agent cannot log for others', 403, 'POST', '/api/agent/activity', agentToken, { employeeId: EMP2, data: { activeApp: 'x' } });
    await expect('agent heartbeat own device', 200, 'POST', '/api/agent/heartbeat', agentToken, { deviceId: 'DEV-1' });
    await expect('WEB_AGENT bypass gone', 401, 'POST', '/api/agent/idle-activity', 'garbage', { employeeId: EMP2, status: 'RESUMED', source: 'WEB_AGENT' });
    await expect('employee web tracker idle report', 200, 'POST', '/api/agent/idle-activity', T.emp, { employeeId: EMP, status: 'PASSIVE', source: 'WEB_AGENT' });
    await expect('employee cannot report idle for others', 403, 'POST', '/api/agent/idle-activity', T.emp, { employeeId: EMP2, status: 'PASSIVE' });
    db.agent[0].status = 'rejected';
    await expect('rejected agent token revoked', 401, 'GET', '/api/agent/status', agentToken);
    db.agent[0].status = 'active';

    log('2. registration');
    await expect('unknown email cannot self-register an agent', 401, 'POST', '/api/agent/register', null, { email: 'hacker@x.com', password: 'secret123', deviceId: 'H' });
    await expect('existing employee without invite cannot be claimed', 401, 'POST', '/api/agent/register', null, { email: 'new@a.com', password: 'secret123', deviceId: 'H' });
    await expect('wrong password', 401, 'POST', '/api/agent/register', null, { email: 'emp@a.com', password: 'nope', deviceId: 'DEV-1' });
    await expect('invited employee can register', 200, 'POST', '/api/agent/register', null, { email: 'new@a.com', password: 'secret123', deviceId: 'DEV-2', inviteToken: 'good-token' });
    const newUser = { name: 'Evil', email: 'evil@x.com', password: 'secret123', role: 'ADMIN', organizationId: ORG_A };
    await expect('public register closed', 401, 'POST', '/api/auth/register', null, newUser);
    await expect('employee cannot register users', 403, 'POST', '/api/auth/register', T.emp, newUser);
    await expect('admin of B cannot register into A', 404, 'POST', '/api/auth/register', T.adminB, newUser);
    await expect('admin registers in own org', 201, 'POST', '/api/auth/register', T.admin, newUser);

    log('3. manager limits');
    await expect('manager cannot edit admin', 403, 'PUT', `/api/employees/${ADMIN}`, T.mgr, { password: 'hacked1' });
    await expect('manager cannot promote self', 403, 'PUT', `/api/employees/${MGR}`, T.mgr, { role: 'ADMIN' });
    await expect('manager cannot promote employee', 403, 'PUT', `/api/employees/${EMP}`, T.mgr, { role: 'ADMIN' });
    await expect('manager cannot take admin email', 403, 'PUT', `/api/employees/${EMP}`, T.mgr, { email: 'admin@a.com' });
    await expect('manager cannot create an admin', 403, 'POST', '/api/employees', T.mgr, { fullName: 'Xx', email: 'x@a.com', role: 'ADMIN' });
    await expect('manager edits employee', 200, 'PUT', `/api/employees/${EMP}`, T.mgr, { fullName: 'Emp Renamed', role: 'EMPLOYEE', email: 'emp@a.com' });
    await expect('admin changes a role', 200, 'PUT', `/api/employees/${EMP2}`, T.admin, { role: 'MANAGER' });
    await expect('admin cannot steal other org login', 403, 'PUT', `/api/employees/${EMP2}`, T.admin, { email: 'admin@b.com', password: 'hacked1' });
    await expect('manager cannot edit admin via agent route', 403, 'PATCH', `/api/agent/${id(30)}`, T.mgr, { email: 'admin@a.com', password: 'hacked1' });

    log('4. role checks');
    for (const [m, u, b] of [
        ['GET', '/api/monitoring/live-feed'], ['GET', `/api/monitoring/employee/${EMP2}`], ['GET', `/api/screenshots/employee/${EMP2}`],
        ['GET', `/api/screenshots/playback/${EMP2}?date=2026-01-01`], ['PATCH', `/api/screenshots/${id(40)}/blur`], ['DELETE', `/api/screenshots/${id(40)}`],
        ['GET', `/api/agent/activity-summary/${EMP2}`], ['GET', `/api/agent/idle-sessions/${EMP2}`], ['GET', `/api/tracking/history/${EMP2}`],
        ['POST', '/api/tracking/upload', { employeeId: EMP2 }], ['GET', `/api/employees/${EMP2}`], ['GET', `/api/tasks?employeeId=${EMP2}`],
        ['GET', `/api/projects?employeeId=${EMP2}`], ['POST', '/api/projects/log-time', { employeeId: EMP2, duration: 5 }],
        ['GET', '/api/integrations'], ['POST', '/api/integrations/jira', { config: {} }], ['GET', '/api/reports?type=workload'],
        ['GET', '/api/analytics/top-employees'], ['GET', '/api/process-mining/discovery'], ['GET', '/api/compliance-readiness/assessment'],
        ['POST', '/api/goals', { title: 't' }], ['GET', '/api/webhooks/logs'], ['POST', '/api/notifications', { title: 't' }], ['GET', '/api/alerts/rules']
    ]) await expect(`employee blocked ${m} ${u}`, 403, m, u, T.emp, b);
    for (const u of [`/api/screenshots/employee/${EMP}`, `/api/employees/${EMP}`, `/api/tasks?employeeId=${EMP}`, '/api/goals', '/api/notifications',
        '/api/alerts/history', `/api/agent/activity-summary/${EMP}`, '/api/screenshots', '/api/projects'])
        await expect(`employee still has ${u}`, 'allowed', 'GET', u, T.emp);
    for (const u of [`/api/screenshots/employee/${EMP}`, '/api/monitoring/live-feed', `/api/employees/${EMP}`, '/api/alerts/rules', '/api/reports?type=workload&userId=all'])
        await expect(`manager still has ${u}`, 'allowed', 'GET', u, T.mgr);
    await expect('admin still has integrations', 200, 'GET', '/api/integrations', T.admin);

    log('5. organization separation (admin of A against company B)');
    writes.length = 0;
    for (const [m, u, b] of [
        ['GET', `/api/employees/${EMPB}`], ['PUT', `/api/employees/${EMPB}`, { fullName: 'x' }], ['DELETE', `/api/employees/${EMPB}`],
        ['GET', `/api/screenshots/employee/${EMPB}`], ['DELETE', `/api/screenshots/${id(41)}`], ['POST', '/api/screenshots/bulk-delete', { ids: [id(40), id(41)] }],
        ['PUT', `/api/teams/${id(50)}`, { name: 'x' }], ['DELETE', `/api/teams/${id(50)}`], ['DELETE', `/api/projects/${id(60)}`],
        ['PUT', `/api/goals/${id(70)}`, { title: 'x' }], ['DELETE', `/api/goals/${id(70)}`], ['GET', `/api/activity/team/${id(50)}`],
        ['GET', `/api/reports?type=workload&userId=${EMP},${EMPB}`], ['GET', `/api/payroll/summary?teamId=${id(50)}`],
        ['POST', '/api/projects/assign', { projectId: id(60), employeeIds: [EMP] }], ['GET', `/api/process-mining/discovery?organizationId=${ORG_B}`]
    ]) await expect(`blocked ${m} ${u}`, 404, m, u, T.admin, b);
    check('nothing was written during blocked requests', writes.length === 0, JSON.stringify(writes).slice(0, 300));
    await expect('object instead of id rejected', 400, 'POST', '/api/projects/log-time', T.admin, { employeeId: { not: null } });

    log('6. uploads');
    const dir = PROJECT + '/backend/public/uploads/screenshots';
    const name = 'zz_access_test.jpeg';
    fs.writeFileSync(path.join(dir, name), 'test');
    try {
        const url = `/uploads/screenshots/${name}`;
        await expect('unsigned link refused', 403, 'GET', url);
        const signed = signUploadUrls({ imageUrl: url }).imageUrl;
        await expect('signed link works', 200, 'GET', signed);
        await expect('tampered link refused', 403, 'GET', signed.replace(/sig=.{4}/, 'sig=0000'));
        await expect('signature not reusable for another file', 403, 'GET', signed.replace(name, 'other.jpeg'));
        await expect('expired link refused', 403, 'GET', signed.replace(/expires=\d+/, 'expires=1000'));
        await expect('logo-folder traversal refused', 403, 'GET', `/uploads/logos/..%2fscreenshots/${name}`);
        const shot = await call('GET', '/api/screenshots', T.admin);
        check('API responses carry signed links', /a\.jpeg\?expires=\d+&sig=/.test(shot.text), shot.text.slice(0, 200));
        await expect('client cannot submit a private path', 400, 'POST', '/api/screenshots', T.emp, { employeeId: EMP, imageUrl: url });
    } finally {
        fs.unlinkSync(path.join(dir, name));
    }

    log('7. sockets');
    const connect = (token) => new Promise((resolve) => {
        const s = ioClient.io(base, { auth: { token }, transports: ['websocket'], reconnection: false });
        s.on('connect', () => { s.close(); resolve(true); });
        s.on('connect_error', () => { s.close(); resolve(false); });
    });
    check('forged socket token rejected', !(await connect(forged)));
    check('signed agent socket connects', await connect(agentToken));
    check('user socket connects', await connect(T.admin));

    log(`\n${pass} passed, ${fail} failed`);
    server.close();
    process.exit(fail ? 1 : 0);
})().catch((e) => { log(e); process.exit(1); });
