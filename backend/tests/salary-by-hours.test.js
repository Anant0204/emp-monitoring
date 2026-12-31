// A monthly salary paid by the hour: Rs 20,000 a month, March 2026 (22 working days, 8 hour day).
//   per day = 20000 / 22 = 909.09, per hour = 909.09 / 8 = 113.64
// Every case is worked out by hand in the check name. Project time must never be part of pay.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'src') + path.sep;
const { calculateDayPay } = require(src + 'utils/dayPay');
const { calculateSalary, workingDaysInMonth } = require(src + 'utils/salaryCalc');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : (fail++, console.log('FAIL', name, info)); };

const WORK_DAYS = 'Monday,Tuesday,Wednesday,Thursday,Friday';
const month = '2026-03';
const wd = workingDaysInMonth(month, WORK_DAYS);
const structure = { basic: 20000 };
const hours = (h) => Math.round(h * 60);

// Every day of March 2026: weekdays are working days, Saturday and Sunday are weekly offs
const dates = Array.from({ length: 31 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`);
const isWeekend = (d) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
// `change` maps a date to what happened that day (minutes and flags); every other working day is a normal 8 hour day
const monthOf = (change = {}) => dates.map((date) => {
    if (change[date]) return { date, ...(isWeekend(date) ? { working: false } : {}), ...change[date] };
    return isWeekend(date) ? { date, minutes: 0, working: false } : { date, minutes: hours(8) };
});
const salaryFor = (change) => {
    const day = calculateDayPay(monthOf(change), 0);
    return { day, sal: calculateSalary({ structure, payableDays: day.payableDays, workingDays: wd, overtimeMinutes: day.overtimeMinutes }) };
};
const gross = (change) => salaryFor(change).sal.grossEarned;

check('March 2026 has 22 working days', wd === 22);
const base = calculateSalary({ structure, payableDays: 22, workingDays: wd });
check('per day = 20000 / 22 = 909.09', base.dailyRate === 909.09, base.dailyRate);
check('per hour = 909.09 / 8 = 113.64 (one hour of an 8 hour day)', Math.round((base.dailyRate / 8) * 100) / 100 === 113.64);

// Wednesday 4 March, Thursday 5 March and Friday 6 March are used below
check('every working day worked 8 hours: the full 20,000', gross({}) === 20000, gross({}));
check('paid holiday on a working day (nobody works): still 20,000', gross({ '2026-03-04': { minutes: 0, holiday: 'PAID' } }) === 20000);
check('paid leave day: still 20,000', gross({ '2026-03-04': { minutes: 0, leave: true } }) === 20000);
check('half day paid leave + 4 hours worked: still 20,000', gross({ '2026-03-04': { minutes: hours(4), halfLeave: 'PAID' } }) === 20000);
check('half day paid leave + 0 hours worked: loses half a day (21.5 / 22 x 20000 = 19545.45)', gross({ '2026-03-04': { minutes: 0, halfLeave: 'PAID' } }) === 19545.45, gross({ '2026-03-04': { minutes: 0, halfLeave: 'PAID' } }));
check('unpaid leave day: 21 / 22 x 20000 = 19090.91', gross({ '2026-03-04': { minutes: 0, unpaidLeave: true } }) === 19090.91, gross({ '2026-03-04': { minutes: 0, unpaidLeave: true } }));
check('one absent day (0 hours): 21 / 22 x 20000 = 19090.91', gross({ '2026-03-04': { minutes: 0 } }) === 19090.91);
check('two absent days: 20 / 22 x 20000 = 18181.82', gross({ '2026-03-04': { minutes: 0 }, '2026-03-05': { minutes: 0 } }) === 18181.82, gross({ '2026-03-04': { minutes: 0 }, '2026-03-05': { minutes: 0 } }));
check('a 5 hour day pays 5/8 of a day (21.625 / 22 x 20000 = 19659.09)', gross({ '2026-03-04': { minutes: hours(5) } }) === 19659.09, gross({ '2026-03-04': { minutes: hours(5) } }));
check('a 2 hour day pays 2/8 of a day (21.25 / 22 x 20000 = 19318.18)', gross({ '2026-03-04': { minutes: hours(2) } }) === 19318.18, gross({ '2026-03-04': { minutes: hours(2) } }));

// A paid holiday that is worked is still one day of pay (the hours over the full day are overtime)
const holidayWorked = salaryFor({ '2026-03-04': { minutes: hours(8), holiday: 'PAID' } });
check('paid holiday that is worked for 8 hours: one day, not two', holidayWorked.day.payableDays === 22 && holidayWorked.sal.grossEarned === 20000);

// Work on a weekly off: paid on top, at the day rate (8 hours = one extra day = 909.09)
const sunday = salaryFor({ '2026-03-07': { minutes: hours(8) } });
check('8 hours on a weekly off (Saturday): 20000 + one extra day 909.09 = 20909.09', sunday.sal.grossEarned === 20909.09, sunday.sal.grossEarned);
const sundayShort = salaryFor({ '2026-03-07': { minutes: hours(4) } });
check('4 hours on a weekly off: 20000 + half a day 454.55 = 20454.55', sundayShort.sal.grossEarned === 20454.55, sundayShort.sal.grossEarned);

// Overtime: the hours over the full day, at the hourly rate x 1.5. 10 hours = 2 overtime hours = 2 x 113.64 x 1.5 = 340.91
const overtime = salaryFor({ '2026-03-04': { minutes: hours(10) } });
check('a 10 hour day: 2 overtime hours', overtime.day.overtimeMinutes === 120);
check('overtime pay = 2 x (909.09 / 8) x 1.5 = 340.91, gross 20340.91', overtime.sal.overtimePay === 340.91 && overtime.sal.grossEarned === 20340.91, `${overtime.sal.overtimePay} ${overtime.sal.grossEarned}`);

// A 9 hour company day: the hourly rate is lower (909.09 / 9 = 101.01) and 9 hours is a full day
const nine = (change) => {
    const day = calculateDayPay(monthOf(change), 0, { fullDayMinutes: 540 });
    return calculateSalary({ structure, payableDays: day.payableDays, workingDays: wd, overtimeMinutes: day.overtimeMinutes, fullDayMinutes: 540 });
};
const allNine = Object.fromEntries(dates.filter((d) => !isWeekend(d)).map((d) => [d, { minutes: hours(9) }]));
check('company day of 9 hours: 22 days of 9 hours = 20,000, no overtime', nine(allNine).grossEarned === 20000 && nine(allNine).overtimePay === 0);
const nineShort = Object.fromEntries(dates.filter((d) => !isWeekend(d)).map((d) => [d, { minutes: hours(9) }]));
nineShort['2026-03-04'] = { minutes: hours(6) };
check('company day of 9 hours: a 6 hour day pays 6/9 of a day (21.667 / 22 x 20000 = 19696.97)', nine(nineShort).grossEarned === 19696.97, nine(nineShort).grossEarned);

// Pay is made of login hours only. Project time must not be read by any pay calculation.
const read = (rel) => fs.readFileSync(src + rel, 'utf8');
const payFiles = ['utils/dayPay.js', 'utils/salaryCalc.js', 'utils/monthlyPay.js', 'modules/payroll/payroll.service.js', 'modules/timesheets/timesheets.service.js', 'modules/salary/salary.service.js'];
check('no pay calculation reads project time (login hours are the only base)', payFiles.every((f) => !/projectTimeEntry|projectTime\./i.test(read(f))), payFiles.filter((f) => /projectTimeEntry|projectTime\./i.test(read(f))).join());
const same = JSON.stringify(salaryFor({ '2026-03-04': { minutes: hours(5) } }).sal) === JSON.stringify(salaryFor({ '2026-03-04': { minutes: hours(5), projectMinutes: hours(12) } }).sal);
check('extra project minutes on a day change nothing in the pay', same);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
