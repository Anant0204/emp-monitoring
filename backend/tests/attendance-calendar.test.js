// Attendance calendar: paid/unpaid leave, half day leave, holidays, working days of the week,
// the monthly attendance table and who may see it, holiday CRUD.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

// ---- in-memory database ----
const createdLeaves = [];
let holidays, leaves, attendance, employeeWheres, timesheets, seq;
let workDays = 'Monday,Tuesday,Wednesday,Thursday,Friday';
const people = [
    { id: 'E1', fullName: 'Asha Rao', role: 'EMPLOYEE', speciality: 'Designer', teamId: 't1', createdAt: new Date('2024-01-01'), team: { name: 'Ops' } },
    { id: 'M1', fullName: 'Meera Manager', role: 'MANAGER', speciality: null, teamId: 't1', createdAt: new Date('2024-01-01'), team: { name: 'Ops' } }
];
const reset = () => { holidays = []; leaves = []; attendance = []; employeeWheres = []; timesheets = []; seq = 0; workDays = 'Monday,Tuesday,Wednesday,Thursday,Friday'; };
reset();

stub('config/db', {
    leaveQuota: { findMany: async () => [] },
    organization: { findUnique: async () => ({ timeZone: 'UTC', workDays }) },
    employee: {
        findMany: async ({ where }) => { employeeWheres.push(where); return people; },
        findUnique: async ({ where }) => people.find(p => p.id === where.id) || null
    },
    attendance: { findMany: async () => attendance },
    manualTime: { findMany: async () => [] },
    activityLog: { findMany: async () => [] },
    timeOff: {
        findMany: async () => leaves,
        findFirst: async () => null,
        create: async ({ data }) => { createdLeaves.push(data); return { id: 'L1', ...data, employee: { fullName: 'Asha Rao', role: 'EMPLOYEE', teamId: 't1' } }; }
    },
    timesheet: { count: async ({ where }) => timesheets.filter(t => t.weekStart === where.weekStart && t.status === where.status).length },
    holiday: {
        findMany: async ({ where }) => holidays.filter(h => h.organizationId === where.organizationId
            && (!where.date || (where.date.in ? where.date.in.some(x => x.getTime() === h.date.getTime()) : true) && ((!where.date.gte || h.date >= where.date.gte) && (!where.date.lte || h.date <= where.date.lte) && (!where.date.lt || h.date < where.date.lt)))).sort((a, b) => a.date - b.date),
        findFirst: async ({ where }) => holidays.find(h => h.organizationId === where.organizationId
            && (!where.id || h.id === where.id)
            && (!where.date || (where.date.in ? false : h.date.getTime() === where.date.getTime()))
            && (!where.NOT || h.id !== where.NOT.id)) || null,
        create: async ({ data }) => { const h = { id: 'H' + (++seq), ...data }; holidays.push(h); return h; },
        createMany: async ({ data }) => { data.forEach(d => holidays.push({ id: 'H' + (++seq), ...d })); return { count: data.length }; },
        update: async ({ where, data }) => Object.assign(holidays.find(h => h.id === where.id), data),
        deleteMany: async ({ where }) => { const hit = holidays.filter(h => h.id === where.id && h.organizationId === where.organizationId); holidays = holidays.filter(h => !hit.includes(h)); return { count: hit.length }; }
    },
    notification: { create: async () => ({}) }
});
stub('socket/server', { getIO: () => null, updateSessionStatus: () => {} });

