// Locks the hours formula (utils/workedTime) that the dashboard, the employee list, the activity
// summary and the AI module share, so a change in these numbers must be a deliberate one.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let db, queries;
const PEOPLE = ['e1', 'e2', 'e3'].map((id) => ({ id, organizationId: 'o1', fullName: `Person ${id}`, status: 'ACTIVE', role: 'EMPLOYEE', team: { name: 'Dev' } }));
const reset = () => { db = { logs: [], manual: [], attendance: [], timeZone: 'UTC+5:30 (IST)' }; queries = {}; };
const inScope = (where, row) => !where.employeeId || where.employeeId === row.employeeId || (where.employeeId.in || []).includes(row.employeeId);
const table = (name, key, match) => ({
    findMany: async ({ where }) => { queries[name] = where; return db[key].filter((row) => inScope(where, row) && match(where, row)); },
    findFirst: async () => null, count: async () => 0,
});
const logMatch = (where, row) => where.OR.some((part) => (!part.activityType || part.activityType === row.activityType)
    && row.timestamp >= part.timestamp.gte && row.timestamp < part.timestamp.lt);
stub('config/db', {
    organization: { findUnique: async () => ({ timeZone: db.timeZone }) },
    activityLog: table('activity', 'logs', logMatch),
    manualTime: table('manual', 'manual', (where, row) => row.startTime < where.startTime.lt && row.endTime > where.endTime.gt),
    attendance: table('attendance', 'attendance', (where, row) => !row.clockOut
        || (row.clockIn < where.OR[0].clockIn.lt && row.clockOut > where.OR[0].clockOut.gt)),
    employee: {
        findMany: async ({ where, include }) => PEOPLE.filter((p) => !where.id || where.id.in.includes(p.id))
            .map((p) => ({ ...p, ...(include?.attendance && { attendance: [], activityLogs: [], liveActivities: [], tasks: [], shifts: [] }) })),
        findUnique: async () => ({ organizationId: 'o1' }),
    },
    team: { findMany: async () => [] },
});
stub('utils/attendanceSession', { processAllStaleSessions: async () => {} });

