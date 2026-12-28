// Leave: employee applies, admin and the team manager decide, who may do what.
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
    M2: { id: 'M2', fullName: 'Other Manager', role: 'MANAGER', teamId: 't2', organizationId: 'o1', status: 'ONLINE' },
    M3: { id: 'M3', fullName: 'Teamless Manager', role: 'MANAGER', teamId: null, organizationId: 'o1', status: 'ONLINE' },
    E1: { id: 'E1', fullName: 'Asha Rao', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1', status: 'ONLINE' },
    E2: { id: 'E2', fullName: 'Ravi Shah', role: 'EMPLOYEE', teamId: 't2', organizationId: 'o1', status: 'ONLINE' },
    GONE: { id: 'GONE', fullName: 'Left Co', role: 'EMPLOYEE', teamId: 't1', organizationId: 'o1', status: 'DEACTIVATED' }
};
let leaves, notices, seq;
const reset = () => { leaves = []; notices = []; seq = 0; };
const withEmployee = (l) => ({ ...l, employee: { fullName: people[l.employeeId].fullName, role: people[l.employeeId].role, teamId: people[l.employeeId].teamId } });
const matches = (l, where = {}) => Object.entries(where).every(([k, v]) => {
    if (k === 'startDate') return !v.lte || l.startDate <= v.lte;
    if (k === 'endDate') return !v.gte || l.endDate >= v.gte;
    if (k === 'status' && v && v.in) return v.in.includes(l.status);
    if (v && typeof v === 'object' && 'not' in v) return l[k] !== v.not;
    return v === undefined || l[k] === v;
});
stub('config/db', {
    leaveQuota: { findMany: async () => [] },
    employee: { findUnique: async ({ where }) => people[where.id] || null },
    timeOff: {
        findFirst: async ({ where }) => { const l = leaves.find(x => matches(x, where)); return l ? withEmployee(l) : null; },
        findMany: async ({ where }) => leaves.filter(x => matches(x, where)).map(withEmployee),
        create: async ({ data }) => { const l = { id: 'L' + (++seq), ...data }; leaves.push(l); return withEmployee(l); },
        update: async ({ where, data }) => { const l = leaves.find(x => x.id === where.id); Object.assign(l, data); return withEmployee(l); },
        updateMany: async ({ where, data }) => { const hit = leaves.filter(x => matches(x, where)); hit.forEach(l => Object.assign(l, data)); return { count: hit.length }; },
        deleteMany: async ({ where }) => { const hit = leaves.filter(x => matches(x, where)); leaves = leaves.filter(x => !hit.includes(x)); return { count: hit.length }; }
    },
    notification: { create: async ({ data }) => { notices.push(data); return data; } }
});
stub('socket/server', { getIO: () => null, updateSessionStatus: () => {} });

const controller = require(path.join(root, 'modules/attendance/attendance.controller'));

const call = async (fn, who, { body = {}, params = {}, query = {} } = {}) => {
    const p = people[who];
    const req = { user: { role: p.role, employeeId: p.id, teamId: p.teamId, organizationId: 'o1' }, body, params, query };
    let out;
    const res = { status(code) { this.code = code; return this; }, json(payload) { out = { code: this.code, ...payload }; return this; } };
    await controller[fn](req, res);
    return out;
};
const apply = (who, extra = {}) => call('createTimeOff', who, { body: { startDate: '2026-02-02', endDate: '2026-02-03', timeOffType: 'Sick Leave', ...extra } });

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };

