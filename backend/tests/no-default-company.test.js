// No default company: an account without one gets 403, and nobody sees or writes data of 'default-org-id'. Real routes, in-memory DB.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
Object.assign(process.env, { JWT_SECRET: 'no-default-company-test', DATABASE_URL: 'mysql://stub@127.0.0.1:1/none' });
const path = require('path');
const fs = require('fs');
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
// the compliance service makes its own client
const client = require.resolve('@prisma/client');
require.cache[client] = { id: client, filename: client, loaded: true, exports: { PrismaClient: function PrismaClient() { return db; } } };
const emitted = [];
const io = { to: (room) => ({ emit: (event) => emitted.push(`${room} ${event}`) }) };
stub('socket/server.js', { getIO: () => io, updateSessionStatus: () => {} });
stub('modules/auth/invitation.service.js', { sendInvitation: async () => ({}), sendEmployeeAgentInvitation: async () => ({}) });
const asked = [];
stub('modules/payroll/cloudPayroll.service.js', { getAllStatus: async (org) => { asked.push(org); return []; } });

const bcrypt = require('bcrypt');
const { generateToken } = require(root + 'utils/jwt');
const attendance = require(root + 'modules/attendance/attendance.service');
const cloudPayroll = require(root + 'modules/payroll/cloudPayroll.controller');
const express = require('express');
const app = express();
app.use(express.json());
for (const [url, file] of [['/auth', 'auth/auth'], ['/employees', 'employees/employees'], ['/compliance', 'compliance/compliance'],
    ['/process-mining', 'process-mining/processMining'], ['/agent', 'agent/agent']]) {
    app.use(url, require(root + 'modules/' + file + '.routes'));
}
app.get('/cloud', require(root + 'middlewares/auth.middleware'), cloudPayroll.getAllStatus);
app.use(require(root + 'middlewares/error.middleware'));

