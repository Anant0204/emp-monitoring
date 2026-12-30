// Notifications for task assign, timesheet, payroll/salary and invoices use one safe helper.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

let rows = [], failCreate = false;
stub('config/db', { notification: { create: async ({ data }) => { if (failCreate) throw new Error('db down'); const r = { id: 'n' + (rows.length + 1), unread: true, ...data }; rows.push(r); return r; } } });
const managers = [], rooms = [];
stub('socket/server', {
    emitToManagers: (org, ev, d) => managers.push({ org, ev, d }),
    getIO: () => ({ to: (room) => ({ emit: (ev, d) => rooms.push({ room, ev, d }) }) })
});
const { notify } = require(root + 'utils/notify');

(async () => {
    const a = await notify('o1', { title: 'New task assigned', description: 'Fix login (Web)', type: 'info', link: '/tasks', targetUserId: 'e1', metadata: { event: 'task-assigned', taskId: 't1' } });
    check('employee-targeted row saved', a.targetUserId === 'e1' && a.title === 'New task assigned' && a.link === '/tasks');
    check('employee-targeted pushed only to that employee', rooms.length === 1 && rooms[0].room === 'employee_e1' && managers.length === 0);
    check('metadata saved as JSON', JSON.parse(a.metadata).taskId === 't1');

    const b = await notify('o1', { title: 'Timesheet submitted', metadata: { employeeId: 'e1' } });
    check('org-level row has no target', b.targetUserId === null);
    check('org-level pushed to managers only', managers.length === 1 && managers[0].org === 'o1' && rooms.length === 1);

    check('missing title is ignored', (await notify('o1', {})) === null && rows.length === 2);
    check('missing org is ignored', (await notify(null, { title: 'x' })) === null);

    failCreate = true;
    check('db failure never throws', (await notify('o1', { title: 'x' })) === null);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