const { calculateDayPay, buildDayFlags, leaveDateKeys } = require(path.join(root, 'utils/dayPay'));
const { getMonthlyAttendance } = require(path.join(root, 'modules/attendance/monthlyAttendance.service'));
const holidaysService = require(path.join(root, 'modules/attendance/holidays.service'));
const attendanceService = require(path.join(root, 'modules/attendance/attendance.service'));
const { holidaySchema, createTimeOffSchema, reviewTimeOffSchema } = require(path.join(root, 'modules/attendance/attendance.validation'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const one = (day) => calculateDayPay([{ date: '2025-01-06', ...day }], 1000).days[0];
const d = (key) => new Date(key + 'T00:00:00Z');

(async () => {
    // ---- one day, every rule ----
    check('plain full day', one({ minutes: 480 }).value === 1 && one({ minutes: 480 }).status === 'FULL');
    check('part of a day pays the part: 5h is 0.625', one({ minutes: 300 }).value === 0.625 && one({ minutes: 300 }).status === 'HALF');
    check('no time is absent and pays nothing; a few hours still pay their part', one({ minutes: 0 }).value === 0 && one({ minutes: 0 }).status === 'ABSENT' && Math.abs(one({ minutes: 200 }).value - 200 / 480) < 1e-9);
    check('paid leave pays one day', one({ minutes: 0, leave: true }).value === 1 && one({ leave: true }).status === 'LEAVE_PAID');
    check('unpaid leave pays nothing', one({ minutes: 0, unpaidLeave: true }).value === 0 && one({ unpaidLeave: true }).status === 'LEAVE_UNPAID');
    check('unpaid leave but worked: the work is paid', one({ minutes: 480, unpaidLeave: true }).value === 1);
    check('paid half day leave alone pays half', one({ minutes: 0, halfLeave: 'PAID' }).value === 0.5);
    check('paid half day leave plus a half day of work is a full day', one({ minutes: 240, halfLeave: 'PAID' }).value === 1);
    check('paid half day leave never pays more than a day', one({ minutes: 600, halfLeave: 'PAID' }).value === 1);
    check('unpaid half day leave alone pays nothing', one({ minutes: 0, halfLeave: 'UNPAID' }).value === 0 && one({ halfLeave: 'UNPAID' }).status === 'HALF_LEAVE_UNPAID');
    check('unpaid half day leave: the other half is paid at most half', one({ minutes: 600, halfLeave: 'UNPAID' }).value === 0.5);
    check('paid holiday pays one day', one({ minutes: 0, holiday: 'PAID' }).value === 1 && one({ holiday: 'PAID' }).status === 'HOLIDAY');
    check('paid holiday worked is still capped at one day', one({ minutes: 600, holiday: 'PAID' }).value === 1);
    check('unpaid holiday pays nothing', one({ minutes: 0, holiday: 'UNPAID' }).value === 0 && one({ holiday: 'UNPAID' }).status === 'HOLIDAY_UNPAID');
    check('unpaid holiday worked is paid for the work', one({ minutes: 480, holiday: 'UNPAID' }).value === 1);
    check('holiday wins over a leave on the same day', one({ minutes: 0, holiday: 'UNPAID', leave: true }).value === 0);
    check('weekly off with no work is a week off', one({ minutes: 0, working: false }).status === 'WEEKOFF' && one({ working: false }).value === 0);
    check('work on a weekly off is paid', one({ minutes: 480, working: false }).value === 1);

    // ---- overtime: minutes beyond a full day, hourly rate = daily rate / 8h, x 1.5 ----
    const ot = (days, rules) => calculateDayPay(days, 1000, rules);
    check('exactly a full day has no overtime', ot([{ date: '2025-01-06', minutes: 480 }]).overtimeMinutes === 0 && ot([{ date: '2025-01-06', minutes: 480 }]).totalPay === 1000);
    check('10 hours: one day plus 2 hours overtime at 1.5x (125 x 1.5 x 2)', ot([{ date: '2025-01-06', minutes: 600 }]).overtimeMinutes === 120 && ot([{ date: '2025-01-06', minutes: 600 }]).overtimePay === 375 && ot([{ date: '2025-01-06', minutes: 600 }]).totalPay === 1375);
    check('overtime is counted day by day, not as a weekly total', ot([{ date: '2025-01-06', minutes: 540 }, { date: '2025-01-07', minutes: 420 }]).overtimeMinutes === 60);
    check('a half day or a short day has no overtime', ot([{ date: '2025-01-06', minutes: 300 }]).overtimePay === 0);
    check('overtime multiplier can be changed', ot([{ date: '2025-01-06', minutes: 600 }], { overtimeMultiplier: 2 }).overtimePay === 500);
    check('no daily rate means no overtime pay either', calculateDayPay([{ date: '2025-01-06', minutes: 700 }], 0).totalPay === 0);
    check('overtime on a paid holiday: the day pays one day, the extra hours are overtime', ot([{ date: '2025-01-06', minutes: 600, holiday: 'PAID' }]).payableDays === 1 && ot([{ date: '2025-01-06', minutes: 600, holiday: 'PAID' }]).overtimePay === 375);
    check('overtime on a week off is paid too', ot([{ date: '2025-01-06', minutes: 600, working: false }]).totalPay === 1375);

    // ---- totals ----
    const mix = calculateDayPay([
        { date: '2025-01-06', minutes: 480 },
        { date: '2025-01-07', minutes: 300 },
        { date: '2025-01-08', minutes: 0, leave: true },
        { date: '2025-01-09', minutes: 0, unpaidLeave: true },
        { date: '2025-01-10', minutes: 0, holiday: 'PAID' },
        { date: '2025-01-11', minutes: 0, working: false },
        { date: '2025-01-13', minutes: 240, halfLeave: 'PAID' },
        { date: '2025-01-14', minutes: 0, halfLeave: 'UNPAID' }
    ], 1000);
    check('mixed week: payable days add up', mix.payableDays === 1 + 0.625 + 1 + 0 + 1 + 0 + 1 + 0 && mix.totalPay === 4625);
    check('mixed week: counts', mix.fullDays === 1 && mix.halfDays === 1 && mix.leaveDays === 1.5 && mix.unpaidLeaveDays === 1.5 && mix.holidayDays === 1);

    // ---- which days count: working days of the week ----
    const approved = (from, to, extra = {}) => ({ status: 'APPROVED', startDate: d(from), endDate: d(to), ...extra });
    let flags = buildDayFlags({ leaves: [approved('2025-01-10', '2025-01-14')], startKey: '2025-01-06', endKey: '2025-01-19', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' });
    check('leave over a weekend counts only working days', flags.get('2025-01-10').leave && !flags.get('2025-01-11').leave && !flags.get('2025-01-12').leave && flags.get('2025-01-13').leave && flags.get('2025-01-14').leave);
    check('Saturday and Sunday are weekly offs in a Monday to Friday week', flags.get('2025-01-11').working === false && flags.get('2025-01-12').working === false && flags.get('2025-01-10').working === undefined);
    flags = buildDayFlags({ leaves: [approved('2025-01-10', '2025-01-14')], startKey: '2025-01-06', endKey: '2025-01-19', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday' });
    check('when the admin makes Saturday a working day, it counts', flags.get('2025-01-11').leave === true && !('working' in flags.get('2025-01-11')) && flags.get('2025-01-12').working === false);
    flags = buildDayFlags({ leaves: [{ status: 'PENDING', startDate: d('2025-01-06'), endDate: d('2025-01-06') }, { status: 'REJECTED', startDate: d('2025-01-07'), endDate: d('2025-01-07') }], startKey: '2025-01-06', endKey: '2025-01-07', workDays: workDays });
    check('pending and rejected leave count for nothing', !flags.get('2025-01-06') && !flags.get('2025-01-07'));
    flags = buildDayFlags({ leaves: [approved('2025-01-06', '2025-01-06')], startKey: '2025-01-06', endKey: '2025-01-06', workDays: workDays });
    check('an old leave with no paid flag stays paid', flags.get('2025-01-06').leave === true);
    flags = buildDayFlags({ leaves: [approved('2025-01-06', '2025-01-06', { isPaid: false }), approved('2025-01-07', '2025-01-07', { halfDay: true, isPaid: true }), approved('2025-01-08', '2025-01-08', { halfDay: true, isPaid: false })], startKey: '2025-01-06', endKey: '2025-01-08', workDays: workDays });
    check('unpaid, paid half and unpaid half leave are flagged', flags.get('2025-01-06').unpaidLeave === true && flags.get('2025-01-07').halfLeave === 'PAID' && flags.get('2025-01-08').halfLeave === 'UNPAID');
    flags = buildDayFlags({ holidays: [{ date: d('2025-01-08'), isPaid: true }, { date: d('2025-01-09'), isPaid: false }, { date: d('2025-01-11'), isPaid: true }], startKey: '2025-01-06', endKey: '2025-01-12', workDays: workDays });
    check('holidays are paid or unpaid; one on a weekly off changes nothing', flags.get('2025-01-08').holiday === 'PAID' && flags.get('2025-01-09').holiday === 'UNPAID' && flags.get('2025-01-11').holiday === undefined);
    const keys = leaveDateKeys([approved('2025-01-06', '2025-01-06'), approved('2025-01-07', '2025-01-07', { isPaid: false }), approved('2025-01-08', '2025-01-08', { halfDay: true })], '2025-01-06', '2025-01-12', workDays);
    check('the paid-leave date list leaves out unpaid and half day leave', keys.size === 1 && keys.has('2025-01-06'));

    // ---- monthly attendance (January 2025 is long past) ----
    reset();
    const att = (employeeId, day, from, to) => ({ id: `${employeeId}${day}`, employeeId, clockIn: new Date(Date.UTC(2025, 0, day, from)), clockOut: new Date(Date.UTC(2025, 0, day, to)), date: d(`2025-01-${String(day).padStart(2, '0')}`) });
    attendance = [att('E1', 6, 9, 17), att('E1', 7, 9, 14), att('E1', 11, 9, 17), att('E1', 14, 9, 13), att('M1', 6, 9, 17)];
    holidays = [{ id: 'H0', organizationId: 'o1', date: d('2025-01-09'), name: 'Founders day', isPaid: true }];
    leaves = [
        { employeeId: 'E1', status: 'APPROVED', startDate: d('2025-01-10'), endDate: d('2025-01-10'), isPaid: false },
        { employeeId: 'E1', status: 'APPROVED', startDate: d('2025-01-13'), endDate: d('2025-01-13') },
        { employeeId: 'E1', status: 'APPROVED', startDate: d('2025-01-14'), endDate: d('2025-01-14'), halfDay: true, isPaid: true }
    ];
    // the leave on the 14th belongs to E1 only; give it a clean copy so the 14th has paid half day leave + 4h
    const data = await getMonthlyAttendance('o1', '2025-01', {}, { role: 'ADMIN', employeeId: 'A' });
    const asha = data.employees.find(e => e.id === 'E1');
    const day = (key) => asha.days.find(x => x.date === key);
    check('month has all its days', data.month === '2025-01' && asha.days.length === 31 && data.daysInMonth === 31);
    check('full day, half day', day('2025-01-06').status === 'FULL' && day('2025-01-07').status === 'HALF');
    check('a working day with no clock in is absent', day('2025-01-08').status === 'ABSENT');
    check('paid holiday', day('2025-01-09').status === 'HOLIDAY');
    check('unpaid leave, paid leave, paid half day leave', day('2025-01-10').status === 'LEAVE_UNPAID' && day('2025-01-13').status === 'LEAVE_PAID' && day('2025-01-14').status === 'HALF_LEAVE_PAID');
    check('Sunday is a week off', day('2025-01-05').status === 'WEEKOFF' && day('2025-01-12').status === 'WEEKOFF');
    check('work on a Saturday shows as worked', day('2025-01-11').status === 'FULL');
    check('hours are the net hours of the day', day('2025-01-06').hours === 8 && day('2025-01-07').hours === 5);
    check('first clock in is shown', day('2025-01-06').firstIn && new Date(day('2025-01-06').firstIn).getUTCHours() === 9);
    check('summary counts', asha.summary.present === 2 && asha.summary.half === 1 && asha.summary.paidLeave === 1.5 && asha.summary.unpaidLeave === 1 && asha.summary.holidays === 1);
    check('holiday list comes with the month', data.holidays.length === 1 && data.holidays[0].name === 'Founders day' && data.holidays[0].date === '2025-01-09');
    check('week days of the organization are returned', data.workDays.join() === 'Monday,Tuesday,Wednesday,Thursday,Friday');
    // 23 weekdays, minus the holiday = 22 elapsed working days; attended = 1 + 0.5 + 1 + 1 (half leave + half work) + 2nd full? (Saturday work is extra)
    check('attendance % counts only working days, not the holiday or weekly offs', asha.summary.workingDays === 22 && asha.summary.attendancePct === Math.round((3.625 / 22) * 1000) / 10);
    check('a manager appears in the same table with the role', data.employees.some(e => e.id === 'M1' && e.role === 'MANAGER'));

    // the admin changes the working week to Monday to Saturday
    workDays = 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday';
    const sixDay = await getMonthlyAttendance('o1', '2025-01', {}, { role: 'ADMIN', employeeId: 'A' });
    const sat = sixDay.employees.find(e => e.id === 'E1').days.find(x => x.date === '2025-01-04');
    check('a Saturday with no work is absent in a six day week, not a week off', sat.status === 'ABSENT');
    check('only Sunday is a week off then', sixDay.employees[0].days.find(x => x.date === '2025-01-05').status === 'WEEKOFF');
    workDays = 'Monday,Tuesday,Wednesday,Thursday,Friday';

    // today and the future are not judged
    const now = new Date();
    const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const cur = await getMonthlyAttendance('o1', current, {}, { role: 'ADMIN', employeeId: 'A' });
    const todayKey = now.toISOString().slice(0, 10);
    const future = cur.employees[0].days.filter(x => x.date > todayKey);
    check('days after today are not marked absent', future.every(x => x.status !== 'ABSENT'));
    check('a bad month falls back to the current month', (await getMonthlyAttendance('o1', 'nonsense', {}, { role: 'ADMIN', employeeId: 'A' })).month === current);

    // who can see whom
    employeeWheres = [];
    await getMonthlyAttendance('o1', '2025-01', { teamId: 't1' }, { role: 'ADMIN', employeeId: 'A' });
    check('admin sees employees and managers, not admins', employeeWheres[0].role.in.join() === 'EMPLOYEE,MANAGER' && employeeWheres[0].teamId === 't1');
    employeeWheres = [];
    await getMonthlyAttendance('o1', '2025-01', { teamId: 't2', employeeId: 'E9' }, { role: 'EMPLOYEE', employeeId: 'E1' });
    check('an employee cannot ask for somebody else', employeeWheres[0].id === '__none__');
    employeeWheres = [];
    await getMonthlyAttendance('o1', '2025-01', { employeeId: 'E7' }, { role: 'MANAGER', employeeId: 'M1' });
    check('a manager filter by employee still stays inside the team', employeeWheres[0].OR.length === 2 && employeeWheres[0].AND[0].id === 'E7');
    employeeWheres = [];
    await getMonthlyAttendance('o1', '2025-01', {}, { role: 'EMPLOYEE', employeeId: 'E1' });
    check('an employee sees only themselves', employeeWheres[0].id === 'E1' && !employeeWheres[0].OR);
    employeeWheres = [];
    await getMonthlyAttendance('o1', '2025-01', { teamId: 't9' }, { role: 'MANAGER', employeeId: 'M1' });
    check('a manager sees themselves and their own team; a team filter cannot widen it', employeeWheres[0].OR.length === 2 && employeeWheres[0].OR[0].id === 'M1' && employeeWheres[0].OR[1].teamId === 't1' && !employeeWheres[0].teamId);

    // ---- holidays ----
    reset();
    const created = await holidaysService.create('o1', { date: '2025-01-09', name: ' Founders day ', isPaid: true }, { id: 'A', name: 'Admin' });
    check('holiday is added, name trimmed', created.date === '2025-01-09' && created.name === 'Founders day' && created.isPaid === true);
    let err = null;
    try { await holidaysService.create('o1', { date: '2025-01-09', name: 'Again' }, {}); } catch (e) { err = e; }
    check('the same date twice is refused', err && err.statusCode === 409);
    timesheets = [{ weekStart: '2025-01-06', status: 'APPROVED' }];
    const second = await holidaysService.create('o1', { date: '2025-01-08', name: 'Midweek', isPaid: false }, {});
    check('a holiday inside an approved week says so', second.lockedTimesheets === 1 && second.isPaid === false);
    check('list in date order, by month', (await holidaysService.list('o1', { month: '2025-01' })).map(h => h.date).join() === '2025-01-08,2025-01-09' && (await holidaysService.list('o1', { month: '2025-02' })).length === 0);
    check('list by year', (await holidaysService.list('o1', { year: '2025' })).length === 2);
    const edited = await holidaysService.update('o1', created.id, { isPaid: false, name: 'Foundation day' });
    check('holiday can be edited', edited.isPaid === false && edited.name === 'Foundation day');
    err = null;
    try { await holidaysService.update('o1', created.id, { date: '2025-01-08' }); } catch (e) { err = e; }
    check('moving a holiday onto another one is refused', err && err.statusCode === 409);
    err = null;
    try { await holidaysService.update('other-org', created.id, { name: 'x' }); } catch (e) { err = e; }
    check('another organization cannot edit it', err && err.statusCode === 404);
    err = null;
    try { await holidaysService.remove('other-org', created.id); } catch (e) { err = e; }
    check('another organization cannot delete it', err && err.statusCode === 404 && holidays.length === 2);
    await holidaysService.remove('o1', created.id);
    check('holiday is removed', holidays.length === 1);

    // ---- many holidays at once ----
    reset();
    await holidaysService.create('o1', { date: '2025-03-04', name: 'Existing' }, {});
    const bulk = await holidaysService.createMany('o1', { dates: ['2025-03-03', '2025-03-04', '2025-03-05', '2025-03-05'], name: ' Festival ', isPaid: false }, { id: 'A', name: 'Admin' });
    check('a range is added, a date that is already a holiday is skipped', bulk.created === 2 && bulk.skipped.join() === '2025-03-04' && holidays.length === 3);
    check('every new date gets the same name and pay type', holidays.filter(h => h.name === 'Festival').length === 2 && holidays.filter(h => h.name === 'Festival').every(h => h.isPaid === false));
    const again = await holidaysService.createMany('o1', { dates: ['2025-03-03', '2025-03-05'], name: 'Again' }, {});
    check('adding the same dates again changes nothing', again.created === 0 && again.skipped.length === 2 && holidays.length === 3);
    const { holidayBulkSchema } = require(path.join(root, 'modules/attendance/attendance.validation'));
    check('bulk needs dates in order, a name, and at most 366 dates', holidayBulkSchema.safeParse({ dates: ['2025-03-03'], name: 'X' }).success
        && !holidayBulkSchema.safeParse({ dates: [], name: 'X' }).success
        && !holidayBulkSchema.safeParse({ dates: ['03-03-2025'], name: 'X' }).success
        && !holidayBulkSchema.safeParse({ dates: Array.from({ length: 367 }, () => '2025-03-03'), name: 'X' }).success);
    check('holiday needs a valid date and a name', !holidaySchema.safeParse({ date: '09-01-2025', name: 'x' }).success && !holidaySchema.safeParse({ date: '2025-01-09', name: '  ' }).success && holidaySchema.safeParse({ date: '2025-01-09', name: 'Diwali' }).data.isPaid === true);

    // ---- leave: paid, unpaid, half day ----
    check('half day needs one date and AM or PM', !createTimeOffSchema.safeParse({ startDate: '2025-01-06', endDate: '2025-01-07', halfDay: true, halfDayPeriod: 'AM' }).success
        && !createTimeOffSchema.safeParse({ startDate: '2025-01-06', endDate: '2025-01-06', halfDay: true }).success
        && createTimeOffSchema.safeParse({ startDate: '2025-01-06', endDate: '2025-01-06', halfDay: true, halfDayPeriod: 'PM' }).success);
    check('a reviewer may set paid or unpaid with the decision', reviewTimeOffSchema.safeParse({ decision: 'APPROVED', isPaid: false }).data.isPaid === false);

    // creating a leave: paid by default, unpaid when asked or when the type says so, half day kept
    const make = async (extra) => { createdLeaves.length = 0; await attendanceService.createTimeOff({ employeeId: 'E1', organizationId: 'o1', startDate: '2025-01-06', endDate: '2025-01-06', status: 'APPROVED', ...extra }); return createdLeaves[0]; };
    check('a leave is paid by default', (await make({ timeOffType: 'Casual Leave' })).isPaid === true);
    check('a leave type named unpaid is unpaid', (await make({ timeOffType: 'Unpaid Leave' })).isPaid === false);
    check('LOP and loss of pay are unpaid', (await make({ timeOffType: 'LOP' })).isPaid === false && (await make({ timeOffType: 'Loss of Pay' })).isPaid === false);
    check('an explicit paid or unpaid wins over the name', (await make({ timeOffType: 'Unpaid Leave', isPaid: true })).isPaid === true && (await make({ timeOffType: 'Sick Leave', isPaid: false })).isPaid === false);
    const half = await make({ timeOffType: 'Casual Leave', halfDay: true, halfDayPeriod: 'PM' });
    check('half day and its period are saved', half.halfDay === true && half.halfDayPeriod === 'PM');
    check('a whole day leave keeps no period', (await make({ timeOffType: 'Casual Leave', halfDayPeriod: 'AM' })).halfDayPeriod === null);

    // ---- only an admin may change holidays (checked on the real router) ----
    const router = require(path.join(root, 'modules/attendance/attendance.routes'));
    const layer = (p, m) => router.stack.find(l => l.route && l.route.path === p && l.route.methods[m]);
    const roleCheck = (l, role) => { let code; l.route.stack[0].handle({ user: { role } }, { status(c) { code = c; return { json() {} }; } }, () => { code = 'next'; }); return code; };
    const guarded = [['/holidays', 'post'], ['/holidays/bulk', 'post'], ['/holidays/:id', 'put'], ['/holidays/:id', 'delete']].map(([p, m]) => layer(p, m));
    check('add, edit and delete holiday are on the router', guarded.every(Boolean));
    check('only an admin passes the holiday write check', guarded.every(l => roleCheck(l, 'ADMIN') === 'next' && roleCheck(l, 'MANAGER') !== 'next' && roleCheck(l, 'EMPLOYEE') !== 'next'));
    check('everybody can read holidays and the monthly table', layer('/holidays', 'get').route.stack.length === 1 && layer('/monthly', 'get').route.stack.length >= 1);

    console.log(`\n${pass} passed, ${fail} failed`);
    if (fail) process.exit(1);
}).call();