let passed = 0, failed = 0;
const say = console.log;
console.log = console.warn = console.error = () => {};
const check = (name, ok, extra) => { if (ok) passed += 1; else failed += 1; say(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra).slice(0, 700)}`}`); };

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    const D = 'default-org-id';
    await add('organization', ['o1', D].map((id) => ({ id, legalName: id, timeZone: 'UTC', currency: 'INR', workDays: 'Monday' })));
    const person = (id, role, organizationId) => ({ id, fullName: id, email: `${id}@test.local`, role, organizationId, teamId: null, status: 'ACTIVE' });
    await add('employee', [person('admin', 'ADMIN', 'o1'), person('asha', 'EMPLOYEE', 'o1'), person('demo', 'ADMIN', D), person('byemail', 'EMPLOYEE', 'o1')]);
    const password = bcrypt.hashSync('secret-1', 4);
    await add('user', [['admin', 'ADMIN', 'admin'], ['demo', 'ADMIN', 'demo'], ['lost', 'ADMIN', null], ['byemail', 'EMPLOYEE', null]]
        .map(([id, role, employeeId]) => ({ id: 'u-' + id, email: `${id}@test.local`, role, employeeId, password })));
    await add('auditLog', [{ id: 'log-o1', organizationId: 'o1', userId: 'admin', action: 'A', status: 'Success', createdAt: new Date() },
        { id: 'log-default', organizationId: D, userId: 'demo', action: 'D', status: 'Success', createdAt: new Date() }]);
    await add('agent', [{ id: 'ag1', employeeId: 'asha', deviceId: 'dev1', status: 'pending', lastSeen: new Date() }]);

    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const send = async (token, method, url, body) => {
        const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
        return { ...(await res.json()), status: res.status };
    };
    const token = (who, more) => generateToken({ userId: 'u-' + who, employeeId: who, role: 'ADMIN', ...more });
    const lost = token('lost', { employeeId: null });
    let r;

    say('--- an account without a company');
    r = await send(null, 'POST', '/auth/login', { email: 'lost@test.local', password: 'secret-1' });
    check('cannot sign in, and is told why', r.status === 403 && /not linked to a company/.test(r.message), r);
    check('a wrong password still says only that', (await send(null, 'POST', '/auth/login', { email: 'lost@test.local', password: 'wrong-1' })).status === 401);
    for (const [method, url, body] of [['GET', '/auth/me'], ['GET', '/employees'], ['GET', '/compliance/audit-logs'], ['GET', '/cloud'],
        ['GET', '/process-mining/discovery?organizationId=o1'], ['POST', '/employees/invite', { fullName: 'New One', email: 'n@test.local', organizationId: 'o1' }]]) {
        r = await send(lost, method, url, body);
        check(`${method} ${url.split('?')[0]} is a 403`, r.status === 403 && r.code === 'NO_COMPANY', r);
    }
    check('nothing was written or read for a default company', !(await db.employee.findMany({ where: { email: 'n@test.local' } })).length && asked.length === 0, asked);
    r = await send(token('gone', { organizationId: 'o1' }), 'GET', '/employees');
    check('a company in an old token does not count when the employee is gone', r.status === 403 && r.code === 'NO_COMPANY', r);
    r = await send(lost, 'POST', '/auth/logout');
    check('signing out still works', r.status === 200, r);

    say('--- accounts with a company');
    r = await send(null, 'POST', '/auth/login', { email: 'admin@test.local', password: 'secret-1' });
    check('sign in works', r.status === 200 && r.data.token, r);
    r = await send(null, 'POST', '/auth/login', { email: 'byemail@test.local', password: 'secret-1' });
    check('an account linked by its email signs in too', r.status === 200, r);
    r = await send(r.data?.token, 'GET', '/auth/me');
    check('and can use the app', r.status === 200, r);
    r = await send(token('admin'), 'GET', '/compliance/audit-logs');
    check('a company sees only its own audit log', r.status === 200 && r.data.map((l) => l.id).includes('log-o1') && !r.data.some((l) => l.id === 'log-default'), r);
    r = await send(token('demo'), 'GET', '/compliance/audit-logs');
    check('a real employee of the seeded company keeps working', r.status === 200 && r.data.some((l) => l.id === 'log-default') && !r.data.some((l) => l.id === 'log-o1'), r);
    await send(token('admin'), 'GET', '/cloud');
    check('cloud payroll uses the company of the person', asked.join() === 'o1', asked);
    r = await send(token('admin'), 'POST', '/employees/invite', { fullName: 'New One', email: 'n@test.local', organizationId: D });
    const made = await db.employee.findMany({ where: { email: 'n@test.local' } });
    check('another company in the request is refused', r.status === 404 && made.length === 0, { r, made });
    r = await send(token('admin'), 'POST', '/employees/invite', { fullName: 'New One', email: 'n@test.local' });
    check('a new employee gets the company of the admin', (await db.employee.findMany({ where: { email: 'n@test.local' } }))[0]?.organizationId === 'o1', r);

    say('--- breaks and the agent');
    await add('attendance', [{ id: 'att', employeeId: 'asha', clockIn: new Date(Date.now() - 3600000), clockOut: null }]);
    await attendance.startBreak('asha');
    await attendance.endBreak('asha');
    const logs = await db.activityLog.findMany({ where: { employeeId: 'asha' } });
    check('break logs belong to the company of the employee', logs.length === 2 && logs.every((l) => l.organizationId === 'o1'), logs);
    const err = await attendance.startBreak('nobody').catch((e) => e);
    check('an unknown employee cannot start a break', err.statusCode === 404, err);
    emitted.length = 0;
    r = await send(token('admin'), 'PATCH', '/agent/status/ag1', { status: 'active' });
    check('an approved agent is announced to its own company', r.status === 200 && emitted.includes('org_o1 employee:status'), { r, emitted });

    const left = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((f) => {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) walk(p); else if (f.name.endsWith('.js') && fs.readFileSync(p, 'utf8').includes('default-org-id')) left.push(p);
    });
    walk(root);
    check('no default company is left in the server code', left.length === 0, left);

    server.close();
    say(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
