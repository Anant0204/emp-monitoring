// Shift Roster & Late Detection tests (in-memory DB stub, no real database).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const people = {
    A: { id: 'A', fullName: 'Admin', role: 'ADMIN', teamId: null, organizationId: 'o1', status: 'ONLINE' },
    M: { id: 'M', fullName: 'Meera Manager', role: 'MANAGER', teamId: 't1', organizationId: 'o1', status: 'ONLINE' },
    M2: { id: 'M2', fullName: 'Other Manager', role: 'MANAGER', teamId: 't2', organizationId: 'o1', status: 'ONLINE' },
    E1: { id: 'E1', fullName: 'Asha Rao', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1', status: 'ONLINE' },
    E2: { id: 'E2', fullName: 'Ravi Shah', role: 'EMPLOYEE', teamId: 't2', organizationId: 'o1', status: 'ONLINE' },
    GONE: { id: 'GONE', fullName: 'Left Co', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1', status: 'DEACTIVATED' },
};

const org = {
    id: 'o1',
    legalName: 'Test Org',
    timeZone: 'Asia/Kolkata',
    workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday',
};

let templates, shifts, holidays, leaves, notices, alertLogs, auditLogs, seq;
const reset = () => {
    templates = [];
    shifts = [];
    holidays = [];
    leaves = [];
    notices = [];
    alertLogs = [];
    auditLogs = [];
    seq = 0;
};

const toMs = (v) => (v instanceof Date ? v.getTime() : new Date(v).getTime());
const matchVal = (actual, cond) => {
    if (cond === undefined) return true;
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('not' in cond) return actual !== cond.not;
        if ('in' in cond) return cond.in.some((x) => (x instanceof Date || actual instanceof Date ? toMs(x) === toMs(actual) : x === actual));
        if ('gte' in cond || 'lte' in cond) {
            const a = toMs(actual);
            if ('gte' in cond && a < toMs(cond.gte)) return false;
            if ('lte' in cond && a > toMs(cond.lte)) return false;
            return true;
        }
    }
    if (actual instanceof Date || cond instanceof Date) {
        return toMs(actual) === toMs(cond);
    }
    return actual === cond;
};

const matchWhere = (row, where = {}) => {
    return Object.entries(where).every(([k, v]) => {
        if (k === 'OR') return v.some((sub) => matchWhere(row, sub));
        if (k === 'AND') return v.every((sub) => matchWhere(row, sub));
        return matchVal(row[k], v);
    });
};

