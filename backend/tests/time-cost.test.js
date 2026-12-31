// Time & Cost: approved time only, the formulas, phase and person split, CSV, admin only, one company only.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : (fail++, console.log('FAIL', name, info)); };

const D = (s) => new Date(`${s}T00:00:00Z`);
const H = (h) => Math.round(h * 3600);
const entry = (o) => ({ organizationId: 'o1', status: 'APPROVED', billable: true, phaseId: null, ...o, date: D(o.date), duration: H(o.hours) });
const db = {
    organization: [{ id: 'o1', timeZone: 'UTC', currency: 'INR', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday', payrollSetting: null }, { id: 'o2', timeZone: 'UTC', currency: 'INR', workDays: 'Monday', payrollSetting: null }],
    employee: [
        { id: 'e1', organizationId: 'o1', fullName: 'Asha', dailyRate: 800, payRateType: 'DAILY', salaryStructures: [] },
        { id: 'e2', organizationId: 'o1', fullName: 'Ravi', dailyRate: 0, payRateType: 'MONTHLY', salaryStructures: [{ effectiveFrom: D('2026-01-01'), createdAt: new Date(), basic: 26000, hra: 0, conveyance: 0, medical: 0, specialAllowance: 0, customEarnings: null }] },
        { id: 'e3', organizationId: 'o1', fullName: 'Nila', dailyRate: 0, payRateType: 'DAILY', salaryStructures: [] },
        { id: 'x1', organizationId: 'o2', fullName: 'Other', dailyRate: 5000, payRateType: 'DAILY', salaryStructures: [] },
    ],
    project: [
        { id: 'p1', organizationId: 'o1', name: 'Tower, Phase "A"', billableRate: 500, budget: 10000, status: 'ACTIVE' },
        { id: 'p2', organizationId: 'o1', name: '=SUM(1+1)', billableRate: 0, budget: 0, status: 'ACTIVE' },
        { id: 'px', organizationId: 'o2', name: 'Other company', billableRate: 100, budget: 100, status: 'ACTIVE' },
    ],
    phase: [
        { id: 'f1', organizationId: 'o1', projectId: 'p1', name: 'Design', plannedHours: 10, sortOrder: 0 },
        { id: 'f2', organizationId: 'o1', projectId: 'p1', name: 'Drawings', plannedHours: 20, sortOrder: 1 },
    ],
    projectTimeEntry: [
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-03-02', hours: 2 }),
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-03-03', hours: 1, billable: false }),
        entry({ employeeId: 'e2', projectId: 'p1', phaseId: 'f2', date: '2026-03-04', hours: 3 }),
        entry({ employeeId: 'e3', projectId: 'p1', phaseId: 'f2', date: '2026-03-04', hours: 1 }),
        entry({ employeeId: 'e1', projectId: 'p1', date: '2026-03-05', hours: 0.5 }),
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-02-10', hours: 5 }),
        entry({ employeeId: 'e1', projectId: 'p2', date: '2026-03-04', hours: 1 }),
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-03-04', hours: 2, status: 'SUBMITTED' }),
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-03-04', hours: 9, status: 'DRAFT' }),
        entry({ employeeId: 'e1', projectId: 'p1', phaseId: 'f1', date: '2026-03-04', hours: 9, status: 'REJECTED' }),
        entry({ employeeId: 'e1', projectId: null, date: '2026-03-04', hours: 4 }),
        entry({ organizationId: 'o2', employeeId: 'x1', projectId: 'px', date: '2026-03-04', hours: 6 }),
    ],
};
const ok = (row, where = {}) => Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v && !v.in.includes(row[k])) return false;
        if ('not' in v && (v.not === null ? row[k] == null : row[k] === v.not)) return false;
        if ('lte' in v && !(row[k] <= v.lte)) return false;
        if ('gte' in v && !(row[k] >= v.gte)) return false;
        return true;
    }
    return row[k] === v;
});
const table = (name) => ({
    findMany: async ({ where } = {}) => db[name].filter(r => ok(r, where)).map(r => ({ ...r })),
    findFirst: async ({ where } = {}) => db[name].find(r => ok(r, where)) || null,
    findUnique: async ({ where } = {}) => db[name].find(r => ok(r, where)) || null,
});
stub('config/db', { organization: table('organization'), employee: table('employee'), project: table('project'), phase: table('phase'), projectTimeEntry: table('projectTimeEntry') });

