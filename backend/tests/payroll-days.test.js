// Payroll, timesheets, CSV and payslip email: pay by the day, in rupees.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const at = (day, hour) => new Date(Date.UTC(2026, 0, day, hour));
const session = (day, from, to) => ({ id: `a${day}`, clockIn: at(day, from), clockOut: at(day, to), date: at(day, 0), duration: (to - from) * 3600 });

let employees, timesheets, sentMail, notices;
let orgTz = 'UTC';
let leaves = [];
const leave = (from, to, status = 'APPROVED') => ({ id: 'l' + from, employeeId: 'e1', status, startDate: new Date(Date.UTC(2026, 0, from)), endDate: new Date(Date.UTC(2026, 0, to)) });
const reset = () => {
    employees = [{
        id: 'e1', fullName: 'Asha Rao', email: 'asha@example.com', role: 'EMPLOYEE', organizationId: 'o1', teamId: null,
        hourlyRate: 500, dailyRate: 1000, team: { id: null, name: 'Ops' },
        // Mon 8h, Tue 5h, Wed 2h  -> 1 full + 1 half = 1.5 days
        attendance: [session(5, 9, 17), session(6, 9, 14), session(7, 9, 11)],
        manualTimeEntries: [], activityLogs: [], timesheets: []
    }];
    timesheets = [];
    sentMail = null;
    notices = [];
    leaves = [];
};
const filtered = (list, where = {}) => list.filter(e => (!where.id || e.id === where.id));
stub('config/db', {
    employee: {
        findMany: async ({ where }) => filtered(employees, where),
        findFirst: async ({ where }) => employees.find(e => e.id === where.id) || null
    },
    timesheet: {
        findMany: async () => timesheets,
        findUnique: async () => timesheets[0] || null,
        create: async ({ data }) => { const t = { id: 't1', approvals: [], ...data }; timesheets.push(t); return t; },
        update: async ({ data }) => Object.assign(timesheets[0], data)
    },
    attendance: { findMany: async () => employees[0].attendance },
    manualTime: { findMany: async () => [] },
    timeOff: { findMany: async () => leaves },
    activityLog: { findMany: async () => [] },
    organization: { findUnique: async () => ({ timeZone: orgTz, workStartTime: '09:00', workEndTime: '18:00', workDays: 'Monday,Tuesday,Wednesday,Thursday,Friday' }) },
    notification: { create: async ({ data }) => { notices.push(data); return data; } }
});
stub('utils/email.service', { sendMail: async (mail) => { sentMail = mail; return { sent: true }; } });

