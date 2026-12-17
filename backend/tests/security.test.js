process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
// Security rules over real HTTP with an in-memory database
const root = require('path').join(__dirname, '..') + '/';
process.env.JWT_SECRET = 'sec-test-secret';
process.env.BREVO_API_KEY = '';
delete process.env.ADMIN_REGISTRATION_KEY;
const stub = (name, exports) => { const p = require.resolve(root + name); require.cache[p] = { id: p, filename: p, loaded: true, exports }; };
stub('node_modules/dotenv', { config: () => ({}) });

const reports = [{ id: 'r1', organizationId: 'org1', title: 'Mine' }, { id: 'r2', organizationId: 'org2', title: 'Other' }];
let companies = 0;
const match = (r, w) => Object.entries(w).every(([k, v]) => v === undefined || r[k] === v);
const emailReport = {
    findFirst: async ({ where }) => reports.find((r) => match(r, where)) || null,
    findMany: async ({ where }) => reports.filter((r) => match(r, where)),
    create: async ({ data }) => ({ id: 'n', ...data }),
    update: async ({ where, data }) => Object.assign(reports.find((r) => r.id === where.id), JSON.parse(JSON.stringify(data))),
    delete: async ({ where }) => reports.splice(reports.findIndex((r) => r.id === where.id), 1)[0]
};
const users = { a: 'ADMIN', m: 'MANAGER', e: 'EMPLOYEE' };
const prisma = {
    emailReport,
    employee: {
        findUnique: async ({ where }) => ({ status: 'ACTIVE', role: users[where.id], organizationId: 'org1' }),
        findFirst: async ({ where }) => { const id = where.OR[0].id; return { id, organizationId: 'org1', role: users[id], teamId: null }; },
        create: async ({ data }) => ({ id: 'newEmp', ...data })
    },
    user: { findUnique: async () => null, create: async ({ data }) => ({ id: 'newUser', ...data }) },
    organization: { create: async ({ data }) => { companies += 1; return { id: 'newOrg', ...data }; } },
    $transaction: async (fn) => fn(prisma)
};
stub('src/config/db', prisma);
stub('node_modules/@prisma/client', { PrismaClient: function () { return prisma; }, Prisma: {} });

const jwt = require(root + 'node_modules/jsonwebtoken');
const token = (id) => jwt.sign({ userId: 'u' + id, employeeId: id, role: users[id], organizationId: 'org1' }, process.env.JWT_SECRET);
const app = require(root + 'src/app');
let base, pass = 0, fail = 0;
const call = async (method, url, { who, body, key } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (who) headers.Authorization = `Bearer ${token(who)}`;
    if (key !== undefined) headers['x-admin-registration-key'] = key;
    const res = await fetch(base + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    return res.status;
};
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const signup = { companyName: 'New Co', name: 'Owner', email: 'owner@new.com', password: 'secret123' };

(async () => {
    const server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
    check('register-admin closed when no key is configured', await call('POST', '/auth/register-admin', { body: signup }) === 403);
    check('empty key does not open it', await call('POST', '/auth/register-admin', { body: signup, key: '' }) === 403 && companies === 0);
    process.env.ADMIN_REGISTRATION_KEY = 'right-key';
    check('wrong key refused', await call('POST', '/auth/register-admin', { body: signup, key: 'wrong' }) === 403 && companies === 0);
    check('right key registers', await call('POST', '/auth/register-admin', { body: signup, key: 'right-key' }) === 201 && companies === 1);
    check('admin reads own reports', await call('GET', '/email-reports', { who: 'a' }) === 200);
    check('manager blocked from reports', await call('GET', '/email-reports', { who: 'm' }) === 403);
    check('employee blocked from reports', await call('GET', '/email-reports', { who: 'e' }) === 403);
    check('cannot edit another company report', await call('PUT', '/email-reports/r2', { who: 'a', body: { title: 'x' } }) === 404 && reports.find((r) => r.id === 'r2').title === 'Other');
    check('cannot delete another company report', await call('DELETE', '/email-reports/r2', { who: 'a' }) === 404 && reports.length === 2);
    check('admin edits own report', await call('PUT', '/email-reports/r1', { who: 'a', body: { title: 'New' } }) === 200 && reports[0].title === 'New');
    check('admin deletes own report', await call('DELETE', '/email-reports/r1', { who: 'a' }) === 200 && reports.length === 1);
    check('invitations/send route is gone', await call('POST', '/auth/invitations/send', { who: 'a', body: { email: 'x@y.com', role: 'ADMIN', organizationId: 'org2' } }) === 404);
    check('invitation completion route still exists', await call('POST', '/auth/invitations/complete', { body: {} }) !== 404);
    console.log(`${pass} passed, ${fail} failed`);
    server.close();
    process.exit(fail ? 1 : 0);
})();
