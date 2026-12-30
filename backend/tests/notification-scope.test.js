// Who sees which notification: idle notices only the idle employee; staff notices only admin/manager.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

// Tiny evaluator for the subset of Prisma "where" used by the scope
const matches = (row, w) => {
    if (!w) return true;
    return Object.entries(w).every(([k, v]) => {
        if (k === 'AND') return v.every(x => matches(row, x));
        if (k === 'OR') return v.some(x => matches(row, x));
        if (k === 'NOT') return !matches(row, v);
        if (v && typeof v === 'object' && 'in' in v) return v.in.includes(row[k]);
        if (v && typeof v === 'object' && 'contains' in v) return row[k] != null && String(row[k]).includes(v.contains);
        return (row[k] ?? null) === v;
    });
};
const rows = [
    { id: 'idle', organizationId: 'o', targetUserId: 'e1', metadata: JSON.stringify({ event: 'idle', employeeId: 'e1' }) },
    { id: 'clock', organizationId: 'o', targetUserId: 'e1', metadata: JSON.stringify({ event: 'clock-in', employeeId: 'e1' }) },
    { id: 'qa', organizationId: 'o', targetUserId: null, metadata: JSON.stringify({ event: 'task-qa', audience: 'staff', employeeId: 'e1' }) },
    { id: 'nometa', organizationId: 'o', targetUserId: 'e1', metadata: null },
    { id: 'other-idle', organizationId: 'o', targetUserId: 'e2', metadata: JSON.stringify({ event: 'idle', employeeId: 'e2' }) }
];
stub('config/db', {
    notification: { findMany: async ({ where }) => rows.filter(r => matches(r, where)), count: async ({ where }) => rows.filter(r => matches(r, where)).length },
    employee: { findFirst: async () => ({ id: 'm1', teamId: 't1' }), findMany: async () => [{ id: 'e1' }] },
    user: { findMany: async () => [] }
});
const svc = require(root + 'modules/notifications/notifications.service');
const idsFor = async (ctx) => (await svc.getNotifications('o', ctx)).notifications.map(n => n.id);

(async () => {
    const admin = await idsFor({ role: 'ADMIN' });
    check('admin does not get idle notices', !admin.includes('idle') && !admin.includes('other-idle'));
    check('admin still gets staff notice, clock-in and rows without metadata', admin.includes('qa') && admin.includes('clock') && admin.includes('nometa'));

    const mgr = await idsFor({ role: 'MANAGER', employeeId: 'm1', userId: 'mu', teamId: 't1' });
    check('manager does not get idle notices', !mgr.includes('idle'));
    check('manager gets the team staff notice', mgr.includes('qa'));

    const emp = await idsFor({ role: 'EMPLOYEE', employeeId: 'e1', userId: 'u1' });
    check('idle employee gets own idle notice', emp.includes('idle'));
    check('employee does not get staff notice about themselves', !emp.includes('qa'));
    check('employee still gets own clock-in', emp.includes('clock') && emp.includes('nometa'));
    check("employee does not get another employee's idle notice", !emp.includes('other-idle'));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
