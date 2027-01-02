// The lower cards of the dashboard (workload, teams, heatmap, timeline) must show the same hours as the cards at the top.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const PEOPLE = [
    { id: 'clay', fullName: 'Clay', role: 'EMPLOYEE', teamId: 't1', team: { id: 't1', name: 'Design' }, shifts: [] },
    { id: 'emily', fullName: 'Emily', role: 'EMPLOYEE', teamId: 't1', team: { id: 't1', name: 'Design' }, shifts: [] },
    { id: 'sam', fullName: 'Sam', role: 'EMPLOYEE', teamId: null, team: null, shifts: [] },
];
let db;
const reset = () => { db = { logs: [], apps: [], manual: [], attendance: [] }; };
const has = (filter, id) => !filter || filter === id || (filter.in || []).includes(id);
const fits = (value, rule) => (rule === null ? value === null
    : value !== null && (!rule.gte || value >= rule.gte) && (!rule.gt || value > rule.gt) && (!rule.lt || value < rule.lt));
const matches = (row, where) => has(where.employeeId, row.employeeId)
    && ['timestamp', 'startTime', 'endTime', 'clockIn', 'clockOut'].every((key) => !(key in where) || fits(row[key], where[key]))
    && (!where.activityType || where.activityType === row.activityType)
    && (!where.OR || where.OR.some((part) => matches(row, part)));
const table = (key) => ({ findMany: async ({ where }) => db[key].filter((row) => matches(row, where)) });
stub('config/db', {
    organization: { findUnique: async () => ({ timeZone: 'UTC+5:30 (IST)' }) },
    activityLog: table('logs'), appUsageLog: table('apps'), manualTime: table('manual'), attendance: table('attendance'),
    employee: { findMany: async ({ where }) => PEOPLE.filter((p) => has(where.id, p.id) && (!where.teamId || where.teamId === p.teamId)) },
});
stub('utils/attendanceSession', { processAllStaleSessions: async () => {} });

const analytics = require(path.join(root, 'modules/analytics/analytics.service'));
const dashboard = require(path.join(root, 'modules/dashboard/dashboard.service'));

let pass = 0, fail = 0;
const check = (name, ok, info) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info)); };

const DAY = '2026-12-31';
const at = (time, day = DAY) => new Date(`${day}T${time}:00+05:30`);
const log = (employeeId, activityType, productivity, time, minutes, appWebsite = 'Figma', day = DAY) =>
    ({ employeeId, activityType, productivity, duration: minutes * 60, timestamp: at(time, day), appWebsite });
const login = (employeeId, from, to, day = DAY) =>
    ({ employeeId, clockIn: at(from, day), clockOut: to && at(to, day), duration: 0, employee: { status: 'OFFLINE' } });
const insights = (options = {}) => analytics.getTimeChampInsights('o1', { startDate: DAY, endDate: DAY, ...options });
const close = (a, b) => Math.abs(a - b) <= 0.02;

