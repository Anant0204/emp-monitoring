// Leave balance: quota per leave type, balance worked out from leave entries (in-memory DB stub, no real database).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const people = {
    A: { id: 'A', fullName: 'Admin', role: 'ADMIN', teamId: null, organizationId: 'o1', status: 'ONLINE' },
    M: { id: 'M', fullName: 'Meera Manager', role: 'MANAGER', teamId: 't1', organizationId: 'o1', status: 'ONLINE' },
    E1: { id: 'E1', fullName: 'Asha Rao', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1', status: 'ONLINE', gender: 'FEMALE' },
    E2: { id: 'E2', fullName: 'Ravi Shah', role: 'EMPLOYEE', teamId: 't2', organizationId: 'o1', status: 'ONLINE', gender: 'FEMALE' },
};
const org = { id: 'o1', timeZone: 'UTC', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' };

let leaves, quotas, holidays, notices, seq;
const reset = () => { leaves = []; quotas = []; holidays = []; notices = []; seq = 0; };

const toMs = (v) => (v instanceof Date ? v.getTime() : new Date(v).getTime());
const matchVal = (actual, cond) => {
    if (cond === undefined) return true;
    if (cond === null) return actual === null || actual === undefined;
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('not' in cond) return actual !== cond.not;
        if ('in' in cond) return cond.in.includes(actual);
        if ('gte' in cond || 'lte' in cond) {
            const a = toMs(actual);
            if ('gte' in cond && a < toMs(cond.gte)) return false;
            if ('lte' in cond && a > toMs(cond.lte)) return false;
            return true;
        }
    }
    if (actual instanceof Date || cond instanceof Date) return toMs(actual) === toMs(cond);
    return actual === cond;
};
const matchWhere = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (k === 'OR') return v.some((sub) => matchWhere(row, sub));
    return matchVal(row[k], v);
});
const withEmployee = (l) => ({ ...l, employee: { fullName: people[l.employeeId].fullName, role: people[l.employeeId].role, teamId: people[l.employeeId].teamId } });

stub('config/db', {
    organization: { findUnique: async () => org },
    employee: {
        findUnique: async ({ where }) => people[where.id] || null,
        findMany: async ({ where }) => Object.values(people).filter((p) => matchWhere(p, where)),
    },
    holiday: { findMany: async ({ where }) => holidays.filter((h) => matchWhere(h, where)) },
    leaveQuota: {
        findMany: async ({ where }) => quotas.filter((q) => matchWhere(q, where)).map((q) => ({ ...q, employee: q.employeeId ? { fullName: people[q.employeeId].fullName } : null })),
        findFirst: async ({ where }) => quotas.find((q) => matchWhere(q, where)) || null,
        create: async ({ data }) => { const q = { id: 'Q' + (++seq), ...data }; quotas.push(q); return q; },
        update: async ({ where, data }) => { const q = quotas.find((x) => x.id === where.id); Object.assign(q, data); return q; },
        delete: async ({ where }) => { quotas = quotas.filter((x) => x.id !== where.id); return {}; },
        deleteMany: async ({ where }) => { const before = quotas.length; quotas = quotas.filter((q) => !(q.organizationId === where.organizationId && q.employeeId === where.employeeId && where.leaveType.in.includes(q.leaveType))); return { count: before - quotas.length }; },
    },
    timeOff: {
        findFirst: async ({ where }) => { const l = leaves.find((x) => matchWhere(x, where)); return l ? withEmployee(l) : null; },
        findMany: async ({ where }) => leaves.filter((x) => matchWhere(x, where)).map(withEmployee),
        create: async ({ data }) => { const l = { id: 'L' + (++seq), ...data }; leaves.push(l); return withEmployee(l); },
        update: async ({ where, data }) => { const l = leaves.find((x) => x.id === where.id); Object.assign(l, data); return withEmployee(l); },
    },
    notification: { create: async ({ data }) => { notices.push(data); return data; } },
    auditLog: { create: async ({ data }) => data },
});
stub('socket/server', { getIO: () => null, updateSessionStatus: () => {} });

const attendanceController = require(path.join(root, 'modules/attendance/attendance.controller'));
const balanceController = require(path.join(root, 'modules/leave-balance/leaveBalance.controller'));

