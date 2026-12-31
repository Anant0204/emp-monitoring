// One hour of a person costs the company: hourly-only, old daily rate, monthly salary, and a longer full day.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : (fail++, console.log('FAIL', name, info)); };

let employee, fullDayMinutes = 480, structures = [];
stub('config/db', {
    employee: { findUnique: async () => employee },
    organization: { findUnique: async () => ({ workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday', payrollSetting: { fullDayMinutes } }) },
    salaryStructure: { findMany: async () => structures },
});
const { hourlyCostOf } = require(root + 'utils/hourlyCost');
const { dayRateOf } = require(root + 'utils/dayPay');

(async () => {
    employee = { dailyRate: 0, hourlyRate: 100, payRateType: 'DAILY' };
    check('hourly rate only: one hour costs the hourly rate', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === 100);

    employee = { dailyRate: 800, hourlyRate: 0, payRateType: 'DAILY' };
    check('old daily rate only: day rate / 8 hours', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === 100);

    employee = { dailyRate: 800, hourlyRate: 50, payRateType: 'DAILY' };
    check('an old daily rate wins over a leftover hourly value', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === 100);

    employee = { dailyRate: 0, hourlyRate: 0, payRateType: 'DAILY' };
    check('no rate at all: no cost (null)', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === null);

    // March 2026 has 22 weekdays: 26000 / 22 / 8 = 147.73
    employee = { dailyRate: 0, hourlyRate: 0, payRateType: 'MONTHLY' };
    structures = [{ effectiveFrom: new Date('2026-01-01T00:00:00Z'), createdAt: new Date(), basic: 26000 }];
    check('monthly salary: gross / working days / full-day hours', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === 147.73, String(await hourlyCostOf('o1', 'e1', '2026-03-04')));

    fullDayMinutes = 540;
    check('a 9 hour full day makes the monthly hour cheaper (26000 / 22 / 9)', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === 131.31, String(await hourlyCostOf('o1', 'e1', '2026-03-04')));
    fullDayMinutes = 480;

    employee = { dailyRate: 0, hourlyRate: 0, payRateType: 'MONTHLY' };
    structures = [{ effectiveFrom: new Date('2026-06-01T00:00:00Z'), createdAt: new Date(), basic: 26000 }];
    check('monthly person whose salary starts later: no rate yet', (await hourlyCostOf('o1', 'e1', '2026-03-04')) === null);

    check('day rate of an hourly-only person = hourly x full-day hours', dayRateOf({ dailyRate: 0, hourlyRate: 125 }) === 1000 && dayRateOf({ hourlyRate: 100 }, { fullDayMinutes: 540 }) === 900);
    check('day rate: nothing set is 0', dayRateOf({}) === 0 && dayRateOf(null) === 0 && dayRateOf({ dailyRate: -5, hourlyRate: 'x' }) === 0);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
