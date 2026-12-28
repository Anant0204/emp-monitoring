// Attendance correction tests (in-memory DB stub, no real database).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const people = {
    A: { id: 'A', fullName: 'Admin', role: 'ADMIN', teamId: null, organizationId: 'o1' },
    M: { id: 'M', fullName: 'Meera Manager', role: 'MANAGER', teamId: 't1', organizationId: 'o1' },
    M2: { id: 'M2', fullName: 'Other Manager', role: 'MANAGER', teamId: 't2', organizationId: 'o1' },
    E1: { id: 'E1', fullName: 'Asha Rao', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1' },
    E2: { id: 'E2', fullName: 'Ravi Shah', role: 'EMPLOYEE', teamId: 't2', organizationId: 'o1' },
};
const org = { id: 'o1', timeZone: 'UTC', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' };

let rows, corrections, leaves, holidays, shifts, locks, notices, audits, seq;
const reset = () => { rows = []; corrections = []; leaves = []; holidays = []; shifts = []; locks = []; notices = []; audits = []; seq = 0; };

const toMs = (v) => (v instanceof Date ? v.getTime() : new Date(v).getTime());
const matchVal = (actual, cond) => {
    if (cond === undefined) return true;
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('not' in cond) return actual !== cond.not;
        if ('in' in cond) return cond.in.includes(actual);
        if ('gte' in cond || 'lte' in cond || 'lt' in cond) {
            const a = toMs(actual);
            if ('gte' in cond && a < toMs(cond.gte)) return false;
            if ('lte' in cond && a > toMs(cond.lte)) return false;
            if ('lt' in cond && a >= toMs(cond.lt)) return false;
            return true;
        }
    }
    if (actual instanceof Date || cond instanceof Date) return toMs(actual) === toMs(cond);
    return actual === cond;
};
const matchWhere = (row, where = {}) => Object.entries(where).every(([k, v]) => matchVal(row[k], v));
const withEmp = (c) => ({ ...c, employee: { fullName: people[c.employeeId].fullName, role: people[c.employeeId].role, teamId: people[c.employeeId].teamId } });

stub('config/db', {
    $transaction: async (ops) => Promise.all(ops),
    organization: { findUnique: async () => org },
    employee: {
        findUnique: async ({ where }) => people[where.id] || null,
        findMany: async ({ where }) => Object.values(people).filter((p) => matchWhere(p, where)),
    },
    attendance: {
        findMany: async ({ where }) => rows.filter((r) => matchWhere(r, where)).sort((a, b) => toMs(a.clockIn) - toMs(b.clockIn)),
        update: async ({ where, data }) => { const r = rows.find((x) => x.id === where.id); Object.assign(r, data); return r; },
        delete: async ({ where }) => { rows = rows.filter((x) => x.id !== where.id); return {}; },
        create: async ({ data }) => { const r = { id: 'R' + (++seq), ...data }; rows.push(r); return r; },
    },
    attendanceCorrection: {
        create: async ({ data }) => { const c = { id: 'C' + (++seq), createdAt: new Date(), ...data }; corrections.push(c); return withEmp(c); },
        findFirst: async ({ where }) => { const c = corrections.find((x) => matchWhere(x, where)); return c ? withEmp(c) : null; },
        findMany: async ({ where }) => corrections.filter((x) => matchWhere(x, where)).map(withEmp),
        updateMany: async ({ where, data }) => { const hit = corrections.filter((x) => matchWhere(x, where)); hit.forEach((c) => Object.assign(c, data)); return { count: hit.length }; },
        update: async ({ where, data }) => { const c = corrections.find((x) => x.id === where.id); Object.assign(c, data); return withEmp(c); },
        deleteMany: async ({ where }) => { const n = corrections.length; corrections = corrections.filter((x) => !matchWhere(x, where)); return { count: n - corrections.length }; },
    },
    timeOff: { findMany: async ({ where }) => leaves.filter((l) => matchWhere(l, { organizationId: where.organizationId, employeeId: where.employeeId, status: where.status }) && toMs(l.startDate) <= toMs(where.startDate.lte) && toMs(l.endDate) >= toMs(where.endDate.gte)) },
    holiday: { findMany: async ({ where }) => holidays.filter((h) => toMs(h.date) >= toMs(where.date.gte) && toMs(h.date) <= toMs(where.date.lte)) },
    shift: { findFirst: async ({ where }) => shifts.find((s) => matchWhere(s, where)) || null },
    attendanceLock: { findMany: async ({ where }) => locks.filter((l) => where.month.in.includes(l.month)) },
    auditLog: { create: async ({ data }) => { audits.push(data); return data; } },
    notification: { create: async ({ data }) => { notices.push(data); return data; } },
});
stub('socket/server', { getIO: () => null });

