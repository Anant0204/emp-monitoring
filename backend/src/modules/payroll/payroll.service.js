const prisma = require('../../config/db');
const { mergeIntervals, subtractIntervals } = require('../../utils/timesheetCalc');
const { sendMail } = require('../../utils/email.service');
const { calculateDayPay, dailyMinutesInRange, buildDayFlags } = require('../../utils/dayPay');
const { loadHolidays } = require('../../utils/holidays');
const { formatMoney } = require('../../utils/money');
const { getOrgCurrency } = require('../../utils/orgCurrency');
const { tzOffsetMinutes } = require('../../utils/orgTime');

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Pay by the day, from the attendance, manual time and breaks loaded for this employee
// Approved paid leave and paid holidays on working days count as a paid day; unpaid leave and unpaid holidays do not
const payForPeriod = (emp, start, end, now, offsetMinutes = 0, workDays, holidays = []) => calculateDayPay(
    dailyMinutesInRange({
        attendance: emp.attendance || [],
        manual: emp.manualTimeEntries || [],
        breaks: emp.activityLogs || [],
        startKey: dayKey(start),
        endKey: dayKey(end),
        nowMs: now.getTime(),
        offsetMinutes,
        dayFlags: buildDayFlags({ leaves: emp.timeOffs || [], holidays, startKey: dayKey(start), endKey: dayKey(end), workDays })
    }),
    emp.dailyRate
);

/**
 * Get payroll summary for an organization
 */