(async () => {
    // 91 minutes at work, 32 of them idle. The clock-in button and the agent both write a log of the same time.
    reset();
    db.attendance = [login('clay', '10:00', '11:31')];
    db.logs = [
        log('clay', 'ACTIVE', 'PRODUCTIVE', '10:00', 91, 'Work Session'),
        log('clay', 'ACTIVE', 'NEUTRAL', '10:00', 59),
        log('clay', 'ACTIVE', 'NEUTRAL', '10:00', 59),
        log('clay', 'IDLE', 'UNPRODUCTIVE', '10:59', 32),
    ];
    let top = await dashboard.calculateMetrics('o1', null, null, DAY, DAY);
    let r = await insights();
    const clay = (x) => x.workloadBalance.employees.find((e) => e.id === 'clay');
    const strip = (x) => x.shiftTimeline.rows.find((e) => e.id === 'clay');
    check('top card shows 1.52 h', top.totalWorkHours === 1.52, top.totalWorkHours);
    check('workload shows the same hours', clay(r).loggedHours === 1.52 && clay(r).utilizationPct === 19, clay(r));
    check('timeline shows the same hours', strip(r).totalHours === 1.52, strip(r));
    const team = r.departmentComparison.find((d) => d.id === 't1');
    check('team shows the same hours and both members', team.totalHours === 1.52 && team.memberCount === 2
        && close(team.productiveHours + team.neutralHours + team.unproductiveHours, 1.52), team);
    const row = r.hourlyHeatmap.rows.find((d) => d.date === DAY);
    check('heatmap adds up to the same hours, one person never has more than 1 h in an hour',
        close(row.cells.reduce((s, c) => s + c.totalHours, 0), 1.52) && row.cells.every((c) => c.totalHours <= 1), row.cells);
    check('heatmap shows the last 7 days', r.hourlyHeatmap.rows.length === 7 && r.hourlyHeatmap.rows[6].date === DAY);
    check('hours and clock times are on the clock of the organization', strip(r).clockIn === '10:00 AM' && strip(r).clockOut === '11:31 AM'
        && strip(r).slots.find((s) => s.hour === 10).activeMins === 59 && strip(r).slots.find((s) => s.hour === 11).idleMins === 31, strip(r));
    check('the log of the clock-in button is not an app', r.appBreakdown.topApps.every((a) => a.name !== 'Work Session'), r.appBreakdown.topApps);

    // A break is not work
    reset();
    db.attendance = [login('clay', '10:00', '14:00')];
    db.logs = [log('clay', 'BREAK', 'NEUTRAL', '12:00', 60), log('clay', 'ACTIVE', 'PRODUCTIVE', '10:00', 120)];
    db.apps = [{ employeeId: 'clay', appName: 'Figma', productivity: 'PRODUCTIVE', duration: 7200, timestamp: at('10:00') }];
    db.manual = [{ employeeId: 'sam', startTime: at('15:00'), endTime: at('17:00') }];
    top = await dashboard.calculateMetrics('o1', null, null, DAY, DAY);
    r = await insights();
    check('break is taken off', clay(r).loggedHours === 3 && strip(r).totalHours === 3 && strip(r).slots.find((s) => s.hour === 12).status === 'break', clay(r));
    check('all people together give the total of the top card', top.totalWorkHours === 5
        && r.workloadBalance.employees.reduce((s, e) => s + e.loggedHours, 0) === 5 && r.departmentComparison.reduce((s, d) => s + d.totalHours, 0) === 5);
    const cells = r.hourlyHeatmap.rows[6].cells;
    check('productive only where the computer said so, unknown without data', cells.find((c) => c.hour === 10).productivityPct === 100
        && cells.find((c) => c.hour === 13).productivityPct === null, cells);
    check('app time comes from the app log', r.appBreakdown.summary.totalSec === 7200);

    // Filters and ranges
    r = await insights({ employeeId: 'clay', isEmployeeView: true });
    check('an employee sees only their own rows', r.workloadBalance.employees.length === 1 && r.shiftTimeline.rows.length === 1
        && r.departmentComparison.length === 0);
    db.attendance.push(login('clay', '10:00', '12:00', '2026-12-28'));
    r = await insights();
    check('other days of the heatmap do not enter the totals of the day', clay(r).loggedHours === 3
        && close(r.hourlyHeatmap.rows.find((d) => d.date === '2026-12-28').cells.reduce((s, c) => s + c.totalHours, 0), 2));
    r = await insights({ startDate: '2026-12-01' });
    top = await dashboard.calculateMetrics('o1', 'clay', null, '2026-12-01', DAY);
    check('a month: same total, 14 days of heatmap', clay(r).loggedHours === 5 && top.totalWorkHours === 5
        && r.hourlyHeatmap.rows.length === 14 && r.workloadBalance.rangeDays === 31, clay(r));

    // Forgotten open session
    reset();
    db.attendance = [login('clay', '10:00', null, '2020-01-01'), { ...login('clay', '10:00', null), clockIn: new Date(Date.now() - 60000) }];
    r = await insights({ startDate: '2020-01-02', endDate: '2020-01-02' });
    check('a forgotten open session is not live on an old day', strip(r).clockIn === null && strip(r).totalHours === 0, strip(r));

    reset();
    r = await insights();
    check('no data gives zero everywhere', clay(r).loggedHours === 0 && strip(r).clockOut === null && r.departmentComparison[0].productivityPct === null);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