const controller = require(root + 'modules/attendance-correction/attendanceCorrection.controller');
const { resolveDay } = require(root + 'utils/dayPay');
const { buildDailyBreakdown } = require(root + 'utils/timesheetCalc');

let pass = 0, fail = 0;
const check = (name, ok, extra) => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${ok ? '' : JSON.stringify(extra)}`); };

const call = async (fn, who, { body = {}, params = {}, query = {} } = {}) => {
    const p = people[who];
    const req = { user: { id: 'u-' + who, employeeId: who, role: p.role, teamId: p.teamId, organizationId: 'o1' }, body, params, query };
    let out = {};
    const res = { status(c) { out.code = c; return this; }, json(b) { out = { ...out, ...b }; return this; } };
    await controller[fn](req, res);
    return out;
};

const MON = '2026-08-03'; // a Monday, long in the past
const TUE = '2026-08-04';
const SAT = '2026-08-08';
const ask = (who, extra = {}) => call('create', who, { body: { date: MON, clockIn: '09:00', clockOut: '18:00', reason: 'Forgot to clock out', ...extra } });
const day = (key) => new Date(`${key}T00:00:00Z`);

(async () => {
    reset();
    let r;

    // --- asking ---
    r = await ask('E1');
    check('employee sends a correction request (201, pending)', r.code === 201 && r.data.status === 'PENDING' && r.data.clockInText === '09:00' && r.data.clockOutText === '18:00', r);
    check('attendance is NOT changed by the request', rows.length === 0, rows);
    check('a notification is created for the request', notices.some((n) => /correction request/i.test(n.title) && n.targetUserId === 'E1'), notices);
    r = await ask('E1');
    check('a second pending request for the same day is refused (409)', r.code === 409, r);
    r = await ask('E1', { date: TUE, clockIn: '18:00', clockOut: '09:00' });
    check('clock out must be after clock in (400)', r.code === 400, r);
    r = await ask('E1', { date: TUE, reason: 'x' });
    check('reason is required (400)', r.code === 400, r);
    r = await ask('E1', { date: '2099-01-05' });
    check('a day that is not over yet cannot be corrected (400)', r.code === 400, r);
    r = await ask('A');
    check('admin does not send requests (400)', r.code === 400, r);

    // --- blocked days ---
    r = await ask('E1', { date: SAT });
    check('weekly off cannot be corrected (409)', r.code === 409 && /weekly off/.test(r.message), r);
    holidays.push({ id: 'H1', organizationId: 'o1', date: day(TUE), name: 'Fest', isPaid: true });
    r = await ask('E1', { date: TUE });
    check('holiday cannot be corrected (409)', r.code === 409 && /holiday/.test(r.message), r);
    holidays = [];
    leaves.push({ id: 'L1', organizationId: 'o1', employeeId: 'E1', status: 'APPROVED', isPaid: true, startDate: day('2026-08-05'), endDate: day('2026-08-05') });
    r = await ask('E1', { date: '2026-08-05' });
    check('approved leave day cannot be corrected (409)', r.code === 409 && /leave/.test(r.message), r);
    locks.push({ organizationId: 'o1', month: '2026-07' });
    r = await ask('E1', { date: '2026-07-06' });
    check('locked month cannot be corrected (409)', r.code === 409 && /locked/i.test(r.message), r);

    // --- who sees what ---
    await ask('E2');
    r = await call('list', 'E1');
    check('employee sees only own requests', r.code === 200 && r.data.length === 1 && r.data[0].employeeId === 'E1', r);
    r = await call('list', 'A');
    check('admin sees every request', r.data.length === 2, r);
    r = await call('list', 'M');
    check('manager sees own team only', r.data.length === 1 && r.data[0].employeeId === 'E1', r);

    // --- review ---
    const e1id = corrections.find((c) => c.employeeId === 'E1').id;
    const e2id = corrections.find((c) => c.employeeId === 'E2').id;
    r = await call('review', 'E1', { params: { id: e1id }, body: { decision: 'APPROVED' } });
    check('employee cannot review (route is for admin / manager; service refuses too)', r.code === 403, r);
    r = await call('review', 'M', { params: { id: e2id }, body: { decision: 'APPROVED' } });
    check('manager cannot approve another team (403)', r.code === 403, r);
    rows.push({ id: 'R0', employeeId: 'E1', organizationId: 'o1', date: day(MON), clockIn: new Date(`${MON}T09:40:00Z`), clockOut: null, late: true, status: 'PRESENT' });
    rows.push({ id: 'R00', employeeId: 'E1', organizationId: 'o1', date: day(MON), clockIn: new Date(`${MON}T14:00:00Z`), clockOut: new Date(`${MON}T14:30:00Z`), late: false, status: 'PRESENT' });
    r = await call('review', 'M', { params: { id: e1id }, body: { decision: 'APPROVED', note: 'ok' } });
    const day1 = rows.filter((x) => x.employeeId === 'E1' && x.date.getTime() === day(MON).getTime());
    check('manager approves own team: attendance now has the new times', r.code === 200 && day1.length === 1 && day1[0].clockIn.toISOString() === `${MON}T09:00:00.000Z` && day1[0].clockOut.toISOString() === `${MON}T18:00:00.000Z`, { r, day1 });
    check('other sessions of that day are removed, old values kept in the history', corrections.find((c) => c.id === e1id).beforeSnapshot.includes('09:40') && corrections.find((c) => c.id === e1id).beforeSnapshot.includes('14:00'), corrections[0]);
    check('request is marked approved with the reviewer', corrections.find((c) => c.id === e1id).status === 'APPROVED' && corrections.find((c) => c.id === e1id).reviewNote === 'ok', corrections[0]);
    check('employee is told it was approved', notices.some((n) => /approved/i.test(n.title) && n.targetUserId === 'E1'), notices);
    r = await call('review', 'A', { params: { id: e1id }, body: { decision: 'REJECTED' } });
    check('a reviewed request cannot be decided again (409)', r.code === 409, r);
    check('late is worked out again (no shift = not late)', day1[0].late === false, day1);

    // late with a roster shift
    shifts.push({ employeeId: 'E2', date: day(MON), startTime: '09:30' });
    r = await call('review', 'A', { params: { id: e2id }, body: { decision: 'APPROVED' } });
    const e2row = rows.find((x) => x.employeeId === 'E2');
    check('admin approves; a day with no attendance gets a new row', r.code === 200 && e2row && e2row.status === 'PRESENT', { r, rows });
    check('clock in after the shift start = late', e2row.late === false); // 09:00 is before 09:30
    r = await call('create', 'E2', { body: { date: TUE, clockIn: '10:15', clockOut: '18:00', reason: 'System was down' } });
    shifts.push({ employeeId: 'E2', date: day(TUE), startTime: '09:30' });
    const e2b = corrections.find((c) => c.employeeId === 'E2' && c.status === 'PENDING').id;
    await call('review', 'A', { params: { id: e2b }, body: { decision: 'APPROVED' } });
    check('a later clock in than the shift start is marked late', rows.find((x) => x.employeeId === 'E2' && x.date.getTime() === day(TUE).getTime()).late === true, rows);

    // reject
    r = await ask('E1', { date: TUE, reason: 'Wrong day' });
    const rej = corrections.find((c) => c.employeeId === 'E1' && c.status === 'PENDING').id;
    r = await call('review', 'A', { params: { id: rej }, body: { decision: 'REJECTED', note: 'No proof' } });
    check('reject keeps attendance unchanged', r.code === 200 && !rows.some((x) => x.employeeId === 'E1' && x.date.getTime() === day(TUE).getTime()), rows);
    check('reject saves the note', corrections.find((c) => c.id === rej).reviewNote === 'No proof' && corrections.find((c) => c.id === rej).status === 'REJECTED');

    // locked after the request
    r = await ask('E2', { date: '2026-08-06' });
    locks.push({ organizationId: 'o1', month: '2026-08' });
    r = await call('review', 'A', { params: { id: corrections.find((c) => c.employeeId === 'E2' && c.status === 'PENDING').id }, body: { decision: 'APPROVED' } });
    check('approving after the month was locked is refused (409)', r.code === 409 && /locked/i.test(r.message), r);
    locks = [];

    // manager self
    r = await call('create', 'M', { body: { date: MON, clockIn: '09:00', clockOut: '17:00', reason: 'Forgot to clock out' } });
    const mid = corrections.find((c) => c.employeeId === 'M').id;
    r = await call('review', 'M', { params: { id: mid }, body: { decision: 'APPROVED' } });
    check('manager cannot approve own correction (403)', r.code === 403, r);
    r = await call('review', 'A', { params: { id: mid }, body: { decision: 'APPROVED' } });
    check('admin approves a manager correction', r.code === 200, r);

    // cancel
    r = await call('create', 'E1', { body: { date: '2026-08-10', clockIn: '09:00', clockOut: '17:00', reason: 'Forgot to clock out' } });
    const cid = corrections.find((c) => c.employeeId === 'E1' && c.status === 'PENDING').id;
    r = await call('cancel', 'E2', { params: { id: cid } });
    check("employee cannot cancel someone else's request (409)", r.code === 409, r);
    r = await call('cancel', 'E1', { params: { id: cid } });
    check('employee cancels own pending request', r.code === 200 && !corrections.some((c) => c.id === cid), r);

    // --- admin direct edit ---
    r = await call('adminEdit', 'E1', { body: { employeeId: 'E1', date: MON, clockIn: '10:00', clockOut: '19:00', reason: 'HR fix' } });
    check('employee cannot use the admin edit (403)', r.code === 403, r);
    r = await call('adminEdit', 'A', { body: { employeeId: 'E1', date: MON, clockIn: '10:00', clockOut: '19:00', dayStatus: 'FULL', reason: 'HR fix' } });
    const edited = rows.find((x) => x.employeeId === 'E1' && x.date.getTime() === day(MON).getTime());
    check('admin edits directly: no approval step, status saved on the row', r.code === 201 && edited.clockIn.toISOString() === `${MON}T10:00:00.000Z` && edited.statusOverride === 'FULL', { r, edited });
    check('the day already had an approved correction: that row is updated, no second row', corrections.filter((c) => c.employeeId === 'E1' && c.date.getTime() === day(MON).getTime()).length === 1 && corrections.find((c) => c.id === e1id).source === 'ADMIN_EDIT' && corrections.find((c) => c.id === e1id).reason === 'HR fix', corrections);
    check('the very first old values stay in the row', corrections.find((c) => c.id === e1id).beforeSnapshot.includes('09:40') && corrections.find((c) => c.id === e1id).beforeSnapshot.includes('14:00'), corrections);
    check('the edit is written to the audit log', audits.some((a) => a.action === 'Attendance correction edited' && /10:00 - 19:00/.test(a.metadata)), audits);
    r = await call('adminEdit', 'A', { body: { employeeId: 'E1', date: MON, clockIn: '10:00', clockOut: '19:00', reason: '' } });
    check('direct edit also needs a reason (400)', r.code === 400, r);
    r = await call('adminEdit', 'A', { body: { employeeId: 'NOPE', date: MON, clockIn: '10:00', clockOut: '19:00', reason: 'x1x' } });
    check('direct edit of an unknown employee (404)', r.code === 404, r);

    // --- editing a correction row ---
    r = await call('edit', 'E1', { params: { id: e1id }, body: { clockIn: '09:30', clockOut: '17:30', reason: 'change' } });
    check('employee cannot edit a correction (403)', r.code === 403, r);
    r = await call('edit', 'A', { params: { id: 'nope' }, body: { clockIn: '09:30', clockOut: '17:30', reason: 'change' } });
    check('edit of an unknown correction (404)', r.code === 404, r);
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '17:30', clockOut: '09:30', reason: 'change' } });
    check('edit: clock out must be after clock in (400)', r.code === 400, r);
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '09:30', clockOut: '17:30', dayStatus: 'HALF', reason: 'Corrected again' } });
    const dayRow = () => rows.find((x) => x.employeeId === 'E1' && x.date.getTime() === day(MON).getTime());
    check('edit an approved row: attendance follows, same row', r.code === 200 && dayRow().clockIn.toISOString() === `${MON}T09:30:00.000Z` && dayRow().statusOverride === 'HALF' && corrections.filter((c) => c.employeeId === 'E1' && c.date.getTime() === day(MON).getTime()).length === 1, { r, row: dayRow() });
    check('edit keeps the first old values (not the in-between)', corrections.find((c) => c.id === e1id).beforeSnapshot.includes('09:40'));
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '09:30', clockOut: '17:30', reason: 'Not valid after all', status: 'REJECTED' } });
    check('approved -> rejected puts the day back to before the correction', r.code === 200 && rows.filter((x) => x.employeeId === 'E1' && x.date.getTime() === day(MON).getTime()).length === 2 && rows.some((x) => x.employeeId === 'E1' && x.clockIn.toISOString() === `${MON}T09:40:00.000Z` && x.statusOverride === null) && !rows.some((x) => x.employeeId === 'E1' && x.clockIn.toISOString() === `${MON}T09:30:00.000Z`), { r, rows: rows.filter((x) => x.employeeId === 'E1') });
    check('the row is now rejected', corrections.find((c) => c.id === e1id).status === 'REJECTED');
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '08:45', clockOut: '17:00', reason: 'Approved again', status: 'APPROVED' } });
    check('rejected -> approved applies the times again', r.code === 200 && rows.filter((x) => x.employeeId === 'E1' && x.date.getTime() === day(MON).getTime()).length === 1 && dayRow().clockIn.toISOString() === `${MON}T08:45:00.000Z`, { r, rows: rows.filter((x) => x.employeeId === 'E1') });
    locks.push({ organizationId: 'o1', month: '2026-08' });
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '09:00', clockOut: '17:00', reason: 'Locked month' } });
    check('edit in a locked month is refused (409)', r.code === 409 && /locked/i.test(r.message), r);
    r = await call('edit', 'A', { params: { id: e1id }, body: { clockIn: '09:00', clockOut: '17:00', reason: 'Undo in locked month', status: 'REJECTED' } });
    check('undo in a locked month is refused too (409)', r.code === 409, r);
    locks = [];
    // a rejected row can be edited without touching the attendance
    const rejId = corrections.find((c) => c.id === rej).id;
    r = await call('edit', 'A', { params: { id: rejId }, body: { clockIn: '10:00', clockOut: '16:00', reason: 'Wrong day, better times' } });
    check('editing a rejected row changes the row only', r.code === 200 && corrections.find((c) => c.id === rejId).status === 'REJECTED' && !rows.some((x) => x.employeeId === 'E1' && x.date.getTime() === day(TUE).getTime()), { r, rows });
    // a waiting request keeps its pending status when edited
    r = await call('create', 'E1', { body: { date: '2026-08-12', clockIn: '09:00', clockOut: '17:00', reason: 'Forgot to clock out' } });
    const pendId = corrections.find((c) => c.employeeId === 'E1' && c.status === 'PENDING').id;
    r = await call('edit', 'A', { params: { id: pendId }, body: { clockIn: '09:15', clockOut: '17:15', reason: 'Fixed the time', status: 'APPROVED' } });
    check('a pending request stays pending when edited (Approve / Reject decide it)', r.code === 200 && corrections.find((c) => c.id === pendId).status === 'PENDING' && corrections.find((c) => c.id === pendId).clockIn.toISOString() === '2026-08-12T09:15:00.000Z', r);

    // --- status override reaches the day status / pay ---
    check('override FULL: a short day counts as a full day', resolveDay({ minutes: 100, override: 'FULL' }).status === 'FULL');
    check('override HALF: a long day counts as a half day', resolveDay({ minutes: 600, override: 'HALF' }).status === 'HALF');
    check('override ABSENT: a worked day counts as absent', resolveDay({ minutes: 600, override: 'ABSENT' }).value === 0);
    check('no override: the hours decide', resolveDay({ minutes: 600 }).status === 'FULL' && resolveDay({ minutes: 30 }).status === 'ABSENT');
    check('a holiday still wins over an override', resolveDay({ minutes: 0, override: 'ABSENT', holiday: 'PAID' }).status === 'HOLIDAY');
    const week = buildDailyBreakdown([{ id: 'x', clockIn: new Date(`${MON}T09:00:00Z`), clockOut: new Date(`${MON}T10:00:00Z`), date: day(MON), statusOverride: 'FULL' }], [], [], MON, Date.now(), 0);
    check('the week breakdown carries the override of its day', week[0].override === 'FULL' && week[1].override === undefined, week[0]);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
