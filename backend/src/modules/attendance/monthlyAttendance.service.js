/**
 * Monthly attendance: one status for every employee for every day of a month.
 *
 * Statuses (see dayPay.resolveDay): FULL, HALF, ABSENT, LEAVE_PAID, LEAVE_UNPAID,
 * HALF_LEAVE_PAID, HALF_LEAVE_UNPAID, HOLIDAY, HOLIDAY_UNPAID, WEEKOFF.
 * Added here for days that should not be judged yet: FUTURE (after today), PENDING (today, nobody
 * clocked in yet) and NA (before the employee joined).
 *
 * The rules are the same ones payroll uses, so the calendar and the pay never disagree.
 */

const prisma = require('../../config/db');
const { mondayOf, addDays, buildDailyBreakdown } = require('../../utils/timesheetCalc');
const { calculateDayPay, buildDayFlags, workingWeekdays } = require('../../utils/dayPay');
const { tzOffsetMinutes } = require('../../utils/orgTime');
const { loadHolidays } = require('../../utils/holidays');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const monthBounds = (month) => {
    const [y, m] = month.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { startKey: `${month}-01`, endKey: `${month}-${String(last).padStart(2, '0')}`, daysInMonth: last };
};

// Whole-minute rounding for display
const toHours = (minutes) => Math.round((minutes / 60) * 100) / 100;

