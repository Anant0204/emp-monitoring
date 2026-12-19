// Monthly-salary people in Payroll and Timesheets: one calculation, future salary starts on its date, manager sees only their team.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const { monthSegments, effectiveStructure, monthlyPayForRange } = require(root + 'utils/monthlyPay');

// ---------- pure: month pieces, structure in force ----------
const segs = monthSegments('2026-01-26', '2026-03-02');
check('a range is cut into calendar months', segs.length === 3 && segs[0].startKey === '2026-01-26' && segs[0].endKey === '2026-01-31' && segs[1].endKey === '2026-02-28' && segs[2].endKey === '2026-03-02');
check('a month inside one month stays one piece', monthSegments('2026-01-05', '2026-01-11').length === 1);
const A = { id: 'a', effectiveFrom: '2026-01-01', basic: 20000, hra: 8000 };
const B = { id: 'b', effectiveFrom: '2026-03-01', basic: 30000, hra: 10000 };
check('structure in force is the latest that started', effectiveStructure([A, B], '2026-02-28').id === 'a' && effectiveStructure([A, B], '2026-03-01').id === 'b');
check('no structure before the first date', effectiveStructure([A, B], '2025-12-31') === null);

const full = (s, e) => ({ payableDays: 22, fullDays: 22, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, overtimeMinutes: 0, overtimePay: 0, totalPay: 22000, dailyRate: 1000 });
const emp = (over = {}) => ({ id: 'e1', payRateType: 'MONTHLY', dailyRate: 1000, ...over });
const WD = 'Monday,Tuesday,Wednesday,Thursday,Friday';
check('a daily-rate person gets no monthly pay', monthlyPayForRange({ employee: emp({ payRateType: 'DAILY' }), structures: [A], workDays: WD, startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: full }) === null);
check('monthly person with no structure at all is paid by the daily rate', monthlyPayForRange({ employee: emp(), structures: [], workDays: WD, startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: full }) === null);
check('a salary that starts later does not apply yet', monthlyPayForRange({ employee: emp(), structures: [{ ...A, effectiveFrom: '2026-02-01' }], workDays: WD, startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: full }) === null);

let m = monthlyPayForRange({ employee: emp(), structures: [{ ...A, professionalTax: 200 }], workDays: WD, startKey: '2026-01-01', endKey: '2026-01-31', dayPayFor: full });
check('full January: gross 28,000, PF 1,800 + PT 200, net 26,000', m.gross === 28000 && m.deductions === 2000 && m.net === 26000);
check('the lines add up to the gross', m.earnings.reduce((t, e) => t + e.amount, 0) === m.gross);

// two months: January with salary A, March with salary B (effective 1 March) -> each month uses its own structure
const twoMonths = monthlyPayForRange({ employee: emp(), structures: [A, B], workDays: WD, startKey: '2026-02-01', endKey: '2026-03-31', dayPayFor: (s) => ({ ...full(), payableDays: s.startsWith('2026-02') ? 20 : 22 }) });
check('each month uses the structure in force at its end (Feb 20/20 of 28,000 + Mar 22/22 of 40,000)', twoMonths.gross === 68000 && twoMonths.segments.length === 2 && twoMonths.segments[1].monthlyGross === 40000);
const mixed = monthlyPayForRange({ employee: emp(), structures: [{ ...A, effectiveFrom: '2026-02-01' }], workDays: WD, startKey: '2026-01-15', endKey: '2026-02-28', dayPayFor: (s) => ({ ...full(), payableDays: s.startsWith('2026-01') ? 10 : 20, totalPay: s.startsWith('2026-01') ? 10000 : 20000 }) });
check('a month before the salary starts is paid by the daily rate, the next month by salary', mixed.segments[0].mode === 'DAILY' && mixed.segments[1].mode === 'MONTHLY' && mixed.gross === 10000 + 28000);

// ---------- payroll service with an in-memory database ----------
const at = (day, hour) => new Date(Date.UTC(2026, 0, day, hour));
const session = (day) => ({ id: `a${day}`, clockIn: at(day, 9), clockOut: at(day, 17), date: at(day, 0), duration: 8 * 3600 });
const weekdays = []; for (let d = 1; d <= 31; d++) { const wd = new Date(Date.UTC(2026, 0, d)).getUTCDay(); if (wd >= 1 && wd <= 5) weekdays.push(d); }

