process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
// Who receives which live update, using the real socket server and real socket clients
const http = require('http');
const root = require('path').join(__dirname, '..') + '/';
process.env.JWT_SECRET = 'live-test-secret';
const stub = (name, exports) => { const p = require.resolve(root + name); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
stub('node_modules/dotenv', { config: () => ({}) });

const people = { a: 'ADMIN', m: 'MANAGER', e1: 'EMPLOYEE', e2: 'EMPLOYEE', x: 'ADMIN' };
const orgOf = (id) => (id === 'x' ? 'org2' : 'org1');
stub('src/config/db', {
    employee: { findUnique: async ({ where }) => ({ status: 'ONLINE', role: people[where.id], organizationId: orgOf(where.id), teamId: null }), findFirst: async () => null },
    agent: { findFirst: async () => null, findUnique: async () => null },
    attendance: { findFirst: async () => null }
});

const { initSocketServer, getIO, emitToManagers } = require(root + 'src/socket/server');
const jwt = require(root + 'node_modules/jsonwebtoken');
// the browser client library ships with the frontend
const { io: connect } = require(root + '../frontend/node_modules/socket.io-client');

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    const server = http.createServer();
    initSocketServer(server);
    await new Promise((r) => server.listen(0, r));
    const url = `http://127.0.0.1:${server.address().port}`;
    const got = {};
    const clients = Object.keys(people).map((id) => {
        got[id] = [];
        const token = jwt.sign({ userId: 'u' + id, employeeId: id, role: people[id], organizationId: orgOf(id) }, process.env.JWT_SECRET);
        const socket = connect(url, { auth: { token }, transports: ['websocket'] });
        socket.onAny((event, data) => got[id].push({ event, data }));
        return socket;
    });
    await Promise.all(clients.map((c) => new Promise((r) => c.on('connect', r))));
    await wait(300);

    const who = async (send) => {
        Object.values(got).forEach((list) => list.splice(0));
        send();
        await wait(200);
        return Object.entries(got).filter(([, list]) => list.length).map(([id]) => id).sort().join(',');
    };
    const io = getIO();
    const org = () => io.to('org_org1');
    let r;
    r = await who(() => org().emit('activity:update', { employeeId: 'e1' }));
    check('activity of E1 reaches admin, manager, E1 only', r === 'a,e1,m', r);
    r = await who(() => org().emit('screenshot:new', { employeeId: 'e2', imageUrl: 'x' }));
    check('screenshot of E2 is not sent to E1', r === 'a,e2,m', r);
    r = await who(() => org().emit('task:timer:started', { employeeId: 'e1', taskName: 'T' }));
    check('timer of E1 is not sent to E2', r === 'a,e1,m', r);
    r = await who(() => org().emit('task:update', { taskId: 't' }));
    check('task reload reaches everyone in the company', r === 'a,e1,e2,m', r);
    r = await who(() => org().emit('project:update', { projectId: 'p' }));
    check('project reload reaches everyone in the company', r === 'a,e1,e2,m', r);
    r = await who(() => org().emit('goal:update', { id: 'g', stakeholders: [{ employeeId: 'e2' }] }));
    check('goal goes to its stakeholder, not others', r === 'a,e2,m', r);
    r = await who(() => org().emit('video:deleted', { id: 'v' }));
    check('other updates stay with admin and manager', r === 'a,m', r);
    r = await who(() => org().emit('employee:status', { employeeId: 'm' }));
    check('manager receives their own update once', r === 'a,m' && got.m.length === 1, got.m);
    r = await who(() => emitToManagers('org1', 'alert:new', { employeeId: 'e1' }));
    check('manager-only alerts are unchanged', r === 'a,m', r);
    r = await who(() => io.to('employee_e1').emit('employee:notification', { title: 'hi' }));
    check('direct notification still reaches the employee', r === 'e1', r);
    r = await who(() => io.to('org_org2').emit('task:update', { taskId: 't' }));
    check('other company gets nothing from org1 and vice versa', r === 'x', r);

    console.log(`${pass} passed, ${fail} failed`);
    clients.forEach((c) => c.close());
    server.close();
    process.exit(fail ? 1 : 0);
})();
