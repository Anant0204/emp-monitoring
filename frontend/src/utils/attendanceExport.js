import * as XLSX from 'xlsx';
import { statusOf, LEGEND, STATUS } from '../components/attendance/attendanceStatus';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const dayHeader = (key) => {
    const d = new Date(`${key}T00:00:00Z`);
    return `${key.slice(8)} ${WEEKDAY[d.getUTCDay()]}`;
};

const monthTitle = (month) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

// One sheet: a title, the legend, then a row per person with a code for every day and the month totals
const buildSheet = (month, people, dayKeys, holidays) => {
    const holidayNames = holidays.map(h => `${h.date.slice(8)} ${h.name}${h.isPaid ? '' : ' (unpaid)'}`).join(', ');
    const header = [
        'Employee', 'Role', 'Team',
        ...dayKeys.map(dayHeader),
        'Present', 'Half Days', 'Paid Leave', 'Unpaid Leave', 'Absent', 'Holidays', 'Weekly Offs', 'Total Hours', 'Attendance %'
    ];

    const rows = people.map(p => {
        const byDate = new Map(p.days.map(d => [d.date, d]));
        const s = p.summary;
        return [
            p.fullName,
            p.speciality || p.role,
            p.teamName || '',
            ...dayKeys.map(k => statusOf((byDate.get(k) || {}).status).code),
            s.present, s.half, s.paidLeave, s.unpaidLeave, s.absent, s.holidays, s.weekOffs, s.totalHours,
            s.attendancePct == null ? '' : s.attendancePct
        ];
    });

    const aoa = [
        [`Monthly Attendance - ${monthTitle(month)}`],
        ['Legend: ' + [...LEGEND, 'HALF_LEAVE_PAID', 'HALF_LEAVE_UNPAID'].map(k => `${STATUS[k].code} = ${STATUS[k].label}`).join('   ')],
        [holidayNames ? `Holidays: ${holidayNames}` : 'No holidays this month'],
        [],
        header,
        ...(rows.length ? rows : [['No people in this list']])
    ];

    const sheet = XLSX.utils.aoa_to_sheet(aoa);
    sheet['!cols'] = [
        { wch: 26 }, { wch: 22 }, { wch: 18 },
        ...dayKeys.map(() => ({ wch: 7 })),
        { wch: 9 }, { wch: 10 }, { wch: 11 }, { wch: 13 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 13 }
    ];
    return sheet;
};

/**
 * Download the month as an .xlsx workbook with two sheets:
 * "Employee Attendance" and "Manager Attendance".
 * @param data  the response of GET /attendance/monthly (month, startKey, daysInMonth, holidays, employees)
 */
export const exportMonthlyAttendance = (data) => {
    if (!data || !Array.isArray(data.employees)) throw new Error('No attendance to export');

    const dayKeys = Array.from({ length: data.daysInMonth }, (_, i) => `${data.month}-${String(i + 1).padStart(2, '0')}`);
    const employees = data.employees.filter(p => p.role !== 'MANAGER');
    const managers = data.employees.filter(p => p.role === 'MANAGER');

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, buildSheet(data.month, employees, dayKeys, data.holidays || []), 'Employee Attendance');
    XLSX.utils.book_append_sheet(workbook, buildSheet(data.month, managers, dayKeys, data.holidays || []), 'Manager Attendance');
    XLSX.writeFile(workbook, `attendance-${data.month}.xlsx`);
};