let db, sentMail;
const structure = (over = {}) => ({ id: 's1', effectiveFrom: new Date('2026-01-01T00:00:00Z'), createdAt: new Date('2025-12-01'), basic: 20000, hra: 8000, conveyance: 0, medical: 0, specialAllowance: 0, customEarnings: '[]', pfAuto: true, pfEmployee: 0, esicAuto: true, esicEmployee: 0, professionalTax: 200, tds: 0, customDeductions: '[]', ...over });
const person = (id, role, teamId, over = {}) => ({
    id, fullName: id.toUpperCase(), email: `${id}@x.com`, role, teamId, organizationId: 'o1', status: 'ACTIVE', payRateType: 'DAILY', dailyRate: 1000,
    team: { id: teamId, name: teamId }, attendance: weekdays.map(session), manualTimeEntries: [], activityLogs: [], timesheets: [], timeOffs: [], salaryStructures: [], ...over
});
const reset = () => {
    db = {
        employees: [
            person('adm', 'ADMIN', null),
            person('mgr', 'MANAGER', 't1', { payRateType: 'MONTHLY', salaryStructures: [structure({ id: 'sm' })] }),
            person('e1', 'EMPLOYEE', 't1', { payRateType: 'MONTHLY', salaryStructures: [structure()] }),
            person('e2', 'EMPLOYEE', 't1'),
            person('peer', 'MANAGER', 't1'),
            person('e3', 'EMPLOYEE', 't2', { payRateType: 'MONTHLY', salaryStructures: [structure({ id: 's3' })] })
        ]
    };
    sentMail = null;
};
// the parts of a Prisma "where" these tests use
const matches = (e, w = {}) => Object.entries(w).every(([k, v]) => {
    if (k === 'OR') return v.some(x => matches(e, x));
    if (k === 'AND') return v.every(x => matches(e, x));
    if (v && typeof v === 'object' && 'not' in v) return e[k] !== v.not;
    return e[k] === v;
});
stub('config/db', {
    employee: {
        findMany: async ({ where }) => db.employees.filter(e => matches(e, where)),
        findFirst: async ({ where }) => db.employees.find(e => matches(e, where)) || null,
        findUnique: async ({ where }) => db.employees.find(e => e.id === where.id) || null
    },
    timesheet: { findMany: async () => [], findUnique: async () => null, create: async ({ data }) => ({ id: 't1', approvals: [], ...data }), update: async ({ data }) => data },
    attendanceSnapshot: { findMany: async ({ where }) => (db.snapshots || []).filter(s => where.month.in.includes(s.month) && where.employeeId.in.includes(s.employeeId)) },
    attendance: { findMany: async ({ where }) => (db.employees.find(e => e.id === where.employeeId) || db.employees[0]).attendance },
    manualTime: { findMany: async () => [] },
    timeOff: { findMany: async () => [] },
    holiday: { findMany: async () => [] },
    activityLog: { findMany: async () => [] },
    salaryStructure: { findMany: async ({ where }) => (db.employees.find(e => e.id === where.employeeId) || { salaryStructures: [] }).salaryStructures },
    organization: { findUnique: async () => ({ legalName: 'Acme', timeZone: 'UTC', workDays: WD, currency: 'INR', payrollSetting: null, workStartTime: '09:00', workEndTime: '18:00' }) },
    notification: { create: async ({ data }) => data }
});
stub('utils/email.service', { sendMail: async (mail) => { sentMail = mail; return { sent: true }; } });
const payroll = require(root + 'modules/payroll/payroll.service');
const timesheetsService = require(root + 'modules/timesheets/timesheets.service');