stub('config/db', {
    $transaction: async (ops) => Promise.all(ops),
    organization: {
        findUnique: async ({ where }) => (where.id === org.id ? org : null),
    },
    employee: {
        findUnique: async ({ where }) => {
            const p = people[where.id];
            if (!p) return null;
            return { ...p, team: p.teamId ? { id: p.teamId, name: `Team ${p.teamId}` } : null };
        },
        findMany: async ({ where }) => {
            return Object.values(people)
                .filter((p) => matchWhere(p, where))
                .map((p) => ({ ...p, team: p.teamId ? { id: p.teamId, name: `Team ${p.teamId}` } : null }));
        },
    },
    shiftTemplate: {
        findMany: async ({ where }) => templates.filter((t) => matchWhere(t, where)),
        findFirst: async ({ where }) => templates.find((t) => matchWhere(t, where)) || null,
        create: async ({ data }) => {
            const t = { id: 'T' + (++seq), createdAt: new Date(), updatedAt: new Date(), ...data };
            templates.push(t);
            return t;
        },
        update: async ({ where, data }) => {
            const t = templates.find((x) => x.id === where.id);
            Object.assign(t, data, { updatedAt: new Date() });
            return t;
        },
        delete: async ({ where }) => {
            const idx = templates.findIndex((x) => x.id === where.id);
            const [removed] = templates.splice(idx, 1);
            return removed;
        },
    },
    shift: {
        findMany: async ({ where }) => shifts.filter((s) => matchWhere(s, where)),
        findFirst: async ({ where }) => shifts.find((s) => matchWhere(s, where)) || null,
        create: async ({ data }) => {
            const s = { id: 'S' + (++seq), createdAt: new Date(), updatedAt: new Date(), ...data };
            shifts.push(s);
            return s;
        },
        deleteMany: async ({ where }) => {
            const before = shifts.length;
            shifts = shifts.filter((s) => !matchWhere(s, where));
            return { count: before - shifts.length };
        },
    },
    holiday: {
        findMany: async ({ where }) => holidays.filter((h) => matchWhere(h, where)),
        findFirst: async ({ where }) => holidays.find((h) => matchWhere(h, where)) || null,
    },
    timeOff: {
        findMany: async ({ where }) => leaves.filter((l) => matchWhere(l, where)),
        findFirst: async ({ where }) => leaves.find((l) => matchWhere(l, where)) || null,
    },
    notification: {
        create: async ({ data }) => {
            notices.push(data);
            return data;
        },
    },
    auditLog: {
        create: async ({ data }) => {
            auditLogs.push(data);
            return data;
        },
    },
    alertSettings: {
        findUnique: async () => ({ headcountLateThreshold: 15 }),
    },
    alertLog: {
        findFirst: async ({ where }) => alertLogs.find((a) => matchWhere(a, where)) || null,
        create: async ({ data }) => {
            const a = { id: 'AL' + (++seq), createdAt: new Date(), ...data };
            alertLogs.push(a);
            return a;
        },
    },
});
stub('socket/server', { getIO: () => null, emitToManagers: () => {} });

const rosterController = require(path.join(root, 'modules/roster/roster.controller'));
const alertsService = require(path.join(root, 'modules/alerts/alerts.service'));

const call = async (fn, who, { body = {}, params = {}, query = {} } = {}) => {
    const p = people[who];
    const req = {
        user: { role: p.role, employeeId: p.id, teamId: p.teamId, organizationId: 'o1' },
        body,
        params,
        query,
        ip: '127.0.0.1',
    };
    let out;
    const res = {
        status(code) { this.code = code; return this; },
        json(payload) { out = { code: this.code, ...payload }; return this; },
    };
    await rosterController[fn](req, res);
    return out;
};

let pass = 0, fail = 0;
const check = (name, ok, extra) => {
    ok ? pass++ : fail++;
    console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra));
};