const getMonthlyAttendance = async (organizationId, monthInput, filters = {}, requester = {}) => {
    const nowMs = Date.now();
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { timeZone: true, workDays: true }
    });
    const offsetMinutes = tzOffsetMinutes(org && org.timeZone, new Date(nowMs));
    const todayKey = new Date(nowMs + offsetMinutes * 60000).toISOString().slice(0, 10);

    const month = MONTH_RE.test(String(monthInput || '')) ? monthInput : todayKey.slice(0, 7);
    const { startKey, endKey, daysInMonth } = monthBounds(month);
    const startMs = new Date(startKey + 'T00:00:00Z');
    const endMs = new Date(addDays(endKey, 1) + 'T00:00:00Z');
    const bufferStart = new Date(startMs.getTime() - 86400000);
    const bufferEnd = new Date(endMs.getTime() + 86400000);

    // Who the requester may see: admin everyone (except admins), a manager the team and themselves, others themselves
    const where = { organizationId, status: { not: 'DEACTIVATED' }, role: { in: ['EMPLOYEE', 'MANAGER'] } };
    if (requester.role === 'MANAGER') {
        const me = await prisma.employee.findUnique({ where: { id: requester.employeeId }, select: { teamId: true } });
        where.OR = [
            { id: requester.employeeId },
            ...(me && me.teamId ? [{ teamId: me.teamId, role: 'EMPLOYEE' }] : [])
        ];
    } else if (requester.role !== 'ADMIN') {
        where.id = requester.employeeId || '__none__';
    }
    // Filters can only narrow what the requester may see, never widen it
    if (filters.employeeId) {
        if (requester.role === 'ADMIN') where.id = filters.employeeId;
        else if (requester.role === 'MANAGER') where.AND = [{ id: filters.employeeId }];
        else if (filters.employeeId !== requester.employeeId) where.id = '__none__';
    }
    if (filters.teamId && requester.role === 'ADMIN') where.teamId = filters.teamId;

    const employees = await prisma.employee.findMany({
        where,
        select: { id: true, fullName: true, role: true, speciality: true, teamId: true, createdAt: true, team: { select: { name: true } } },
        orderBy: { fullName: 'asc' }
    });
    const ids = employees.map(e => e.id);

    const [attendance, manual, breaks, leaves, holidays] = ids.length ? await Promise.all([
        prisma.attendance.findMany({
            where: {
                organizationId,
                employeeId: { in: ids },
                OR: [{ date: { gte: startMs, lt: endMs } }, { clockIn: { gte: bufferStart, lt: bufferEnd } }]
            },
            orderBy: { clockIn: 'asc' }
        }),
        prisma.manualTime.findMany({
            where: { organizationId, employeeId: { in: ids }, startTime: { gte: bufferStart, lt: bufferEnd } }
        }),
        prisma.activityLog.findMany({
            where: { organizationId, employeeId: { in: ids }, activityType: 'BREAK', timestamp: { gte: bufferStart, lt: bufferEnd } }
        }),
        prisma.timeOff.findMany({
            where: { organizationId, employeeId: { in: ids }, status: 'APPROVED', startDate: { lte: endMs }, endDate: { gte: startMs } }
        }),
        loadHolidays(organizationId, startMs, new Date(endMs.getTime() - 1))
    ]) : [[], [], [], [], await loadHolidays(organizationId, startMs, new Date(endMs.getTime() - 1))];

    const groupBy = (rows) => {
        const map = new Map();
        for (const row of rows) {
            if (!map.has(row.employeeId)) map.set(row.employeeId, []);
            map.get(row.employeeId).push(row);
        }
        return map;
    };
    const attBy = groupBy(attendance);
    const manBy = groupBy(manual);
    const brkBy = groupBy(breaks);
    const leaveBy = groupBy(leaves);

    const result = employees.map(emp => {
        const flags = buildDayFlags({
            leaves: leaveBy.get(emp.id) || [],
            holidays,
            startKey,
            endKey,
            workDays: org && org.workDays
        });

        // Net minutes per day, week by week, with the same break and overlap handling as the timesheet
        const worked = new Map();
        for (let monday = mondayOf(startKey); monday <= endKey; monday = addDays(monday, 7)) {
            for (const day of buildDailyBreakdown(attBy.get(emp.id) || [], manBy.get(emp.id) || [], brkBy.get(emp.id) || [], monday, nowMs, offsetMinutes)) {
                if (day.date >= startKey && day.date <= endKey) worked.set(day.date, day);
            }
        }

        const dayInputs = [];
        for (let d = startKey; d <= endKey; d = addDays(d, 1)) {
            dayInputs.push({ date: d, minutes: (worked.get(d) || {}).minutes || 0, ...flags.get(d) });
        }
        const pay = calculateDayPay(dayInputs, 0);
        const joinedKey = new Date(emp.createdAt).toISOString().slice(0, 10);

        const days = pay.days.map(day => {
            const detail = worked.get(day.date) || {};
            const sessions = (detail.sessions || []).filter(s => s.type === 'attendance');
            let status = day.status;
            if (status === 'ABSENT' && day.minutes === 0) {
                if (day.date > todayKey) status = 'FUTURE';
                else if (day.date === todayKey) status = 'PENDING';
                else if (day.date < joinedKey) status = 'NA';
            } else if (status === 'ABSENT' && day.date >= todayKey) {
                // Worked a little today and may still reach a half or full day
                status = 'PENDING';
            }
            return {
                date: day.date,
                status,
                minutes: day.minutes,
                hours: toHours(day.minutes),
                value: day.value,
                firstIn: sessions.length ? sessions[0].clockIn : null,
                lastOut: sessions.length ? sessions[sessions.length - 1].clockOut || null : null
            };
        });

        const count = (...list) => days.filter(d => list.includes(d.status)).length;
        const present = count('FULL');
        const half = count('HALF');
        const paidLeave = pay.leaveDays;
        const unpaidLeave = pay.unpaidLeaveDays;
        const holidayCount = count('HOLIDAY', 'HOLIDAY_UNPAID');
        const weekOffs = count('WEEKOFF');
        const absent = count('ABSENT');
        // Attendance % counts only working days that have already been decided: not a week off,
        // not a holiday, not in the future, not before joining. Work done on a week off is extra.
        const onWorkingDay = (d) => !(flags.get(d.date) && flags.get(d.date).working === false);
        const elapsed = days.filter(d => onWorkingDay(d) && !['WEEKOFF', 'HOLIDAY', 'HOLIDAY_UNPAID', 'FUTURE', 'PENDING', 'NA'].includes(d.status));
        const elapsedWorking = elapsed.length;
        const attended = elapsed.reduce((sum, d) => {
            if (d.status === 'FULL') return sum + 1;
            if (d.status === 'HALF') return sum + 0.5;
            if (d.status === 'LEAVE_PAID') return sum + 1;
            if (d.status === 'HALF_LEAVE_PAID') return sum + 0.5 + Math.min(0.5, d.value - 0.5);
            if (d.status === 'HALF_LEAVE_UNPAID') return sum + Math.min(0.5, d.value);
            return sum;
        }, 0);
        const totalMinutes = days.reduce((sum, d) => sum + d.minutes, 0);

        return {
            id: emp.id,
            fullName: emp.fullName,
            role: emp.role,
            speciality: emp.speciality || null,
            teamId: emp.teamId || null,
            teamName: emp.team ? emp.team.name : null,
            days,
            summary: {
                present,
                half,
                paidLeave,
                unpaidLeave,
                absent,
                holidays: holidayCount,
                weekOffs,
                workingDays: elapsedWorking,
                totalMinutes,
                totalHours: toHours(totalMinutes),
                payableDays: pay.payableDays,
                attendancePct: elapsedWorking > 0 ? Math.round((attended / elapsedWorking) * 1000) / 10 : null
            }
        };
    });

    const working = workingWeekdays(org && org.workDays);
    return {
        month,
        startKey,
        endKey,
        daysInMonth,
        today: todayKey,
        workDays: WEEKDAYS.filter(d => working.has(d.toLowerCase())),
        holidays: holidays.map(h => ({
            id: h.id,
            date: new Date(h.date).toISOString().slice(0, 10),
            name: h.name,
            isPaid: h.isPaid
        })),
        employees: result
    };
};

module.exports = { getMonthlyAttendance, monthBounds, MONTH_RE };
