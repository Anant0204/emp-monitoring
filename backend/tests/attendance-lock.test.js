// Attendance month lock: lock a finished month, freeze its numbers, block edits, unlock by admin only with a reason.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const audits = [];
stub('utils/audit.util', { createAuditLog: async (a) => { audits.push(a); } });
stub('socket/server', { getIO: () => null, updateSessionStatus: () => {} });

const emp = (id, name, role = 'EMPLOYEE', teamId = 't1') => ({ id, fullName: name, role, teamId, speciality: null, createdAt: new Date('2025-01-01'), team: { name: teamId }, organizationId: 'o1', status: 'ACTIVE' });
const live = { present: 20 };     // what the live calculation says (changes during the test)
const day = (date, status) => ({ date, status, minutes: status === 'FULL' ? 480 : 0, hours: status === 'FULL' ? 8 : 0, value: status === 'FULL' ? 1 : 0, firstIn: null, lastOut: null });
const person = (e) => ({
    id: e.id, fullName: e.fullName, role: e.role, speciality: null, teamId: e.teamId, teamName: e.teamId,
    days: [day('2026-01-02', 'FULL'), day('2026-01-03', 'WEEKOFF')],
    summary: { present: live.present, half: 0, paidLeave: 0, unpaidLeave: 0, absent: 0, holidays: 0, weekOffs: 1, workingDays: 22, totalMinutes: live.present * 480, totalHours: live.present * 8, overtimeMinutes: 0, payableDays: live.present, attendancePct: 90,
        payCounts: { fullDays: live.present, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, payableDays: live.present, overtimeMinutes: 0 } }
});

