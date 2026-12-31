// Project time against login time: a day with more project time than login time gives a warning (nothing is blocked).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : (fail++, console.log('FAIL', name, info)); };

const at = (day, hour, minute = 0) => new Date(Date.UTC(2026, 2, day, hour, minute));
let attendance = [], manual = [], breaks = [];
const inList = (list, where) => list.filter((r) => !where.employeeId || !where.employeeId.in || where.employeeId.in.includes(r.employeeId));
stub('config/db', {
    organization: { findUnique: async () => ({ timeZone: 'UTC' }) },
    attendance: { findMany: async ({ where }) => inList(attendance, where) },
    manualTime: { findMany: async ({ where }) => inList(manual, where) },
    activityLog: { findMany: async ({ where }) => inList(breaks, where) },
});
const { daysOverLogin } = require(root + 'utils/projectTimeCheck');

const row = (employeeId, day, hours, name = 'Asha') => ({ employeeId, date: new Date(Date.UTC(2026, 2, day)), duration: Math.round(hours * 3600), employee: { fullName: name } });
const session = (employeeId, day, from, to) => ({ employeeId, clockIn: at(day, from), clockOut: at(day, to), date: new Date(Date.UTC(2026, 2, day)) });

(async () => {
    attendance = [session('e1', 4, 9, 17)];
    let w = await daysOverLogin('o1', [row('e1', 4, 8)]);
    check('project time equal to login time: no warning', w.length === 0, JSON.stringify(w));

    w = await daysOverLogin('o1', [row('e1', 4, 9)]);
    check('9h of project time on 8h of login: warning with both numbers', w.length === 1 && w[0].projectMinutes === 540 && w[0].loginMinutes === 480 && w[0].date === '2026-03-04' && w[0].employeeName === 'Asha', JSON.stringify(w));

    w = await daysOverLogin('o1', [row('e1', 4, 8 + 3 / 60)]);
    check('a few minutes over (3 min) is not a warning', w.length === 0, JSON.stringify(w));

    w = await daysOverLogin('o1', [row('e1', 4, 4), row('e1', 4, 4.5)]);
    check('several entries of one day are added together (8.5h on 8h of login)', w.length === 1 && w[0].projectMinutes === 510, JSON.stringify(w));

    w = await daysOverLogin('o1', [row('e2', 5, 3, 'Ravi')]);
    check('no login at all on that day: warning with 0 login minutes', w.length === 1 && w[0].loginMinutes === 0 && w[0].employeeName === 'Ravi', JSON.stringify(w));

    breaks = [{ employeeId: 'e1', timestamp: at(4, 13), duration: 3600, activityType: 'BREAK' }];
    w = await daysOverLogin('o1', [row('e1', 4, 8)]);
    check('a one hour break is taken out of the login time (7h login, 8h project)', w.length === 1 && w[0].loginMinutes === 420, JSON.stringify(w));
    breaks = [];

    attendance = [session('e1', 4, 9, 17), session('e2', 5, 9, 12)];
    w = await daysOverLogin('o1', [row('e1', 4, 8), row('e2', 5, 3, 'Ravi'), row('e2', 5, 1, 'Ravi')]);
    check('each person is compared with their own login time', w.length === 1 && w[0].employeeId === 'e2' && w[0].projectMinutes === 240 && w[0].loginMinutes === 180, JSON.stringify(w));

    check('no rows: nothing to check', (await daysOverLogin('o1', [])).length === 0);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
