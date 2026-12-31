// Weekly offs from the roster: a rostered week's days without a shift are off, in Monthly Attendance, Payroll, Timesheets and Corrections.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const d = (key) => new Date(key + 'T00:00:00Z');
const ALL_DAYS = 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday';

// ---- in-memory database ----
let shifts = [], holidays = [], leaves = [], shiftFails = false;
const people = [
    { id: 'EM', fullName: 'Emily', role: 'EMPLOYEE', speciality: null, teamId: 't1', createdAt: new Date('2024-01-01'), team: { name: 'Dev' } },
    { id: 'RI', fullName: 'Ritesh', role: 'EMPLOYEE', speciality: null, teamId: 't1', createdAt: new Date('2024-01-01'), team: { name: 'Dev' } }
];
const inRange = (v, w) => (!w || ((!w.gte || v >= w.gte) && (!w.lte || v <= w.lte)));
const db = {
    organization: { findUnique: async () => ({ timeZone: 'UTC', workDays: ALL_DAYS, payrollSetting: null }) },
    employee: { findMany: async () => people, findUnique: async ({ where }) => people.find(p => p.id === where.id) || null },
    attendance: { findMany: async () => [] },
    manualTime: { findMany: async () => [] },
    activityLog: { findMany: async () => [] },
    timeOff: { findMany: async () => leaves },
    holiday: { findMany: async ({ where }) => holidays.filter(h => inRange(h.date, where.date)) },
    shift: {
        findMany: async ({ where }) => {
            if (shiftFails) throw Object.assign(new Error('no table'), { code: 'P2021' });
            return shifts.filter(s => where.employeeId.in.includes(s.employeeId) && inRange(s.date, where.date));
        }
    }
};
stub('config/db', db);
stub('socket/server', { getIO: () => null, updateSessionStatus: () => {} });

const { computeRosterOffDays, loadRosterOffDays } = require(root + 'utils/rosterOff');
const { buildDayFlags, calculateDayPay } = require(root + 'utils/dayPay');
const { workingDaysInMonth, calculateSalary } = require(root + 'utils/salaryCalc');
const { monthlyPayForRange } = require(root + 'utils/monthlyPay');
const { getMonthlyAttendance } = require(root + 'modules/attendance/monthlyAttendance.service');

// January 2026: Thursday the 1st. Weeks start Mon Dec 29, Jan 5, 12, 19, 26.
const weekdaysOf = (employeeId, mondays) => mondays.flatMap((m) => [0, 1, 2, 3, 4].map((i) => ({ employeeId, date: d(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, +m.slice(8, 10) + i)).toISOString().slice(0, 10)) })));
const FULL_MONTH_WEEKS = ['2025-12-29', '2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26'];