const call = async (controller, fn, who, { body = {}, params = {}, query = {} } = {}) => {
    const p = people[who];
    const req = { user: { role: p.role, employeeId: p.id, teamId: p.teamId, organizationId: 'o1' }, body, params, query, ip: '127.0.0.1' };
    let out;
    const res = { status(code) { this.code = code; return this; }, json(payload) { out = { code: this.code, ...payload }; return this; } };
    await controller[fn](req, res);
    return out;
};
let defType = 'Maternity Leave';
const leave = (who, body) => call(attendanceController, 'createTimeOff', who, { body: { timeOffType: defType, ...body } });
const balance = async (who, query = { year: '2026' }) => (await call(balanceController, 'getBalances', who, { query })).data?.items || [];
const casual = async (who, query) => (await balance(who, query)).find((i) => i.leaveType === 'Maternity Leave');
const setQuota = (body) => call(balanceController, 'setQuota', 'A', { body });

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };

(async () => {
    let r;

    // --- quota setup ---
    reset();
    check('no quota set: balance list is empty', (await balance('E1')).length === 0);
    r = await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 12 });
    check('admin sets a company default quota', r.code === 200 && quotas.length === 1 && quotas[0].employeeId === null, r);
    check('new quota starts from the current year', quotas[0].startYear === new Date().getUTCFullYear(), quotas);
    r = await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 10 });
    check('saving the same type again updates, not duplicates', r.code === 200 && quotas.length === 1 && quotas[0].daysPerYear === 10, quotas);
    await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 12 });
    r = await setQuota({ leaveType: 'Maternity Leave', daysPerYear: -1 });
    check('negative quota refused', r.code === 400, r);
    r = await setQuota({ employeeId: 'A', leaveType: 'Maternity Leave', daysPerYear: 5 });
    check('admin has no quota (400)', r.code === 400, r);
    // Policy is "from 2026" for these tests
    quotas[0].startYear = 2026;
    let c = await casual('E1');
    check('fresh balance = quota', c && c.daysPerYear === 12 && c.balance === 12 && c.used === 0, c);

    // --- counting days ---
    r = await leave('A', { employeeId: 'E1', startDate: '2026-02-02', endDate: '2026-02-03' });
    c = await casual('E1');
    check('approved 2 day leave deducts 2', r.code === 200 && c.used === 2 && c.balance === 10, { r, c });

    r = await leave('A', { employeeId: 'E1', startDate: '2026-02-06', endDate: '2026-02-09' });
    c = await casual('E1');
    check('weekend inside a leave is not counted (Fri-Mon = 2 days)', c.used === 4, c);

    r = await leave('A', { employeeId: 'E1', startDate: '2026-02-11', endDate: '2026-02-11', halfDay: true, halfDayPeriod: 'AM' });
    c = await casual('E1');
    check('half day deducts 0.5', c.used === 4.5 && c.balance === 7.5, c);

    holidays.push({ id: 'H1', organizationId: 'o1', date: new Date('2026-02-17T00:00:00Z') });
    r = await leave('A', { employeeId: 'E1', startDate: '2026-02-16', endDate: '2026-02-18' });
    c = await casual('E1');
    check('a holiday inside a leave is not counted (3 days - 1 holiday = 2)', c.used === 6.5, c);

    // --- pending / unpaid / other types ---
    r = await leave('A', { employeeId: 'E1', startDate: '2026-03-02', endDate: '2026-03-02', status: 'PENDING' });
    c = await casual('E1');
    check('pending leave is shown as pending, not used', c.pending === 1 && c.used === 6.5 && c.available === 4.5, c);

    r = await leave('A', { employeeId: 'E1', startDate: '2026-03-03', endDate: '2026-03-04', timeOffType: 'Unpaid Leave' });
    c = await casual('E1');
    check('unpaid leave does not touch the balance', r.code === 200 && c.used === 6.5, c);

    r = await leave('A', { employeeId: 'E1', startDate: '2026-03-05', endDate: '2026-03-05', timeOffType: 'Sick Leave' });
    check('a type without quota is not limited', r.code === 200, r);

    // --- going over the balance ---
    r = await leave('E1', { startDate: '2026-04-06', endDate: '2026-04-17' });
    check('employee cannot apply for more days than the balance (409)', r.code === 409 && /Not enough Maternity Leave/.test(r.message), r);
    r = await leave('A', { employeeId: 'E1', startDate: '2026-04-06', endDate: '2026-04-17' });
    check('admin is stopped too unless allowOverBalance is sent (409)', r.code === 409, r);
    r = await leave('E1', { startDate: '2026-04-06', endDate: '2026-04-17', allowOverBalance: true });
    check('employee cannot override the balance', r.code === 409, r);
    r = await leave('A', { employeeId: 'E1', startDate: '2026-04-06', endDate: '2026-04-17', allowOverBalance: true });
    c = await casual('E1');
    check('admin can go over the balance on purpose', r.code === 200 && c.balance < 0, { r, c });

    // --- editing keeps the balance right ---
    reset();
    await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 12 }); quotas[0].startYear = 2026;
    await leave('A', { employeeId: 'E1', startDate: '2026-05-04', endDate: '2026-05-04', halfDay: true, halfDayPeriod: 'AM' });
    const halfId = leaves[0].id;
    r = await call(attendanceController, 'updateTimeOff', 'A', { params: { id: halfId }, body: { startDate: '2026-05-04', endDate: '2026-05-04', halfDay: false, timeOffType: 'Maternity Leave' } });
    c = await casual('E1');
    check('editing half day to full day deducts 1 (not 1.5)', r.code === 200 && c.used === 1 && c.balance === 11, { r, c });
    r = await call(attendanceController, 'updateTimeOff', 'A', { params: { id: halfId }, body: { startDate: '2026-05-04', endDate: '2026-05-29', halfDay: false, timeOffType: 'Maternity Leave' } });
    check('editing a leave past the balance is refused (409)', r.code === 409, r);

    // --- preview (used by the roster form) ---
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Maternity Leave', startDate: '2026-06-01', endDate: '2026-06-03' } });
    check('check shows days, balance after and not over', r.code === 200 && r.data.applies && r.data.days === 3 && r.data.after === 8 && r.data.over === false, r);
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Maternity Leave', startDate: '2026-06-01', endDate: '2026-06-30' } });
    check('check says over when too many days', r.data.over === true, r);
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Maternity Leave', startDate: '2026-05-04', endDate: '2026-05-04', excludeId: halfId } });
    check('check leaves the edited leave itself out', r.data.balance === 12, r);
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Unpaid Leave', startDate: '2026-06-01', endDate: '2026-06-03' } });
    check('check: unpaid leave does not apply', r.data.applies === false, r);

    // --- carry forward ---
    reset();
    await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 12 }); quotas[0].startYear = 2025;
    await leave('A', { employeeId: 'E1', startDate: '2025-03-03', endDate: '2025-03-05' });
    c = await casual('E1', { year: '2026' });
    check('unused leave is NOT carried to the next year (the new year starts at its quota of 12)', c.carried === 0 && c.balance === 12 && c.used === 0, c);
    c = await casual('E1', { year: '2025' });
    check('earlier year shows its own balance', c.carried === 0 && c.balance === 9, c);
    quotas[0].carryForward = true; // an old quota that still says carry forward changes nothing
    c = await casual('E1', { year: '2026' });
    check('an old carry forward flag is ignored: the new year starts at the quota', c.carried === 0 && c.balance === 12 && c.carryForward === false, c);

    defType = 'Casual Leave';
    // --- Annual total divided into Paid / Casual / Sick, credited month by month ---
    const policy = (extra = {}) => call(balanceController, 'setPolicy', 'A', { body: { annualTotal: 28, splits: { 'Paid Leave': 14, 'Casual Leave': 7, 'Sick Leave': 7 }, ...extra } });
    const THIS_YEAR = new Date().getUTCFullYear();
    // First Monday of a month, so the dates are always working days whatever year the test runs in
    const mon = (y, m) => { const d = new Date(Date.UTC(y, m - 1, 1)); while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1); return d; };
    const iso = (d, add = 0) => new Date(d.getTime() + add * 86400000).toISOString().slice(0, 10);
    const monthNow = new Date().getUTCMonth() + 1;
    reset();
    r = await policy({ splits: { 'Paid Leave': 14, 'Casual Leave': 7, 'Sick Leave': 6 } });
    check('division that does not add up to the total is refused (400)', r.code === 400 && /add up to 27/.test(r.message) && quotas.length === 0, r);
    r = await policy({ splits: { 'Paid Leave': 14, 'Casual Leave': 7, 'Sick Leave': 8 } });
    check('division above the total is refused too (400)', r.code === 400, r);
    r = await policy({ splits: { 'Paid Leave': 13.5, 'Casual Leave': 7.5, 'Sick Leave': 7 } });
    check('half days in the division are refused (400)', r.code === 400, r);
    r = await policy();
    check('exact division is saved as Annual total + 3 types', r.code === 200 && quotas.length === 4 && quotas.find((q) => q.leaveType === 'Annual Leave').daysPerYear === 28, quotas);
    r = await policy({ splits: { 'Paid Leave': 12, 'Casual Leave': 8, 'Sick Leave': 8 } });
    check('saving again updates the same 4 rows', r.code === 200 && quotas.length === 4 && quotas.find((q) => q.leaveType === 'Paid Leave').daysPerYear === 12, quotas);
    await policy();
    quotas.forEach((q) => { q.startYear = THIS_YEAR; });

    // the monthly schedule itself
    const sched = balanceController && require(path.join(root, 'modules/leave-balance/leaveBalance.service')).monthlySchedule([14, 7, 7]);
    const totals = Array.from({ length: 12 }, (_, m) => sched.reduce((sum, t) => sum + t[m], 0));
    const perMonth = totals.map((t, m) => t - (m === 0 ? 0 : totals[m - 1]));
    check('every month credits 2 or 3 days of the 28', perMonth.every((d) => d === 2 || d === 3), perMonth);
    check('December credit is exactly the quota of each type (14 / 7 / 7)', sched[0][11] === 14 && sched[1][11] === 7 && sched[2][11] === 7 && totals[11] === 28, sched);
    check('credit never goes down during the year', sched.every((t) => t.every((v, m) => m === 0 || v >= t[m - 1])), sched);
    let allExact = true;
    for (let a2 = 0; a2 <= 28; a2 += 1) for (let b2 = 0; a2 + b2 <= 28; b2 += 1) {
        const sc = require(path.join(root, 'modules/leave-balance/leaveBalance.service')).monthlySchedule([a2, b2, 28 - a2 - b2]);
        if (sc[0][11] !== a2 || sc[1][11] !== b2 || sc[2][11] !== 28 - a2 - b2) allExact = false;
        if (!sc.every((t) => t.every((v, m) => m === 0 || v >= t[m - 1]))) allExact = false;
    }
    check('every possible 28 day division ends exactly on its quota, never decreasing', allExact);

    // balance this year = credited so far
    let items = await balance('E1', { year: String(THIS_YEAR) });
    const get = (t) => items.find((i) => i.leaveType === t);
    check('items list Annual total + Paid + Casual + Sick', ['Annual Leave', 'Paid Leave', 'Casual Leave', 'Sick Leave'].every((t) => get(t)), items);
    check('Annual total is the sum of the three types (credited, balance)', get('Annual Leave').credited === get('Paid Leave').credited + get('Casual Leave').credited + get('Sick Leave').credited && get('Annual Leave').daysPerYear === 28, items);
    check('credited so far matches the schedule for this month', get('Annual Leave').credited === totals[monthNow - 1], { items, monthNow, totals });
    check('a past year has all 12 months credited', (await balance('E1', { year: String(THIS_YEAR - 1) })).find((i) => i.leaveType === 'Annual Leave').credited === 28);

    // taking leave in December (everything is credited by then): only the type used goes down; the total goes down with it
    const dec = THIS_YEAR - 1; // past year: everything is credited, easy to test
    quotas.forEach((q) => { q.startYear = dec; q.carryForward = false; });
    await leave('A', { employeeId: 'E1', startDate: iso(mon(dec, 12)), endDate: iso(mon(dec, 12), 1) });
    await leave('A', { employeeId: 'E1', startDate: iso(mon(dec, 12), 7), endDate: iso(mon(dec, 12), 7), timeOffType: 'Sick Leave' });
    await leave('A', { employeeId: 'E1', startDate: iso(mon(dec, 12), 14), endDate: iso(mon(dec, 12), 16), timeOffType: 'Paid Leave' });
    items = await balance('E1', { year: String(dec) });
    check('Casual leave reduces only Casual (and so the total)', get('Casual Leave').used === 2 && get('Casual Leave').balance === 5, items);
    check('Sick leave reduces only Sick', get('Sick Leave').used === 1 && get('Sick Leave').balance === 6, items);
    check('Paid Leave reduces only Paid Leave', get('Paid Leave').used === 3 && get('Paid Leave').balance === 11, items);
    check('Annual total left = 28 - 6 = 22 (sum of the three)', get('Annual Leave').used === 6 && get('Annual Leave').balance === 22, items);
    await leave('A', { employeeId: 'E1', startDate: iso(mon(dec, 12), 21), endDate: iso(mon(dec, 12), 21), timeOffType: 'Annual Leave' });
    check('an old "Annual Leave" entry counts as Paid Leave', (await balance('E1', { year: String(dec) })).find((i) => i.leaveType === 'Paid Leave').used === 4);

    // maternity / paternity are separate and given in full
    await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 60 });
    quotas.find((q) => q.leaveType === 'Maternity Leave').startYear = THIS_YEAR;
    r = await setQuota({ leaveType: 'Casual Leave', daysPerYear: 99 });
    check('Casual / Paid / Sick cannot be set outside the Annual policy (400)', r.code === 400, r);
    await leave('A', { employeeId: 'E1', startDate: iso(mon(THIS_YEAR, 3)), endDate: iso(mon(THIS_YEAR, 3), 4), timeOffType: 'Maternity Leave' });
    items = await balance('E1', { year: String(THIS_YEAR) });
    check('maternity leave: full 60 from the start of the year and does not touch the Annual total', get('Maternity Leave').credited === 60 && get('Maternity Leave').used === 5 && get('Annual Leave').used === 0, items);

    // leave checks use what is credited up to the leave month
    reset();
    await policy(); quotas.forEach((q) => { q.startYear = THIS_YEAR; });
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Paid Leave', startDate: iso(mon(THIS_YEAR, 12)), endDate: iso(mon(THIS_YEAR, 12), 1) } });
    check('a December leave sees the full year credited', r.data.available === 14 && r.data.annual.available === 28, r);
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E1', timeOffType: 'Paid Leave', startDate: `${THIS_YEAR}-01-05`, endDate: `${THIS_YEAR}-01-30` } });
    check('a January leave sees only January credit (not enough for the whole month)', r.data.over === true, r);
    r = await leave('E1', { startDate: `${THIS_YEAR}-01-05`, endDate: `${THIS_YEAR}-01-30`, timeOffType: 'Paid Leave' });
    check('employee cannot take more than what is credited by that month (409)', r.code === 409, r);
    r = await leave('E1', { startDate: iso(mon(THIS_YEAR, 12)), endDate: iso(mon(THIS_YEAR, 12), 1), timeOffType: 'Paid Leave' });
    check('the same employee can take a short December leave', r.code === 200, r);

    // own annual policy for one employee
    r = await call(balanceController, 'setPolicy', 'A', { body: { employeeId: 'E2', annualTotal: 20, splits: { 'Paid Leave': 10, 'Casual Leave': 5, 'Sick Leave': 5 } } });
    quotas.forEach((q) => { if (q.employeeId === 'E2') q.startYear = THIS_YEAR; });
    const e2 = (await balance('E2', { year: String(THIS_YEAR - 1) }));
    const e1 = (await balance('E1', { year: String(THIS_YEAR - 1) }));
    check("one employee's own annual policy replaces the default only for them", r.code === 200 && e2.find((i) => i.leaveType === 'Annual Leave').daysPerYear === 20 && e1.find((i) => i.leaveType === 'Annual Leave').daysPerYear === 28, { e1, e2 });
    r = await call(balanceController, 'deletePolicy', 'A', { query: { employeeId: 'E2' } });
    check('removing it goes back to the company default', r.code === 200 && (await balance('E2', { year: String(THIS_YEAR - 1) })).find((i) => i.leaveType === 'Annual Leave').daysPerYear === 28, r);

    // preview for the policy screen
    r = await call(balanceController, 'preview', 'A', { body: { splits: { 'Paid Leave': 14, 'Casual Leave': 7, 'Sick Leave': 7 } } });
    check('preview returns 12 monthly credits that add up to 28', r.code === 200 && r.data.total.length === 12 && r.data.total.reduce((a, b) => a + b, 0) === 28 && r.data.total.every((d) => d === 2 || d === 3), r);

    defType = 'Maternity Leave';
    // --- own quota for one employee ---
    reset();
    await setQuota({ leaveType: 'Maternity Leave', daysPerYear: 12 }); quotas[0].startYear = 2026;
    r = await setQuota({ employeeId: 'E1', leaveType: 'Maternity Leave', daysPerYear: 20 }); quotas[1].startYear = 2026;
    check('own quota saved for one employee', r.code === 200 && quotas.length === 2, r);
    c = await casual('E1');
    const c2 = await casual('E2');
    check("employee's own quota wins; others keep the default", c.daysPerYear === 20 && c.isCustom === true && c2.daysPerYear === 12, { c, c2 });
    r = await call(balanceController, 'deleteQuota', 'A', { params: { id: quotas[1].id } });
    c = await casual('E1');
    check('removing the own quota goes back to the default', r.code === 200 && c.daysPerYear === 12, { r, c });

    // --- who can see what ---
    r = await call(balanceController, 'getBalances', 'E1', { query: { employeeId: 'E2', year: '2026' } });
    check("employee cannot see someone else's balance (403)", r.code === 403, r);
    r = await call(balanceController, 'getBalances', 'M', { query: { employeeId: 'E1', year: '2026' } });
    check('manager sees own team employee balance', r.code === 200, r);
    r = await call(balanceController, 'getBalances', 'M', { query: { employeeId: 'E2', year: '2026' } });
    check('manager cannot see another team balance (403)', r.code === 403, r);
    r = await call(balanceController, 'getBalances', 'E1');
    check('employee sees own balance without sending an id', r.code === 200 && r.data.employeeId === 'E1', r);
    r = await call(balanceController, 'getTeamBalances', 'A', { query: { year: '2026' } });
    check('admin team table lists all non-admin employees', r.code === 200 && r.data.employees.length === 3, r);
    r = await call(balanceController, 'getTeamBalances', 'M', { query: { year: '2026' } });
    check('manager team table is self + own team only', r.data.employees.map((e) => e.employeeId).sort().join() === 'E1,M', r);
    r = await call(balanceController, 'check', 'E1', { body: { employeeId: 'E2', timeOffType: 'Maternity Leave', startDate: '2026-06-01', endDate: '2026-06-01' } });
    check("employee cannot check someone else's balance (403)", r.code === 403, r);

    // --- gender rule: Maternity only for female, Paternity only for male, no gender = neither ---
    people.E2.gender = 'MALE';
    await setQuota({ leaveType: 'Paternity Leave', daysPerYear: 15 });
    const day = iso(mon(THIS_YEAR, 3));
    const ask = (who, employeeId, type, add = 0) => { const d = iso(mon(THIS_YEAR, 3), add); return leave(who, { employeeId, startDate: d, endDate: d, timeOffType: type }); };
    r = await ask('A', 'E1', 'Maternity Leave');
    check('female employee can take Maternity leave', r.code === 201 || r.code === 200, r);
    r = await ask('A', 'E2', 'Maternity Leave');
    check('male employee cannot take Maternity leave (admin too)', r.code === 400 && /only for female/.test(r.message), r);
    r = await ask('A', 'E2', 'Paternity Leave');
    check('male employee can take Paternity leave', r.code === 201 || r.code === 200, r);
    r = await ask('A', 'E1', 'Paternity Leave', 1);
    check('female employee cannot take Paternity leave', r.code === 400 && /only for male/.test(r.message), r);
    people.E2.gender = null;
    r = await ask('A', 'E2', 'Paternity Leave', 1);
    check('no gender set: Paternity blocked with a clear message', r.code === 400 && /needs the employee's gender/.test(r.message), r);
    r = await call(balanceController, 'check', 'A', { body: { employeeId: 'E2', timeOffType: 'Maternity Leave', startDate: day, endDate: day } });
    check('check route reports the block', r.code === 200 && r.data.applies === false && /gender/.test(r.data.blocked || ''), r);
    r = await call(balanceController, 'getBalances', 'E2', { query: { year: String(THIS_YEAR) } });
    check('no gender: neither Maternity nor Paternity balance shows', !r.data.items.some((i) => /maternity|paternity/i.test(i.leaveType)), r.data.items);
    people.E2.gender = 'MALE';
    r = await call(balanceController, 'getBalances', 'E2', { query: { year: String(THIS_YEAR) } });
    check('male sees Paternity only', r.data.items.some((i) => i.leaveType === 'Paternity Leave') && !r.data.items.some((i) => i.leaveType === 'Maternity Leave'), r.data.items);
    r = await call(balanceController, 'getBalances', 'E1', { query: { year: String(THIS_YEAR) } });
    check('female sees Maternity only', r.data.items.some((i) => i.leaveType === 'Maternity Leave') && !r.data.items.some((i) => i.leaveType === 'Paternity Leave'), r.data.items);
    r = await call(balanceController, 'getTeamBalances', 'A', { query: { year: String(THIS_YEAR) } });
    const gE1 = r.data.employees.find((e) => e.employeeId === 'E1');
    const gE2 = r.data.employees.find((e) => e.employeeId === 'E2');
    check('team table follows gender', gE1.items.some((i) => i.leaveType === 'Maternity Leave') && !gE1.items.some((i) => i.leaveType === 'Paternity Leave') && gE2.items.some((i) => i.leaveType === 'Paternity Leave') && !gE2.items.some((i) => i.leaveType === 'Maternity Leave'), r.data.employees);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
