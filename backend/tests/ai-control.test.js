// AI control: ADMIN only, organization scoped, on/off and daily limit.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const express = require('express');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const db = { settings: {}, logs: [], audit: [], missingTable: false };
const guard = () => { if (db.missingTable) throw Object.assign(new Error('no table'), { code: 'P2021' }); };
const mine = (where) => db.logs.filter(l => l.organizationId === where.organizationId && (!where.createdAt || l.createdAt >= where.createdAt.gte));
stub('config/db', {
    aiSetting: {
        findUnique: async ({ where }) => { guard(); return db.settings[where.organizationId] || null; },
        upsert: async ({ where, update, create }) => {
            guard();
            const id = where.organizationId;
            db.settings[id] = db.settings[id] ? { ...db.settings[id], ...update } : create;
            return db.settings[id];
        }
    },
    aiUsageLog: {
        count: async ({ where }) => mine(where).length,
        findMany: async ({ where }) => mine(where)
    },
    auditLog: { create: async ({ data }) => db.audit.push(data) }
});
stub('middlewares/auth.middleware', (req, res, next) => {
    const role = req.headers['x-role'];
    if (!role) return res.status(401).json({});
    req.user = { role, organizationId: req.headers['x-org'] || 'o1', employeeId: 'admin1' };
    next();
});

const service = require(path.join(root, 'modules/ai/ai.service'));
const app = express();
app.use(express.json());
app.use('/ai', require(path.join(root, 'modules/ai/ai.routes')));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const failure = async (p) => { try { await p; return null; } catch (e) { return e; } };

const server = app.listen(0, async () => {
    const call = async (method, url, { role = 'ADMIN', org, body } = {}) => {
        const res = await fetch(`http://127.0.0.1:${server.address().port}/ai${url}`, {
            method,
            headers: { 'content-type': 'application/json', ...(role && { 'x-role': role }), ...(org && { 'x-org': org }) },
            body: body && JSON.stringify(body)
        });
        return { status: res.status, ...(await res.json()) };
    };

    for (const role of ['MANAGER', 'EMPLOYEE', 'AGENT']) {
        const results = [await call('GET', '/settings', { role }), await call('PUT', '/settings', { role, body: { enabled: true } }), await call('GET', '/usage', { role })];
        check(`${role} is blocked`, results.every(r => r.status === 403));
    }
    check('login is required', (await call('GET', '/settings', { role: null })).status === 401);
    check('blocked calls changed nothing', !db.settings.o1);

    delete process.env.OPENAI_API_KEY;
    let r = await call('GET', '/settings');
    check('AI is off by default', r.data.enabled === false && r.data.dailyQuestionLimit === 50);
    check('sensitive data is off by default', r.data.allowPayroll === false && r.data.allowLocation === false);
    check('off means no questions', (await failure(service.assertCanAsk('o1')))?.statusCode === 403);

    r = await call('PUT', '/settings', { body: { enabled: true, dailyQuestionLimit: 2 } });
    check('admin can turn AI on', r.status === 200 && r.data.enabled === true);
    check('change is audited', db.audit.length === 1 && db.audit[0].organizationId === 'o1');
    check('other organization is unaffected', (await call('GET', '/settings', { org: 'o2' })).data.enabled === false);
    check('cannot set another organization', (await call('PUT', '/settings', { body: { organizationId: 'o2', enabled: true } })).status === 400 && !db.settings.o2);
    check('bad limit rejected', (await call('PUT', '/settings', { body: { dailyQuestionLimit: 0 } })).status === 400);

    process.env.OPENAI_API_KEY = 'test-secret-value';
    r = await call('GET', '/settings');
    check('API key is never returned', r.data.apiKeyConfigured === true && !JSON.stringify(r).includes('test-secret-value'));

    check('questions allowed under limit', (await failure(service.assertCanAsk('o1'))) === null);
    db.logs.push({ organizationId: 'o1', createdAt: new Date() }, { organizationId: 'o1', createdAt: new Date() }, { organizationId: 'o2', createdAt: new Date() });
    check('daily limit is enforced', (await failure(service.assertCanAsk('o1')))?.statusCode === 429);
    r = await call('GET', '/usage');
    check('usage is for own organization', r.data.usedToday === 2 && r.data.recent.length === 2);

    db.missingTable = true;
    r = await call('GET', '/settings');
    check('missing tables give a clear message', r.status === 503 && /phase3_ai_control/.test(r.message));

    console.log(`${pass} passed, ${fail} failed`);
    server.close();
    process.exit(fail ? 1 : 0);
});
