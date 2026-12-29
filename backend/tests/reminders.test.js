// Deadline reminders: who gets what, no duplicates, time zone, skipped cases, one organization failing.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : (fail++, console.log('FAIL', name, info)); };

const D = (s) => new Date(`${s}T00:00:00Z`);
const NOW = new Date('2026-03-10T10:00:00Z');
const db = {
    organization: [{ id: 'o1', timeZone: 'UTC' }, { id: 'o2', timeZone: 'UTC' }, { id: 'bad', timeZone: 'UTC' }],
    employee: [
        { id: 'a1', organizationId: 'o1', fullName: 'Admin', role: 'ADMIN', status: 'ACTIVE', teamId: null },
        { id: 'm1', organizationId: 'o1', fullName: 'Mgr One', role: 'MANAGER', status: 'ACTIVE', teamId: 't1' },
        { id: 'm2', organizationId: 'o1', fullName: 'Mgr Two', role: 'MANAGER', status: 'ACTIVE', teamId: 't2' },
        { id: 'e1', organizationId: 'o1', fullName: 'Asha', role: 'EMPLOYEE', status: 'ACTIVE', teamId: 't1' },
        { id: 'e2', organizationId: 'o1', fullName: 'Ravi', role: 'EMPLOYEE', status: 'ACTIVE', teamId: 't1' },
        { id: 'gone', organizationId: 'o1', fullName: 'Left', role: 'EMPLOYEE', status: 'DEACTIVATED', teamId: 't1' },
        { id: 'x1', organizationId: 'o2', fullName: 'Other', role: 'EMPLOYEE', status: 'ACTIVE', teamId: 't9' }
    ],
    task: [
        { id: 'tA', organizationId: 'o1', name: 'Plan A', status: 'BACKLOG', dueDate: D('2026-03-11'), employeeId: 'e1' },
        { id: 'tB', organizationId: 'o1', name: 'Plan B', status: 'IN_OPERATIONS', dueDate: D('2026-03-10'), employeeId: 'e1' },
        { id: 'tC', organizationId: 'o1', name: 'Plan C', status: 'BACKLOG', dueDate: D('2026-03-08'), employeeId: 'e2' },
        { id: 'tD', organizationId: 'o1', name: 'Done', status: 'FINALIZED', dueDate: D('2026-03-01'), employeeId: 'e1' },
        { id: 'tE', organizationId: 'o1', name: 'Far', status: 'BACKLOG', dueDate: D('2026-03-30'), employeeId: 'e1' },
        { id: 'tF', organizationId: 'o1', name: 'Left person', status: 'BACKLOG', dueDate: D('2026-03-09'), employeeId: 'gone' },
        { id: 'tG', organizationId: 'o1', name: 'No owner', status: 'BACKLOG', dueDate: D('2026-03-09'), employeeId: null },
        { id: 'tH', organizationId: 'o2', name: 'Other org', status: 'BACKLOG', dueDate: D('2026-03-10'), employeeId: 'x1' }
    ],
    project: [
        { id: 'p1', organizationId: 'o1', name: 'Tower', status: 'ACTIVE', dueDate: D('2026-03-11'), managerId: 'm1' },
        { id: 'p2', organizationId: 'o1', name: 'Villa', status: 'ACTIVE', dueDate: D('2026-03-10'), managerId: null },
        { id: 'p3', organizationId: 'o1', name: 'Closed', status: 'COMPLETED', dueDate: D('2026-03-01'), managerId: 'm1' }
    ],
    phase: [
        { id: 'f1', organizationId: 'o1', name: 'Design', status: 'IN_PROGRESS', dueDate: D('2026-03-07'), project: { name: 'Tower', managerId: 'm1', status: 'ACTIVE' } },
        { id: 'f2', organizationId: 'o1', name: 'Survey', status: 'COMPLETED', dueDate: D('2026-03-01'), project: { name: 'Tower', managerId: 'm1', status: 'ACTIVE' } },
        { id: 'f3', organizationId: 'o1', name: 'Old', status: 'IN_PROGRESS', dueDate: D('2026-03-01'), project: { name: 'Closed', managerId: 'm1', status: 'COMPLETED' } }
    ],
    notification: []
};
const ok = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('not' in v && v.not === null && row[k] == null) return false;
        if ('not' in v && v.not !== null && row[k] === v.not) return false;
        if ('lte' in v && !(new Date(row[k]) <= v.lte)) return false;
        if ('gte' in v && !(new Date(row[k]) >= v.gte)) return false;
        return true;
    }
    return row[k] === v;
});
const table = (name) => ({
    findMany: async ({ where } = {}) => {
        if (where && where.organizationId === 'bad' && name === 'employee') throw new Error('database down');
        return db[name].filter(r => ok(r, where)).map(r => ({ ...r }));
    },
    create: async ({ data }) => { const row = { id: 'n' + (db.notification.length + 1), createdAt: new Date(), ...data }; db.notification.push(row); return row; }
});
stub('config/db', { organization: table('organization'), employee: table('employee'), task: table('task'), project: table('project'), phase: table('phase'), notification: table('notification') });