const getPayrollSummary = async (organizationId, params = {}) => {
    const { userId, teamId, startDate, endDate } = params;
    
    // Default: current month
    const now = new Date();
    const start = startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth(), 1);
    start.setHours(0, 0, 0, 0);
    const end = endDate ? new Date(endDate) : new Date();
    end.setHours(23, 59, 59, 999);

    const employeeWhere = { organizationId, role: { not: 'ADMIN' } };
    if (userId) {
        delete employeeWhere.role;
        employeeWhere.id = userId;
    } else if (teamId) {
        employeeWhere.teamId = teamId;
    }

    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];

    // Days follow the organization's time zone; shift the data windows to match
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true, workDays: true } });
    const offsetMinutes = tzOffsetMinutes(org && org.timeZone, start);
    const qStart = new Date(start.getTime() - offsetMinutes * 60000);
    const qEnd = new Date(end.getTime() - offsetMinutes * 60000);
    const holidays = await loadHolidays(organizationId, start, end);

    const employees = await prisma.employee.findMany({
        where: employeeWhere,
        include: {
            attendance: {
                where: { date: { gte: start, lte: end } }
            },
            manualTimeEntries: {
                where: {
                    startTime: { gte: qStart },
                    endTime: { lte: qEnd }
                }
            },
            activityLogs: {
                where: {
                    activityType: 'BREAK',
                    timestamp: { gte: qStart, lte: qEnd }
                }
            },
            timeOffs: {
                where: { status: 'APPROVED', startDate: { lte: end }, endDate: { gte: start } }
            },
            timesheets: {
                where: {
                    status: 'APPROVED',
                    weekStart: { gte: startStr, lte: endStr }
                }
            }
        }
    });

    let totalGross = 0;
    let totalHours = 0;
    let approvedGross = 0;
    let approvedHours = 0;
    
    employees.forEach(emp => {
        const hasApprovedTimesheets = emp.timesheets && emp.timesheets.length > 0;

        if (hasApprovedTimesheets) {
            // Authoritative: Use approved timesheet hours & pay
            const tsHours = emp.timesheets.reduce((acc, t) => acc + (t.totalMinutes / 60), 0);
            const tsPay = emp.timesheets.reduce((acc, t) => acc + t.totalPay, 0);

            approvedHours += tsHours;
            approvedGross += tsPay;
            totalHours += tsHours;
            totalGross += tsPay;
        } else {
            // Unapproved fallback: interval deduplication & break deduction
            const workIntervals = [];
            (emp.attendance || []).forEach(a => {
                const s = new Date(a.clockIn).getTime();
                const e = a.clockOut ? new Date(a.clockOut).getTime() : now.getTime();
                if (e > s) workIntervals.push([s, e]);
            });
            (emp.manualTimeEntries || []).forEach(m => {
                if (String(m.type || '').trim().toUpperCase() !== 'BREAK') {
                    const s = new Date(m.startTime).getTime();
                    const e = new Date(m.endTime).getTime();
                    if (e > s) workIntervals.push([s, e]);
                }
            });

            const breakIntervals = [];
            (emp.activityLogs || []).forEach(b => {
                const s = new Date(b.timestamp).getTime();
                const durationSec = b.duration || 0;
                const e = s + (durationSec * 1000);
                if (e > s) breakIntervals.push([s, e]);
            });
            (emp.manualTimeEntries || []).forEach(m => {
                if (String(m.type || '').trim().toUpperCase() === 'BREAK') {
                    const s = new Date(m.startTime).getTime();
                    const e = new Date(m.endTime).getTime();
                    if (e > s) breakIntervals.push([s, e]);
                }
            });

            const mergedWork = mergeIntervals(workIntervals);
            const mergedBreaks = mergeIntervals(breakIntervals);
            const netWork = subtractIntervals(mergedWork, mergedBreaks);

            const netSeconds = netWork.reduce((acc, [s, e]) => acc + (e - s), 0) / 1000;
            const empHours = netSeconds / 3600;
            const empPay = payForPeriod(emp, start, end, now, offsetMinutes, org && org.workDays, holidays).totalPay;

            totalHours += empHours;
            totalGross += empPay;
        }
    });

    const avgRate = employees.length > 0
        ? employees.reduce((acc, e) => acc + (e.dailyRate || 0), 0) / employees.length
        : 0;

    // Calculate real monthly earnings trend for the last 6 months from Prisma database records
    const trendStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    trendStart.setHours(0, 0, 0, 0);
    const trendEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const trendStartStr = trendStart.toISOString().split('T')[0];
    const trendEndStr = trendEnd.toISOString().split('T')[0];

    const trendTimesheets = await prisma.timesheet.findMany({
        where: {
            status: 'APPROVED',
            weekStart: { gte: trendStartStr, lte: trendEndStr },
            employee: employeeWhere
        }
    });

    const monthlyTrends = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const mStart = new Date(d.getFullYear(), d.getMonth(), 1);
        const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
        const mLabel = d.toLocaleString('en-US', { month: 'short' });

        const mTimesheets = trendTimesheets.filter(t => {
            const td = new Date(t.weekStart);
            return td >= mStart && td <= mEnd;
        });

        let mPay = mTimesheets.reduce((acc, t) => acc + (t.totalPay || 0), 0);
        let mHours = mTimesheets.reduce((acc, t) => acc + ((t.totalMinutes || 0) / 60), 0);

        if (i === 0 && mPay === 0) {
            mPay = totalGross;
            mHours = totalHours;
        }

        monthlyTrends.push({
            month: mLabel,
            earnings: Math.round(mPay * 100) / 100,
            hours: Math.round(mHours * 10) / 10
        });
    }

    const prevMonthEarnings = monthlyTrends[4]?.earnings || 0;
    const currMonthEarnings = monthlyTrends[5]?.earnings || 0;
    const computedTrend = prevMonthEarnings > 0
        ? Math.round(((currMonthEarnings - prevMonthEarnings) / prevMonthEarnings) * 1000) / 10
        : 0;

    return {
        totalPayroll: Math.round(totalGross * 100) / 100,
        approvedPayroll: Math.round(approvedGross * 100) / 100,
        pendingPayroll: Math.round((totalGross - approvedGross) * 100) / 100,
        totalHours: Math.round(totalHours * 100) / 100,
        approvedHours: Math.round(approvedHours * 100) / 100,
        avgDailyRate: Math.round(avgRate * 10) / 10,
        staffCount: employees.length,
        trend: computedTrend,
        avgRateTrend: 0,
        monthlyTrends
    };
};

/**
 * Get payroll records (timesheet + payslip data) for all employees in org
 */
