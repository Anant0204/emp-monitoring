// Days follow the organization's time zone (IST), so early-morning shifts are not split at 5:30 AM.
const path = require('path');
const src = path.join(__dirname, '..', 'src', 'utils') + path.sep;
const { tzOffsetMinutes } = require(src + 'orgTime');
const { buildDailyBreakdown } = require(src + 'timesheetCalc');
const { calculateDayPay, dailyMinutesInRange } = require(src + 'dayPay');

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

check('UTC and empty give 0', tzOffsetMinutes('UTC') === 0 && tzOffsetMinutes('') === 0 && tzOffsetMinutes(undefined) === 0);
check('Asia/Kolkata is +330', tzOffsetMinutes('Asia/Kolkata') === 330);
check('UTC+05:30 text is +330', tzOffsetMinutes('UTC+05:30') === 330 && tzOffsetMinutes('GMT+5') === 300);
check('negative offsets work', tzOffsetMinutes('UTC-08:00') === -480);
check('labels saved by Organization settings work', tzOffsetMinutes('UTC+5:30 (IST)') === 330 && tzOffsetMinutes('UTC-8:00 (PST)') === -480 && tzOffsetMinutes('UTC+0:00 (GMT)') === 0 && tzOffsetMinutes('UTC+8 (SGT)') === 480);
check('unknown zone gives 0', tzOffsetMinutes('Not/AZone') === 0);

// Wednesday 2026-01-07, 4:00 AM to 1:00 PM IST = Tue 22:30Z to Wed 07:30Z
const att = [{ id: 'a', clockIn: new Date('2026-01-06T22:30:00Z'), clockOut: new Date('2026-01-07T07:30:00Z') }];
const utc = buildDailyBreakdown(att, [], [], '2026-01-05', Date.now(), 0);
const ist = buildDailyBreakdown(att, [], [], '2026-01-05', Date.now(), 330);
const m = (days, d) => days.find(x => x.date === d).minutes;

check('UTC days split the shift 1.5h / 7.5h', m(utc, '2026-01-06') === 90 && m(utc, '2026-01-07') === 450);
check('UTC split pays each day by its hours (1.5h + 7.5h)', calculateDayPay(utc, 1000).totalPay === 1125);
check('IST days keep the shift on Wednesday (9h)', m(ist, '2026-01-07') === 540 && m(ist, '2026-01-06') === 0);
// 9h = one full day plus 1h overtime (1000 / 8 x 1.5 = 187.50)
check('IST pays a full day (and one hour of overtime)', calculateDayPay(ist, 1000).payableDays === 1 && calculateDayPay(ist, 1000).totalPay === 1187.5);
check('default offset is unchanged UTC days', JSON.stringify(buildDailyBreakdown(att, [], [], '2026-01-05')) === JSON.stringify(utc));

// A normal 9 to 6 IST day is the same either way (03:30Z - 12:30Z)
const day = [{ id: 'b', clockIn: new Date('2026-01-08T03:30:00Z'), clockOut: new Date('2026-01-08T12:30:00Z') }];
check('normal day shift is the same in both', m(buildDailyBreakdown(day, [], [], '2026-01-05', Date.now(), 330), '2026-01-08') === 540 && m(buildDailyBreakdown(day, [], [], '2026-01-05', Date.now(), 0), '2026-01-08') === 540);

// A break is cut at IST midnight too, and the range helper passes the offset through
const r = dailyMinutesInRange({ attendance: att, startKey: '2026-01-06', endKey: '2026-01-07', nowMs: Date.now(), offsetMinutes: 330 });
check('range helper uses the offset', r.find(d => d.date === '2026-01-07').minutes === 540);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