(async () => {
    let r;

    // --- applying ---
    reset();
    r = await apply('E1');
    check('employee leave starts as PENDING', r.code === 200 && r.data.status === 'PENDING' && r.data.employeeId === 'E1', r);
    check('request notifies about the employee (admin and team manager see it)', notices.length === 1 && notices[0].targetUserId === 'E1' && /Waiting for approval/.test(notices[0].description), notices);
    r = await apply('E1', { employeeId: 'E2' });
    check('employee cannot apply for someone else', r.code === 403, r);
    r = await apply('E1', { startDate: '2026-02-03', endDate: '2026-02-05' });
    check('overlapping dates are refused', r.code === 409, r);
    r = await apply('E1', { startDate: '2026-03-05', endDate: '2026-03-01' });
    check('end before start is refused', r.code === 400, r);
    r = await apply('E1', { status: 'APPROVED', startDate: '2026-04-01', endDate: '2026-04-01' });
    check('employee cannot send their own APPROVED status', r.code === 200 && r.data.status === 'PENDING' && r.data.reviewedAt === null, r);

    reset();
    r = await apply('M');
    check("manager's own leave is PENDING (admin decides)", r.data.status === 'PENDING' && r.data.employeeId === 'M', r);
    r = await apply('M', { employeeId: 'E1', startDate: '2026-05-01', endDate: '2026-05-01' });
    check('manager adding leave for own team member is approved at once', r.code === 200 && r.data.status === 'APPROVED' && r.data.reviewedById === 'M' && r.data.reviewedByName === 'Meera Manager', r);
    r = await apply('M', { employeeId: 'E2', startDate: '2026-05-02', endDate: '2026-05-02' });
    check('manager cannot add leave for another team', r.code === 403, r);
    r = await apply('A', { employeeId: 'M', startDate: '2026-06-01', endDate: '2026-06-01' });
    check("admin adding a manager's leave is approved at once", r.code === 200 && r.data.status === 'APPROVED', r);
    r = await apply('A', { employeeId: 'GONE', startDate: '2026-06-01', endDate: '2026-06-01' });
    check('deactivated employee cannot get leave', r.code === 403, r);

    // --- admin / manager entering leave as pending (roster) ---
    reset();
    r = await apply('A', { employeeId: 'E1', status: 'PENDING', startDate: '2026-07-01', endDate: '2026-07-01' });
    check('admin can keep leave PENDING for an employee', r.code === 200 && r.data.status === 'PENDING' && r.data.reviewedById === null, r);
    r = await apply('M', { employeeId: 'E1', status: 'PENDING', startDate: '2026-07-02', endDate: '2026-07-02' });
    check('manager can keep own-team leave PENDING', r.code === 200 && r.data.status === 'PENDING', r);
    r = await apply('A', { employeeId: 'E1', status: 'APPROVED', startDate: '2026-07-03', endDate: '2026-07-03' });
    check('admin APPROVED is still approved at once', r.code === 200 && r.data.status === 'APPROVED', r);

    // --- editing a leave (half day -> full day) ---
    reset();
    await apply('A', { employeeId: 'E1', startDate: '2026-08-03', endDate: '2026-08-03', halfDay: true, halfDayPeriod: 'AM' });
    await apply('A', { employeeId: 'E1', startDate: '2026-08-10', endDate: '2026-08-10' });
    const half = leaves[0];
    r = await call('updateTimeOff', 'A', { params: { id: half.id }, body: { startDate: '2026-08-03', endDate: '2026-08-03', halfDay: false, timeOffType: 'Sick Leave' } });
    check('admin edits a half day leave into a full day', r.code === 200 && leaves[0].halfDay === false && leaves[0].halfDayPeriod === null && leaves[0].status === 'APPROVED', r);
    r = await call('updateTimeOff', 'A', { params: { id: half.id }, body: { startDate: '2026-08-03', endDate: '2026-08-05', halfDay: false } });
    check('edit can extend the dates', r.code === 200 && leaves[0].singleDay === false, r);
    r = await call('updateTimeOff', 'A', { params: { id: half.id }, body: { startDate: '2026-08-09', endDate: '2026-08-10', halfDay: false } });
    check('edit overlapping another leave of the same employee is refused', r.code === 409, r);
    r = await call('updateTimeOff', 'A', { params: { id: half.id }, body: { startDate: '2026-08-05', endDate: '2026-08-03', halfDay: false } });
    check('edit with end before start is refused', r.code === 400, r);
    r = await call('updateTimeOff', 'A', { params: { id: half.id }, body: { startDate: '2026-08-03', endDate: '2026-08-04', halfDay: true, halfDayPeriod: 'AM' } });
    check('half day edit must be a single date', r.code === 400, r);
    r = await call('updateTimeOff', 'E1', { params: { id: half.id }, body: { startDate: '2026-08-03', endDate: '2026-08-03', halfDay: false } });
    check('employee cannot edit leave (403)', r.code === 403, r);
    r = await call('updateTimeOff', 'M', { params: { id: half.id }, body: { startDate: '2026-08-03', endDate: '2026-08-03', halfDay: false } });
    check('manager can edit own team employee leave', r.code === 200, r);
    leaves.push({ id: 'LX', employeeId: 'E2', organizationId: 'o1', status: 'APPROVED', startDate: new Date('2026-09-01'), endDate: new Date('2026-09-01'), timeOffType: 'Casual Leave', isPaid: true });
    r = await call('updateTimeOff', 'M', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', halfDay: false } });
    check('manager cannot edit another team leave (403)', r.code === 403, r);
    r = await call('updateTimeOff', 'A', { params: { id: 'nope' }, body: { startDate: '2026-09-01', endDate: '2026-09-01' } });
    check('edit unknown leave (404)', r.code === 404, r);
    leaves.find((l) => l.id === 'LX').status = 'REJECTED';
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01' } });
    check('a rejected leave can be opened and edited again', r.code === 200 && leaves.find((l) => l.id === 'LX').status === 'REJECTED', r);
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', status: 'APPROVED' } });
    const lx = leaves.find((l) => l.id === 'LX');
    check('rejected leave can be changed to approved again', r.code === 200 && lx.status === 'APPROVED' && lx.reviewedAt instanceof Date, r);
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', status: 'REJECTED', reviewNote: 'Changed my mind' } });
    check('approved leave can be changed to rejected with a note', r.code === 200 && lx.status === 'REJECTED' && lx.reviewNote === 'Changed my mind', r);
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', status: 'PENDING' } });
    check('leave can go back to pending (review details cleared)', r.code === 200 && lx.status === 'PENDING' && lx.reviewedByName === null && lx.reviewNote === null, r);
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', status: 'APPROVED', isPaid: false } });
    check('approve again as unpaid in the same edit', r.code === 200 && lx.status === 'APPROVED' && lx.isPaid === false, r);
    r = await call('updateTimeOff', 'A', { params: { id: 'LX' }, body: { startDate: '2026-09-01', endDate: '2026-09-01', status: 'DONE' } });
    check('unknown status is refused (400)', r.code === 400, r);

    // --- deciding ---
    reset();
    await apply('E1'); await apply('E2'); await apply('M'); await apply('M2');
    const id = (who) => leaves.find(l => l.employeeId === who).id;
    r = await call('reviewTimeOff', 'M', { params: { id: id('E1') }, body: { decision: 'APPROVED' } });
    check('manager approves a leave of their own team', r.code === 200 && leaves.find(l => l.employeeId === 'E1').status === 'APPROVED', r);
    check('approval records who decided', leaves.find(l => l.employeeId === 'E1').reviewedById === 'M' && !!leaves.find(l => l.employeeId === 'E1').reviewedAt);
    check('employee is told it was approved (paid)', notices[notices.length - 1].targetUserId === 'E1' && /approved/.test(notices[notices.length - 1].description) && /paid/.test(notices[notices.length - 1].description), notices[notices.length - 1]);
    r = await call('reviewTimeOff', 'M', { params: { id: id('E2') }, body: { decision: 'APPROVED' } });
    check('manager cannot approve another team', r.code === 403 && leaves.find(l => l.employeeId === 'E2').status === 'PENDING', r);
    r = await call('reviewTimeOff', 'M', { params: { id: id('M') }, body: { decision: 'APPROVED' } });
    check('manager cannot approve their own leave', r.code === 403 && leaves.find(l => l.employeeId === 'M').status === 'PENDING', r);
    r = await call('reviewTimeOff', 'M', { params: { id: id('M2') }, body: { decision: 'APPROVED' } });
    check("manager cannot approve another manager's leave", r.code === 403, r);
    r = await call('reviewTimeOff', 'E1', { params: { id: id('E2') }, body: { decision: 'APPROVED' } });
    check('employee cannot approve anything', r.code === 403 && leaves.find(l => l.employeeId === 'E2').status === 'PENDING', r);
    r = await call('reviewTimeOff', 'A', { params: { id: id('M') }, body: { decision: 'APPROVED' } });
    check("admin approves a manager's leave", r.code === 200 && leaves.find(l => l.employeeId === 'M').status === 'APPROVED', r);
    r = await call('reviewTimeOff', 'A', { params: { id: id('E2') }, body: { decision: 'REJECTED', note: 'Release week' } });
    check('admin rejects with a reason', r.code === 200 && leaves.find(l => l.employeeId === 'E2').status === 'REJECTED' && leaves.find(l => l.employeeId === 'E2').reviewNote === 'Release week', r);
    check('employee is told why it was rejected', /rejected/.test(notices[notices.length - 1].description) && /Release week/.test(notices[notices.length - 1].description), notices[notices.length - 1]);
    r = await call('reviewTimeOff', 'A', { params: { id: id('E2') }, body: { decision: 'APPROVED' } });
    check('a reviewed leave cannot be decided again', r.code === 409 && leaves.find(l => l.employeeId === 'E2').status === 'REJECTED', r);
    r = await call('reviewTimeOff', 'A', { params: { id: id('M2') }, body: { decision: 'MAYBE' } });
    check('only APPROVED or REJECTED are accepted', r.code === 400, r);
    r = await call('reviewTimeOff', 'A', { params: { id: 'nope' }, body: { decision: 'APPROVED' } });
    check('unknown leave id gives 404', r.code === 404, r);

    // --- cancelling ---
    reset();
    await apply('E1'); await apply('E2', { startDate: '2026-02-10', endDate: '2026-02-10' });
    r = await call('cancelTimeOff', 'E1', { params: { id: leaves.find(l => l.employeeId === 'E2').id } });
    check("employee cannot cancel someone else's request", r.code === 409 && leaves.length === 2, r);
    r = await call('cancelTimeOff', 'E1', { params: { id: leaves.find(l => l.employeeId === 'E1').id } });
    check('employee cancels their own pending request', r.code === 200 && leaves.length === 1, r);
    leaves[0].status = 'APPROVED';
    r = await call('cancelTimeOff', 'E2', { params: { id: leaves[0].id } });
    check('an approved leave cannot be cancelled by the employee', r.code === 409 && leaves.length === 1, r);

    // --- a manager who has no team yet ---
    reset();
    r = await apply('M3');
    check('manager without a team can still ask for own leave', r.code === 200 && r.data.status === 'PENDING', r);
    r = await call('getTimeOffs', 'M3');
    check('manager without a team sees their own leave', r.code === 200 && r.data.length === 1 && r.data[0].employeeId === 'M3', r);
    r = await apply('M3', { employeeId: 'E1', startDate: '2026-07-01', endDate: '2026-07-01' });
    check('manager without a team still cannot add leave for others', r.code === 403, r);

    // --- who sees what ---
    reset();
    await apply('E1'); await apply('E2', { startDate: '2026-02-10', endDate: '2026-02-10' });
    r = await call('getTimeOffs', 'E1');
    check('employee sees only their own leaves', r.data.length === 1 && r.data[0].employeeId === 'E1', r);
    r = await call('getTimeOffs', 'A');
    check('admin sees every leave', r.data.length === 2, r);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