const getPayrollRecords = async (organizationId, startDate, endDate, params = {}) => {
    const { userId, teamId } = params;
    
    // Default: current month
    const now = new Date();
    const start = startDate instanceof Date ? startDate : (startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth(), 1));
    start.setHours(0, 0, 0, 0);
    const end = endDate instanceof Date ? endDate : (endDate ? new Date(endDate) : new Date());
    end.setHours(23, 59, 59, 999);

    const employeeWhere = { organizationId, role: { not: 'ADMIN' } };
    if (userId) {
        delete employeeWhere.role;
        employeeWhere.id = userId;
    } else if (teamId) {
        employeeWhere.teamId = teamId;
    }

    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];

    // Days follow the organization's time zone; shift the data windows to match
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true, workDays: true } });
    const offsetMinutes = tzOffsetMinutes(org && org.timeZone, start);
    const qStart = new Date(start.getTime() - offsetMinutes * 60000);
    const qEnd = new Date(end.getTime() - offsetMinutes * 60000);
    const holidays = await loadHolidays(organizationId, start, end);

    const employees = await prisma.employee.findMany({
        where: employeeWhere,
        include: {
            attendance: {
                where: { date: { gte: start, lte: end } }
            },
            manualTimeEntries: {
                where: {
                    startTime: { gte: qStart },
                    endTime: { lte: qEnd }
                }
            },
            activityLogs: {
                where: {
                    activityType: 'BREAK',
                    timestamp: { gte: qStart, lte: qEnd }
                }
            },
            timeOffs: {
                where: { status: 'APPROVED', startDate: { lte: end }, endDate: { gte: start } }
            },
            timesheets: {
                where: {
                    weekStart: { gte: startStr, lte: endStr }
                },
                orderBy: { weekStart: 'desc' }
            },
            team: { select: { name: true } }
        }
    });

    const periodLabel = `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    return employees.map(emp => {
        const approvedTimesheets = (emp.timesheets || []).filter(t => t.status === 'APPROVED');
        const hasApprovedTimesheets = approvedTimesheets.length > 0;

        let totalHours = 0;
        let grossPay = 0;
        let timesheetStatus = 'PENDING_APPROVAL';

        // Days worked come from the tracked time; an approved timesheet keeps the pay it was approved with
        const dayPay = payForPeriod(emp, start, end, now, offsetMinutes, org && org.workDays, holidays);

        if (hasApprovedTimesheets) {
            // Authoritative: Use approved timesheet hours & pay
            const totalMinutes = approvedTimesheets.reduce((acc, t) => acc + (t.totalMinutes || 0), 0);
            totalHours = Math.round((totalMinutes / 60) * 100) / 100;
            grossPay = Math.round(approvedTimesheets.reduce((acc, t) => acc + (t.totalPay || 0), 0) * 100) / 100;
            timesheetStatus = 'APPROVED';
        } else {
            // Unapproved calculation with interval deduplication & break deduction
            const workIntervals = [];
            (emp.attendance || []).forEach(a => {
                const s = new Date(a.clockIn).getTime();
                const e = a.clockOut ? new Date(a.clockOut).getTime() : now.getTime();
                if (e > s) workIntervals.push([s, e]);
            });
            (emp.manualTimeEntries || []).forEach(m => {
                if (String(m.type || '').trim().toUpperCase() !== 'BREAK') {
                    const s = new Date(m.startTime).getTime();
                    const e = new Date(m.endTime).getTime();
                    if (e > s) workIntervals.push([s, e]);
                }
            });

            const breakIntervals = [];
            (emp.activityLogs || []).forEach(b => {
                const s = new Date(b.timestamp).getTime();
                const durationSec = b.duration || 0;
                const e = s + (durationSec * 1000);
                if (e > s) breakIntervals.push([s, e]);
            });
            (emp.manualTimeEntries || []).forEach(m => {
                if (String(m.type || '').trim().toUpperCase() === 'BREAK') {
                    const s = new Date(m.startTime).getTime();
                    const e = new Date(m.endTime).getTime();
                    if (e > s) breakIntervals.push([s, e]);
                }
            });

            const mergedWork = mergeIntervals(workIntervals);
            const mergedBreaks = mergeIntervals(breakIntervals);
            const netWork = subtractIntervals(mergedWork, mergedBreaks);

            const netSeconds = netWork.reduce((acc, [s, e]) => acc + (e - s), 0) / 1000;
            totalHours = Math.round((netSeconds / 3600) * 100) / 100;

            grossPay = dayPay.totalPay;

            const latestTs = emp.timesheets && emp.timesheets[0];
            if (latestTs) {
                timesheetStatus = latestTs.status;
            } else {
                timesheetStatus = totalHours > 0 || dayPay.payableDays > 0 ? 'PENDING_APPROVAL' : 'NO_HOURS';
            }
        }

        // Tax deductions: 20%
        const deductions = Math.round(grossPay * 0.2 * 100) / 100;
        const netPay = Math.round((grossPay - deductions) * 100) / 100;

        return {
            id: emp.id,
            employee: emp.fullName,
            role: emp.role,
            team: emp.team?.name || 'No Team',
            avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(emp.fullName)}&background=random`,
            period: periodLabel,
            totalHours,
            dailyRate: dayPay.dailyRate,
            fullDays: dayPay.fullDays,
            halfDays: dayPay.halfDays,
            leaveDays: dayPay.leaveDays,
            unpaidLeaveDays: dayPay.unpaidLeaveDays,
            holidayDays: dayPay.holidayDays,
            payableDays: dayPay.payableDays,
            overtimeHours: Math.round((dayPay.overtimeMinutes / 60) * 100) / 100,
            overtimePay: dayPay.overtimePay,
            grossPay,
            deductions,
            netPay,
            status: timesheetStatus === 'APPROVED' ? 'Approved' : (totalHours > 0 || dayPay.payableDays > 0 ? 'Pending' : 'No Hours'),
            timesheetStatus,
        };
    });
};

