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
let holidayRows = [];
const leave = (from, to, status = 'APPROVED') => ({ id: 'l' + from, employeeId: 'e1', status, startDate: new Date(Date.UTC(2026, 0, from)), endDate: new Date(Date.UTC(2026, 0, to)) });
const reset = () => {
    employees = [{
        id: 'e1', fullName: 'Asha Rao', email: 'asha@example.com', role: 'EMPLOYEE', organizationId: 'o1', teamId: null,
        hourlyRate: 500, dailyRate: 1000, team: { id: null, name: 'Ops' },
        // Mon 8h, Tue 4h, Wed nothing  -> 1 full + half a day (4 of 8 hours) = 1.5 days
        attendance: [session(5, 9, 17), session(6, 9, 13)],
        manualTimeEntries: [], activityLogs: [], timesheets: []
    }];
    timesheets = [];
    sentMail = null;
    notices = [];
    leaves = [];
    holidayRows = [];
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
    holiday: { findMany: async () => holidayRows },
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
    check('payroll shows the daily rate and the hourly rate (day rate / 8 hours)', row.dailyRate === 1000 && row.hourlyRate === 125 && !('overTime' in row));
    check('no automatic tax: a daily-rate person gets the full day pay', row.deductions === 0 && row.netPay === 1500);
    check('hours are still shown for information', row.totalHours === 12);

    reset(); employees[0].dailyRate = 0; employees[0].hourlyRate = 0;
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('no rate means no pay', row.grossPay === 0 && row.netPay === 0);

    // Only an hourly rate: 125/hour x 8 hours = 1000 a day, so the same 1.5 days pay 1500
    reset(); employees[0].dailyRate = 0; employees[0].hourlyRate = 125;
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('an hourly rate alone pays hours x rate (1.5 days of 8h = 1500)', row.grossPay === 1500 && row.dailyRate === 1000 && row.hourlyRate === 125);

    reset(); employees[0].attendance = [session(5, 9, 22)];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('13 hours in a day is one day plus 5 hours of overtime', row.payableDays === 1 && row.overtimeHours === 5 && row.overtimePay === 937.5 && row.grossPay === 1937.5);

    reset(); employees[0].timesheets = [{ status: 'APPROVED', totalMinutes: 600, overtimeMinutes: 0, totalPay: 777, weekStart: '2026-01-05' }];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('an approved timesheet keeps the pay it was approved with', row.grossPay === 777 && row.status === 'Approved');

    // Org time zone: a 4:00-13:00 IST shift runs 22:30Z (day before) to 07:30Z
    const early = () => [{ id: 'n1', clockIn: new Date(Date.UTC(2026, 0, 6, 22, 30)), clockOut: new Date(Date.UTC(2026, 0, 7, 7, 30)), date: at(7, 0), duration: 9 * 3600 }];
    reset(); orgTz = 'UTC'; employees[0].attendance = early();
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('UTC org splits the early shift over two days: 1.5h + 7.5h = 9h of 8h days', row.grossPay === 1125);
    reset(); orgTz = 'UTC+5:30 (IST)'; employees[0].attendance = early();
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('IST org (as saved in settings) pays the early shift as one full day plus 1h overtime', row.payableDays === 1 && row.grossPay === 1187.5);
    orgTz = 'UTC';

    reset();
    const summary = await payroll.getPayrollSummary('o1', { startDate: '2026-01-05', endDate: '2026-01-11' });
    check('summary total uses day pay', summary.totalPayroll === 1500 && summary.avgDailyRate === 1000 && summary.avgHourlyRate === 125);

    // Leave: approved leave on a working day is a paid day, pending or rejected is not
    reset(); employees[0].timeOffs = [leave(8, 9)]; // Thu-Fri, nothing worked
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('approved leave is paid (1.5 worked + 2 leave days)', row.leaveDays === 2 && row.payableDays === 3.5 && row.grossPay === 3500);
    reset(); employees[0].timeOffs = [leave(8, 9, 'PENDING'), leave(5, 5, 'REJECTED')];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('pending or rejected leave is not paid', row.leaveDays === 0 && row.grossPay === 1500);
    // Unpaid leave and holidays (Thu 8th and Fri 9th, nothing worked on them)
    reset(); employees[0].timeOffs = [{ ...leave(8, 9), isPaid: false }];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('unpaid leave is not paid and is counted as unpaid', row.leaveDays === 0 && row.unpaidLeaveDays === 2 && row.grossPay === 1500);
    reset(); employees[0].timeOffs = [{ ...leave(8, 8), halfDay: true, isPaid: true }];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('a paid half day leave pays half a day', row.leaveDays === 0.5 && row.grossPay === 2000);
    reset(); holidayRows = [{ date: new Date(Date.UTC(2026, 0, 8)), isPaid: true }, { date: new Date(Date.UTC(2026, 0, 9)), isPaid: false }];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('a paid holiday is paid, an unpaid holiday is not', row.holidayDays === 1 && row.grossPay === 2500);
    reset(); holidayRows = [{ date: new Date(Date.UTC(2026, 0, 10)), isPaid: true }]; // a Saturday
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('a holiday on a weekly off adds no pay', row.holidayDays === 0 && row.grossPay === 1500);
    reset(); holidayRows = [{ date: new Date(Date.UTC(2026, 0, 8)), isPaid: true }]; employees[0].timeOffs = [leave(8, 8)];
    [row] = await payroll.getPayrollRecords('o1', start, end);
    check('a holiday and a leave on the same day pay one day, not two', row.grossPay === 2500);
    const holidaySheet = (reset(), holidayRows = [{ date: new Date(Date.UTC(2026, 0, 8)), isPaid: true }], await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05'));
    check('weekly timesheet pays the holiday and names the day', holidaySheet.totalPay === 2500 && holidaySheet.holidayDays === 1 && holidaySheet.days[3].status === 'HOLIDAY');
    // A person paid only by the hour (125/hour): the week of 8h + 4h pays 12 hours x 125, and a short day pays its hours
    const hourlySheet = (reset(), employees[0].dailyRate = 0, employees[0].hourlyRate = 125, await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05'));
    check('weekly timesheet of an hourly-only person pays hours x rate (12h x 125 = 1500)', hourlySheet.totalPay === 1500 && hourlySheet.payableDays === 1.5 && hourlySheet.days[1].dayValue === 0.5, JSON.stringify([hourlySheet.totalPay, hourlySheet.payableDays]));
    const shortSheet = (reset(), employees[0].attendance = [session(5, 9, 14)], await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05'));
    check('a 5 hour day is paid 5/8 of a day, not a half day', shortSheet.totalPay === 625 && shortSheet.days[0].dayValue === 0.625, JSON.stringify([shortSheet.totalPay, shortSheet.days[0].dayValue]));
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

    // A 10 hour day: one day plus 2 hours of overtime, shown in the timesheet and saved with it
    reset(); employees[0].attendance = [session(5, 8, 18)];
    const otSheet = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('weekly timesheet: overtime minutes, overtime pay and total', otSheet.overtimeMinutes === 120 && otSheet.regularMinutes === 480 && otSheet.overtimePay === 375 && otSheet.totalPay === 1375);
    check('weekly timesheet saves the overtime with it', timesheets[0].overtimeMinutes === 120 && timesheets[0].totalPay === 1375);

    reset();
    const sheet = await timesheetsService.getWeeklyTimesheet('o1', 'e1', '2026-01-05');
    check('timesheet pay is days times daily rate', sheet.totalPay === 1500 && sheet.payableDays === 1.5 && sheet.dailyRate === 1000);
    check('each timesheet day says full, half or none', sheet.days.slice(0, 4).map(d => d.dayValue).join() === '1,0.5,0,0');
    check('timesheet has no hourly rate, and no overtime in a normal week', !('hourlyRate' in sheet) && sheet.overtimePay === 0 && sheet.overtimeMinutes === 0);
    check('timesheet pay is saved', timesheets[0].totalPay === 1500);

    const { csvContent } = await timesheetsService.exportPayrollCsv('o1', '2026-01-05', { role: 'ADMIN' });
    const [head, line] = csvContent.split('\n');
    check('CSV is in rupees and per day', /Daily Rate \(INR\)/.test(head) && /Payable Days/.test(head) && /Total Pay \(INR\)/.test(head) && /Overtime Hours/.test(head) && /Overtime Pay \(INR\)/.test(head) && !/Hourly/.test(head));
    check('CSV row has the day pay', /,1000\.00,1,1,0,0,0,1\.5,0\.00,0\.00,1500\.00,/.test(line));

    reset();
    // Amounts in the request are ignored: the server calculates them (1.5 days x 1000 = 1500, no deduction)
    await payroll.emailPayslip('o1', { employeeId: 'e1', startDate: '2026-01-05', endDate: '2026-01-11', grossPay: 125000, deductions: 25000, netPay: 100000, status: 'Approved', period: '<b>x</b>' });
    check('payslip email amounts come from the server, not the request', /₹1,500/.test(sentMail.text) && /₹1,500/.test(sentMail.html) && !/1,25,000|1,00,000/.test(sentMail.text + sentMail.html));
    check('payslip email is in rupees', !/\$/.test(sentMail.text));
    let noDates; try { await payroll.emailPayslip('o1', { employeeId: 'e1' }); } catch (e) { noDates = e; }
    check('payslip email needs a period', noDates && noDates.statusCode === 400);
    check('payslip email shows the daily rate, the hourly rate and days', /Rate:<\/strong> ₹1,000\/day &middot; ₹125\/hour/.test(sentMail.html) && /Paid Days: 1\.5/.test(sentMail.text) && !/Hourly|Overtime/.test(sentMail.text));
    check('payslip notification is in rupees', /₹1,500/.test(notices[0].description));

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
