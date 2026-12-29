// Time on tasks and projects comes from the project time entries, plus timers that are still running (in-memory DB).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const db = require('./helpers/memoryDb');
const dbPath = require.resolve(path.join(__dirname, '..', 'src', 'config', 'db'));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { timerSeconds, secondsByTask, projectTotals } = require('../src/utils/trackedTime');

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok || extra === undefined ? '' : JSON.stringify(extra)); };
const HOUR = 3600;
const near = (a, b) => Math.abs(a - b) <= 2;

(async () => {
    const entry = (projectId, taskId, employeeId, source, duration) => db.projectTimeEntry.create({ data: { projectId, taskId, employeeId, source, duration } });
    await entry('villa', 'T1', 'asha', 'TIMER', HOUR);
    await entry('villa', 'T1', 'asha', 'AGENT', HOUR / 2);
    await entry('villa', null, 'ravi', 'MANUAL', 2 * HOUR);
    await entry('office', 'T2', 'ravi', 'TIMER', HOUR);
    const running = { taskId: 'T1', employeeId: 'asha', isRunning: true, startTime: new Date(Date.now() - 600000), duration: 0 };
    await db.taskTimeLog.create({ data: running });
    // a stopped timer is already in the entries: it must not be added again
    const villa = { id: 'villa', tasks: [{ timeLogs: [running, { employeeId: 'asha', isRunning: false, duration: HOUR }] }] };

    let t = await secondsByTask(['T1', 'T2', 'T3']);
    check('a task has its entries and its running timer', near(t.get('T1'), 1.5 * HOUR + 600) && t.get('T2') === HOUR && !t.has('T3'), [...t]);
    check('the running timer can be left out', (await secondsByTask(['T1'], { running: false })).get('T1') === 1.5 * HOUR);
    t = (await projectTotals([villa])).get('villa');
    check('a project has timer, agent and typed time once', near(t.totalSeconds, 3.5 * HOUR + 600) && t.manualSeconds === 2 * HOUR, t);
    t = (await projectTotals([villa], { employeeId: 'ravi' })).get('villa');
    check('one person can be asked for alone', t.totalSeconds === 2 * HOUR && t.clockedSeconds === 0, t);
    check('project without time is 0', (await projectTotals([{ id: 'new', tasks: [] }])).get('new').totalSeconds === 0);
    check('empty lists work', (await secondsByTask([])).size === 0 && (await projectTotals([])).size === 0);
    check('running timer counts up to now', timerSeconds({ isRunning: true, startTime: new Date(1000), duration: 0 }, 61000) === 60 && timerSeconds({ isRunning: false, duration: 5 }) === 5);
    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
