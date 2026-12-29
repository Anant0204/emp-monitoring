// Taking login tokens back: a logout stops one device, a password change stops every older token (in-memory DB).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'token-revoke-test';
const path = require('path');
const http = require('http');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
console.warn = () => {}; console.error = () => {};

const bcrypt = require('bcrypt');
const state = { users: [], employees: [], revoked: [], failRevoked: false, failEmployee: false, userCalls: 0 };
const schemaError = Object.assign(new Error('The column `tokensValidAfter` does not exist'), { code: 'P2022' });
const db = {
    user: {
        findUnique: async ({ where, select, include }) => {
            if (select && select.tokensValidAfter && state.noColumn) throw schemaError;
            state.userCalls += 1;
            const u = state.users.find((x) => x.id === where.id);
            if (!u) return null;
            return include && include.employee ? { ...u, employee: state.employees.find((e) => e.id === u.employeeId) } : { ...u };
        },
        update: async ({ where, data }) => {
            if (data.tokensValidAfter && state.noColumn) throw schemaError;
            Object.assign(state.users.find((x) => x.id === where.id), data); return {};
        },
    },
    employee: {
        findUnique: async ({ where }) => { if (state.failEmployee) throw new Error('database is down'); return state.employees.find((e) => e.id === where.id) || null; },
        findFirst: async ({ where }) => state.employees.find((e) => (where.OR || []).some((c) => c.id === e.id)) || null,
        update: async ({ where, data }) => { const e = state.employees.find((x) => x.id === where.id); Object.assign(e, data); return { id: e.id, organizationId: e.organizationId }; },
    },
    revokedToken: {
        findUnique: async ({ where }) => { if (state.failRevoked) throw new Error('database is down'); return state.revoked.find((r) => r.jti === where.jti) || null; },
        upsert: async ({ where, create }) => { if (!state.revoked.some((r) => r.jti === where.jti)) state.revoked.push(create); return {}; },
        deleteMany: async ({ where }) => { const before = state.revoked.length; state.revoked = state.revoked.filter((r) => !(r.expiresAt < where.expiresAt.lt)); return { count: before - state.revoked.length }; },
    },
};
stub('config/db.js', db);
stub('modules/activity/activity.service.js', {});
stub('modules/attendance/attendance.service.js', {});
stub('utils/resolveAppActivityForOrg.js', { resolveAppActivityForOrg: async () => ({}) });
stub('utils/upsertAppUsageLog.js', { upsertAppUsageLog: async () => {} });
stub('utils/agentToken.js', { resolveAgentToken: async () => null, signAgentToken: () => 'x' });