(async () => {
    const start = new Date(2026, 0, 1), end = new Date(2026, 0, 31);
    const admin = { role: 'ADMIN', employeeId: 'adm' };
    reset();
    let rows = await payroll.getPayrollRecords('o1', start, end, {}, admin);
    const unlockedGross = rows.find(r => r.employeeId === 'e1').grossPay;
    const e1 = rows.find(r => r.employeeId === 'e1'), e2 = rows.find(r => r.employeeId === 'e2');
    check('a monthly person earns the full salary for a full month', e1.payType === 'MONTHLY' && e1.grossPay === 28000 && e1.deductions === 2000 && e1.netPay === 26000);
    check('the payslip lines add up (earnings - deductions = net)', (() => {
        const earn = e1.particulars.filter(p => p.type === 'Earning').reduce((t, p) => t + p.amount, 0);
        const ded = e1.particulars.filter(p => p.type === 'Deduction').reduce((t, p) => t + p.amount, 0);
        return Math.abs(earn - e1.grossPay) < 0.01 && Math.abs(ded - e1.deductions) < 0.01;
    })());
    check('the payslip shows the PF line', e1.particulars.find(p => p.label === 'Provident Fund (PF)').amount === 1800 && e1.employerContribution.pf === 1800);
    check('a daily-rate person is paid by the day as before', e2.payType === 'DAILY' && e2.grossPay === 22000 && e2.deductions === 0 && e2.netPay === 22000);
    check('the admin is not in the payroll', !rows.find(r => r.employeeId === 'adm'));

    // half the month worked
    reset(); db.employees[2].attendance = weekdays.slice(0, 11).map(session);
    [rows] = [await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin)];
    check('11 of 22 days: half the salary, PF on the basic earned, fixed PT still taken', rows[0].grossPay === 14000 && rows[0].deductions === 1400 && rows[0].netPay === 12600);

    // salary starts later: the daily rate still pays January
    reset(); db.employees[2].salaryStructures = [structure({ effectiveFrom: new Date('2026-02-01T00:00:00Z') })];
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin);
    check('a salary that starts on 1 Feb does not change January (still the daily rate)', rows[0].payType === 'DAILY' && rows[0].grossPay === 22000);

    // overtime and unpaid month
    reset(); db.employees[2].attendance = weekdays.map(d => ({ ...session(d), clockOut: at(d, 18) })).slice(0, 1).concat(weekdays.slice(1).map(session));
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin);
    check('overtime of a monthly person is paid from the salary day rate (1h x 28000/22/8 x 1.5)', rows[0].overtimeHours === 1 && rows[0].overtimePay === 238.64);
    reset(); db.employees[2].attendance = [];
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin);
    check('a month with no paid day earns nothing and has no fixed deductions', rows[0].grossPay === 0 && rows[0].deductions === 0 && rows[0].netPay === 0);

    // a locked month: pay follows the day counts saved at lock time, not the live attendance
    reset();
    db.snapshots = [{ employeeId: 'e1', month: '2026-01', data: JSON.stringify({ summary: { payCounts: { fullDays: 11, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, payableDays: 11, overtimeMinutes: 0 } } }) }];
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin);
    check('a locked month pays from the saved days (11 of 22), although the live attendance has 22', unlockedGross === 28000 && rows[0].grossPay === 14000 && rows[0].payableDays === 11 && rows[0].fullDays === 11);
    db.snapshots = [];
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e1' }, admin);
    check('without a lock the live attendance is used', rows[0].grossPay === 28000);
    db.snapshots = [{ employeeId: 'e1', month: '2026-01', data: JSON.stringify({ summary: { payCounts: { fullDays: 5, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, payableDays: 5, overtimeMinutes: 0 } } }) }];
    rows = await payroll.getPayrollRecords('o1', new Date(2026, 0, 1), new Date(2026, 0, 15), { userId: 'e1' }, admin);
    check('a part of a locked month is still calculated live', rows[0].grossPay === 14000 /* 11 live days, not the 5 saved ones */);
    db.snapshots = [];

    // summary
    reset();
    const summary = await payroll.getPayrollSummary('o1', { startDate: '2026-01-01', endDate: '2026-01-31' }, admin);
    check('summary total adds monthly gross and daily pay (2 monthly 28,000 + 1 monthly 28,000 + 2 daily 22,000)', summary.totalPayroll === 3 * 28000 + 2 * 22000 && summary.staffCount === 5);

    // manager: own team (employees) and self, never another team, never a peer manager, never an admin
    const manager = { role: 'MANAGER', employeeId: 'mgr' };
    rows = await payroll.getPayrollRecords('o1', start, end, {}, manager);
    check('a manager sees their team\'s employees and themselves only', rows.map(r => r.employeeId).sort().join() === 'e1,e2,mgr');
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e3' }, manager);
    check('a manager asking for another team\'s employee gets nothing', rows.length === 0);
    rows = await payroll.getPayrollRecords('o1', start, end, { teamId: 't2' }, manager);
    check('a manager asking for another team gets nothing', rows.length === 0);
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'peer' }, manager);
    check('a manager cannot see a peer manager', rows.length === 0);
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'adm' }, manager);
    check('a manager cannot see the admin', rows.length === 0);
    rows = await payroll.getPayrollRecords('o1', start, end, { userId: 'e2' }, manager);
    check('a manager can ask for one person of their team', rows.length === 1 && rows[0].employeeId === 'e2');
    const mSummary = await payroll.getPayrollSummary('o1', { startDate: '2026-01-01', endDate: '2026-01-31' }, manager);
    check('the manager summary counts only the team (3 people)', mSummary.staffCount === 3);

    let err;
    try { await payroll.emailPayslip('o1', { employeeId: 'e3', startDate: '2026-01-01', endDate: '2026-01-31' }, manager); } catch (e) { err = e; }
    check('a manager cannot email a payslip of another team', err && err.statusCode === 403 && !sentMail);
    await payroll.emailPayslip('o1', { employeeId: 'e2', startDate: '2026-01-01', endDate: '2026-01-31' }, manager);
    check('a manager can email a payslip of their team', !!sentMail);

    // weekly timesheet of a monthly person: a day is worth monthly gross / working days
    reset(); db.employees[2].attendance = [5, 6, 7, 8, 9].map(session);
    const sheet = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('weekly timesheet of a monthly person is not zero (5 days x 28000/22)', sheet.payableDays === 5 && Math.abs(sheet.totalPay - 6363.64) < 0.02 && Math.abs(sheet.dailyRate - 1272.73) < 0.01);
    reset(); db.employees[3].attendance = [5, 6, 7, 8, 9].map(session);
    const dailySheet = await timesheetsService.getWeeklyTimesheet('o1', 'e2', '2026-01-05');
    check('weekly timesheet of a daily-rate person is unchanged', dailySheet.totalPay === 5000 && dailySheet.dailyRate === 1000);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