(async () => {
    // ---- the rule (pure) ----
    let rows = weekdaysOf('EM', ['2026-01-05']); // week of Jan 5 rostered Mon-Fri
    let off = computeRosterOffDays({ shifts: rows, employeeIds: ['EM', 'RI'], startKey: '2026-01-01', endKey: '2026-01-31' });
    check('a rostered week: the days without a shift are off (Sat 10, Sun 11)', [...off.get('EM')].sort().join() === '2026-01-10,2026-01-11');
    check('a person with no shift at all has no roster offs', !off.has('RI'));
    check('weeks with no shift at all are not off (the organization workdays apply)', !off.get('EM').has('2026-01-03') && !off.get('EM').has('2026-01-17'));

    rows = weekdaysOf('EM', ['2026-01-12']).filter(s => s.date.toISOString().slice(0, 10) !== '2026-01-14' && s.date.toISOString().slice(0, 10) !== '2026-01-15');
    off = computeRosterOffDays({
        shifts: rows, employeeIds: ['EM'], startKey: '2026-01-01', endKey: '2026-01-31',
        holidayKeys: new Set(['2026-01-14']), leaves: [{ employeeId: 'EM', startDate: d('2026-01-15'), endDate: d('2026-01-15') }]
    });
    check('a holiday or an approved leave day with no shift is not taken as a week off', !off.get('EM').has('2026-01-14') && !off.get('EM').has('2026-01-15'));
    check('the real week off of that week is still off', off.get('EM').has('2026-01-17') && off.get('EM').has('2026-01-18'));

    off = computeRosterOffDays({ shifts: weekdaysOf('EM', ['2026-01-05']), employeeIds: ['EM'], startKey: '2026-01-10', endKey: '2026-01-10' });
    check('a shorter range only gives its own days', [...off.get('EM')].join() === '2026-01-10');
    off = computeRosterOffDays({ shifts: weekdaysOf('EM', ['2026-01-05']), employeeIds: ['EM'], startKey: '2026-01-12', endKey: '2026-01-18' });
    check('a week without shifts gives nothing even when the next one is rostered', !off.has('EM'));

    // ---- buildDayFlags and day pay ----
    const fullOff = computeRosterOffDays({ shifts: weekdaysOf('EM', FULL_MONTH_WEEKS), employeeIds: ['EM'], startKey: '2026-01-01', endKey: '2026-01-31' }).get('EM');
    check('a fully rostered January (Mon-Fri) has 9 weekly offs', fullOff.size === 9);
    const flagsOrg = buildDayFlags({ startKey: '2026-01-05', endKey: '2026-01-11', workDays: ALL_DAYS });
    const flagsOff = buildDayFlags({ startKey: '2026-01-05', endKey: '2026-01-11', workDays: ALL_DAYS, offDays: fullOff });
    check('without roster offs a 7-day organization has no weekly off', flagsOrg.size === 0);
    check('with roster offs Sat and Sun are weekly offs', flagsOff.get('2026-01-10').working === false && flagsOff.get('2026-01-11').working === false && !flagsOff.has('2026-01-09'));
    const week = ['05', '06', '07', '08', '09', '10', '11'].map(n => ({ date: `2026-01-${n}`, minutes: Number(n) <= 9 ? 480 : 0 }));
    const dayPay = (flags) => calculateDayPay(week.map(x => ({ ...x, ...flags.get(x.date) })), 1000);
    check('Sat-Sun show as WEEKOFF, not ABSENT, and the daily pay is the same', dayPay(flagsOff).days[5].status === 'WEEKOFF' && dayPay(flagsOrg).days[5].status === 'ABSENT' && dayPay(flagsOff).totalPay === 5000 && dayPay(flagsOrg).totalPay === 5000);
    check('work done on a roster off day is still paid', calculateDayPay([{ date: '2026-01-10', minutes: 480, ...flagsOff.get('2026-01-10') }], 1000).totalPay === 1000);
    const withLeave = buildDayFlags({ leaves: [{ status: 'APPROVED', startDate: d('2026-01-10'), endDate: d('2026-01-10') }], startKey: '2026-01-05', endKey: '2026-01-11', workDays: ALL_DAYS, offDays: fullOff });
    check('a leave on a roster off day changes nothing (same as an organization weekly off)', !withLeave.get('2026-01-10').leave);

    // ---- working days of a monthly salary ----
    check('organization working days of January 2026 with all 7 days: 31', workingDaysInMonth('2026-01', ALL_DAYS) === 31);
    check('with the roster offs of the person: 22', workingDaysInMonth('2026-01', ALL_DAYS, fullOff) === 22);
    const S = { id: 's', effectiveFrom: '2026-01-01', basic: 22000, hra: 0, conveyance: 0, medical: 0, specialAllowance: 0 };
    const pay = (offDays) => monthlyPayForRange({
        employee: { id: 'EM', payRateType: 'MONTHLY', dailyRate: 0 }, structures: [S], workDays: ALL_DAYS, offDays,
        startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: () => ({ payableDays: 22, fullDays: 22, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, overtimeMinutes: 0, totalPay: 0, dailyRate: 0 })
    });
    const before = pay(undefined), after = pay(fullOff);
    check('monthly salary, 22 days worked: with the roster offs the full salary is paid', after.gross === 22000, after.gross);
    check('without the roster offs the same 22 days would cut the salary (22 of 31 days)', before.gross < 22000, before.gross);
    check('a person with no roster keeps the old working days', calculateSalary && workingDaysInMonth('2026-01', 'Monday,Tuesday,Wednesday,Thursday,Friday') === 22);

    // ---- one source per week: a rostered week is decided by the roster alone ----
    const MON_SAT = 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday'; // the organization's week off is Sunday
    const shiftOn = (...days) => days.map((n) => ({ employeeId: 'EM', date: d(`2026-01-${n}`) }));
    // Week of Jan 5: the off day was moved from Sunday to Wednesday (shifts Mon, Tue, Thu, Fri, Sat, Sun)
    const moved = computeRosterOffDays({ shifts: shiftOn('05', '06', '08', '09', '10', '11'), employeeIds: ['EM'], startKey: '2026-01-01', endKey: '2026-01-31' }).get('EM');
    check('moved week off: only the roster off (Wed 7) is off in that week', [...moved].join() === '2026-01-07');
    const movedFlags = buildDayFlags({ startKey: '2026-01-05', endKey: '2026-01-11', workDays: MON_SAT, offDays: moved });
    check('the organization Sunday is NOT counted again in a rostered week (Sun 11 works, Wed 7 is the off)', movedFlags.get('2026-01-07').working === false && !movedFlags.has('2026-01-11'));
    const orgOnly = buildDayFlags({ startKey: '2026-01-05', endKey: '2026-01-11', workDays: MON_SAT });
    check('a week with no roster still uses the organization off (Sunday)', orgOnly.get('2026-01-11').working === false && !orgOnly.has('2026-01-07'));
    check('January with one moved week: still 27 working days, not 26 (one off in that week, not two)', workingDaysInMonth('2026-01', MON_SAT, moved) === 27 && workingDaysInMonth('2026-01', MON_SAT) === 27);

    // A rostered week with no off day at all (7 shifts): the organization Sunday is not an off there
    const sevenShifts = computeRosterOffDays({ shifts: shiftOn('05', '06', '07', '08', '09', '10', '11'), employeeIds: ['EM'], startKey: '2026-01-01', endKey: '2026-01-31' }).get('EM');
    check('a rostered week with 7 shifts is listed, with no off day', sevenShifts && sevenShifts.size === 0 && sevenShifts.rostered.size === 7);
    check('that week has 7 working days (the organization Sunday does not apply)', workingDaysInMonth('2026-01', MON_SAT, sevenShifts) === 28);
    check('a plain Set of off days still works as before (no roster information)', workingDaysInMonth('2026-01', MON_SAT, new Set(['2026-01-07'])) === 26);

    // The same rule for an organization that has all 7 days as working days (roster gives the offs)
    check('all 7 organization days, week with a roster: the roster off is the only off', workingDaysInMonth('2026-01', ALL_DAYS, moved) === 30);

    // Monthly salary: the pay of a full month does not change with where the off day is; only the day rate does
    const sal = (offDays, payable) => monthlyPayForRange({
        employee: { id: 'EM', payRateType: 'MONTHLY', dailyRate: 0 }, structures: [S], workDays: MON_SAT, offDays,
        startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: () => ({ payableDays: payable, fullDays: payable, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, overtimeMinutes: 0, totalPay: 0, dailyRate: 0 })
    });
    check('moved off day: all 27 working days worked = the full salary', sal(moved, 27).gross === 22000, sal(moved, 27).gross);
    check('moved off day: one absent day cuts one day of 27 (22000 x 26 / 27 = 21185.19), not 26', sal(moved, 26).gross === 21185.19, sal(moved, 26).gross);

    // ---- loading from the database ----
    shifts = weekdaysOf('EM', FULL_MONTH_WEEKS); holidays = []; leaves = [];
    let map = await loadRosterOffDays('o1', ['EM', 'RI'], '2026-01-01', '2026-01-31');
    check('loadRosterOffDays reads the shifts', map.get('EM').size === 9 && !map.has('RI'));
    holidays = [{ date: d('2026-01-26') }]; // Monday holiday with a shift day removed
    shifts = shifts.filter(s => s.date.toISOString().slice(0, 10) !== '2026-01-26');
    map = await loadRosterOffDays('o1', ['EM'], '2026-01-01', '2026-01-31');
    check('loadRosterOffDays leaves a holiday without a shift alone', !map.get('EM').has('2026-01-26') && map.get('EM').size === 9);
    shifts = weekdaysOf('EM', FULL_MONTH_WEEKS); holidays = [];
    check('nobody to look up gives an empty map', (await loadRosterOffDays('o1', [], '2026-01-01', '2026-01-31')).size === 0);
    shiftFails = true;
    const warn = console.warn; let warned = 0; console.warn = () => { warned++; };
    check('a broken roster table falls back to no roster offs (and warns once)', (await loadRosterOffDays('o1', ['EM'], '2026-01-01', '2026-01-31')).size === 0 && warned === 1);
    await loadRosterOffDays('o1', ['EM'], '2026-01-01', '2026-01-31');
    check('the warning is only logged once', warned === 1);
    console.warn = warn; shiftFails = false;

    // ---- Monthly Attendance ----
    const data = await getMonthlyAttendance('o1', '2026-01', {}, { role: 'ADMIN', employeeId: 'A' });
    const emily = data.employees.find(e => e.id === 'EM'), ritesh = data.employees.find(e => e.id === 'RI');
    const status = (p, key) => p.days.find(x => x.date === key).status;
    check('Monthly Attendance: Emily Sat 10 and Sun 11 are WEEKOFF', status(emily, '2026-01-10') === 'WEEKOFF' && status(emily, '2026-01-11') === 'WEEKOFF');
    check('Monthly Attendance: Emily weekly offs are counted (9) and a weekday is not off', emily.summary.weekOffs === 9 && status(emily, '2026-01-09') === 'ABSENT');
    check('Monthly Attendance: Ritesh has no roster, so Sat 10 is a working day (not off)', status(ritesh, '2026-01-10') === 'ABSENT' && ritesh.summary.weekOffs === 0);
    check('Monthly Attendance: attendance percentage counts only Emily\'s working days', emily.summary.workingDays === 22 && ritesh.summary.workingDays === 31);

    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
