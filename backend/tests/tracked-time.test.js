process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.removeAllListeners('warning');
// One minute of work is counted once: runs the real query of utils/trackedTime on an in-memory SQL database (no real database).
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const sql = new DatabaseSync(':memory:');
// A MySQL function that this database does not have
sql.function('DATEDIFF', (a, b) => (a === null || b === null ? null : (Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / 86400000));
sql.exec(`
    CREATE TABLE tasks (id TEXT, projectId TEXT, employeeId TEXT, organizationId TEXT DEFAULT 'o1');
    CREATE TABLE projects (id TEXT, organizationId TEXT DEFAULT 'o1');
    INSERT INTO projects (id) VALUES ('VILLA'), ('OFFICE'), ('NEW');
    CREATE TABLE task_time_logs (taskId TEXT, employeeId TEXT, startTime TEXT, endTime TEXT, organizationId TEXT DEFAULT 'o1');
    CREATE TABLE activity_logs (taskId TEXT, employeeId TEXT, activityType TEXT, duration INT, timestamp TEXT);
    CREATE TABLE project_time_logs (id TEXT, projectId TEXT, taskId TEXT, employeeId TEXT, type TEXT, duration INT, loggedAt TEXT);
`);
const dbPath = require.resolve(path.join(__dirname, '..', 'src', 'config', 'db'));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { $queryRaw: async (q) => sql.prepare(q.sql).all(...q.values) } };
const { timerSeconds, untimedSecondsByTask, projectTotals } = require('../src/utils/trackedTime');

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };

const START = Date.UTC(2026, 0, 5, 10, 0, 0);
const at = (minute, ms = 0) => new Date(START + minute * 60000 + ms).toISOString().replace('T', ' ').replace('Z', '');
const reset = () => { for (const t of ['tasks', 'task_time_logs', 'activity_logs', 'project_time_logs']) sql.exec(`DELETE FROM ${t}`); task('T1', 'VILLA', 'asha'); };
const task = (id, project, employee) => sql.prepare('INSERT INTO tasks (id, projectId, employeeId) VALUES (?,?,?)').run(id, project, employee);
const timer = (taskId, employee, from, to) => sql.prepare('INSERT INTO task_time_logs (taskId, employeeId, startTime, endTime) VALUES (?,?,?,?)').run(taskId, employee, at(from), to === null ? null : at(to));
const onTask = (taskId, employee, from, to, type = 'ACTIVE') => { for (let m = from; m < to; m++) sql.prepare('INSERT INTO activity_logs VALUES (?,?,?,60,?)').run(taskId, employee, type, at(m, 5000)); };
let n = 0;
const onProject = (projectId, employee, from, to) => { for (let m = from; m < to; m++) sql.prepare('INSERT INTO project_time_logs VALUES (?,?,NULL,?,?,60,?)').run(`p${++n}`, projectId, employee, 'CLOCKED', at(m, 5200)); };
const typed = (projectId, employee, seconds, minute) => sql.prepare('INSERT INTO project_time_logs VALUES (?,?,NULL,?,?,?,?)').run(`p${++n}`, projectId, employee, 'MANUAL', seconds, at(minute));
const taskTime = async (id) => (await untimedSecondsByTask([id])).get(id) || 0;
const HOUR = 3600;
const DAY = 24 * 60; // minutes
const villa = (timerSec = 0) => [{ id: 'VILLA', tasks: [{ timeLogs: timerSec ? [{ isRunning: false, duration: timerSec }] : [] }] }];
const projectTime = async (timerSec, options) => (await projectTotals(villa(timerSec), options)).get('VILLA');