let db;
const reset = () => {
    db = {
        employees: [emp('e1', 'Asha'), emp('e2', 'Ravi', 'EMPLOYEE', 't2'), emp('m1', 'Manu', 'MANAGER')],
        locks: [], snapshots: [], payslips: [], pendingLeaves: 2, openSheets: 1, holidays: []
    };
    live.present = 20;
};
let seq = 0;
stub('config/db', {
    organization: { findUnique: async () => ({ timeZone: 'UTC', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday', currency: 'INR' }) },
    employee: {
        findMany: async ({ where }) => db.employees.filter(e => !where.id || e.id === where.id || (where.id.in && where.id.in.includes(e.id))),
        findFirst: async ({ where }) => db.employees.find(e => e.id === where.id && e.organizationId === where.organizationId) || null
    },
    attendanceLock: {
        findMany: async ({ where }) => db.locks.filter(l => l.organizationId === where.organizationId && (!where.month || (where.month.in ? where.month.in.includes(l.month) : l.month === where.month))),
        create: async ({ data }) => { const row = { id: 'l' + (++seq), createdAt: new Date(), ...data }; db.locks.push(row); return row; },
        update: async ({ where, data }) => Object.assign(db.locks.find(l => l.id === where.id), data),
        deleteMany: async ({ where }) => { db.locks = db.locks.filter(l => !(l.organizationId === where.organizationId && l.month === where.month)); return {}; }
    },
    attendanceSnapshot: {
        findMany: async ({ where }) => db.snapshots.filter(s => s.organizationId === where.organizationId && (where.month.in ? where.month.in.includes(s.month) : s.month === where.month) && where.employeeId.in.includes(s.employeeId)),
        create: async ({ data }) => { const row = { id: 's' + (++seq), ...data }; db.snapshots.push(row); return row; },
        deleteMany: async ({ where }) => { db.snapshots = db.snapshots.filter(s => !(s.organizationId === where.organizationId && s.month === where.month && (!where.employeeId || s.employeeId === where.employeeId))); return {}; }
    },
    // the real $transaction([...]) waits for operations that already ran; here each create runs when it is built
    $transaction: async (ops) => Promise.all(ops),
    timeOff: { count: async () => db.pendingLeaves, findFirst: async () => null, findMany: async () => [] },
    attendance: { findMany: async () => [] },
    manualTime: { findMany: async () => [] },
    activityLog: { findMany: async () => [] },
    timesheet: { count: async () => db.openSheets },
    payslip: { count: async ({ where }) => db.payslips.filter(p => p.period === where.period).length },
    holiday: {
        findFirst: async () => null, findMany: async () => [], create: async ({ data }) => ({ id: 'h1', ...data }), createMany: async () => ({ count: 1 }),
        deleteMany: async () => ({ count: 1 })
    }
});
stub('modules/attendance/monthlyAttendance.service', { getMonthlyAttendance: null }); // replaced below for the lock itself

const lockService = require(root + 'modules/attendance/attendanceLock.service');
let monthlyCalls = 0;
require.cache[require.resolve(root + 'modules/attendance/monthlyAttendance.service')].exports = {
    getMonthlyAttendance: async (org, month) => { monthlyCalls++; return { month, startKey: `${month}-01`, endKey: `${month}-31`, daysInMonth: 31, workDays: ['Monday'], holidays: [{ id: 'h', date: `${month}-26`, name: 'Republic Day', isPaid: true }], employees: db.employees.map(person) }; }
};
const admin = { id: 'a1', name: 'Boss' };

(async () => {
    reset();
    let err;
    const today = new Date().toISOString().slice(0, 7);
    try { await lockService.lock('o1', today, admin); } catch (e) { err = e; }
    check('the running month cannot be locked', err && err.statusCode === 400 && db.locks.length === 0);
    err = null;
    try { await lockService.lock('o1', '2026-13', admin); } catch (e) { err = e; }
    check('a bad month is refused', err && err.statusCode === 400);

    let st = await lockService.status('o1', '2026-01');
    check('status of a finished month: can lock, shows what is still open', st.canLock === true && st.locked === false && st.pending.leaveRequests === 2 && st.pending.openTimesheets === 1);
    st = await lockService.status('o1', today);
    check('status of the running month: cannot lock yet', st.canLock === false && /not over/.test(st.reason));

    const res = await lockService.lock('o1', '2026-01', admin);
    check('locking saves a lock and one snapshot per person', res.locked && res.people === 3 && db.locks.length === 1 && db.snapshots.length === 3 && db.locks[0].lockedByName === 'Boss');
    check('the lock is logged', audits.at(-1).action === 'Attendance month locked' && audits.at(-1).metadata.month === '2026-01');
    err = null;
    try { await lockService.lock('o1', '2026-01', admin); } catch (e) { err = e; }
    check('a month cannot be locked twice', err && err.statusCode === 409 && db.locks.length === 1);
    check('everybody can list the locked months', (await lockService.list('o1')).length === 1 && (await lockService.list('o2')).length === 0);

    // edits are blocked in a locked month
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-15']); } catch (e) { err = e; }
    check('a change in a locked month is refused with a clear message', err && err.statusCode === 409 && /January 2026 is locked/.test(err.message));
    await lockService.assertDatesOpen('o1', ['2026-02-15']);
    await lockService.assertDatesOpen('o2', ['2026-01-15']);
    check('other months and other organizations stay open', true);
    err = null;
    try { await lockService.assertRangeOpen('o1', new Date('2025-12-30T00:00:00Z'), new Date('2026-01-02T00:00:00Z')); } catch (e) { err = e; }
    check('a leave that reaches into a locked month is refused', err && err.statusCode === 409);
    await lockService.assertDatesOpen('o1', [undefined, null, 'not a date']);
    check('empty or bad dates are ignored', true);

    const holidays = require(root + 'modules/attendance/holidays.service');
    err = null;
    try { await holidays.create('o1', { date: '2026-01-26', name: 'X', isPaid: true }, admin); } catch (e) { err = e; }
    check('a holiday cannot be added in a locked month', err && err.statusCode === 409);
    err = null;
    try { await holidays.createMany('o1', { dates: ['2026-01-27', '2026-01-28'], name: 'X', isPaid: true }, admin); } catch (e) { err = e; }
    check('several holidays cannot be added in a locked month', err && err.statusCode === 409);
    db.holidayRow = null;
    const holidayStub = require(root + 'config/db').holiday;
    holidayStub.findFirst = async () => ({ id: 'h9', organizationId: 'o1', date: new Date('2026-01-26T00:00:00Z'), name: 'Y', isPaid: true });
    err = null;
    try { await holidays.remove('o1', 'h9'); } catch (e) { err = e; }
    check('a holiday of a locked month cannot be deleted', err && err.statusCode === 409);
    err = null;
    try { await holidays.update('o1', 'h9', { name: 'Z' }); } catch (e) { err = e; }
    check('a holiday of a locked month cannot be edited', err && err.statusCode === 409);

    // the monthly view reads the saved copy
    live.present = 3;      // the live numbers change after the lock ...
    const monthly = require.cache[require.resolve(root + 'modules/attendance/monthlyAttendance.service')];
    delete require.cache[require.resolve(root + 'modules/attendance/monthlyAttendance.service')];
    const realMonthly = require(root + 'modules/attendance/monthlyAttendance.service');
    const view = await realMonthly.getMonthlyAttendance('o1', '2026-01', {}, { role: 'ADMIN' });
    check('a locked month is served from the snapshot, with the lock details', view.locked === true && view.lock.lockedByName === 'Boss' && view.employees.length === 3);
    check('... and its numbers did not change with the live data', view.employees.find(e => e.id === 'e1').summary.present === 20);
    check('... with the holidays and working days of that time', view.holidays.length === 1 && view.workDays[0] === 'Monday');
    const mine = await realMonthly.getMonthlyAttendance('o1', '2026-01', {}, { role: 'EMPLOYEE', employeeId: 'e1' });
    check('an employee reads only their own locked month', mine.employees.length === 1 && mine.employees[0].id === 'e1');

    // one person: open for a correction, the others stay frozen
    err = null;
    try { await lockService.reopenPerson('o1', '2026-01', 'e1', admin, ''); } catch (e) { err = e; }
    check('reopening a person needs a reason', err && err.statusCode === 400 && db.snapshots.length === 3);
    db.payslips.push({ period: '2026-01' });
    err = null;
    try { await lockService.reopenPerson('o1', '2026-01', 'e1', admin, 'wrong overtime'); } catch (e) { err = e; }
    check('a person with a finalized payslip cannot be reopened', err && err.statusCode === 409 && db.snapshots.length === 3);
    db.payslips = [];
    check('person state is locked before the reopen', (await lockService.personState('o1', '2026-01', 'e1')) === 'LOCKED' && (await lockService.personState('o1', '2026-02', 'e1')) === 'OPEN');
    const rp = await lockService.reopenPerson('o1', '2026-01', 'e1', admin, 'wrong overtime');
    check('reopen removes only that person\'s copy and is logged', rp.state === 'REOPENED' && db.snapshots.length === 2 && !db.snapshots.find(s => s.employeeId === 'e1') && audits.at(-1).action === 'Attendance person reopened' && audits.at(-1).metadata.reason === 'wrong overtime');
    check('person state is reopened', (await lockService.personState('o1', '2026-01', 'e1')) === 'REOPENED');
    err = null;
    try { await lockService.reopenPerson('o1', '2026-01', 'e1', admin, 'again'); } catch (e) { err = e; }
    check('a person already open cannot be reopened again', err && err.statusCode === 409);

    await lockService.assertDatesOpen('o1', ['2026-01-15'], 'e1');
    check('a reopened person can be corrected (leave, manual time, timesheet)', true);
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-15'], 'e2'); } catch (e) { err = e; }
    check('another person of the same month stays blocked', err && err.statusCode === 409);
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-26']); } catch (e) { err = e; }
    check('a change for everybody (a holiday) stays blocked while the month is locked', err && err.statusCode === 409);
    st = await lockService.status('o1', '2026-01');
    check('status lists the reopened people', st.locked && st.reopenedPeople.length === 1 && st.reopenedPeople[0] === 'e1');

    const mixView = await (async () => { delete require.cache[require.resolve(root + 'modules/attendance/monthlyAttendance.service')]; return require(root + 'modules/attendance/monthlyAttendance.service').getMonthlyAttendance('o1', '2026-01', {}, { role: 'ADMIN' }); })();
    const rowOf = (id) => mixView.employees.find(e => e.id === id);
    check('the month view mixes frozen and live people', mixView.locked === true && mixView.employees.length === 3 && rowOf('e2').summary.present === 20 && rowOf('e1').summary.present !== 20);
    check('the reopened person is marked, the frozen ones are not', rowOf('e1').reopened === true && !rowOf('e2').reopened && mixView.reopenedIds.join() === 'e1');
    const onlyMe = await require(root + 'modules/attendance/monthlyAttendance.service').getMonthlyAttendance('o1', '2026-01', {}, { role: 'EMPLOYEE', employeeId: 'e1' });
    check('the reopened person sees their own live row', onlyMe.employees.length === 1 && onlyMe.employees[0].reopened === true);

    err = null;
    try { await lockService.relockPerson('o1', '2026-01', 'e2', admin); } catch (e) { err = e; }
    check('a person who is still frozen cannot be locked again', err && err.statusCode === 409);
    const rl = await lockService.relockPerson('o1', '2026-01', 'e1', admin);
    check('locking the person again saves a new copy and is logged', rl.state === 'LOCKED' && db.snapshots.length === 3 && audits.at(-1).action === 'Attendance person locked again');
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-15'], 'e1'); } catch (e) { err = e; }
    check('after the lock again the person is frozen again', err && err.statusCode === 409);
    const afterRelock = await require(root + 'modules/attendance/monthlyAttendance.service').getMonthlyAttendance('o1', '2026-01', {}, { role: 'ADMIN' });
    const e1Row = afterRelock.employees.find(e => e.id === 'e1');
    check('after the lock again the row is locked, not open (no stale reopened flag)', e1Row.reopened === false && e1Row.inLock === true && afterRelock.employees.every(e => e.inLock === true));
    check('the saved copy never keeps the reopened flag', JSON.parse(db.snapshots.find(x => x.employeeId === 'e1').data).reopened === false);
    err = null;
    try { await lockService.reopenPerson('o1', '2026-02', 'e1', admin, 'xyz'); } catch (e) { err = e; }
    check('a person of a month that is not locked cannot be reopened', err && err.statusCode === 404);

    // unlock
    err = null;
    try { await lockService.unlock('o1', '2026-01', admin, ''); } catch (e) { err = e; }
    check('unlock needs a reason', err && err.statusCode === 400 && db.locks.length === 1);
    db.payslips.push({ period: '2026-01' });
    err = null;
    try { await lockService.unlock('o1', '2026-01', admin, 'wrong leave'); } catch (e) { err = e; }
    check('unlock is refused while a payslip of the month is finalized', err && err.statusCode === 409 && db.locks.length === 1);
    db.payslips = [];
    const un = await lockService.unlock('o1', '2026-01', admin, 'wrong leave');
    check('unlock removes the lock and the snapshots and is logged with the reason', un.locked === false && db.locks.length === 0 && db.snapshots.length === 0 && audits.at(-1).action === 'Attendance month unlocked' && audits.at(-1).metadata.reason === 'wrong leave');
    await lockService.assertDatesOpen('o1', ['2026-01-15']);
    check('after unlock the month can be edited again', true);
    err = null;
    try { await lockService.unlock('o1', '2026-01', admin, 'again'); } catch (e) { err = e; }
    check('unlocking a month that is not locked is refused', err && err.statusCode === 404);

    // routes: lock, check and unlock are admin only; the list is for everyone
    const router = require(root + 'modules/attendance/attendance.routes');
    const find = (m, p) => router.stack.find(l => l.route && l.route.path === p && l.route.methods[m]);
    const guards = (layer) => layer.route.stack.length;
    check('lock, unlock and check have a role guard (3 handlers: guard + controller)', ['post /lock', 'post /unlock', 'get /lock', 'post /lock/person', 'post /unlock/person'].every(k => { const [m, p] = k.split(' '); return guards(find(m, p)) === 2; }));
    check('the list of locked months has no role guard (everyone logged in)', guards(find('get', '/locks')) === 1);
    const guard = find('post', '/lock').route.stack[0].handle;
    let codes = [];
    for (const role of ['EMPLOYEE', 'MANAGER', 'ADMIN']) {
        let code = null, passed = false;
        guard({ user: { role } }, { status(c) { code = c; return this; }, json() { return this; } }, () => { passed = true; });
        codes.push(passed ? 'pass' : code);
    }
    check('an employee and a manager get 403 on lock, the admin passes', codes.join() === '403,403,pass');

    // ---- lock only some people (the others keep waiting and stay live) ----
    reset();
    const mon = require(root + 'modules/attendance/monthlyAttendance.service');
    let one = await lockService.lock('o1', '2026-01', admin, ['e1']);
    check('locking one person saves one snapshot and a lock that lists only that person', one.partial === true && one.people === 1 && db.snapshots.length === 1 && db.locks.length === 1 && JSON.parse(db.locks[0].meta).peopleIds.join() === 'e1');
    check('the log names the person', audits.at(-1).action === 'Attendance people locked' && audits.at(-1).metadata.employees.join() === 'Asha');
    check('the locked person is frozen, the others are not in the lock', (await lockService.personState('o1', '2026-01', 'e1')) === 'LOCKED' && (await lockService.personState('o1', '2026-01', 'e2')) === 'NOT_IN_LOCK');
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-15'], 'e2'); } catch (e) { err = e; }
    check('a person who is not locked can still be changed', !err);
    err = null;
    try { await lockService.assertDatesOpen('o1', ['2026-01-15'], 'e1'); } catch (e) { err = e; }
    check('the locked person can not be changed', err && err.statusCode === 409);
    err = null;
    try { await lockService.lock('o1', '2026-01', admin, ['e1']); } catch (e) { err = e; }
    check('the same person cannot be locked twice', err && err.statusCode === 409 && db.snapshots.length === 1);
    err = null;
    try { await lockService.lock('o1', '2026-01', admin); } catch (e) { err = e; }
    check('locking everyone again while a lock exists is still refused', err && err.statusCode === 409);
    err = null;
    try { await lockService.lock('o1', '2026-01', admin, ['nobody']); } catch (e) { err = e; }
    check('an unknown person is refused', err && err.statusCode === 404);
    const more = await lockService.relockPerson('o1', '2026-01', 'e2', admin);
    check('a person who is not in the lock is locked from their own row', more.state === 'LOCKED' && db.snapshots.length === 2 && JSON.parse(db.locks[0].meta).peopleIds.join() === 'e1,e2' && db.locks.length === 1);
    const rest = await lockService.lock('o1', '2026-01', admin, ['m1']);
    check('the rest can be added later', rest.people === 1 && db.snapshots.length === 3 && (await lockService.personState('o1', '2026-01', 'm1')) === 'LOCKED');

    reset();
    const solo = await lockService.relockPerson('o1', '2026-01', 'e2', admin);
    check('a person can be locked alone while the whole month is open', solo.state === 'LOCKED' && db.locks.length === 1 && db.snapshots.length === 1 && (await lockService.personState('o1', '2026-01', 'e1')) === 'NOT_IN_LOCK');
    err = null;
    try { await lockService.relockPerson('o1', '2026-01', 'e2', admin); } catch (e) { err = e; }
    check('the person is already locked', err && err.statusCode === 409);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