const jwt = require('jsonwebtoken');
const { generateToken, verifyToken } = require(root + 'utils/jwt');
const tokenRevocation = require(root + 'utils/tokenRevocation');
const authMiddleware = require(root + 'middlewares/auth.middleware');
const authService = require(root + 'modules/auth/auth.service');
const authController = require(root + 'modules/auth/auth.controller');
const { initSocketServer } = require(root + 'socket/server');

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };
const reset = () => {
    state.employees = [{ id: 'e1', organizationId: 'o1', role: 'EMPLOYEE', teamId: null, status: 'ACTIVE' }];
    state.users = [{ id: 'u1', employeeId: 'e1', email: 'a@test.local', role: 'EMPLOYEE', password: bcrypt.hashSync('old-pass-1', 4), tokensValidAfter: null }];
    state.revoked = []; state.failRevoked = false; state.failEmployee = false; state.noColumn = false;
    tokenRevocation.clearCache();
};
const tokenOf = () => generateToken({ userId: 'u1', role: 'EMPLOYEE', employeeId: 'e1', organizationId: 'o1' });
const through = async (token) => {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = { code: 200, body: null, status(c) { res.code = c; return res; }, json(b) { res.body = b; return res; } };
    let passedOn = false;
    await authMiddleware(req, res, () => { passedOn = true; });
    return { passedOn, res, req };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
    reset();
    const a = tokenOf(), b = tokenOf();
    check('every token has its own id (jti)', !!verifyToken(a).jti && verifyToken(a).jti !== verifyToken(b).jti);
    check('a fresh token is accepted', (await through(a)).passedOn === true);

    // ---- Logout: only this device ----
    const out = await through(a);
    await authController.logout(out.req, { status() { return this; }, json() { return this; } }, (e) => { throw e; });
    check('logout stops that token', (await through(a)).res.code === 401);
    check('logout does not stop the other device', (await through(b)).passedOn === true);
    check('the stopped token is stored with its end date', state.revoked.length === 1 && state.revoked[0].expiresAt > new Date());
    await tokenRevocation.revoke(verifyToken(a));
    check('logging out twice is harmless', state.revoked.length === 1);
    state.revoked.push({ jti: 'old', expiresAt: new Date(Date.now() - 1000) });
    await tokenRevocation.revoke(verifyToken(b));
    check('expired rows are cleaned', !state.revoked.some((r) => r.jti === 'old'));

    // ---- Password change: every older token ----
    reset();
    const phone = tokenOf(), laptop = tokenOf();
    await sleep(1100); // iat counts seconds
    const fresh = await authService.changePassword('u1', 'old-pass-1', 'new-pass-22');
    check('a new token comes back', typeof fresh === 'string' && verifyToken(fresh).userId === 'u1');
    check('the old token of the phone stops', (await through(phone)).res.code === 401);
    check('the old token of the laptop stops', (await through(laptop)).res.code === 401);
    check('the new token works at once', (await through(fresh)).passedOn === true);
    check('the new password is saved', bcrypt.compareSync('new-pass-22', state.users[0].password));
    let wrong = null;
    try { await authService.changePassword('u1', 'wrong', 'x'); } catch (e) { wrong = e; }
    check('a wrong current password changes nothing', !!wrong && state.users[0].tokensValidAfter !== null && bcrypt.compareSync('new-pass-22', state.users[0].password));

    // ---- A token without jti, from before this feature ----
    reset();
    const legacy = jwt.sign({ userId: 'u1', role: 'EMPLOYEE', employeeId: 'e1', organizationId: 'o1' }, process.env.JWT_SECRET, { expiresIn: '7d' });
    check('an older token without jti still works', (await through(legacy)).passedOn === true);
    await sleep(1100);
    await tokenRevocation.revokeAllBefore('u1');
    check('a password change stops it too', (await through(legacy)).res.code === 401);

    // ---- The SQL is not run yet ----
    reset();
    const revokedTable = db.revokedToken;
    state.noColumn = true; delete db.revokedToken;
    const old = tokenOf();
    check('without the SQL the app works as before', (await through(old)).passedOn === true);
    check('without the SQL a password change still works', typeof (await authService.changePassword('u1', 'old-pass-1', 'new-pass-22')) === 'string');
    db.revokedToken = revokedTable;

    // ---- A database error is not "valid" ----
    reset();
    state.failRevoked = true;
    const dbDown = await through(tokenOf());
    check('a database error while checking does not let the request in', dbDown.passedOn === false && dbDown.res.code === 500, dbDown.res.code);
    state.failRevoked = false;

    // ---- Socket ----
    const io = initSocketServer(http.createServer());
    const authFn = io.of('/')._fns.find((fn) => String(fn).includes('Authentication required'));
    const connect = (token) => new Promise((resolve) => {
        const socket = { handshake: { auth: { token }, query: {} } };
        authFn(socket, (err) => resolve({ err: err && err.message, user: socket.user }));
    });
    reset();
    const live = await connect(tokenOf());
    check('socket: a good token connects', !live.err && live.user.employeeId === 'e1', live);
    check('socket: no token is refused', (await connect('')).err === 'Authentication required');
    const gone = tokenOf();
    await tokenRevocation.revoke(verifyToken(gone));
    check('socket: a logged out token is refused', (await connect(gone)).err === 'Session ended');
    state.failEmployee = true;
    const broken = await connect(tokenOf());
    check('socket: a database error refuses the connection', broken.err === 'Authentication failed' && !broken.user, broken);
    state.failEmployee = false;
    check('socket: a wrong token is refused', (await connect('not-a-token')).err === 'Invalid token');

    console.log(`${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