const emailPayslip = async (organizationId, payload) => {
    const {
        employeeId,
        period = 'Current Period',
        totalHours = 0,
        payableDays = 0,
        overtimeHours = 0,
        overtimePay = 0,
        dailyRate = 0,
        grossPay = 0,
        deductions = 0,
        netPay = 0,
        status = 'Pending'
    } = payload;

    const employee = await prisma.employee.findFirst({
        where: { id: employeeId, organizationId },
        include: { team: { select: { name: true } } }
    });

    if (!employee) {
        const err = new Error('Employee not found in organization');
        err.statusCode = 404;
        throw err;
    }

    if (!employee.email) {
        const err = new Error('Employee does not have an email address configured');
        err.statusCode = 400;
        throw err;
    }

    const currency = await getOrgCurrency(organizationId);
    const fmt = (value) => formatMoney(value, currency);
    const subject = `Payslip for ${period} — ${employee.fullName}`;
    const text = [
        `Hello ${employee.fullName},`,
        '',
        `Here is your payslip summary for ${period}:`,
        `Role: ${employee.role}${employee.team?.name ? ` (${employee.team.name})` : ''}`,
        `Daily Rate: ${fmt(dailyRate)}/day`,
        `Days Worked: ${payableDays} (${totalHours}h tracked)`,
        ...(overtimePay > 0 ? [`Overtime: ${overtimeHours}h (+${fmt(overtimePay)})`] : []),
        `Gross Pay: ${fmt(grossPay)}`,
        `Tax Deductions (20%): -${fmt(deductions)}`,
        `Net Payable: ${fmt(netPay)}`,
        `Status: ${status}`
    ].join('\n');

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e5ded2; border-radius: 12px; overflow: hidden; background: #fbf9f5; color: #29291f;">
            <div style="background: #161c14; color: #f5f1e9; padding: 20px 24px;">
                <h2 style="margin: 0; font-size: 18px;">Payslip Summary</h2>
                <p style="margin: 4px 0 0; font-size: 12px; color: #c9a96e;">${period}</p>
            </div>
            <div style="padding: 20px 24px;">
                <p style="margin-top: 0;">Hello <strong>${employee.fullName}</strong>,</p>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 16px 0;">
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; color: #777367;">Daily Rate</td><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; text-align: right; font-weight: bold;">${fmt(dailyRate)}/day</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; color: #777367;">Days Worked</td><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; text-align: right; font-weight: bold;">${payableDays} (${totalHours}h tracked)</td></tr>
                    ${overtimePay > 0 ? `<tr><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; color: #777367;">Overtime</td><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; text-align: right; font-weight: bold;">${overtimeHours}h (+${fmt(overtimePay)})</td></tr>` : ''}
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; color: #777367;">Gross Pay</td><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; text-align: right; font-weight: bold;">${fmt(grossPay)}</td></tr>
                    <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; color: #dc2626;">Tax Deductions (20%)</td><td style="padding: 8px 0; border-bottom: 1px solid #e5ded2; text-align: right; font-weight: bold; color: #dc2626;">-${fmt(deductions)}</td></tr>
                    <tr><td style="padding: 12px 0; font-size: 15px; font-weight: bold;">Net Payable</td><td style="padding: 12px 0; text-align: right; font-size: 16px; font-weight: bold; color: #161c14;">${fmt(netPay)}</td></tr>
                </table>
                <p style="font-size: 12px; color: #777367; margin-bottom: 0;">Status: <strong>${status}</strong></p>
            </div>
        </div>
    `;

    const mailResult = await sendMail({ to: employee.email, subject, text, html });

    // Persist notification so offline employees also see it
    await prisma.notification.create({
        data: {
            organizationId,
            title: `Payslip sent for ${period}`,
            description: `Net Payable: ${fmt(netPay)} (${payableDays} days)`,
            type: 'success',
            targetUserId: employee.id,
            metadata: JSON.stringify({ employeeId: employee.id, period, netPay, event: 'payslip-emailed' }),
            unread: true
        }
    }).catch(() => {});

    return {
        email: employee.email,
        sent: !!mailResult.sent,
        simulated: !!mailResult.simulated,
        error: mailResult.error || null
    };
};

module.exports = {
    getPayrollSummary,
    getPayrollRecords,
    emailPayslip
};
