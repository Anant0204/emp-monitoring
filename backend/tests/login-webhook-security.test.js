// Public routes: sign-in limits and exact emails, security headers, and webhooks that need a secret (in-memory DB, no network).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'login-webhook-test';
process.env.NODE_ENV = 'test';
const path = require('path');
const crypto = require('crypto');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
const bcrypt = require('bcrypt');

const warnings = [];
console.warn = (...args) => warnings.push(args.join(' '));
console.error = process.env.SHOW_ERRORS ? console.error : () => {};
console.log = () => {};

const state = { integrations: [] };
const admin = { id: 'adm', organizationId: 'o1', role: 'ADMIN', status: 'ACTIVE', teamId: null, fullName: 'Admin' };
const users = [{ id: 'u1', email: 'admin@test.local', role: 'ADMIN', employeeId: 'adm', password: bcrypt.hashSync('right-pass', 4), employee: admin }];
const overrides = {
    user: { findFirst: async ({ where }) => users.find((u) => u.email === where.email) || null, findUnique: async () => null },
    employee: {
        findUnique: async ({ where }) => (where.id === 'adm' ? admin : null),
        findFirst: async () => admin,
        update: async () => ({ id: 'adm', organizationId: 'o1' }),
    },
    integration: {
        findMany: async ({ where }) => state.integrations.filter((i) => i.organizationId === where.organizationId && where.integrationId.in.includes(i.integrationId)),
        findFirst: async ({ where }) => state.integrations.find((i) => i.organizationId === where.organizationId && i.integrationId === where.integrationId) || null,
        upsert: async ({ where, create }) => {
            const key = where.organizationId_integrationId;
            state.integrations = state.integrations.filter((i) => !(i.organizationId === key.organizationId && i.integrationId === key.integrationId));
            state.integrations.push(create);
            return create;
        },
    },
};
// Any other table answers "nothing found"
const db = new Proxy({}, {
    get: (target, model) => overrides[model] || new Proxy({}, {
        get: (t, method) => async () => (/^findMany|^groupBy/.test(String(method)) ? [] : (method === 'count' ? 0 : null)),
    }),
});
stub('config/db.js', db);
stub('socket/server.js', { getIO: () => null, updateSessionStatus: () => {}, emitToManagers: () => {} });

