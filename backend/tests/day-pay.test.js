// Pay follows the hours worked (part of a full day), no overtime here, rounding, and use with the real daily breakdown.
const path = require('path');
const src = path.join(__dirname, '..', 'src', 'utils') + path.sep;
const { dayValue, calculateDayPay, dailyMinutesInRange } = require(src + 'dayPay');
const { buildDailyBreakdown } = require(src + 'timesheetCalc');

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const hours = (h) => h * 60;

check('no time pays nothing', dayValue(0) === 0);
check('pay follows the hours: 4h is half, 2h is a quarter, 5h is 0.625', dayValue(hours(4)) === 0.5 && dayValue(hours(2)) === 0.25 && dayValue(hours(5)) === 0.625);
check('just under a full day pays just under a day', dayValue(hours(8) - 1) < 1 && dayValue(hours(8) - 1) > 0.99);
check('8 hours is a full day', dayValue(hours(8)) === 1);
check('no overtime: 12 hours is still one day', dayValue(hours(12)) === 1);
check('bad minutes pay nothing', [NaN, undefined, null, -30, 'abc'].every(v => dayValue(v) === 0));
check('rules can be changed: a 6h day is full', dayValue(hours(6), { fullDayMinutes: 360, halfDayMinutes: 180 }) === 1);
check('a 9h full day: 6h pays two thirds', Math.abs(dayValue(hours(6), { fullDayMinutes: 540 }) - 2 / 3) < 1e-9);
check('the half day setting no longer changes the pay', dayValue(hours(5), { fullDayMinutes: 480, halfDayMinutes: 120 }) === dayValue(hours(5), { fullDayMinutes: 480, halfDayMinutes: 400 }));

const month = [
    ...Array.from({ length: 22 }, (_, i) => ({ date: `d${i}`, minutes: hours(8) })),
    { date: 'half', minutes: hours(5) },
    { date: 'short', minutes: hours(2) }
];
let pay = calculateDayPay(month, 1000);
check('22 full days and 2 part days', pay.fullDays === 22 && pay.halfDays === 2 && pay.payableDays === 22.875);
check('pay is days times the rate (5h = 0.625, 2h = 0.25)', pay.totalPay === 22875);
check('rate with paise is rounded to 2 places', calculateDayPay([{ date: 'a', minutes: hours(4) }], 333.33).totalPay === 166.67);
check('no rate means no pay', calculateDayPay(month, 0).totalPay === 0 && calculateDayPay(month, -5).totalPay === 0 && calculateDayPay(month, 'x').totalPay === 0);
check('no days means no pay', calculateDayPay([], 1000).totalPay === 0 && calculateDayPay(undefined, 1000).payableDays === 0);

// With the real breakdown: Monday 2026-01-05 (UTC)
const at = (day, h) => new Date(`2026-01-0${day}T${String(h).padStart(2, '0')}:00:00Z`);
const week = (attendance, breaks = []) => buildDailyBreakdown(attendance, [], breaks, '2026-01-05');
const worked = (days) => calculateDayPay(days, 1000);
let days = week([{ clockIn: at(5, 9), clockOut: at(5, 17) }, { clockIn: at(6, 9), clockOut: at(6, 14) }, { clockIn: at(7, 9), clockOut: at(7, 11) }]);
pay = worked(days);
check('week: 8h, 5h and 2h = 1.875 days', pay.fullDays === 1 && pay.halfDays === 2 && pay.totalPay === 1875);

days = week([{ clockIn: at(5, 9), clockOut: at(5, 18) }], [{ startTime: at(5, 13), endTime: at(5, 14) }]);
check('9h with a 1h break is 8h: full day', worked(days).fullDays === 1);
days = week([{ clockIn: at(5, 9), clockOut: at(5, 17) }], [{ startTime: at(5, 13), endTime: at(5, 14) }]);
check('8h with a 1h break is 7h: pays 7 of 8 hours', worked(days).halfDays === 1 && worked(days).totalPay === 875);
days = week([{ clockIn: at(5, 9), clockOut: at(5, 13) }, { clockIn: at(5, 12), clockOut: at(5, 17) }]);
check('overlapping sessions are not counted twice', worked(days).fullDays === 1 && days[0].minutes === hours(8));

// A range that crosses two weeks (Mon 2026-01-05 is a Monday)
const range = dailyMinutesInRange({
    attendance: [{ clockIn: at(7, 9), clockOut: at(7, 17) }, { clockIn: new Date('2026-01-13T09:00:00Z'), clockOut: new Date('2026-01-13T14:00:00Z') }],
    startKey: '2026-01-07',
    endKey: '2026-01-14'
});
check('range covers every day, even across weeks', range.length === 8 && range[0].date === '2026-01-07' && range[7].date === '2026-01-14');
check('range keeps only worked days with minutes', range.filter(d => d.minutes > 0).length === 2);
check('range pay across two weeks (8h and 5h)', calculateDayPay(range, 1000).totalPay === 1625);
check('range outside the dates is ignored', dailyMinutesInRange({ attendance: [{ clockIn: at(5, 9), clockOut: at(5, 17) }], startKey: '2026-01-07', endKey: '2026-01-08' }).every(d => d.minutes === 0));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
