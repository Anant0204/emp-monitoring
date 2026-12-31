// Overtime settings: on/off, rate, full and half day length, for day pay, monthly salary and the rules check.
const path = require('path');
const src = path.join(__dirname, '..', 'src') + '/';
const { calculateDayPay, cleanRules: cleanDayRules } = require(src + 'utils/dayPay');
const { calculateSalary, cleanRules, DEFAULT_RULES } = require(src + 'utils/salaryCalc');
const { rulesSchema } = require(src + 'modules/salary/salary.validation');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', name, info); } };

// One Monday, 10 hours worked, daily rate 800 (8 hours a day => 100 per hour)
const day = [{ date: '2026-03-02', minutes: 600 }];
const pay = (rules) => calculateDayPay(day, 800, rules);

const base = pay(undefined);
check('default: 2h overtime', base.overtimeMinutes === 120, base.overtimeMinutes);
check('default: 2h x 100 x 1.5 = 300', base.overtimePay === 300, base.overtimePay);
check('default: total = day + overtime', base.totalPay === 1100, base.totalPay);
check('null rules mean defaults', pay(null).overtimePay === 300);

const off = pay({ overtimeEnabled: false });
check('overtime off: no overtime minutes', off.overtimeMinutes === 0);
check('overtime off: no overtime pay', off.overtimePay === 0 && off.totalPay === 800, off.totalPay);
check('overtime off: the day is still a full day', off.fullDays === 1);

const two = pay({ overtimeMultiplier: 2 });
check('rate 2x: 2h x 100 x 2 = 400', two.overtimePay === 400, two.overtimePay);

const nine = pay({ fullDayMinutes: 540 });
check('9h full day: overtime is 1h', nine.overtimeMinutes === 60, nine.overtimeMinutes);
check('9h full day: hour rate is 800/9', nine.overtimePay === Math.round((800 / 9) * 1.5 * 100) / 100, nine.overtimePay);

const shortDay = calculateDayPay([{ date: '2026-03-02', minutes: 300 }], 800, { fullDayMinutes: 480, halfDayMinutes: 300 });
check('5h of an 8h day pays 0.625 of a day', shortDay.halfDays === 1 && shortDay.payableDays === 0.625);
const notHalf = calculateDayPay([{ date: '2026-03-02', minutes: 300 }], 800);
check('default: 5h is a half day too (4h limit)', notHalf.halfDays === 1);
const below = calculateDayPay([{ date: '2026-03-02', minutes: 250 }], 800, { halfDayMinutes: 300 });
check('the half day setting no longer changes the pay: 4h10m pays its part', Math.abs(below.payableDays - 250 / 480) < 1e-9);

check('bad multiplier falls back to 1.5', cleanDayRules({ overtimeMultiplier: 0.5 }).overtimeMultiplier === 1.5);
check('missing overtimeEnabled means on', cleanDayRules({}).overtimeEnabled === true && cleanDayRules(null).overtimeEnabled === true);
check('half day never longer than full', cleanDayRules({ fullDayMinutes: 300, halfDayMinutes: 600 }).halfDayMinutes === 300);

// Monthly salary: 26 000 over 26 working days = 1 000 a day, 8h => 125 an hour
const salary = (rules, overtimeMinutes = 120) => calculateSalary({ structure: { basic: 26000 }, rules, payableDays: 26, workingDays: 26, overtimeMinutes });
check('salary default overtime: 2h x 125 x 1.5 = 375', salary({}).overtimePay === 375, salary({}).overtimePay);
check('salary overtime off: 0', salary({ overtimeEnabled: false }).overtimePay === 0);
check('salary rate 2x: 500', salary({ overtimeMultiplier: 2 }).overtimePay === 500, salary({ overtimeMultiplier: 2 }).overtimePay);
check('salary 10h full day: 2h x 100 x 1.5 = 300', salary({ fullDayMinutes: 600 }).overtimePay === 300, salary({ fullDayMinutes: 600 }).overtimePay);

check('rules defaults carry the overtime fields', DEFAULT_RULES.overtimeEnabled === true && DEFAULT_RULES.overtimeMultiplier === 1.5 && DEFAULT_RULES.fullDayMinutes === 480 && DEFAULT_RULES.halfDayMinutes === 240);
check('rules from the database keep the overtime fields', cleanRules({ overtimeEnabled: false, overtimeMultiplier: 2, fullDayMinutes: 540, halfDayMinutes: 270 }).overtimeEnabled === false);

// The admin form
const ok = (body) => rulesSchema.safeParse(body).success;
check('valid overtime settings accepted', ok({ overtimeEnabled: false, overtimeMultiplier: 2, fullDayMinutes: 540, halfDayMinutes: 270 }));
check('rate below 1 refused', !ok({ overtimeMultiplier: 0.5 }));
check('rate above 5 refused', !ok({ overtimeMultiplier: 6 }));
check('full day under 1 hour refused', !ok({ fullDayMinutes: 30 }));
check('full day over 16 hours refused', !ok({ fullDayMinutes: 1000 }));
check('half day longer than full refused', !ok({ fullDayMinutes: 360, halfDayMinutes: 480 }));
check('overtimeEnabled must be true or false', !ok({ overtimeEnabled: 'yes' }));
check('only PF fields still accepted', ok({ pfEmployeeRate: 12 }));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
