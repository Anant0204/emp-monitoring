// Project time from start to end: timer and agent -> submit -> admin approves -> invoice (in-memory DB, no real email).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'project-time-test';
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
// never read the real .env
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
const db = require('./helpers/memoryDb');
stub('config/db.js', db);
stub('socket/server.js', { getIO: () => null });
stub('utils/email.service.js', { sendMail: async () => ({ sent: true }) });

const { generateToken } = require(root + 'utils/jwt');
const { recordTimer, recordAgentMinute } = require(root + 'modules/project-time/projectTime.recorder');
const tasks = require(root + 'modules/tasks/tasks.service');
const invoices = require(root + 'modules/payroll/invoice.service');
const express = require('express');
const app = express();
app.use(express.json());
app.use('/project-time', require(root + 'modules/project-time/projectTime.routes'));

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };
const message = (promise) => promise.then(() => 'done', (e) => e.message);
const at = (text) => new Date(`${text}Z`);
const day = (v) => new Date(v).toISOString().slice(0, 10);

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    // India is 5:30 ahead: midnight there is 18:30 UTC
    await add('organization', [{ id: 'o1', legalName: 'Studio', timeZone: 'Asia/Kolkata' }]);
    await add('team', [{ id: 'T1', name: 'One', organizationId: 'o1' }]);
    const person = (id, fullName, role, teamId = null) => ({ id, fullName, email: `${id}@test.local`, role, teamId, organizationId: 'o1', status: 'ACTIVE' });
    await add('employee', [person('admin', 'Admin', 'ADMIN'), person('mgr', 'Manager', 'MANAGER', 'T1'), person('asha', 'Asha', 'EMPLOYEE', 'T1'), person('ravi', 'Ravi', 'EMPLOYEE')]);
    await add('project', [{ id: 'villa', name: 'Villa', organizationId: 'o1', billableRate: 1500, clientName: 'Mr Shah' }, { id: 'office', name: 'Office', organizationId: 'o1' }]);
    await add('projectAssignment', [{ projectId: 'villa', employeeId: 'asha' }, { projectId: 'villa', employeeId: 'ravi' }]);
    await add('phase', [{ id: 'concept', name: 'Concept', projectId: 'villa', organizationId: 'o1', sortOrder: 0 }, { id: 'schematic', name: 'Schematic', projectId: 'villa', organizationId: 'o1', sortOrder: 1 }]);
    await add('task', [{ id: 'plan', name: 'Plan', projectId: 'villa', phaseId: 'schematic', employeeId: 'asha', organizationId: 'o1' }]);

    const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const call = async (who, method, url, body) => {
        const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${generateToken({ userId: `u-${who}`, employeeId: who })}` };
        const res = await fetch(`http://127.0.0.1:${server.address().port}/project-time${url}`, { method, headers, body: body && JSON.stringify(body) });
        return { status: res.status, ...(await res.json()) };
    };
    const entriesOf = (where) => db.projectTimeEntry.findMany({ where, orderBy: { startTime: 'asc' } });
    const timer = (from) => ({ taskId: 'plan', employeeId: 'asha', organizationId: 'o1', startTime: at(from) });
    const idle = (from, to, employeeResponse = null) => db.idleSession.create({ data: { employeeId: 'asha', organizationId: 'o1', idleStartTime: at(from), idleEndTime: to && at(to), employeeResponse } });
    let r, list;

    // ---- Timer ----
    // Mon 2 March: 10:00-12:00 with idle 10:30-10:40, 10:35-10:45 (overlap), 11:00-11:10 ("I am working")
    await idle('2026-03-02T10:30:00', '2026-03-02T10:40:00'); await idle('2026-03-02T10:35:00', '2026-03-02T10:45:00');
    await idle('2026-03-02T11:00:00', '2026-03-02T11:10:00', 'WORKING'); await idle('2026-03-02T09:50:00', '2026-03-02T10:05:00');
    await recordTimer(timer('2026-03-02T10:00:00'), at('2026-03-02T12:00:00'));
    list = await entriesOf({ employeeId: 'asha' });
    check('timer: 2h minus 15 idle minutes, counted once', list.length === 1 && list[0].duration === 105 * 60, list);
    check('timer: project, phase and task come from the task', list[0].projectId === 'villa' && list[0].phaseId === 'schematic' && list[0].taskId === 'plan' && list[0].source === 'TIMER' && list[0].status === 'DRAFT' && list[0].billable === true);
    // Tue 3 March 23:30 to Wed 00:30 in India
    await recordTimer(timer('2026-03-03T18:00:00'), at('2026-03-03T19:00:00'));
    list = (await entriesOf({ employeeId: 'asha' })).slice(1);
    check('timer over midnight is split by the organization day', list.map((e) => `${day(e.date)} ${e.duration}`).join() === '2026-03-03 1800,2026-03-04 1800', list);
    await idle('2026-03-05T06:30:00', null);
    await recordTimer(timer('2026-03-05T06:00:00'), at('2026-03-05T08:00:00'));
    check('timer: idle that never ended lasts until the stop', (await entriesOf({ date: at('2026-03-05T00:00:00') }))[0].duration === 1800);
    await db.projectTimeEntry.deleteMany({ where: { employeeId: 'asha', date: { in: [at('2026-03-03T00:00:00'), at('2026-03-04T00:00:00'), at('2026-03-05T00:00:00')] } } });

    // The row says how its time was made: India is 5:30 ahead of the saved times
    const rowsOf = async (from, to) => (await call('asha', 'GET', `?from=${from}&to=${to}`)).data.entries;
    const clockIs = (row, start, end, deductedMinutes) => JSON.stringify(row.clock) === JSON.stringify({ start, end, deductedMinutes });
    list = await rowsOf('2026-03-02', '2026-03-02');
    check('row: start, end and the idle time that was taken off', list.length === 1 && list[0].minutes === 105 && clockIs(list[0], '15:30', '17:30', 15), list);
    await db.projectTimeEntry.createMany({ data: [
        ['2026-02-02', '06:00:00', '07:00:00', 3600, 'TIMER'], ['2026-02-03', '18:00:00', '18:30:00', 1800, 'TIMER'],
        ['2026-02-04', '06:00:50', '06:02:10', 80, 'TIMER'], ['2026-02-05', '08:30:00', '09:22:00', 3000, 'AGENT'],
    ].map(([date, from, to, duration, source]) => ({ organizationId: 'o1', employeeId: 'asha', projectId: 'villa', phaseId: 'schematic', date: at(`${date}T00:00:00`), startTime: at(`${date}T${from}`), endTime: at(`${date}T${to}`), duration, source, status: 'DRAFT', billable: true })) });
    const rowOf = Object.fromEntries((await rowsOf('2026-02-02', '2026-02-05')).map((e) => [e.date, e]));
    check('row: no idle time, nothing taken off', clockIs(rowOf['2026-02-02'], '11:30', '12:30', 0), rowOf);
    check('row: a timer up to midnight', clockIs(rowOf['2026-02-03'], '23:30', '00:00', 0), rowOf);
    check('row: seconds are shown when the minutes would not add up', rowOf['2026-02-04'].minutes === 1 && clockIs(rowOf['2026-02-04'], '11:30:50', '11:32:10', 0), rowOf);
    check('row: gap in agent time', rowOf['2026-02-05'].minutes === 50 && clockIs(rowOf['2026-02-05'], '14:00', '14:52', 2), rowOf);
    await db.projectTimeEntry.deleteMany({ where: { employeeId: 'asha', date: { lt: at('2026-03-01T00:00:00') } } });

    // Too short to be work: nothing is saved
    const saved = async (from, to) => { const before = await db.projectTimeEntry.count({}); const seconds = await recordTimer(timer(from), at(to)); return [seconds, (await db.projectTimeEntry.count({})) - before].join(); };
    check('timer of 10 seconds is not saved', (await saved('2026-03-06T06:00:00', '2026-03-06T06:00:10')) === '0,0');
    check('timer of 59 seconds is not saved', (await saved('2026-03-06T06:00:00', '2026-03-06T06:00:59')) === '0,0');
    check('timer of 1 minute is saved', (await saved('2026-03-06T06:00:00', '2026-03-06T06:01:00')) === '60,1');
    await idle('2026-03-06T07:00:20', '2026-03-06T08:00:00');
    check('a long timer that was idle almost all the time is not saved', (await saved('2026-03-06T07:00:00', '2026-03-06T08:00:00')) === '0,0');
    check('a few seconds after midnight make no row of 0 minutes', (await saved('2026-03-06T18:00:00', '2026-03-06T18:30:10')) === '1800,1');
    await db.projectTimeEntry.deleteMany({ where: { employeeId: 'asha', date: at('2026-03-06T00:00:00') } });

    // The real start / stop, also twice at the same moment
    await add('attendance', [{ employeeId: 'asha', organizationId: 'o1', date: new Date(), clockIn: new Date(), clockOut: null }]);
    const started = await tasks.startTimer('plan', 'asha', 'o1');
    await db.taskTimeLog.update({ where: { id: started.id }, data: { startTime: new Date(Date.now() - 90000) } });
    const beforeStop = await db.projectTimeEntry.count({});
    const stops = await Promise.allSettled([tasks.stopTimer(null, 'asha', 'o1'), tasks.stopActiveTimerForEmployee('asha')]);
    check('stopping twice saves the time once', (await db.projectTimeEntry.count({})) - beforeStop === 1 && !(await db.taskTimeLog.count({ where: { isRunning: true } })), stops);
    await tasks.startTimer('plan', 'asha', 'o1');
    await db.taskTimeLog.updateMany({ where: { isRunning: true }, data: { startTime: new Date(Date.now() - 90000) } });
    await tasks.startTimer('plan', 'asha', 'o1');
    check('starting another timer saves the first one', (await db.projectTimeEntry.count({})) - beforeStop === 2);
    const mistake = await tasks.stopTimer(null, 'asha', 'o1');
    check('a timer stopped at once saves nothing and says so', mistake.savedSeconds === 0 && mistake.isRunning === false && (await db.projectTimeEntry.count({})) - beforeStop === 2, mistake);
    await db.projectTimeEntry.deleteMany({ where: { date: { gte: at('2026-04-01T00:00:00') } } });

    // ---- Agent ----
    const minute = (time, extra = {}) => recordAgentMinute({ organizationId: 'o1', employeeId: 'ravi', at: `2026-03-02T${time}Z`, projectId: 'villa', ...extra });
    for (const t of ['10:01:00', '10:02:02', '10:03:00', '10:03:00', '10:02:30']) await minute(t);
    list = await entriesOf({ employeeId: 'ravi' });
    check('agent: one growing entry, a repeated report adds nothing', list.length === 1 && list[0].duration >= 178 && list[0].duration <= 180 && list[0].source === 'AGENT', list);
    await minute('10:30:00');
    check('agent: a long pause starts a new entry of one minute', (await entriesOf({ employeeId: 'ravi' }))[1]?.duration === 60);
    await minute('10:31:00', { projectId: 'office' }); await minute('10:32:00', { projectId: null });
    check('agent: other people\'s projects and no project are not saved', (await entriesOf({ employeeId: 'ravi' })).length === 2);
    await db.taskTimeLog.create({ data: { taskId: 'plan', employeeId: 'ravi', organizationId: 'o1', startTime: at('2026-03-02T11:00:00'), endTime: at('2026-03-02T11:09:30'), isRunning: false } });
    await db.taskTimeLog.create({ data: { taskId: 'plan', employeeId: 'ravi', organizationId: 'o1', startTime: at('2026-03-02T12:00:00'), isRunning: true } });
    await minute('12:05:00');
    check('agent: nothing while a timer runs', (await entriesOf({ employeeId: 'ravi' })).length === 2);
    await db.taskTimeLog.updateMany({ where: { employeeId: 'ravi', isRunning: true }, data: { isRunning: false, endTime: at('2026-03-02T12:09:30') } });
    await minute('12:10:00');
    check('agent: only the part after the timer counts', (await entriesOf({ employeeId: 'ravi' }))[2]?.duration === 30);
    await db.projectTimeEntry.deleteMany({ where: { employeeId: 'ravi' } });

    // ---- Submit and approve ----
    const manual = { projectId: 'villa', phaseId: 'concept', description: 'Site visit' };
    const site = (await call('asha', 'POST', '', { ...manual, date: '2026-03-04', minutes: 180 })).data;
    const meeting = (await call('asha', 'POST', '', { ...manual, date: '2026-03-05', minutes: 120, billable: false })).data;
    await call('asha', 'POST', '', { ...manual, date: '2026-03-10', minutes: 240 }); // the next week, never submitted
    const week = { employeeId: 'asha', weekStart: '2026-03-02' };
    const billing = { projectId: 'villa', periodStart: '2026-03-01', periodEnd: '2026-03-31' };
    r = await invoices.previewFromTime('o1', billing);
    check('nothing is billable before approval', r.items.length === 0 && r.notApprovedHours === 8.75 && r.nonBillableHours === 2, r);

    check('submit needs a Monday', (await call('asha', 'POST', '/submit', { weekStart: '2026-03-03' })).status === 400);
    check("nobody submits someone else's week", (await call('mgr', 'POST', '/submit', week)).status === 403 && (await call('ravi', 'POST', '/submit', week)).status === 403);
    r = await call('asha', 'POST', '/submit', { weekStart: week.weekStart });
    check('a week is submitted', r.status === 200 && r.data.count === 3, r);
    check('only that week', (await db.projectTimeEntry.count({ where: { status: 'DRAFT' } })) === 1);
    check('the admin is told', (await db.notification.count({ where: { targetUserId: 'admin' } })) === 1);
    check('nothing left to submit', (await call('asha', 'POST', '/submit', { weekStart: week.weekStart })).status === 400);
    const edit = { ...manual, date: '2026-03-04', minutes: 200 };
    check('submitted time is closed for the employee', (await call('asha', 'PUT', `/${site.id}`, edit)).status === 400 && (await call('asha', 'DELETE', `/${site.id}`)).status === 400);
    r = await call('admin', 'PUT', `/${site.id}`, { ...edit, minutes: 180, description: 'Site visit, checked' });
    check('an admin may still correct it', r.status === 200 && r.data.status === 'SUBMITTED', r);

    for (const who of ['asha', 'mgr']) {
        const answers = await Promise.all([call(who, 'GET', '/approvals'), call(who, 'POST', '/review', { ...week, decision: 'APPROVED', minutes: 405 }), call(who, 'POST', '/reopen', { ...week, reason: 'Please' })]);
        check(`only an admin approves (${who} is refused)`, answers.every((a) => a.status === 403), answers.map((a) => a.status));
    }
    r = await call('admin', 'GET', '/approvals');
    check('the approvals list has the week with its totals', r.data.length === 1 && r.data[0].weekStart === '2026-03-02' && r.data[0].employee.fullName === 'Asha' && r.data[0].idleMinutes === 15 && r.data[0].totalMinutes === 405 && r.data[0].billableMinutes === 285, r.data);
    check('a reject needs a reason', (await call('admin', 'POST', '/review', { ...week, decision: 'REJECTED', minutes: 405 })).status === 400);
    check('a total the admin did not see is refused', (await call('admin', 'POST', '/review', { ...week, decision: 'APPROVED', minutes: 400 })).status === 409);
    r = await call('admin', 'POST', '/review', { ...week, decision: 'REJECTED', reason: 'Wrong phase', minutes: 405 });
    list = (await call('asha', 'GET', '?from=2026-03-02&to=2026-03-08')).data.entries;
    check('rejected: the employee sees why and can correct it', r.status === 200 && list.every((e) => e.status === 'REJECTED' && e.reviewNote === 'Wrong phase' && e.canEdit), list);
    check('and submit it again', (await call('asha', 'POST', '/submit', { weekStart: week.weekStart })).data?.count === 3);
    r = await call('admin', 'POST', '/review', { ...week, decision: 'APPROVED', minutes: 405 });
    check('approved', r.status === 200 && (await db.projectTimeEntry.count({ where: { status: 'APPROVED', reviewedById: 'admin' } })) === 3, r);
    check('approved time is locked, also for the admin', (await call('asha', 'PUT', `/${site.id}`, edit)).status === 400 && (await call('admin', 'PUT', `/${site.id}`, edit)).status === 400 && (await call('admin', 'DELETE', `/${site.id}`)).status === 400);

    // ---- Invoice: timer 1.75h + site visit 3h, not the meeting, not the next week ----
    r = await invoices.previewFromTime('o1', billing);
    check('one line per phase and person, in phase order', r.items.map((i) => `${i.phaseName} ${i.employeeName} ${i.hours}`).join() === 'Concept Asha 3,Schematic Asha 1.75', r.items);
    check('non-billable and unapproved hours are shown apart', r.nonBillableHours === 2 && r.notApprovedHours === 4 && r.totals.amount === 7125, r);
    check('the period limits the time', (await invoices.previewFromTime('o1', { ...billing, periodEnd: '2026-03-03' })).totals.amount === 2625);
    const admin = { employeeId: 'admin' };
    const both = await Promise.allSettled([invoices.createFromTime('o1', billing, admin), invoices.createFromTime('o1', billing, admin)]);
    const made = both.filter((b) => b.status === 'fulfilled').map((b) => b.value);
    check('two invoices at the same moment: only one is saved', made.length === 1 && (await db.invoice.count({})) === 1, both.map((b) => b.reason?.message || 'saved'));
    const invoice = made[0];
    check('the invoice has the amount and the lines', invoice.amount === 7125 && invoice.items.map((i) => i.description).sort().join() === 'Villa - Concept - Asha,Villa - Schematic - Asha', invoice);
    r = await invoices.previewFromTime('o1', billing);
    check('billed time does not come again', r.items.length === 0 && r.alreadyInvoicedHours === 4.75, r);
    check('billed time shows its invoice', (await call('asha', 'GET', '?from=2026-03-02&to=2026-03-08')).data.entries.filter((e) => e.invoiced).length === 2);
    r = await call('admin', 'POST', '/reopen', { ...week, reason: 'Fix the meeting' });
    check('reopen: billed time stays locked, the rest opens', r.status === 200 && r.data.count === 1 && (await db.projectTimeEntry.findUnique({ where: { id: meeting.id } })).status === 'DRAFT', r);
    check('nothing more to reopen', (await call('admin', 'POST', '/reopen', { ...week, reason: 'Again' })).status === 400);
    await invoices.cancelInvoice('o1', invoice.id, admin);
    check('a cancelled invoice frees its time', (await invoices.previewFromTime('o1', billing)).totals.amount === 7125);
    r = await invoices.createFromTime('o1', { ...billing, removeKeys: ['asha|concept'] }, admin);
    check('a removed line is not billed and stays free', r.amount === 2625 && (await invoices.previewFromTime('o1', billing)).totals.amount === 4500, r);
    await invoices.deleteInvoice('o1', r.id, admin);
    check('a deleted draft frees its time', (await invoices.previewFromTime('o1', billing)).totals.amount === 7125);
    check('a project without a rate is refused', (await message(invoices.createFromTime('o1', { ...billing, rate: 0 }, admin))).includes('no billing rate'));

    server.close();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
