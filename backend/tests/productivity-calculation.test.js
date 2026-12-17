// Locks the dashboard time and productivity calculation. The productivity and AI
// module reuses it, so a change in these numbers must be a deliberate one.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let db, queries;
const reset = () => { db = { logs: [], manual: [], attendance: [] }; queries = {}; };
const table = (name, key) => ({ findMany: async ({ where }) => { queries[name] = where; return db[key]; } });
stub('config/db', {
    activityLog: table('activity', 'logs'),
    manualTime: table('manual', 'manual'),
    attendance: table('attendance', 'attendance')
});
stub('utils/attendanceSession', { processAllStaleSessions: async () => {} });

const dashboard = require(path.join(root, 'modules/dashboard/dashboard.service'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const at = (hour) => new Date(2026, 0, 5, hour);
const log = (activityType, productivity, duration, hour = 10) => ({ activityType, productivity, duration, timestamp: at(hour) });
const clocked = (hours) => ({ clockIn: at(9), clockOut: at(9 + hours), duration: hours * 3600, employee: { status: 'OFFLINE' } });
const run = (employeeId = 'e1', teamId = null, role = null) =>
    dashboard.calculateMetrics('o1', employeeId, teamId, '2026-01-05', '2026-01-05', role);

(async () => {
    check('dashboard functions still exported', ['getAdminDashboard', 'getManagerDashboard', 'getEmployeeDashboard', 'calculateMetrics']
        .every(name => typeof dashboard[name] === 'function'));

    reset();
    let m = await run();
    check('no data gives zero', m.utilization === 0 && m.rawSeconds.workTime === 0);

    reset();
    db.attendance = [clocked(4)];
    db.logs = [log('ACTIVE', 'PRODUCTIVE', 7200), log('ACTIVE', 'UNPRODUCTIVE', 3600), log('IDLE', 'UNPRODUCTIVE', 3600)];
    m = await run();
    check('work time comes from attendance', m.rawSeconds.workTime === 14400);
    check('active and idle split', m.rawSeconds.activeTime === 10800 && m.rawSeconds.idleTime === 3600);
    check('productivity is productive over work time', m.utilization === 50 && m.productivity === 50);

    reset();
    db.attendance = [clocked(2)];
    m = await run();
    check('clocked time with no logs counts as productive', m.utilization === 100);

    reset();
    db.attendance = [clocked(4)];
    db.logs = [log('ACTIVE', 'UNPRODUCTIVE', 14400), log('ACTIVE', 'PRODUCTIVE', 3600, 8)];
    m = await run();
    check('logs before clock-in are ignored', m.rawSeconds.productiveTime === 0 && m.utilization === 0);

    reset();
    db.logs = [log('ACTIVE', 'NEUTRAL', 3600)];
    db.manual = [{ duration: 3600 }];
    m = await run();
    check('manual time counts as productive', m.rawSeconds.manualTime === 3600 && m.utilization === 50);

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