(async () => {
    reset(); timer('T1', 'asha', 0, 60); onTask('T1', 'asha', 0, 60); onProject('VILLA', 'asha', 0, 60);
    check('timer + agent for 1 hour: nothing extra on the task', await taskTime('T1') === 0, await taskTime('T1'));
    let t = await projectTime(HOUR);
    check('timer + agent + window title for 1 hour = 1 hour on the project', t.totalSeconds === HOUR && t.clockedSeconds === HOUR, t);

    onTask('T1', 'asha', 60, 90); onProject('VILLA', 'asha', 60, 90);
    check('30 more minutes without the timer are added once to the task', await taskTime('T1') === HOUR / 2, await taskTime('T1'));
    t = await projectTime(HOUR);
    check('and once to the project: 1 hour 30 minutes', t.totalSeconds === 1.5 * HOUR, t);

    reset(); timer('T1', 'asha', 0, null); onTask('T1', 'asha', 0, 20);
    check('a running timer also covers the agent time', await taskTime('T1') === 0);

    reset(); timer('T1', 'asha', 0, null); onTask('T1', 'asha', 3 * DAY, 3 * DAY + 20);
    check('also when it was started days ago', await taskTime('T1') === 0);
    reset(); timer('T1', 'asha', 13 * 60, 15 * 60); onTask('T1', 'asha', 13 * 60, 15 * 60 + 10);
    check('a timer over midnight covers both days', await taskTime('T1') === 600, await taskTime('T1'));
    reset(); timer('T1', 'asha', 0, 3 * DAY); onTask('T1', 'asha', DAY, DAY + 10); onTask('T1', 'asha', 3 * DAY + 5, 3 * DAY + 10);
    check('a timer over several days covers the days between', await taskTime('T1') === 300, await taskTime('T1'));

    reset(); task('T2', 'OFFICE', 'asha'); timer('T1', 'asha', 0, 60); onProject('OFFICE', 'asha', 0, 60);
    t = (await projectTotals([{ id: 'OFFICE', tasks: [] }])).get('OFFICE');
    check('timer on Villa: the window title does not give the hour to Office too', t.totalSeconds === 0, t);

    reset(); onTask('T1', 'asha', 0, 10); onTask('T1', 'asha', 10, 30, 'IDLE'); onTask('T1', 'asha', 30, 35, 'BREAK');
    check('idle and break time is not counted', await taskTime('T1') === 600, await taskTime('T1'));

    reset(); timer('T1', 'asha', 0, 60); task('T3', 'VILLA', 'ravi'); onTask('T3', 'ravi', 0, 60);
    check('the timer of one person does not hide the work of another', await taskTime('T3') === HOUR);

    reset(); onTask('T1', 'ravi', 0, 30); onProject('VILLA', 'ravi', 0, 30);
    check('guessed time is not put on the task of another person', await taskTime('T1') === 0);
    check('but it stays on the project', (await projectTime()).totalSeconds === HOUR / 2);
    timer('T1', 'ravi', 100, 110);
    check('a person who used the timer of the task keeps the agent time', await taskTime('T1') === HOUR / 2);

    reset(); onTask('T1', 'asha', 0, 10); onTask('T1', 'asha', 0, 10);
    check('two agents in the same minute count once', await taskTime('T1') === 600);

    reset(); timer('T1', 'asha', 0, 60); typed('VILLA', 'asha', HOUR, 5); typed('VILLA', 'asha', HOUR, 5);
    t = await projectTime(HOUR);
    check('time typed by hand is always added', t.totalSeconds === 3 * HOUR && t.manualSeconds === 2 * HOUR && t.clockedSeconds === HOUR, t);

    reset(); onProject('VILLA', 'asha', 0, 30); onProject('VILLA', 'ravi', 0, 30);
    check('two people in the same minute both count', (await projectTime()).totalSeconds === HOUR);
    check('one person can be asked for alone', (await projectTime(0, { employeeId: 'asha' })).totalSeconds === HOUR / 2);

    check('project without time is 0', (await projectTotals([{ id: 'NEW', tasks: [] }])).get('NEW').totalSeconds === 0);
    check('empty lists work', (await untimedSecondsByTask([])).size === 0 && (await projectTotals([])).size === 0);
    check('running timer counts up to now', timerSeconds({ isRunning: true, startTime: new Date(1000), duration: 0 }, 61000) === 60 && timerSeconds({ isRunning: false, duration: 5 }) === 5);
    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