(async () => {
    let r;

    // 1. Week must start on Monday
    reset();
    r = await call('getWeek', 'A', { query: { weekStart: '2026-02-03' } }); // Tuesday
    check('weekStart non-Monday rejected with 400', r.code === 400, r);
    r = await call('getWeek', 'A', { query: { weekStart: '2026-02-02' } }); // Monday
    check('weekStart Monday accepted (7 days returned)', r.code === 200 && r.data.days.length === 7, r);

    // 2. Role scoping for getWeek
    const adminIds = r.data.employees.map((e) => e.id).sort();
    check('admin sees all active non-admins', JSON.stringify(adminIds) === JSON.stringify(['E1', 'E2', 'M', 'M2']), adminIds);

    r = await call('getWeek', 'M', { query: { weekStart: '2026-02-02' } });
    const mgrIds = r.data.employees.map((e) => e.id).sort();
    check('manager sees only self + own team employees', JSON.stringify(mgrIds) === JSON.stringify(['E1', 'M']), mgrIds);

    r = await call('getWeek', 'E1', { query: { weekStart: '2026-02-02' } });
    check('employee sees only self', r.data.employees.length === 1 && r.data.employees[0].id === 'E1', r.data.employees);

    // 3. Template validation: invalid time rejected, overnight allowed
    r = await call('createTemplate', 'A', { body: { name: 'Bad', startTime: '25:00', endTime: '09:00' } });
    check('invalid HH:mm rejected (400)', r.code === 400, r);

    r = await call('createTemplate', 'A', { body: { name: 'Night', startTime: '22:00', endTime: '06:00', color: '#30382B' } });
    check('overnight shift template allowed (201)', r.code === 201 && r.data.startTime === '22:00' && r.data.endTime === '06:00', r);
    const nightTpl = r.data;

    r = await call('createTemplate', 'A', { body: { name: 'Morning', startTime: '09:00', endTime: '18:00', color: '#B9955B' } });
    const morningTpl = r.data;

    // 4. Permissions & deactivated employee checks on setCell
    r = await call('setCell', 'E1', { body: { employeeId: 'E1', date: '2026-02-02', templateId: morningTpl.id } });
    check('employee cannot edit shift (403)', r.code === 403, r);

    r = await call('setCell', 'M', { body: { employeeId: 'E2', date: '2026-02-02', templateId: morningTpl.id } });
    check('manager cannot edit another team (403)', r.code === 403, r);

    r = await call('setCell', 'A', { body: { employeeId: 'A', date: '2026-02-02', templateId: morningTpl.id } });
    check('cannot schedule ADMIN employee (403)', r.code === 403, r);

    r = await call('setCell', 'A', { body: { employeeId: 'GONE', date: '2026-02-02', templateId: morningTpl.id } });
    check('cannot schedule deactivated employee (400)', r.code === 400, r);

    // 5. Set cell, replace existing shift, notification, clear cell
    notices = [];
    r = await call('setCell', 'M', { body: { employeeId: 'E1', date: '2026-02-02', templateId: morningTpl.id } });
    check('manager can assign shift to own team employee', r.code === 200 && r.data.shift.startTime === '09:00', r);
    check('employee notification created with targetUserId', notices.length === 1 && notices[0].targetUserId === 'E1', notices);

    r = await call('setCell', 'A', { body: { employeeId: 'E1', date: '2026-02-02', templateId: nightTpl.id } });
    check('setCell replaces existing shift (still 1 shift for date)', r.code === 200 && shifts.filter((s) => s.employeeId === 'E1').length === 1 && r.data.shift.startTime === '22:00', shifts);

    r = await call('setCell', 'A', { body: { employeeId: 'E1', date: '2026-02-02', templateId: null } });
    check('setCell with templateId null clears cell', r.code === 200 && r.data.cleared === true && shifts.length === 0, r);

    // 6. Warnings for leave, holiday, weekly-off (allowed, not blocking)
    holidays.push({ id: 'H1', organizationId: 'o1', date: new Date('2026-02-04T00:00:00Z'), name: 'Founder Day', isPaid: true });
    leaves.push({ id: 'L1', organizationId: 'o1', employeeId: 'E1', status: 'APPROVED', startDate: new Date('2026-02-04T00:00:00Z'), endDate: new Date('2026-02-04T00:00:00Z'), timeOffType: 'Sick' });
    r = await call('setCell', 'A', { body: { employeeId: 'E1', date: '2026-02-04', templateId: morningTpl.id } });
    check('leave + holiday warnings returned without blocking', r.code === 200 && r.data.warnings.includes('leave') && r.data.warnings.includes('holiday'), r);

    // Sunday 2026-02-08 is weekly off
    r = await call('setCell', 'A', { body: { employeeId: 'E1', date: '2026-02-08', templateId: morningTpl.id } });
    check('a shift on an organization off day is allowed with no weekly-off warning', r.code === 200 && !r.data.warnings.includes('weekly-off'), r);

    // 7. Template delete keeps assigned shifts
    r = await call('deleteTemplate', 'A', { params: { id: morningTpl.id } });
    check('template delete succeeds and keeps assigned shifts', r.code === 200 && shifts.length === 2, { r, shiftCount: shifts.length });

    // 8. Copy week skips existing unless overwrite=true
    await call('setCell', 'A', { body: { employeeId: 'E2', date: '2026-02-04', templateId: nightTpl.id } });
    // Target week 2026-02-09 already has a shift on Wed 2026-02-11 for E1
    await call('setCell', 'A', { body: { employeeId: 'E1', date: '2026-02-11', templateId: nightTpl.id } });
    r = await call('copyWeek', 'A', { body: { fromWeekStart: '2026-02-02', toWeekStart: '2026-02-09', overwrite: false } });
    check('copyWeek skips existing cells when overwrite=false', r.code === 200 && r.data.copied === 2 && r.data.skipped === 1, r);

    r = await call('copyWeek', 'A', { body: { fromWeekStart: '2026-02-02', toWeekStart: '2026-02-09', overwrite: true } });
    check('copyWeek overwrites existing cells when overwrite=true', r.code === 200 && r.data.copied === 3 && r.data.skipped === 0, r);

    // 8b. Fill whole week for one employee (skips weekly off, holiday, approved leave)
    reset();
    r = await call('createTemplate', 'A', { body: { name: 'Morning', startTime: '06:00', endTime: '14:00' } });
    const fillTpl = r.data;
    holidays.push({ id: 'H2', organizationId: 'o1', date: new Date('2026-02-05T00:00:00Z'), name: 'Local Day', isPaid: true });
    leaves.push({ id: 'L2', organizationId: 'o1', employeeId: 'E1', status: 'APPROVED', startDate: new Date('2026-02-04T00:00:00Z'), endDate: new Date('2026-02-04T00:00:00Z'), timeOffType: 'Sick' });
    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: fillTpl.id } });
    check('fillWeek fills only working days (Mon, Tue, Fri)', r.code === 200 && r.data.filled === 3 && r.data.skippedDays.length === 4 && shifts.length === 3, r);
    check('fillWeek shifts carry template times', shifts.every((x) => x.startTime === '06:00' && x.endTime === '14:00'), shifts);

    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: fillTpl.id } });
    check('fillWeek twice does not duplicate shifts', r.code === 200 && shifts.length === 3, shifts);

    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-03', templateId: fillTpl.id } });
    check('fillWeek non-Monday rejected (400)', r.code === 400, r);
    r = await call('fillWeek', 'E1', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: fillTpl.id } });
    check('employee cannot fillWeek (403)', r.code === 403, r);
    r = await call('fillWeek', 'M', { body: { employeeId: 'E2', weekStart: '2026-02-02', templateId: fillTpl.id } });
    check('manager cannot fillWeek for another team (403)', r.code === 403, r);
    r = await call('fillWeek', 'M', { body: { employeeId: 'E1', weekStart: '2026-02-09', templateId: fillTpl.id } });
    check('manager can fillWeek for own team employee', r.code === 200 && r.data.filled === 5, r);
    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-09', templateId: 'nope' } });
    check('fillWeek unknown template (404)', r.code === 404, r);
    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: null } });
    check('fillWeek with templateId null clears that week only', r.code === 200 && r.data.cleared === true && shifts.length === 5 && shifts.every((x) => x.date >= new Date('2026-02-09T00:00:00Z')), { r, shifts });

    // 8c. Fill week with admin-chosen off days (company weekly off no longer forced)
    reset();
    r = await call('createTemplate', 'A', { body: { name: 'Night', startTime: '22:00', endTime: '06:00' } });
    const offTpl = r.data;
    // Old shift on the day that will be marked off
    shifts.push({ id: 'S_X', organizationId: 'o1', employeeId: 'E1', date: new Date('2026-02-04T00:00:00Z'), startTime: '09:00', endTime: '18:00' });
    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: offTpl.id, offDays: ['2026-02-04', '2026-02-08'] } });
    const dates = shifts.map((x) => x.date.toISOString().slice(0, 10)).sort();
    check('custom off days: other 5 days get the shift (incl. Saturday)', r.code === 200 && r.data.filled === 5 && JSON.stringify(dates) === JSON.stringify(['2026-02-02', '2026-02-03', '2026-02-05', '2026-02-06', '2026-02-07']), { r, dates });
    check('custom off day removes the old shift on that day', !dates.includes('2026-02-04'), dates);

    r = await call('fillWeek', 'A', { body: { employeeId: 'E1', weekStart: '2026-02-02', templateId: offTpl.id, offDays: ['2026-02-20'] } });
    check('off day outside the week rejected (400)', r.code === 400, r);

    r = await call('fillWeek', 'A', { body: { employeeId: 'E2', weekStart: '2026-02-02', templateId: offTpl.id, offDays: [] } });
    check('empty offDays fills all 7 days', r.code === 200 && r.data.filled === 7, r);

    // 8d. Roster shows pending leave too (marked pending); only approved leave raises a shift warning
    reset();
    leaves.push({ id: 'LP', organizationId: 'o1', employeeId: 'E1', status: 'PENDING', startDate: new Date('2026-02-03T00:00:00Z'), endDate: new Date('2026-02-03T00:00:00Z'), timeOffType: 'Casual Leave' });
    leaves.push({ id: 'LA', organizationId: 'o1', employeeId: 'E1', status: 'APPROVED', startDate: new Date('2026-02-04T00:00:00Z'), endDate: new Date('2026-02-04T00:00:00Z'), timeOffType: 'Sick Leave' });
    leaves.push({ id: 'LR', organizationId: 'o1', employeeId: 'E1', status: 'REJECTED', startDate: new Date('2026-02-05T00:00:00Z'), endDate: new Date('2026-02-05T00:00:00Z'), timeOffType: 'Other' });
    shifts.push({ id: 'SP', organizationId: 'o1', employeeId: 'E1', date: new Date('2026-02-03T00:00:00Z'), startTime: '09:00', endTime: '18:00' });
    r = await call('getWeek', 'A', { query: { weekStart: '2026-02-02' } });
    const lv = r.data.leaves;
    check('getWeek returns approved + pending leave with status, not rejected', lv.length === 2 && lv.find((l) => l.id === 'LP').status === 'PENDING' && lv.find((l) => l.id === 'LA').status === 'APPROVED', lv);
    check('leave carries paid / unpaid flag for PL / UL', lv.every((l) => l.isPaid === true), lv);
    check('pending leave does not raise a leave warning on the shift', !r.data.shifts.find((x) => x.id === 'SP').warnings.includes('leave'), r.data.shifts);

    // 9. Late arrival detection uses shift of CLOCK-IN DATE in org timezone (no fallback to old shifts)
    reset();
    // E1 has an old shift on 2026-02-02 (09:00), but NO shift on 2026-02-03
    shifts.push({ id: 'S_OLD', organizationId: 'o1', employeeId: 'E1', date: new Date('2026-02-02T00:00:00Z'), startTime: '09:00', endTime: '18:00' });
    // Clock-in on 2026-02-03 at 10:00 IST (04:30 UTC)
    const noShiftAlert = await alertsService.evaluateLateArrival({
        employeeId: 'E1',
        organizationId: 'o1',
        clockInTime: new Date('2026-02-03T04:30:00Z'),
    });
    check('late alert NOT raised when employee has no shift on clock-in date', noShiftAlert === null && alertLogs.length === 0, noShiftAlert);

    // Now add shift on 2026-02-03 (09:00 IST) -> clock-in at 09:30 IST (04:00 UTC) is 30m late
    shifts.push({ id: 'S_TODAY', organizationId: 'o1', employeeId: 'E1', date: new Date('2026-02-03T00:00:00Z'), startTime: '09:00', endTime: '18:00' });
    const lateAlert = await alertsService.evaluateLateArrival({
        employeeId: 'E1',
        organizationId: 'o1',
        clockInTime: new Date('2026-02-03T04:00:00Z'),
    });
    check('late alert raised when shift exists on clock-in date in org timezone', Boolean(lateAlert) && alertLogs.length === 1, lateAlert);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