const { generateToken } = require(root + 'utils/jwt');
const app = require(root + 'app');

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}\n`); };

(async () => {
    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = async (method, url, { headers = {}, body, raw } = {}) => {
        const res = await fetch(base + url, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: raw !== undefined ? raw : (body !== undefined ? JSON.stringify(body) : undefined) });
        let json = null; try { json = await res.json(); } catch { /* no body */ }
        return { status: res.status, headers: res.headers, json };
    };
    const login = (email, password) => send('POST', '/api/auth/login', { body: { email, password } });

    // ---- Headers ----
    let r = await send('GET', '/api/health');
    check('security headers are set', r.headers.get('x-content-type-options') === 'nosniff' && !r.headers.get('x-powered-by'));
    check('pictures may be shown on another address', r.headers.get('cross-origin-resource-policy') === 'cross-origin', r.headers.get('cross-origin-resource-policy'));

    // ---- Sign in ----
    r = await login('admin@test.local', 'right-pass');
    check('the exact email signs in', r.status === 200 && !!r.json.data.token, r.status);
    for (const alias of ['demo@gmail.com', 'demo1@gmail.com', 'employee@example.com', 'employee@gmail.com', 'manager@gmail.com']) {
        const res = await login(alias, 'right-pass');
        check(`no demo alias: ${alias}`, res.status === 401, res.status);
    }
    check('the log does not show the email', warnings.length > 0 && !warnings.some((w) => /@/.test(w)), warnings);
    let okCount = 0;
    for (let i = 0; i < 12; i += 1) { if ((await login('admin@test.local', 'right-pass')).status === 200) okCount += 1; }
    check('good sign-ins are not counted (12 in a row)', okCount === 12, okCount);
    // 5 wrong attempts happened above (aliases); 5 more fill the limit of 10
    for (let i = 0; i < 5; i += 1) await login('admin@test.local', 'wrong');
    r = await login('admin@test.local', 'wrong');
    check('the 11th failed attempt is stopped', r.status === 429 && /Too many/.test(r.json.message), r.status);
    check('a Retry-After hint is sent', !!(r.headers.get('retry-after') || r.headers.get('ratelimit')));
    check('while blocked even the right password waits', (await login('admin@test.local', 'right-pass')).status === 429);

    // ---- Webhook secret ----
    const adminAuth = { Authorization: `Bearer ${generateToken({ userId: 'u1', role: 'ADMIN', employeeId: 'adm', organizationId: 'o1' })}` };
    const event = '{"ref":  "refs/heads/main",\n  "commits": []}'; // spacing on purpose: the signature is over these exact bytes
    r = await send('POST', '/api/webhooks/ingress/generic?orgId=o1', { raw: event, headers: { 'Content-Type': 'application/json' } });
    check('webhook without any secret set is refused', r.status === 401, r.status);
    r = await send('POST', '/api/webhooks/ingress/generic', { raw: event, headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': 'anything' } });
    check('webhook without orgId is a 400', r.status === 400 && /orgId/.test(r.json.message), r);
    check('only an admin may make a secret', (await send('POST', '/api/webhooks/secret')).status === 401);
    r = await send('POST', '/api/webhooks/secret', { headers: adminAuth });
    const secret = r.json && r.json.data && r.json.data.secret;
    check('an admin gets a new secret', r.status === 201 && /^[0-9a-f]{64}$/.test(secret), r.status);
    r = await send('GET', '/api/webhooks/config', { headers: adminAuth });
    check('the config says a secret is set, and shows no default org', r.json.data.secretSet === true && !JSON.stringify(r.json).includes('default-org-id') && !JSON.stringify(r.json).includes(secret));

    const post = (provider, headers, orgId = 'o1', query = '') => send('POST', `/api/webhooks/ingress/${provider}?orgId=${orgId}${query}`, { raw: event, headers: { 'Content-Type': 'application/json', ...headers } });
    check('generic: the secret in X-Webhook-Secret works', (await post('generic', { 'X-Webhook-Secret': secret })).status === 200);
    check('generic: Bearer works', (await post('generic', { Authorization: `Bearer ${secret}` })).status === 200);
    check('generic: a wrong secret is refused', (await post('generic', { 'X-Webhook-Secret': 'nope' })).status === 401);
    check('generic: a secret in the URL is not accepted', (await post('generic', {}, 'o1', `&secret=${secret}`)).status === 401);
    check('another organization cannot use this secret', (await post('generic', { 'X-Webhook-Secret': secret }, 'o2')).status === 401);
    check('gitlab: the token header works', (await post('gitlab', { 'X-Gitlab-Token': secret })).status === 200);
    check('gitlab: a wrong token is refused', (await post('gitlab', { 'X-Gitlab-Token': secret + 'x' })).status === 401);
    const sign = (key, body) => 'sha256=' + crypto.createHmac('sha256', key).update(body).digest('hex');
    check('github: a signature over the exact bytes works', (await post('github', { 'X-Hub-Signature-256': sign(secret, event) })).status === 200);
    check('github: a wrong signature is refused', (await post('github', { 'X-Hub-Signature-256': sign('other', event) })).status === 401);
    check('github: a signature of another length is a clean 401, not an error', (await post('github', { 'X-Hub-Signature-256': 'sha256=abc' })).status === 401);
    check('github: no signature is refused', (await post('github', {})).status === 401);

    // ---- The other public webhook (connectors) ----
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const connector = (headers) => send('POST', '/api/integrations/webhooks/github', { raw: event, headers: { 'Content-Type': 'application/json', ...headers } });
    check('connector webhook without a server secret is refused', (await connector({ 'X-Hub-Signature-256': sign('', event) })).status === 401);
    process.env.GITHUB_WEBHOOK_SECRET = 'server-secret';
    check('connector webhook with a good signature works', (await connector({ 'X-Hub-Signature-256': sign('server-secret', event) })).status === 200);
    check('connector webhook with a wrong signature is refused', (await connector({ 'X-Hub-Signature-256': sign('x', event) })).status === 401);
    process.env.GITLAB_WEBHOOK_SECRET = 'gl-secret';
    const gl = (token) => send('POST', '/api/integrations/webhooks/gitlab', { raw: '{"object_kind":"ping"}', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Gitlab-Token': token } : {}) } });
    check('connector gitlab: no token is refused', (await gl()).status === 401);
    check('connector gitlab: a wrong token is refused', (await gl('bad')).status === 401);

    // ---- Forgot password limit (the same limit also covers invitations and creating a company) ----
    let last = null;
    for (let i = 0; i < 11; i += 1) last = await send('POST', '/api/auth/forgot-password', { body: { email: `x${i}@test.local` } });
    check('forgot-password is limited per address', last.status === 429, last.status);

    server.close();
    process.stdout.write(`${passed} passed, ${failed} failed\n`);
    process.exit(failed ? 1 : 0);
})();