const payroll = require(path.join(root, 'modules/payroll/payroll.service'));
const timesheetsService = require(path.join(root, 'modules/timesheets/timesheets.service'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

(async () => {
    const start = new Date(2026, 0, 5), end = new Date(2026, 0, 11);

    reset();
    let [row] = await payroll.getPayrollRecords('o1', start, end);
    check('payroll gross is days times daily rate', row.grossPay === 1500 && row.payableDays === 1.5 && row.fullDays === 1 && row.halfDays === 1);
    check('payroll shows the daily rate, not an hourly rate or overtime', row.dailyRate === 1000 && !('hourlyRate' in row) && !('overTime' in row));
    check('tax is still 20%', row.deductions === 300 && row.netPay === 1200);
    check('hours are still shown for information', row.totalHours === 15);

    reset(); employees[0].dailyRate = 0;
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('no daily rate means no pay', row.grossPay === 0 && row.netPay === 0);

    reset(); employees[0].attendance = [session(5, 9, 22)];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('13 hours in a day is still one day (no overtime)', row.grossPay === 1000);

    reset(); employees[0].timesheets = [{ status: 'APPROVED', totalMinutes: 600, overtimeMinutes: 0, totalPay: 777, weekStart: '2026-01-05' }];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('an approved timesheet keeps the pay it was approved with', row.grossPay === 777 && row.status === 'Approved');

    // Org time zone: a 4:00-13:00 IST shift runs 22:30Z (day before) to 07:30Z
    const early = () => [{ id: 'n1', clockIn: new Date(Date.UTC(2026, 0, 6, 22, 30)), clockOut: new Date(Date.UTC(2026, 0, 7, 7, 30)), date: at(7, 0), duration: 9 * 3600 }];
    reset(); orgTz = 'UTC'; employees[0].attendance = early();
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('UTC org splits the early shift into a half day', row.grossPay === 500);
    reset(); orgTz = 'UTC+5:30 (IST)'; employees[0].attendance = early();
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('IST org (as saved in settings) pays the early shift as one full day', row.grossPay === 1000);
    orgTz = 'UTC';

    reset();
    const summary = await payroll.getPayrollSummary('o1', { startDate: '2026-01-05', endDate: '2026-01-11' });
    check('summary total uses day pay', summary.totalPayroll === 1500 && summary.avgDailyRate === 1000 && !('avgHourlyRate' in summary));

    // Leave: approved leave on a working day is a paid day, pending or rejected is not
    reset(); employees[0].timeOffs = [leave(8, 9)]; // Thu-Fri, nothing worked
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('approved leave is paid (1.5 worked + 2 leave days)', row.leaveDays === 2 && row.payableDays === 3.5 && row.grossPay === 3500);
    reset(); employees[0].timeOffs = [leave(8, 9, 'PENDING'), leave(5, 5, 'REJECTED')];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('pending or rejected leave is not paid', row.leaveDays === 0 && row.grossPay === 1500);
    reset(); employees[0].timeOffs = [leave(10, 11)]; // Saturday and Sunday
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('leave on a weekly off is not paid', row.leaveDays === 0 && row.grossPay === 1500);
    reset(); employees[0].timeOffs = [leave(5, 5)]; // Monday, already worked 8h
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('leave on a worked day does not pay twice', row.leaveDays === 1 && row.payableDays === 1.5 && row.grossPay === 1500);
    reset(); employees[0].timeOffs = [leave(1, 20)]; // wider than the period
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('long leave only pays the days inside the period', row.leaveDays === 5 && row.grossPay === 5000);
    reset(); employees[0].timeOffs = [leave(8, 9)];
    const leaveSummary = await payroll.getPayrollSummary('o1', { startDate: '2026-01-05', endDate: '2026-01-11' });
    check('summary total includes paid leave', leaveSummary.totalPayroll === 3500);
    reset(); leaves = [leave(8, 9), leave(6, 6, 'PENDING')];
    const leaveSheet = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('timesheet pays approved leave days only', leaveSheet.leaveDays === 2 && leaveSheet.totalPay === 3500 && leaveSheet.days[3].leave === true && leaveSheet.days[1].leave === false);

    // A submitted timesheet keeps its pay, but approval refreshes it so a leave approved in between is paid
    reset(); leaves = [leave(8, 9)];
    timesheets.push({ id: 't9', status: 'SUBMITTED', approvals: [], totalMinutes: 900, regularMinutes: 900, overtimeMinutes: 0, totalPay: 1500, employeeId: 'e1', weekStart: '2026-01-05' });
    let kept = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('a submitted timesheet keeps its stored pay when only viewed', kept.totalPay === 1500 && timesheets[0].totalPay === 1500);
    let fresh = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05', { refresh: true });
    check('refresh on approval adds the leave approved after the submit', fresh.totalPay === 3500 && timesheets[0].totalPay === 3500 && timesheets[0].status === 'SUBMITTED');

    reset();
    const sheet = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('timesheet pay is days times daily rate', sheet.totalPay === 1500 && sheet.payableDays === 1.5 && sheet.dailyRate === 1000);
    check('each timesheet day says full, half or none', sheet.days.slice(0, 4).map(d => d.dayValue).join() === '1,0.5,0,0');
    check('timesheet has no hourly pay fields', !('hourlyRate' in sheet) && !('overtimePay' in sheet));
    check('timesheet pay is saved', timesheets[0].totalPay === 1500);

    const { csvContent } = await timesheetsService.exportPayrollCsv('o1', '2026-01-05', { role: 'ADMIN' });
    const [head, line] = csvContent.split('\n');
    check('CSV is in rupees and per day', /Daily Rate \(INR\)/.test(head) && /Payable Days/.test(head) && /Total Pay \(INR\)/.test(head) && !/Hourly|Overtime/.test(head));
    check('CSV row has the day pay', /,1000\.00,1,1,0,1\.5,1500\.00,/.test(line));

    reset();
    await payroll.emailPayslip('o1', { employeeId: 'e1', period: 'Jan 2026', totalHours: 15, payableDays: 1.5, dailyRate: 1000, grossPay: 125000, deductions: 25000, netPay: 100000, status: 'Approved' });
    check('payslip email is in rupees with Indian grouping', /₹1,25,000/.test(sentMail.text) && /₹1,00,000/.test(sentMail.html) && !/\$/.test(sentMail.text));
    check('payslip email shows the daily rate and days', /Daily Rate: ₹1,000\/day/.test(sentMail.text) && /Days Worked: 1\.5/.test(sentMail.text) && !/Hourly|Overtime/.test(sentMail.text));
    check('payslip notification is in rupees', /₹1,00,000/.test(notices[0].description));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
