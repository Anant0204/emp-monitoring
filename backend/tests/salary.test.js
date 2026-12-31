// Monthly salary: calculation (proration, PF, ESIC, fixed deductions, overtime), structure API, admin only, org scoping.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const { calculateSalary, workingDaysInMonth, monthlyGrossOf, cleanRules } = require(root + 'utils/salaryCalc');

// ---------- calculation ----------
const S = { basic: 20000, hra: 8000, conveyance: 1600, medical: 1250, specialAllowance: 4150, customEarnings: [{ name: 'Bonus', amount: 5000 }],
    pfAuto: true, esicAuto: true, professionalTax: 200, tds: 500, customDeductions: [{ name: 'Loan EMI', amount: 1000 }] };
check('monthly gross adds all earnings', monthlyGrossOf(S) === 40000);
check('working days: Mon-Fri of Jan 2026 = 22', workingDaysInMonth('2026-01', 'Monday,Tuesday,Wednesday,Thursday,Friday') === 22);
check('working days: with Saturday too = 27', workingDaysInMonth('2026-01', 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday') === 27);

let r = calculateSalary({ structure: S, payableDays: 22, workingDays: 22 });
check('full month earns the full gross', r.grossEarned === 40000 && r.factor === 1);
check('PF is 12% of basic capped at the 15,000 ceiling = 1800', r.deductions.find(d => d.key === 'pf').amount === 1800);
check('ESIC does not apply above 21,000 monthly gross', r.esicApplies === false && !r.deductions.find(d => d.key === 'esic'));
check('PT, TDS and custom deduction are fixed', r.deductions.find(d => d.key === 'professionalTax').amount === 200 && r.deductions.find(d => d.key === 'tds').amount === 500 && r.deductions.find(d => d.key === 'deduction1').amount === 1000);
check('net = gross - deductions', r.totalDeductions === 3500 && r.netPay === 36500);
check('employer PF shown, not deducted', r.employer.pf === 1800);

r = calculateSalary({ structure: S, payableDays: 11, workingDays: 22 });
check('half the days pay half of every earning', r.grossEarned === 20000 && r.earnings.find(e => e.key === 'basic').amount === 10000);
check('PF follows the basic earned (10,000 -> 1,200)', r.deductions.find(d => d.key === 'pf').amount === 1200);
check('fixed deductions are not prorated', r.deductions.find(d => d.key === 'professionalTax').amount === 200);

r = calculateSalary({ structure: S, payableDays: 0, workingDays: 22 });
check('fully unpaid month: no earnings and no fixed deductions', r.grossEarned === 0 && r.totalDeductions === 0 && r.netPay === 0);

r = calculateSalary({ structure: S, rules: { pfCeilingOn: false }, payableDays: 22, workingDays: 22 });
check('ceiling off: PF on the whole basic = 2400', r.deductions.find(d => d.key === 'pf').amount === 2400);

r = calculateSalary({ structure: { ...S, pfAuto: false, pfEmployee: 999 }, payableDays: 22, workingDays: 22 });
check('manual PF amount is used', r.deductions.find(d => d.key === 'pf').amount === 999);

const low = { basic: 10000, hra: 4000, conveyance: 0, medical: 0, specialAllowance: 0, customEarnings: [], professionalTax: 0, tds: 0, customDeductions: [] };
r = calculateSalary({ structure: low, payableDays: 22, workingDays: 22 });
check('ESIC applies when monthly gross is within 21,000: 0.75% of 14,000 = 105', r.esicApplies && r.deductions.find(d => d.key === 'esic').amount === 105);
check('employer ESIC 3.25% of 14,000 = 455', r.employer.esic === 455);
r = calculateSalary({ structure: { ...low, esicAuto: false, esicEmployee: 50 }, payableDays: 22, workingDays: 22 });
check('manual ESIC amount is used', r.deductions.find(d => d.key === 'esic').amount === 50);

r = calculateSalary({ structure: low, payableDays: 22, workingDays: 22, overtimeMinutes: 120 });
const daily = 14000 / 22;
check('overtime = hours x (daily/8) x 1.5', Math.abs(r.overtimePay - Math.round(2 * (daily / 8) * 1.5 * 100) / 100) < 0.011);
r = calculateSalary({ structure: low, payableDays: 24, workingDays: 22 });
check('work beyond the working days is paid at the daily rate', r.extraDays === 2 && Math.abs(r.extraDaysPay - Math.round(2 * daily * 100) / 100) < 0.011);

r = calculateSalary({ structure: { ...low, tds: 50000 }, payableDays: 22, workingDays: 22 });
check('net pay is never below zero, with a warning', r.netPay === 0 && r.warnings.length === 1);
r = calculateSalary({ structure: low, payableDays: 5, workingDays: 0 });
check('no working days earns nothing', r.grossEarned === 0 && r.warnings.length === 1);
check('bad rule values fall back to defaults', cleanRules({ pfEmployeeRate: 'abc', pfWageCeiling: null }).pfEmployeeRate === 12 && cleanRules({}).pfWageCeiling === 15000);

// ---------- service ----------
const audits = [];
stub('utils/audit.util', { createAuditLog: async (a) => { audits.push(a); } });
stub('utils/orgCurrency', { getOrgCurrency: async () => 'INR' });
const db = {
    employees: [
        { id: 'e1', organizationId: 'o1', fullName: 'Asha', role: 'EMPLOYEE', teamId: 't1', payRateType: 'DAILY', dailyRate: 1000, status: 'ACTIVE' },
        { id: 'e2', organizationId: 'o1', fullName: 'Ravi', role: 'EMPLOYEE', teamId: 't2', payRateType: 'MONTHLY', dailyRate: 0, status: 'ACTIVE' },
        { id: 'm1', organizationId: 'o1', fullName: 'Manu', role: 'MANAGER', teamId: 't1', payRateType: 'DAILY', dailyRate: 0, status: 'ACTIVE' },
        { id: 'a1', organizationId: 'o1', fullName: 'Boss', role: 'ADMIN', payRateType: 'DAILY', dailyRate: 0, status: 'ACTIVE' },
        { id: 'x1', organizationId: 'o2', fullName: 'Other', role: 'EMPLOYEE', payRateType: 'DAILY', dailyRate: 0, status: 'ACTIVE' }
    ],
    structures: [], settings: [], payslips: [], locks: []
};
let seq = 0;
const matches = (row, w = {}) => Object.entries(w).every(([k, v]) => {
    if (v && typeof v === 'object' && v.lte) return new Date(row[k]) <= v.lte;
    return row[k] === v || (v instanceof Date && new Date(row[k]).getTime() === v.getTime());
});
stub('config/db', {
    employee: {
        // the manager scope used by this test: employees of team t1 (role EMPLOYEE) and the manager
        findMany: async ({ where }) => db.employees.filter(e => e.organizationId === where.organizationId && (where.__managerOf ? (e.id === where.__managerOf || (e.teamId === 't1' && e.role === 'EMPLOYEE')) : (e.role !== 'ADMIN' && (!where.payRateType || e.payRateType === where.payRateType)))),
        findFirst: async ({ where }) => {
            if (where.__managerOf) return db.employees.find(e => e.id === where.id && e.organizationId === where.organizationId && (e.id === where.__managerOf || (e.teamId === 't1' && e.role === 'EMPLOYEE'))) || null;
            return db.employees.find(e => matches(e, where)) || null;
        },
        findUnique: async ({ where }) => db.employees.find(e => e.id === where.id) || null,
        update: async ({ where, data }) => Object.assign(db.employees.find(e => e.id === where.id), data)
    },
    salaryStructure: {
        findFirst: async ({ where }) => db.structures.filter(s => matches(s, where)).sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0] || null,
        findMany: async ({ where }) => db.structures.filter(s => matches(s, where)).sort((a, b) => b.effectiveFrom - a.effectiveFrom),
        count: async ({ where }) => db.structures.filter(s => matches(s, where)).length,
        create: async ({ data }) => { const row = { id: 's' + (++seq), createdAt: new Date(), ...data }; db.structures.push(row); return row; },
        update: async ({ where, data }) => Object.assign(db.structures.find(s => s.id === where.id), data)
    },
    payrollSetting: {
        findUnique: async ({ where }) => db.settings.find(s => s.organizationId === where.organizationId) || null,
        upsert: async ({ where, create, update }) => {
            let row = db.settings.find(s => s.organizationId === where.organizationId);
            if (row) Object.assign(row, update); else { row = { ...create }; db.settings.push(row); }
            return row;
        }
    },
    organization: { findUnique: async () => ({ workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' }) },
    attendanceLock: { findMany: async ({ where }) => db.locks.filter(l => where.month.in.includes(l.month)) },
    payslip: {
        findFirst: async ({ where }) => db.payslips.find(p => p.organizationId === where.organizationId && p.employeeId === where.employeeId && p.period === where.period) || null,
        findMany: async ({ where }) => db.payslips.filter(p => p.organizationId === where.organizationId && (!where.period || p.period === where.period) && (!where.employeeId || (where.employeeId.in ? where.employeeId.in.includes(p.employeeId) : where.employeeId === p.employeeId))),
        create: async ({ data }) => { const row = { id: 'p' + (++seq), createdAt: new Date(), ...data }; db.payslips.push(row); return row; },
        delete: async ({ where }) => { db.payslips.splice(db.payslips.findIndex(p => p.id === where.id), 1); }
    }
});
let recordCalls = [];
stub('modules/payroll/payroll.service', {
    // A manager sees their own team's employees and themselves, an admin everyone but admins
    scopeEmployeeWhere: async (org, requester) => (requester.role === 'MANAGER' ? { organizationId: org, __managerOf: requester.employeeId } : { organizationId: org, role: { not: 'ADMIN' } }),
    getPayrollRecords: async (org, start, end, params) => {
        recordCalls.push({ start, end, params });
        const person = db.employees.find(e => e.id === params.userId && e.organizationId === org);
        if (!person) return [];
        return [{
            employeeId: person.id, payType: person.payRateType === 'MONTHLY' ? 'MONTHLY' : 'DAILY', orgName: 'Acme', team: 'Ops',
            particulars: [{ label: 'Basic Salary', type: 'Earning', amount: 22000 }, { label: 'Provident Fund (PF)', type: 'Deduction', amount: 1800 }],
            employerContribution: { pf: 1800, esic: 0 }, warnings: [], payableDays: 22, workingDays: 22,
            fullDays: 22, halfDays: 0, leaveDays: 0, unpaidLeaveDays: 0, holidayDays: 0, overtimeHours: 0, totalHours: 176, dailyRate: 1000,
            grossPay: 30000, deductions: 3000, netPay: 27000
        }];
    }
});
const service = require(root + 'modules/salary/salary.service');
const { structureSchema, rulesSchema } = require(root + 'modules/salary/salary.validation');
const admin = { id: 'a1', name: 'Boss' };
const body = { effectiveFrom: '2026-01-01', basic: 20000, hra: 8000, conveyance: 0, medical: 0, specialAllowance: 0, customEarnings: [], pfAuto: true, pfEmployee: 0, esicAuto: true, esicEmployee: 0, professionalTax: 200, tds: 0, customDeductions: [] };

(async () => {
    const parsed = structureSchema.safeParse(body);
    check('valid structure passes validation', parsed.success);
    check('structure with no earnings is refused', !structureSchema.safeParse({ ...body, basic: 0, hra: 0 }).success);
    check('negative amount is refused', !structureSchema.safeParse({ ...body, tds: -1 }).success);
    check('bad date is refused', !structureSchema.safeParse({ ...body, effectiveFrom: '01-01-2026' }).success);
    check('rules above 100 percent are refused', !rulesSchema.safeParse({ pfEmployeeRate: 120 }).success);

    const saved = await service.saveStructure('o1', 'e1', parsed.data, admin);
    check('saving returns the monthly gross', saved.monthlyGross === 28000);
    check('saving switches the person to monthly pay', db.employees[0].payRateType === 'MONTHLY');
    check('audit log has gross only, not the amounts of each line', audits.length === 1 && audits[0].metadata.monthlyGrossAfter === 28000 && audits[0].metadata.basic === undefined);

    await service.saveStructure('o1', 'e1', { ...parsed.data, basic: 22000 }, admin);
    check('same effective date replaces, not duplicates', db.structures.length === 1 && db.structures[0].basic === 22000);
    await service.saveStructure('o1', 'e1', { ...parsed.data, effectiveFrom: '2026-04-01', basic: 25000 }, admin);
    check('new date adds history', db.structures.length === 2);

    const view = await service.getEmployeeSalary('o1', 'e1');
    check('history lists newest first', view.history[0].effectiveFrom === '2026-04-01' && view.history.length === 2);
    check('current is the latest started structure', view.current.effectiveFrom === '2026-04-01');
    check('the view carries the per-day and per-hour rate of this month', view.currentRate && typeof view.currentRate.perHour === 'number' && view.currentRate.perDay >= view.currentRate.perHour);

    let err;
    try { await service.getEmployeeSalary('o1', 'x1'); } catch (e) { err = e; }
    check('another organization\'s employee is not found', err && err.statusCode === 404);
    err = null;
    try { await service.saveStructure('o1', 'a1', parsed.data, admin); } catch (e) { err = e; }
    check('an admin has no salary structure', err && err.statusCode === 400);
    err = null;
    try { await service.setMode('o1', 'm1', 'MONTHLY', admin); } catch (e) { err = e; }
    check('monthly mode needs a structure first', err && err.statusCode === 400);
    await service.setMode('o1', 'e1', 'DAILY', admin);
    check('mode can go back to daily', db.employees[0].payRateType === 'DAILY');

    // preview: the payroll record of that month, for a monthly-paid person only
    await service.setMode('o1', 'e1', 'MONTHLY', admin);
    const jan = await service.previewPayslip('o1', 'e1', '2026-01');
    check('preview returns the payroll record of the month', jan.record.netPay === 27000 && jan.month === '2026-01' && jan.monthComplete === true && jan.finalized === false);
    check('preview asks for the whole calendar month', recordCalls.at(-1).start.getDate() === 1 && recordCalls.at(-1).end.getDate() === 31 && recordCalls.at(-1).params.userId === 'e1');
    await service.setMode('o1', 'e1', 'DAILY', admin);
    err = null;
    try { await service.previewPayslip('o1', 'e1', '2026-01'); } catch (e) { err = e; }
    check('a daily-rate person has no monthly preview', err && err.statusCode === 400);
    await service.setMode('o1', 'e1', 'MONTHLY', admin);

    // a person who left still has a last payslip
    db.employees[0].status = 'DEACTIVATED';
    check('a deactivated person can still be previewed', (await service.previewPayslip('o1', 'e1', '2026-01')).record.netPay === 27000);
    db.employees[0].status = 'ACTIVE';

    // finalize: only a finished month, only once, frozen copy, reopen by the admin
    err = null;
    const nextMonth = new Date(); const thisMonth = nextMonth.toISOString().slice(0, 7);
    try { await service.finalizePayslip('o1', 'e1', thisMonth, admin); } catch (e) { err = e; }
    check('the running month cannot be finalized', err && err.statusCode === 400);
    err = null;
    try { await service.finalizePayslip('o1', 'e1', '2026-01', admin); } catch (e) { err = e; }
    check('finalize needs the attendance of the month to be locked first', err && err.statusCode === 409 && /Lock the attendance/.test(err.message) && db.payslips.length === 0);
    // A month locked for other people only: this person is still live, so the payslip waits for their own lock
    db.locks.push({ month: '2025-11', meta: JSON.stringify({ peopleIds: ['someone-else'] }) });
    err = null;
    try { await service.finalizePayslip('o1', 'e1', '2025-11', admin); } catch (e) { err = e; }
    check('finalize is refused for a person who is not locked yet, even when others are', err && err.statusCode === 409 && /Lock the attendance of this person/.test(err.message) && !db.payslips.some(p => p.period === '2025-11'));
    check('preview tells whether the attendance is locked', (await service.previewPayslip('o1', 'e1', '2026-01')).attendanceLocked === false);
    db.locks.push({ month: '2026-01' });
    const slip = await service.finalizePayslip('o1', 'e1', '2026-01', admin);
    check('finalize saves the frozen payslip', slip.netPay === 27000 && slip.status === 'FINALIZED' && db.payslips.length === 1 && JSON.parse(db.payslips[0].details).particulars.length === 2);
    check('finalize is logged without salary lines', audits.at(-1).action === 'Payslip finalized' && audits.at(-1).metadata.netPay === 27000 && !audits.at(-1).metadata.particulars);
    err = null;
    try { await service.finalizePayslip('o1', 'e1', '2026-01', admin); } catch (e) { err = e; }
    check('a finalized payslip cannot be finalized twice', err && err.statusCode === 409);
    check('preview now says finalized', (await service.previewPayslip('o1', 'e1', '2026-01')).finalized === true);

    // who may read it
    const full = await service.getPayslip('o1', 'e1', '2026-01', { role: 'EMPLOYEE', employeeId: 'e1' });
    check('the person reads their own payslip with all lines', full.details.particulars.length === 2 && full.details.employer.pf === 1800);
    err = null;
    try { await service.getPayslip('o1', 'e1', '2026-01', { role: 'EMPLOYEE', employeeId: 'e2' }); } catch (e) { err = e; }
    check('another employee cannot read it', err && err.statusCode === 403);
    check('an admin reads a payslip', (await service.getPayslip('o1', 'e1', '2026-01', { role: 'ADMIN', employeeId: 'a1' })).netPay === 27000);
    err = null;
    try { await service.getPayslip('o1', 'e1', '2026-01', { role: 'MANAGER', employeeId: 'm1' }); } catch (e) { err = e; }
    check('a manager cannot read a payslip of their team: pay is for the admin', err && err.statusCode === 403);
    check('list for a manager shows only their team', (await service.listPayslips('o1', '2026-01', { role: 'MANAGER', employeeId: 'm1' })).length === 1);
    check('list for another manager of another team is empty', (await service.listPayslips('o2', '2026-01', { role: 'MANAGER', employeeId: 'zz' })).length === 0);
    check('my payslips lists only my own', (await service.listMyPayslips('o1', 'e1')).length === 1 && (await service.listMyPayslips('o1', 'e2')).length === 0);
    err = null;
    try { await service.getPayslip('o1', 'e1', '2025-11', { role: 'EMPLOYEE', employeeId: 'e1' }); } catch (e) { err = e; }
    check('a month without a finalized payslip is not found', err && err.statusCode === 404);

    const re = await service.reopenPayslip('o1', 'e1', '2026-01', admin, 'wrong overtime');
    check('reopen removes the frozen payslip and is logged with the reason', re.reopened && db.payslips.length === 0 && audits.at(-1).action === 'Payslip reopened' && audits.at(-1).metadata.reason === 'wrong overtime');
    check('after reopen it can be finalized again', (await service.finalizePayslip('o1', 'e1', '2026-01', admin)).status === 'FINALIZED');
    err = null;
    try { await service.reopenPayslip('o1', 'e1', '2025-05', admin); } catch (e) { err = e; }
    check('reopen of a payslip that does not exist is refused', err && err.statusCode === 404);

    // finalize everyone: one by one, the rest go through when one is skipped
    err = null;
    try { await service.finalizeAll('o1', thisMonth, admin); } catch (e) { err = e; }
    check('finalize-all: the running month is refused', err && err.statusCode === 400);
    const all = await service.finalizeAll('o1', '2026-01', admin);
    check('finalize-all: the monthly-paid person is finalized', all.finalized.length === 1 && all.finalized[0].employeeId === 'e2' && all.finalized[0].netPay === 27000 && db.payslips.some(p => p.employeeId === 'e2'));
    check('finalize-all: an already finalized person is skipped with the reason', all.skipped.length === 1 && all.skipped[0].employeeId === 'e1' && all.skipped[0].alreadyFinalized === true && /already finalized/.test(all.skipped[0].reason));
    check('finalize-all: daily-paid people, admins and other companies are not in it', all.total === 2 && !db.payslips.some(p => ['m1', 'a1', 'x1'].includes(p.employeeId)));
    check('finalize-all: one summary log with counts only', audits.at(-1).action === 'Payslips finalized for everyone' && audits.at(-1).metadata.finalized === 1 && audits.at(-1).metadata.skipped === 1 && !audits.at(-1).metadata.netPay);
    const again = await service.finalizeAll('o1', '2026-01', admin);
    check('finalize-all twice makes no duplicate payslip', again.finalized.length === 0 && again.skipped.length === 2 && db.payslips.filter(p => p.period === '2026-01').length === 2);
    const unlocked = await service.finalizeAll('o1', '2026-02', admin);
    check('finalize-all: attendance not locked skips everyone with the reason', unlocked.finalized.length === 0 && unlocked.skipped.length === 2 && unlocked.skipped.every(x => /Lock the attendance/.test(x.reason) && !x.alreadyFinalized));
    db.payslips = db.payslips.filter(p => p.employeeId !== 'e2');

    const rules = await service.getRules('o1');
    check('rules default when none saved', rules.isDefault && rules.pfWageCeiling === 15000);
    const savedRules = await service.saveRules('o1', { pfCeilingOn: false, esicGrossLimit: 25000 }, admin);
    check('rules can be changed', savedRules.pfCeilingOn === false && savedRules.esicGrossLimit === 25000 && !savedRules.isDefault);

    // routes: admin only
    const router = require(root + 'modules/salary/salary.routes');
    const reqRes = (role) => {
        const out = { code: null };
        return [{ user: { role } }, { status(c) { out.code = c; return this; }, json() { return this; } }, out];
    };
    const guard = router.stack.filter(l => !l.route && l.handle.length === 3 && l.handle.toString().includes('roles')).pop();
    let blocked = 0, allowed = 0;
    for (const role of ['EMPLOYEE', 'MANAGER']) {
        const [req, res, out] = reqRes(role);
        guard.handle(req, res, () => { allowed++; });
        if (out.code === 403) blocked++;
    }
    const [req, res] = reqRes('ADMIN');
    guard.handle(req, res, () => { allowed++; });
    check('routes: employee and manager get 403, admin passes', blocked === 2 && allowed === 1);
    const paths = router.stack.filter(l => l.route).map(l => Object.keys(l.route.methods)[0] + ' ' + l.route.path);
    check('every salary route is registered', paths.length === 13);
    const index = (p) => router.stack.findIndex(l => l.route && Object.keys(l.route.methods)[0] + ' ' + l.route.path === p);
    const guardIndex = router.stack.indexOf(guard);
    check('own payslip routes sit before the admin guard (any logged-in person)', index('get /my-payslips') < guardIndex && index('get /my-payslips/:month') < guardIndex);
    check('the payslips of others are behind the admin guard', index('get /payslips') > guardIndex && index('get /payslips/:employeeId/:month') > guardIndex);
    check('finalize, reopen, rules and salary are behind the admin guard', ['post /payslips/finalize', 'post /payslips/finalize-all', 'post /payslips/reopen', 'get /rules', 'put /employees/:employeeId'].every(p => index(p) > guardIndex));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