const service = require(root + 'modules/time-cost/timeCost.service');
const range = { from: '2026-03-01', to: '2026-03-31' };

(async () => {
    const s = await service.summary('o1', range);
    const p1 = s.projects.find(p => p.projectId === 'p1');
    const p2 = s.projects.find(p => p.projectId === 'p2');

    check('only projects of this company with approved time in the dates are listed', s.projects.length === 2 && !s.projects.some(p => p.projectId === 'px'));
    check('tracked hours = approved minutes / 60 (draft, rejected, waiting and unassigned time left out)', p1.trackedHours === 7.5, p1.trackedHours);
    check('billable hours leave out non-billable time', p1.billableHours === 6.5, p1.billableHours);
    check('billable value = billable hours x bill rate (6.5 x 500)', p1.billableValue === 3250, p1.billableValue);
    check('labour cost = hours x hourly cost (daily 800/8, monthly 26000/22/8, no rate = 0)', p1.labourCost === 793.18, p1.labourCost);
    check('gross profit = billable value - labour cost', p1.grossProfit === 2456.82, p1.grossProfit);
    check('hours used compares ALL approved time (12.5h incl. February) with planned 30h', p1.plannedHours === 30 && p1.hoursUsedPct === 41.7, `${p1.plannedHours} ${p1.hoursUsedPct}`);
    check('budget used = all labour cost (793.18 + 500) / cost budget 10000', p1.budgetUsedPct === 12.9, p1.budgetUsedPct);
    check('a project without a rate or budget has no value and no percentage', p2.billableValue === 0 && p2.labourCost === 100 && p2.grossProfit === -100 && p2.budgetUsedPct === null && p2.hoursUsedPct === null);
    check('totals add the projects', s.totals.trackedHours === 8.5 && s.totals.billableValue === 3250 && s.totals.grossProfit === 2356.82, JSON.stringify(s.totals));
    check('time that waits for approval is shown apart', s.waitingApprovalHours === 2, s.waitingApprovalHours);
    check('draft time (not submitted) is shown apart and not counted', s.draftHours === 9 && s.totals.trackedHours === 8.5, `${s.draftHours} ${s.totals.trackedHours}`);
    check('people without a cost rate are named', s.peopleWithoutRate.length === 1 && s.peopleWithoutRate[0] === 'Nila', s.peopleWithoutRate.join());
    check('the currency of the company is returned', s.currency === 'INR');

    const d = await service.project('o1', 'p1', range);
    const f1 = d.phases.find(p => p.phaseId === 'f1'), f2 = d.phases.find(p => p.phaseId === 'f2'), none = d.phases.find(p => p.phaseId === null);
    check('phase used = phase hours / planned hours (Design 8h of 10h)', f1.usedPct === 80 && f1.plannedHours === 10 && f1.trackedHours === 3, JSON.stringify(f1));
    check('second phase (Drawings 4h of 20h)', f2.usedPct === 20 && f2.trackedHours === 4, JSON.stringify(f2));
    check('time without a phase is listed as "No phase"', none && none.name === 'No phase' && none.trackedHours === 0.5);
    const byName = Object.fromEntries(d.people.map(p => [p.name, p]));
    check('architects: hours, value, cost and profit per person', byName.Asha.trackedHours === 3.5 && byName.Asha.labourCost === 350 && byName.Asha.billableValue === 1250 && byName.Ravi.trackedHours === 3 && byName.Ravi.labourCost === 443.18 && byName.Nila.labourCost === 0, JSON.stringify(d.people));
    check('project detail totals match the summary', d.totals.trackedHours === p1.trackedHours && d.totals.grossProfit === p1.grossProfit && d.project.budgetUsedPct === 12.9);
    let err;
    try { await service.project('o1', 'px', range); } catch (e) { err = e; }
    check('another company\'s project is not found', err && err.statusCode === 404);
    err = null;
    try { await service.project('o1', undefined, range); } catch (e) { err = e; }
    check('a project must be chosen', err && err.statusCode === 400);

    const feb = await service.summary('o1', { from: '2026-02-01', to: '2026-02-28' });
    check('the dates decide the totals (February: only the 5h)', feb.projects.length === 1 && feb.projects[0].trackedHours === 5 && feb.projects[0].labourCost === 500);
    const other = await service.summary('o2', range);
    check('another company sees only its own time', other.projects.length === 1 && other.projects[0].projectId === 'px' && other.totals.trackedHours === 6);
    const def = await service.summary('o1', {});
    check('no dates: this month so far', /^\d{4}-\d{2}-01$/.test(def.from) && def.to >= def.from);
    for (const [name, q] of [['a bad date', { from: '2026-13-45', to: '2026-03-01' }], ['start after end', { from: '2026-03-10', to: '2026-03-01' }], ['more than a year', { from: '2024-01-01', to: '2026-03-01' }], ['text instead of a date', { from: 'abc' }]]) {
        err = null;
        try { await service.summary('o1', q); } catch (e) { err = e; }
        check(`${name} is refused`, err && err.statusCode === 400);
    }

    // CSV
    const csv = await service.exportCsv('o1', range);
    check('csv has a header, each project and the total', /Project,Tracked hours/.test(csv.text) && /Total,8.5/.test(csv.text) && csv.name === 'time-cost-2026-03-01-2026-03-31.csv');
    check('csv quotes commas and quotes', csv.text.includes('"Tower, Phase ""A"""'));
    check('csv keeps a formula as text', csv.text.includes("'=SUM(1+1)") && !/(^|,)=SUM/m.test(csv.text));
    const detail = await service.exportCsv('o1', { ...range, projectId: 'p1' });
    check('project csv lists phases and people', /Phase,Planned hours/.test(detail.text) && /Design,10,3/.test(detail.text) && /Person,Tracked hours/.test(detail.text) && /Asha,3.5/.test(detail.text));

    // routes: admin only
    const router = require(root + 'modules/time-cost/timeCost.routes');
    const guard = router.stack.filter(l => !l.route && l.handle.toString().includes('roles')).pop();
    const attempt = (role) => { const out = { code: null, next: false }; guard.handle({ user: { role } }, { status(c) { out.code = c; return this; }, json() { return this; } }, () => { out.next = true; }); return out; };
    check('manager and employee get 403 on every route', attempt('MANAGER').code === 403 && attempt('EMPLOYEE').code === 403 && !attempt('MANAGER').next && !attempt('EMPLOYEE').next);
    check('admin passes', attempt('ADMIN').next === true);
    const guardIndex = router.stack.indexOf(guard);
    const routes = router.stack.filter(l => l.route);
    check('summary, project and export routes sit behind the admin check', routes.length === 3 && routes.every(l => router.stack.indexOf(l) > guardIndex));

    // A person paid only by the hour: cost = hours x the hourly rate (no day rate needed), and a 9 hour full day does not change it
    db.employee.push({ id: 'e4', organizationId: 'o1', fullName: 'Hari', dailyRate: 0, hourlyRate: 100, payRateType: 'DAILY', salaryStructures: [] });
    db.project.push({ id: 'p3', organizationId: 'o1', name: 'Hourly job', billableRate: 400, budget: 0, status: 'ACTIVE' });
    db.projectTimeEntry.push(entry({ employeeId: 'e4', projectId: 'p3', date: '2026-03-04', hours: 2 }));
    let h = await service.summary('o1', range);
    let p3 = h.projects.find(p => p.projectId === 'p3');
    check('hourly-only person: labour cost = hours x hourly rate (2 x 100)', p3 && p3.labourCost === 200 && p3.billableValue === 800 && p3.grossProfit === 600, JSON.stringify(p3));
    check('hourly-only person is not listed as having no rate', !h.peopleWithoutRate.includes('Hari'));
    db.organization[0].payrollSetting = { fullDayMinutes: 540 };
    h = await service.summary('o1', range);
    p3 = h.projects.find(p => p.projectId === 'p3');
    check('hourly rate stays the same when the full day is 9 hours', p3.labourCost === 200, p3.labourCost);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