const dashboard = require(path.join(root, 'modules/dashboard/dashboard.service'));
const employeesService = require(path.join(root, 'modules/employees/employees.service'));
const activityService = require(path.join(root, 'modules/activity/activity.service'));
const { buildRange } = require(path.join(root, 'utils/workedTime'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const HOUR = 3600;
// A clock time in India
const at = (time, day = '2026-01-05') => new Date(`${day}T${time}:00+05:30`);
const log = (activityType, productivity, time, duration, extra = {}) =>
    ({ employeeId: 'e1', activityType, productivity, duration, timestamp: at(time), appWebsite: 'App', ...extra });
const login = (from, to, extra = {}) =>
    ({ employeeId: 'e1', clockIn: at(from), clockOut: to && at(to), duration: 0, employee: { status: 'OFFLINE' }, ...extra });
const manual = (from, to, extra = {}) => ({ employeeId: 'e1', startTime: at(from), endTime: at(to), ...extra });
const run = (employeeId = 'e1', teamId = null, role = null, day = '2026-01-05') =>
    dashboard.calculateMetrics('o1', employeeId, teamId, day, day, role);
const same = (m, active, idle, rest, manualTime, work, utilization) => {
    const r = m.rawSeconds;
    return r.activeTime === active && r.idleTime === idle && r.breakTime === rest && r.manualTime === manualTime
        && r.workTime === work && m.utilization === utilization;
};

(async () => {
    check('dashboard functions still exported', ['getAdminDashboard', 'getManagerDashboard', 'getEmployeeDashboard', 'calculateMetrics']
        .every(name => typeof dashboard[name] === 'function'));

    reset();
    let m = await run();
    check('no data gives zero and no utilisation', same(m, 0, 0, 0, 0, 0, null));

    const normalDay = () => {
        reset();
        db.attendance = [login('10:00', '17:00', { duration: 6.5 * HOUR })];
        db.logs = [
            log('ACTIVE', 'PRODUCTIVE', '10:00', 7 * HOUR, { appWebsite: 'Work Session' }),
            log('BREAK', 'NEUTRAL', '13:00', HOUR / 2),
            log('IDLE', 'UNPRODUCTIVE', '15:00', HOUR),
            log('ACTIVE', 'PRODUCTIVE', '10:00', 2 * HOUR),
            log('ACTIVE', 'UNPRODUCTIVE', '12:00', HOUR),
        ];
    };
    normalDay();
    m = await run();
    check('normal day: break is taken off once and is not work', same(m, 5.5 * HOUR, HOUR, HOUR / 2, 0, 6.5 * HOUR, 85));
    check('only reported apps are productive, the rest is neutral', m.rawSeconds.productiveTime === 2 * HOUR
        && m.rawSeconds.unproductiveTime === 2 * HOUR && m.rawSeconds.neutralTime === 2.5 * HOUR);

    reset();
    db.manual = [manual('09:00', '16:16')];
    m = await run();
    check('manual only: shown as manual, no utilisation', same(m, 0, 0, 0, 26160, 26160, null) && m.rawSeconds.productiveTime === 0);

    normalDay();
    db.manual = [manual('16:00', '19:00')];
    m = await run();
    check('manual time inside the login is not counted twice', same(m, 5.5 * HOUR, HOUR, HOUR / 2, 2 * HOUR, 8.5 * HOUR, 85));

    reset();
    db.attendance = [login('10:00', '12:00')];
    db.logs = [log('ACTIVE', 'PRODUCTIVE', '10:00', 2 * HOUR, { appWebsite: 'Work Session' })];
    m = await run();
    check('login without computer data has hours but no utilisation', same(m, 2 * HOUR, 0, 0, 0, 2 * HOUR, null));

    reset();
    db.logs = [log('ACTIVE', 'NEUTRAL', '10:00', HOUR), log('IDLE', 'UNPRODUCTIVE', '11:00', HOUR)];
    m = await run();
    check('without a login the computer reports count', same(m, HOUR, HOUR, 0, 0, 2 * HOUR, 50));

    reset();
    db.attendance = [login('09:00', '10:00')];
    db.logs = [log('ACTIVE', 'PRODUCTIVE', '08:00', HOUR), log('ACTIVE', 'UNPRODUCTIVE', '09:00', HOUR)];
    m = await run();
    check('logs outside the login are ignored', same(m, HOUR, 0, 0, 0, HOUR, 100) && m.rawSeconds.productiveTime === 0);

    reset();
    db.attendance = [login('09:00', '12:00')];
    db.logs = [log('IDLE', 'UNPRODUCTIVE', '10:10', 600, { appWebsite: 'Away from Computer (Idle)' }), log('IDLE', 'UNPRODUCTIVE', '10:00', 600)];
    m = await run();
    check('the same idle minutes reported twice count once', m.rawSeconds.idleTime === 600);

    // Night shift 22:00 to 02:00, with a break over midnight
    reset();
    db.attendance = [login('22:00', '02:00', { clockIn: at('22:00', '2026-01-04'), clockOut: at('02:00') })];
    db.logs = [log('BREAK', 'NEUTRAL', '23:45', HOUR / 2, { timestamp: at('23:45', '2026-01-04') })];
    m = await run();
    check('a session from yesterday counts from midnight', same(m, 1.75 * HOUR, 0, HOUR / 4, 0, 1.75 * HOUR, null));
    m = await run('e1', null, null, '2026-01-04');
    check('its first part stays on yesterday', same(m, 1.75 * HOUR, 0, HOUR / 4, 0, 1.75 * HOUR, null));
    check('no session, no carry over to the next day', (await run('e1', null, null, '2026-01-06')).rawSeconds.workTime === 0);

    // The day belongs to the organization's clock: 01:00 in India is still the day before in UTC
    reset();
    db.attendance = [login('01:00', '03:00')];
    check('day in the time zone of the organization', (await run()).rawSeconds.workTime === 2 * HOUR);
    db.timeZone = 'UTC';
    check('the same session with a UTC organization is the day before', (await run()).rawSeconds.workTime === 0
        && (await run('e1', null, null, '2026-01-04')).rawSeconds.workTime === 2 * HOUR);
    const summer = buildRange('2026-03-08', '2026-03-08', 'America/New_York').days[0];
    check('day with a clock change has 23 hours', summer.end - summer.start === 23 * HOUR * 1000);

    // Two people: percentages come from the people with computer data only
    normalDay();
    db.attendance.push({ ...login('10:00', '20:00'), employeeId: 'e2' });
    db.manual = [{ ...manual('10:00', '12:00'), employeeId: 'e3' }];
    m = await run(null);
    check('team totals are the sum of the people', same(m, 15.5 * HOUR, HOUR, HOUR / 2, 2 * HOUR, 18.5 * HOUR, 85));

    // Live sessions. Everything is relative to now, so it runs at any time of the day.
    reset();
    const now = Date.now();
    const ago = (sec) => new Date(now - sec * 1000);
    const today = buildRange(null, null, db.timeZone, now);
    const sinceMidnight = Math.floor((now - today.start) / 1000);
    const near = (a, b) => Math.abs(a - b) <= 5;
    db.attendance = [
        { employeeId: 'e1', clockIn: ago(30 * HOUR), clockOut: null, employee: { status: 'ACTIVE' } },
        { employeeId: 'e1', clockIn: ago(200 * HOUR), clockOut: null, employee: { status: 'ACTIVE' } },
    ];
    db.logs = [log('ACTIVE', 'PRODUCTIVE', '10:00', 60, { timestamp: ago(60) })];
    m = await dashboard.calculateMetrics('o1', 'e1');
    check('open session from yesterday counts from midnight to now', near(m.rawSeconds.workTime, sinceMidnight) && m.rawSeconds.isLive);
    const yesterday = buildRange(null, null, db.timeZone, today.start - 1).today;
    const older = new Date(Date.parse(`${yesterday}T00:00:00Z`) - 3 * 24 * HOUR * 1000).toISOString().slice(0, 10);
    check('a forgotten older open session does not count', (await run('e1', null, null, older)).rawSeconds.workTime === 0);

    const breakLength = Math.min(600, Math.floor(sinceMidnight / 2));
    db.attendance = [{ employeeId: 'e1', clockIn: ago(30 * HOUR), clockOut: null, employee: { status: 'BREAK' } }];
    db.logs = [log('BREAK', 'NEUTRAL', '10:00', 0, { timestamp: ago(breakLength) }), log('ACTIVE', 'PRODUCTIVE', '10:00', 60, { timestamp: ago(breakLength + 60) })];
    db.manual = [];
    m = await dashboard.calculateMetrics('o1', 'e1');
    check('open break runs up to now and is not work', near(m.rawSeconds.breakTime, breakLength)
        && near(m.rawSeconds.workTime, sinceMidnight - breakLength) && m.rawSeconds.isOnBreak && !m.rawSeconds.isLive);

    // The three screens agree
    db.manual = [{ employeeId: 'e2', startTime: new Date(today.start + 10 * HOUR * 1000), endTime: new Date(today.start + 12 * HOUR * 1000) }];
    const list = await employeesService.getEmployees('o1');
    const summary = await activityService.getOrganizationSummary('o1');
    const close = (a, b) => Math.abs(a - b) <= 0.02;
    for (const id of ['e1', 'e2', 'e3']) {
        const board = await dashboard.calculateMetrics('o1', id);
        const row = list.find((e) => e.id === id);
        const day = summary.find((d) => d.employeeId === id);
        check(`dashboard, employee list and activity summary agree for ${id}`,
            close(row.totalWorkHours, board.totalWorkHours) && close(day ? day.workHours : 0, board.totalWorkHours)
            && close(row.manualHours, board.rawSeconds.manualTime / HOUR) && close(row.computerActivityHours, board.rawSeconds.activeTime / HOUR)
            && row.utilizationScore === board.utilization && (day ? day.utilizationPct : null) === board.utilization);
    }
    check('manual entry reaches the employee list', list.find((e) => e.id === 'e2').manualHours === 2);
    check('nobody without data gets an old day', !summary.some((d) => d.employeeId === 'e3') && summary.every((d) => d.date === today.today));

    // The whole admin dashboard, with a comparison to an empty period
    normalDay();
    const board = await dashboard.getAdminDashboard('o1', '2026-01-05', '2026-01-05');
    check('chart of the day', board.productivityBreakdown.length === 1 && board.productivityBreakdown[0].date === '2026-01-05'
        && board.productivityBreakdown[0].total === 6.5 && board.productivityBreakdown[0].breakTime === 0.5);
    check('chart by hour uses the clock of the organization', board.intradayActivity.find((b) => b.name === '10:00').active === 2
        && board.intradayActivity.find((b) => b.name === '12:00').break === 0.5);
    check('ranking', board.topProductive.length === 1 && board.topProductive[0].utilization === 85);
    check('comparison without data shows no percentage', board.comparison.comparedPeriod.startDate === '2026-01-04'
        && board.comparison.comparedPeriod.endDate === '2026-01-04' && board.comparison.deltas.utilization.percentFormatted === '-');

    reset();
    await run('e1');
    check('employee query is scoped', ['activity', 'manual', 'attendance']
        .every(q => queries[q].organizationId === 'o1' && queries[q].employeeId === 'e1'));

    reset();
    await run(null, 't1', 'EMPLOYEE');
    check('team query is scoped', ['activity', 'manual', 'attendance']
        .every(q => queries[q].organizationId === 'o1' && queries[q].employee.teamId === 't1' && queries[q].employee.role === 'EMPLOYEE'));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