const { runSweep, dueKeyOf, daysLeft, todayKeyFor } = require(root + 'modules/reminders/reminders.service');
const keys = () => db.notification.map(n => JSON.parse(n.metadata).reminderKey);
const forTarget = (t) => db.notification.filter(n => n.targetUserId === t);

(async () => {
    console.error = () => {}; // the failing organization logs its error on purpose
    const created = await runSweep(NOW);

    check('tasks: due tomorrow, due today and overdue each get a reminder', ['task:tA:tomorrow:2026-03-10', 'task:tB:today:2026-03-10', 'task:tC:overdue:2026-03-10'].every(k => keys().includes(k)), keys().join());
    check('tasks: the assignee gets it', forTarget('e1').length === 2 && forTarget('e2').some(n => /Plan C.*overdue by 2 days/.test(n.description)));
    check('tasks: finalized, far away, no owner and left-the-company are skipped', !keys().some(k => /task:(tD|tE|tF|tG)/.test(k)));
    check('tasks: another organization is not mixed in', db.notification.filter(n => n.organizationId === 'o2').length === 1 && forTarget('x1').length === 1);
    check('reminders are type reminder with a link', db.notification.every(n => n.type === 'reminder' && n.link));

    check('project due tomorrow goes to its manager', db.notification.some(n => n.targetUserId === 'm1' && /Tower.*due tomorrow/.test(n.description)));
    check('project without a manager is for the admin (no target)', db.notification.some(n => n.targetUserId === null && /Villa.*due today/.test(n.description)));
    check('completed project is skipped', !keys().some(k => k.startsWith('project:p3')));
    check('phase overdue goes to the project manager', db.notification.some(n => n.targetUserId === 'm1' && /Design.*Tower.*overdue by 3 days/.test(n.description)));
    check('completed phase and phase of a completed project are skipped', !keys().some(k => /phase:(f2|f3)/.test(k)));

    const adminSummary = db.notification.filter(n => n.targetUserId === null && /overdue in the company/.test(n.description));
    check('admin gets one company summary', adminSummary.length === 1 && /1 task is overdue/.test(adminSummary[0].description));
    const mgr = forTarget('m1').filter(n => /in your team/.test(n.description));
    check('manager of the team gets a team summary of 1 overdue task', mgr.length === 1 && /1 task is overdue/.test(mgr[0].description));
    check('manager of another team gets no summary', forTarget('m2').length === 0);
    check('summaries carry no person ids in the metadata', db.notification.filter(n => n.targetUserId === null).every(n => !/e1|e2|m1/.test(n.metadata)));

    const again = await runSweep(NOW);
    check('a second sweep creates nothing', again === 0 && created === db.notification.length, `${again} ${created}/${db.notification.length}`);

    const before = db.notification.length;
    const tomorrow = await runSweep(new Date(NOW.getTime() + 86400000));
    check('next day: new reminders, overdue count grows', tomorrow > 0 && db.notification.length === before + tomorrow && db.notification.some(n => /Plan C.*overdue by 3 days/.test(n.description)));

    // the one-organization failure
    check('one organization failing did not stop the others', created > 0);

    // days and time zone
    check('plain-date deadline is that calendar day', dueKeyOf(D('2026-03-11'), -480) === '2026-03-11' && dueKeyOf(D('2026-03-11'), 330) === '2026-03-11');
    check('deadline with a time is read in the organization zone', dueKeyOf(new Date('2026-03-10T20:00:00Z'), 330) === '2026-03-11');
    check('today follows the organization zone', todayKeyFor('UTC+5:30 (IST)', new Date('2026-03-10T20:00:00Z')) === '2026-03-11' && todayKeyFor('UTC', new Date('2026-03-10T20:00:00Z')) === '2026-03-10');
    check('days left', daysLeft('2026-03-11', '2026-03-10') === 1 && daysLeft('2026-03-10', '2026-03-10') === 0 && daysLeft('2026-03-08', '2026-03-10') === -2);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
