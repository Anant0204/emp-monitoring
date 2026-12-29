import React, { useState, useEffect, useMemo } from 'react';
import {
    Bell,
    Calendar,
    Search,
    Download,
    LayoutGrid,
    Plus,
    Clock,
    User,
    Play,
    Info,
    ChevronDown,
    Zap,
    History,
    AlertTriangle,
    ShieldAlert,
    X,
    Loader,
    MapPin,
    ExternalLink
} from 'lucide-react';
import { GlobalCalendar } from '../components/GlobalCalendar';
import { AddManualTimeModal } from '../components/AddManualTimeModal';
import { AddTimeOffModal } from '../components/AddTimeOffModal';
import { LeaveRequestsView } from '../components/leave/LeaveRequestsView';
import { ImportTimeOffModal } from '../components/ImportTimeOffModal';
import { Upload } from 'lucide-react';
import { useRealTime } from '../hooks/RealTimeContext';
import { useShiftLogic } from '../hooks/useShiftLogic';
import { cn } from '../utils/cn';
import useAttendanceStore from '../store/attendanceStore';
import { useFilterStore } from '../store/filterStore';
import { format, addDays, startOfWeek, parseISO, isWithinInterval, isSameDay } from 'date-fns';
import { createPortal } from 'react-dom';
import { useAuthStore } from '../store/authStore';
import { toast } from '../utils/toastManager';
import { WeeklyTimesheetsView } from '../components/timesheets/WeeklyTimesheetsView';
import { ProjectTimeView } from '../components/timesheets/ProjectTimeView';
import { ApprovalsQueueView } from '../components/timesheets/ApprovalsQueueView';
import { MonthlyAttendanceView } from '../components/attendance/MonthlyAttendanceView';
import { HolidayCalendarView } from '../components/attendance/HolidayCalendarView';
import { ShiftRosterView } from '../components/attendance/ShiftRosterView';
import { PageBar, PAGE_SIZE } from '../components/attendance/PageBar';

const isDayAttended = (t, dayStr) => {
    if (!t) return false;
    if (typeof t.date === 'string' && t.date.slice(0, 10) === dayStr) return true;
    if (typeof t.clockIn === 'string' && t.clockIn.slice(0, 10) === dayStr) return true;
    if (t.date) {
        const d = new Date(t.date);
        if (!isNaN(d.getTime()) && format(d, 'yyyy-MM-dd') === dayStr) return true;
    }
    if (t.clockIn) {
        const d = new Date(t.clockIn);
        if (!isNaN(d.getTime()) && format(d, 'yyyy-MM-dd') === dayStr) return true;
    }
    return false;
};

export function TimeAndAttendance() {
    const { employees } = useRealTime();
    const { role } = useAuthStore();
    const [activeTab, setActiveTab] = useState('Shift Roster');
    // Monthly Attendance has the month table and the daily log (clock in/out and GPS); Timesheets has the weekly sheets and the approvals queue
    const [attView, setAttView] = useState('Month');
    const [tsView, setTsView] = useState('Weekly');
    const dailyLogActive = activeTab === 'Monthly Attendance' && attView === 'Daily Log';
    const [viewMode, setViewMode] = useState('Day View');
    const [isManualTimeModalOpen, setIsManualTimeModalOpen] = useState(false);
    const [manualTarget, setManualTarget] = useState(null);
    const [monthlyRefreshKey, setMonthlyRefreshKey] = useState(0);
    const [isTimeOffMenuOpen, setIsTimeOffMenuOpen] = useState(false);
    const [isAddTimeOffModalOpen, setIsAddTimeOffModalOpen] = useState(false);
    const [isImportTimeOffModalOpen, setIsImportTimeOffModalOpen] = useState(false);
    const [isAddShiftsOpen, setIsAddShiftsOpen] = useState(false);
    const [isAddShiftModalOpen, setIsAddShiftModalOpen] = useState(false);
    const [generalSearch, setGeneralSearch] = useState('');
    const [scheduleSearch, setScheduleSearch] = useState('');
    const [showShifts, setShowShifts] = useState(true);
    const [showTimeOff, setShowTimeOff] = useState(true);
    const { checkShiftStatus } = useShiftLogic();

    const { dateRange, selectedTeam, selectedEmployee } = useFilterStore();

    const {
        timesheets,
        manualTimes,
        shifts,
        timeOffs,
        loading,
        fetchTimesheets,
        fetchManualTimes,
        fetchShifts,
        fetchTimeOffs,
        addShift,
        addManualTime,
        clockIn,
        clockOut
    } = useAttendanceStore();

    const [selectedLocationRow, setSelectedLocationRow] = useState(null);

    // Daily log rows (people and filters applied), shown 25 at a time
    const [dailyPage, setDailyPage] = useState(1);
    const dailyRows = useMemo(() => timesheets.filter(row => {
        if ((row.employee?.role || '').toUpperCase() === 'ADMIN') return false;
        const q = generalSearch.trim().toLowerCase();
        const matchesSearch = !q ||
            (row.employee?.fullName?.toLowerCase() ?? '').includes(q) ||
            (row.employee?.team?.name?.toLowerCase() ?? '').includes(q);
        const matchesTeam = !selectedTeam || row.employee?.teamId === selectedTeam;
        const matchesEmp = !selectedEmployee || row.employeeId === selectedEmployee;
        return matchesSearch && matchesTeam && matchesEmp;
    }), [timesheets, generalSearch, selectedTeam, selectedEmployee]);
    const pagedDaily = dailyRows.slice((dailyPage - 1) * PAGE_SIZE, dailyPage * PAGE_SIZE);
    useEffect(() => { setDailyPage(1); }, [generalSearch, selectedTeam, selectedEmployee, dateRange]);

    // Re-fetch all data when date range or filters change
    useEffect(() => {
        // Only the daily log needs these lists
        if (!dailyLogActive) return;
        const start = dateRange?.start;
        const end = dateRange?.end;

        const params = {
            startDate: start,
            endDate: end,
            teamId: selectedTeam,
            employeeId: selectedEmployee
        };
        fetchTimesheets(params);
        if (role === 'ADMIN' || role === 'MANAGER') {
            fetchManualTimes(params);
        }
        fetchShifts(params);
        fetchTimeOffs(params);
    }, [dailyLogActive, dateRange, selectedTeam, selectedEmployee, fetchTimesheets, fetchManualTimes, fetchShifts, fetchTimeOffs]);

    // Socket-based real-time refresh
    const { socket } = useRealTime();
    useEffect(() => {
        if (!socket) return;

        const handleAttendanceUpdate = (data) => {
            console.log('Real-time attendance update received:', data);
            if (!dailyLogActive) return;
            const start = dateRange?.start;
            const end = dateRange?.end;
            const params = {
                startDate: start,
                endDate: end,
                teamId: selectedTeam,
                employeeId: selectedEmployee
            };
            fetchTimesheets(params);
        };

        socket.on('attendance:update', handleAttendanceUpdate);
        return () => socket.off('attendance:update', handleAttendanceUpdate);
    }, [socket, dailyLogActive, dateRange, selectedTeam, selectedEmployee, fetchTimesheets]);

    // Build the 7-day grid starting from the start of the filter week (or today's week)
    const gridDays = useMemo(() => {
        const base = dateRange?.start ? parseISO(dateRange.start) : new Date();
        const weekStart = startOfWeek(base, { weekStartsOn: 1 }); // Monday
        return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    }, [dateRange]);

    // Unique employees who have shifts in current view
    const scheduleEmployees = useMemo(() => {
        const empMap = new Map();
        shifts.forEach(s => {
            if (!empMap.has(s.employeeId)) empMap.set(s.employeeId, s.employee?.fullName || 'Unknown');
        });
        timeOffs.forEach(t => {
            if (!empMap.has(t.employeeId)) empMap.set(t.employeeId, t.employee?.fullName || 'Unknown');
        });
        // Also include all org employees (exclude ADMIN)
        employees.forEach(e => {
            if ((e.role || '').toUpperCase() === 'ADMIN') return;
            if (!empMap.has(e.id)) empMap.set(e.id, e.fullName || e.name || 'Unknown');
        });
        return Array.from(empMap, ([id, name]) => ({ id, name }));
    }, [shifts, timeOffs, employees]);

    // Filtered lists for various tabs (strictly exclude ADMIN)
    const filteredEmployees = useMemo(() => {
        return employees.filter(emp => {
            if ((emp.role || '').toUpperCase() === 'ADMIN') return false;
            const matchesSearch = (emp.fullName || emp.name || '').toLowerCase().includes(generalSearch.toLowerCase());
            const matchesTeam = !selectedTeam || emp.teamId === selectedTeam;
            const matchesEmp = !selectedEmployee || emp.id === selectedEmployee;
            return matchesSearch && matchesTeam && matchesEmp;
        });
    }, [employees, generalSearch, selectedTeam, selectedEmployee]);

    const filteredScheduleEmps = useMemo(() => {
        return scheduleEmployees.filter(emp => {
            const orgEmp = employees.find(e => e.id === emp.id);
            if ((orgEmp?.role || '').toUpperCase() === 'ADMIN') return false;
            const matchesSearch = emp.name.toLowerCase().includes(scheduleSearch.toLowerCase());
            const matchesTeam = !selectedTeam || orgEmp?.teamId === selectedTeam;
            const matchesEmp = !selectedEmployee || emp.id === selectedEmployee;
            return matchesSearch && matchesTeam && matchesEmp;
        });
    }, [scheduleEmployees, scheduleSearch, selectedTeam, selectedEmployee, employees]);


    const formatDuration = (seconds, clockIn, clockOut) => {
        if (!seconds && clockIn && !clockOut) return 'In Progress';
        if (!seconds && clockIn && clockOut) {
            const s = Math.floor((new Date(clockOut) - new Date(clockIn)) / 1000);
            if (s <= 0) return '0h 0m';
            return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
        }
        if (!seconds) return '--';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    const handleDownload = () => {
        if (!timesheets.length) return alert('No data to download');
        const rows = [['Name', 'Location', 'Team', 'Date', 'Clock-in', 'Clock-out', 'Duration'],
        ...timesheets.map(r => [
            r.employee?.fullName,
            r.employee?.location,
            r.employee?.team?.name,
            format(new Date(r.date), 'MMM dd, yyyy'),
            r.clockIn ? format(new Date(r.clockIn), 'hh:mm a') : '--',
            r.clockOut ? format(new Date(r.clockOut), 'hh:mm a') : '--',
            r.duration ? `${Math.floor(r.duration / 3600)}h ${Math.floor((r.duration % 3600) / 60)}m` : '--'
        ])];
        const csv = rows.map(r => r.join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'attendance_report.csv'; a.click();
        URL.revokeObjectURL(url);
    };


    return (
        <div className="w-full pb-12 transition-colors duration-200">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-6 mb-4">
                <div>
                    <h1 className="font-serif text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Time & Attendance</h1>
                    <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7] mt-0.5">Monthly attendance, leave, holidays and timesheets</p>
                </div>
                <div className="flex items-center gap-3">
                    {activeTab === 'Monthly Attendance' && (role === 'ADMIN' || role === 'MANAGER') && (
                        <button
                            onClick={() => { setManualTarget(null); setIsManualTimeModalOpen(true); }}
                            className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[11px] tracking-wider shadow-warm-xs transition-all cursor-pointer active:scale-95"
                        >
                            <Clock size={13} />
                            <span>Mark Attendance</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Tabs */}
            <div className="overflow-x-auto mb-5">
                <div className="flex items-center gap-8 border-b border-[#E5DED2] dark:border-[#384232] min-w-max">
                    {[
                        'Shift Roster',
                        'Monthly Attendance',
                        ...(role === 'ADMIN' || role === 'MANAGER' ? ['Timesheets'] : []),
                        ...(role === 'EMPLOYEE' ? ['My Timesheet'] : []),
                        'Project Time',
                        'Leave Management',
                        'Holiday Calendar'
                    ].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`pb-3.5 text-xs uppercase tracking-wider font-bold transition-all relative cursor-pointer ${
                                activeTab === tab
                                    ? 'text-[#B9955B] font-bold'
                                    : 'text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                            }`}
                        >
                            {tab}
                            {activeTab === tab && <div className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#B9955B] rounded-full" />}
                        </button>
                    ))}
                </div>
            </div>

            {/* Monthly Attendance: the month table, or the daily log with clock in/out and GPS */}
            {activeTab === 'Monthly Attendance' && (
                <div className="mb-4 flex items-center gap-0.5 w-fit bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-lg p-0.5">
                    {['Month', 'Daily Log'].map(v => (
                        <button
                            key={v}
                            onClick={() => setAttView(v)}
                            className={`h-7 px-2.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${attView === v ? 'bg-[#30382B] text-[#FDFBF7]' : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'}`}
                        >
                            {v}
                        </button>
                    ))}
                </div>
            )}
            {activeTab === 'Monthly Attendance' && attView === 'Month' && (
                <MonthlyAttendanceView
                    refreshKey={monthlyRefreshKey}
                    onGoLeave={() => setActiveTab('Leave Management')}
                    onMarkCell={(person, day) => {
                        setManualTarget({ employeeId: person.id, date: day.date });
                        setIsManualTimeModalOpen(true);
                    }}
                />
            )}

            {/* Timesheets: weekly sheets (submit for approval) and the approvals queue */}
            {(activeTab === 'Timesheets' || activeTab === 'My Timesheet') && (
                <div className="space-y-5">
                    {(role === 'ADMIN' || role === 'MANAGER') && (
                        <div className="flex items-center gap-0.5 w-fit bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-lg p-0.5">
                            {[['Weekly', 'Weekly Timesheets'], ['Approvals', 'Approvals Queue']].map(([key, label]) => (
                                <button
                                    key={key}
                                    onClick={() => setTsView(key)}
                                    className={`h-7 px-2.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${tsView === key ? 'bg-[#30382B] text-[#FDFBF7]' : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'}`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                    {tsView === 'Approvals' && (role === 'ADMIN' || role === 'MANAGER')
                        ? <ApprovalsQueueView />
                        : <WeeklyTimesheetsView employees={employees} />}
                </div>
            )}

            {/* Project Time: which project and phase the time was spent on */}
            {activeTab === 'Project Time' && (
                <ProjectTimeView employees={employees} />
            )}

            {/* Leave Management: apply, approve or reject */}
            {activeTab === 'Leave Management' && (
                <LeaveRequestsView />
            )}

            {/* Holiday Calendar: holidays and the working days of the week */}
            {activeTab === 'Holiday Calendar' && (
                <HolidayCalendarView />
            )}

            {/* Shift Roster: weekly shift schedule */}
            {activeTab === 'Shift Roster' && (
                <ShiftRosterView />
            )}

            {/* Filter Hub (For Daily Attendance & Matrix) */}
            {dailyLogActive && (
                <div className="flex flex-wrap items-center gap-3 mb-3">
                    <GlobalCalendar />

                    <div className="ml-auto flex items-center gap-3">
                        {role !== 'EMPLOYEE' && (
                            <div className="relative group w-full md:w-64">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary-500 transition-colors" />
                                <input
                                    type="text"
                                    placeholder="Search employee or team"
                                    value={generalSearch}
                                    onChange={(e) => setGeneralSearch(e.target.value)}
                                    className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl pl-9 pr-4 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition-all placeholder-[#777367]"
                                />
                            </div>
                        )}
                        {dailyLogActive && (
                            <button
                                onClick={handleDownload}
                                title="Download CSV"
                                className="p-2 border border-[#E5DED2] dark:border-[#384232] text-[#B9955B] bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl hover:border-[#B9955B] transition-colors shadow-warm-xs cursor-pointer"
                            >
                                <Download size={18} strokeWidth={2.5} />
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Daily log: clock in/out, location and GPS */}
            {dailyLogActive && (
                <div className="space-y-0">
                    {viewMode === 'Day View' ? (
                        <div className="bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden overflow-x-auto">
                            <table className="w-full text-left min-w-[820px]">
                                <thead className="bg-[#E5DDCF]/70 dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] font-bold text-[10px] uppercase tracking-[0.14em] border-b border-[#D6CDBC] dark:border-[#384232]">
                                    <tr>
                                        <th className="px-3 py-2">Employee Name</th>
                                        <th className="px-3 py-2">Location</th>
                                        <th className="px-3 py-2">Team</th>
                                        <th className="px-3 py-2">Date</th>
                                        <th className="px-3 py-2">Clock-in</th>
                                        <th className="px-3 py-2">Clock-out</th>
                                        <th className="px-3 py-2">Total Hours</th>
                                        <th className="px-3 py-2">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#D6CDBC]/60 dark:divide-[#384232]">
                                    {pagedDaily.map((row) => (
                                        <tr key={row.id || `${row.employeeId}-${row.date}`} className="bg-[#F5F1E9] dark:bg-[#1E2419] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-colors border-b border-[#D6CDBC]/50">
                                            <td className="px-3 py-1.5">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-7 w-7 rounded-lg text-[10px] bg-[#EEE8DD] dark:bg-[#252B20] text-[#30382B] dark:text-[#F5F1E9] border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-xs font-bold tracking-wider shrink-0">
                                                        {(row.employee?.fullName || row.employee?.name || '??').split(' ').map(n => n[0]).join('').toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{row.employee?.fullName || row.employee?.name || 'Unknown'}</span>
                                                        {row.sessionCount > 1 && (
                                                            <p className="text-[9px] text-[#777367] dark:text-[#B8B3A7] font-bold mt-0.5">{row.sessionCount} sessions merged</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#777367] dark:text-[#B8B3A7] border-l border-[#D6CDBC]/40 dark:border-[#384232]">{row.employee?.location || 'Remote'}</td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#777367] dark:text-[#B8B3A7]">
                                                {typeof row.employee?.team === 'object' ? (row.employee?.team?.name || 'No Team') : (row.employee?.team || 'No Team')}
                                            </td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                {format(new Date(row.date), 'MMM dd, yyyy')}
                                            </td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                <div className="flex items-center gap-1 group">
                                                    {row.clockIn ? format(new Date(row.clockIn), 'hh:mm a') : '--'}
                                                    {row.clockIn && !row.clockOut && <Play size={10} className="text-[#5E7D64] fill-[#5E7D64] rotate-90" />}
                                                </div>
                                                {row.clockInLatitude != null && row.clockInLongitude != null ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedLocationRow(row)}
                                                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#5E7D64] dark:text-[#8BB394] hover:underline cursor-pointer"
                                                        title="View Clock-In & Clock-Out GPS Map"
                                                    >
                                                        <MapPin size={10} />
                                                        {Number(row.clockInLatitude).toFixed(4)}, {Number(row.clockInLongitude).toFixed(4)}
                                                    </button>
                                                ) : row.clockInLocationStatus && row.clockInLocationStatus !== 'CAPTURED' ? (
                                                    <div className="mt-1 text-[10px] font-medium text-[#958F80]">
                                                        {row.clockInLocationStatus === 'PERMISSION_DENIED'
                                                            ? 'GPS denied'
                                                            : row.clockInLocationStatus === 'TIMEOUT'
                                                            ? 'GPS timeout'
                                                            : 'Location unavailable'}
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                <div>{row.clockOut ? format(new Date(row.clockOut), 'hh:mm a') : '--'}</div>
                                                {row.clockOutLatitude != null && row.clockOutLongitude != null ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedLocationRow(row)}
                                                        className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#5E7D64] dark:text-[#8BB394] hover:underline cursor-pointer"
                                                        title="View Clock-In & Clock-Out GPS Map"
                                                    >
                                                        <MapPin size={10} />
                                                        {Number(row.clockOutLatitude).toFixed(4)}, {Number(row.clockOutLongitude).toFixed(4)}
                                                    </button>
                                                ) : row.clockOut && row.clockOutLocationStatus && row.clockOutLocationStatus !== 'CAPTURED' ? (
                                                    <div className="mt-1 text-[10px] font-medium text-[#958F80]">
                                                        {row.clockOutLocationStatus === 'PERMISSION_DENIED'
                                                            ? 'GPS denied'
                                                            : row.clockOutLocationStatus === 'TIMEOUT'
                                                            ? 'GPS timeout'
                                                            : 'Location unavailable'}
                                                    </div>
                                                ) : null}
                                            </td>
                                            <td className="px-3 py-1.5 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                {formatDuration(row.duration, row.clockIn, row.clockOut)}
                                            </td>
                                            <td className="px-3 py-1.5">
                                                {row.clockIn && !row.clockOut ? (
                                                    <span className="px-2.5 py-0.5 rounded-md bg-[#5E7D64]/10 dark:bg-[#5E7D64]/20 text-[#5E7D64] dark:text-[#8BB394] text-[9px] font-bold uppercase tracking-wider">Working</span>
                                                ) : (
                                                    <span className="px-2.5 py-0.5 rounded-md bg-[#EEE8DD] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7] border border-[#D6CDBC]/50 dark:border-[#384232] text-[9px] font-bold uppercase tracking-wider">Completed</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {!loading && timesheets.length === 0 && (
                                        <tr>
                                            <td colSpan="8" className="px-6 py-20 text-center text-slate-400 font-bold">No attendance records found</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                            <PageBar page={dailyPage} total={dailyRows.length} onPage={setDailyPage} noun="records" />
                        </div>
                    ) : (
                        /* Shift View Implementation */
                        <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#E5DED2] dark:border-[#384232] shadow-warm-xs overflow-hidden overflow-x-auto">
                            <table className="w-full text-left min-w-[1000px]">
                                <thead className="bg-[#E5DDCF]/60 dark:bg-[#1E2419] text-[#777367] font-bold text-[10px] uppercase tracking-[0.14em] border-b border-[#D6CDBC] dark:border-[#384232]">
                                    <tr>
                                        <th className="px-8 py-4">Employee</th>
                                        <th className="px-8 py-4">Team</th>
                                        <th className="px-8 py-4">Scheduled Shift</th>
                                        <th className="px-8 py-4">Actual Attendance</th>
                                        <th className="px-8 py-4">Shift Compliance</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#D6CDBC]/60 dark:divide-[#384232]">
                                    {filteredEmployees.map((emp) => {
                                        // Find shift for this specific employee today
                                        const shift = shifts.find(s => 
                                            s.employeeId === emp.id && 
                                            format(new Date(s.date), 'yyyy-MM-dd') === (dateRange?.start ? format(parseISO(dateRange.start), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'))
                                        );

                                        // Find attendance for today
                                        const attendance = timesheets.find(t =>
                                            t.employeeId === emp.id &&
                                            format(new Date(t.date), 'yyyy-MM-dd') === (dateRange?.start ? format(parseISO(dateRange.start), 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd'))
                                        );

                                        const actualStart = attendance?.clockIn ? format(new Date(attendance.clockIn), 'HH:mm') : null;
                                        const actualEnd = attendance?.clockOut ? format(new Date(attendance.clockOut), 'HH:mm') : null;

                                        const status = shift ? checkShiftStatus(
                                            shift.startTime,
                                            shift.endTime,
                                            actualStart,
                                            actualEnd
                                        ) : { warning: false, overtime: false, incomplete: false, message: 'No Shift Scheduled' };

                                        return (
                                            <tr key={emp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                                <td className="px-8 py-6">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-black text-slate-600 dark:text-slate-400">
                                                            {(emp.fullName || emp.name || '??').split(' ').map(n => n[0]).join('')}
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{emp.fullName || emp.name}</span>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-6 text-xs font-bold text-slate-500">
                                                    {typeof emp.team === 'object' ? (emp.team?.name || 'No Team') : (emp.team || 'No Team')}
                                                </td>
                                                <td className="px-8 py-6 text-xs font-bold text-slate-500">
                                                    {shift ? (
                                                        <div className="flex items-center gap-2">
                                                            <Clock size={12} className="text-slate-400" />
                                                            {shift.startTime} – {shift.endTime}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400 italic">No Shift</span>
                                                    )}
                                                </td>
                                                <td className="px-8 py-6 text-xs font-bold text-slate-900 dark:text-white">
                                                    {actualStart ? (
                                                        <div className="flex items-center gap-2">
                                                            <div className={`h-2 w-2 rounded-full ${actualEnd ? 'bg-slate-400' : 'bg-emerald-500 shadow-sm shadow-emerald-500/50 animate-pulse'}`} />
                                                            {actualStart} – {actualEnd || 'Present'}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">Not Clocked-in</span>
                                                    )}
                                                </td>
                                                <td className="px-8 py-6">
                                                    <div className="flex flex-wrap gap-2">
                                                        {!shift ? (
                                                            actualStart ? (
                                                                <span className="px-3 py-1 rounded-full bg-[#FAF0E1] text-[#C98A3C] text-[10px] font-bold uppercase tracking-wider border border-[#E8D4B8] flex items-center gap-1">
                                                                    <Zap size={12} /> Unsched. Work
                                                                </span>
                                                            ) : (
                                                                <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-black uppercase tracking-widest border border-slate-200 dark:border-slate-700">Off Day</span>
                                                            )
                                                        ) : !actualStart ? (
                                                            <span className="px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-black uppercase tracking-widest border border-rose-100 dark:border-rose-500/20 flex items-center gap-1">
                                                                <ShieldAlert size={12} /> Absent
                                                            </span>
                                                        ) : !status.warning && !status.overtime && !status.incomplete ? (
                                                            <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-widest border border-emerald-100 dark:border-emerald-500/20">On Track</span>
                                                        ) : (
                                                            <>
                                                                {status.warning && (
                                                                    <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-widest border border-amber-100 dark:border-amber-500/20 flex items-center gap-1">
                                                                        <AlertTriangle size={12} /> {status.message}
                                                                    </span>
                                                                )}
                                                                {status.overtime && (
                                                                    <span className="px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[10px] font-black uppercase tracking-widest border border-rose-100 dark:border-rose-500/20 flex items-center gap-1">
                                                                        <Zap size={12} /> Overtime
                                                                    </span>
                                                                )}
                                                                {status.incomplete && (
                                                                    <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-black uppercase tracking-widest border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                                                                        <ShieldAlert size={12} /> {status.message}
                                                                    </span>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filteredEmployees.length === 0 && (
                                        <tr>
                                            <td colSpan="5" className="px-6 py-20 text-center text-slate-400 font-bold italic">No employees found matching the filters</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Modal for Manager / Admin to Add Manual Time */}
            {isManualTimeModalOpen && (
                <AddManualTimeModal
                    isOpen={isManualTimeModalOpen}
                    onClose={() => { setIsManualTimeModalOpen(false); setManualTarget(null); }}
                    employees={employees.filter(e => (e.role || '').toUpperCase() !== 'ADMIN')}
                    initialEmployeeId={manualTarget?.employeeId || ''}
                    initialDate={manualTarget?.date || ''}
                    onSave={async (formData) => {
                        try {
                            await addManualTime(formData);
                            toast.success('Daily attendance marked successfully!');
                            setIsManualTimeModalOpen(false);
                            setManualTarget(null);
                            setMonthlyRefreshKey(k => k + 1);
                            const params = {
                                startDate: dateRange?.start,
                                endDate: dateRange?.end,
                                teamId: selectedTeam,
                                employeeId: selectedEmployee
                            };
                            fetchTimesheets(params);
                            fetchManualTimes(params);
                        } catch (err) {
                            toast.error(err.message || 'Failed to mark attendance');
                        }
                    }}
                />
            )}

            {/* Attendance Clock-In / Clock-Out GPS Map & Details Modal */}
            {selectedLocationRow && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="w-full max-w-3xl rounded-2xl bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] shadow-2xl overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D6CDBC] dark:border-[#384232]">
                            <div>
                                <h3 className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                    Attendance GPS Locations — {selectedLocationRow.employee?.fullName || 'Employee'}
                                </h3>
                                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">
                                    {selectedLocationRow.date ? format(new Date(selectedLocationRow.date), 'MMM dd, yyyy') : ''}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedLocationRow(null)}
                                className="p-2 rounded-lg text-[#777367] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20]"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                            {[
                                {
                                    label: 'Clock In Location',
                                    time: selectedLocationRow.clockIn,
                                    lat: selectedLocationRow.clockInLatitude,
                                    lng: selectedLocationRow.clockInLongitude,
                                    accuracy: selectedLocationRow.clockInLocationAccuracy,
                                    capturedAt: selectedLocationRow.clockInLocationAt,
                                    status: selectedLocationRow.clockInLocationStatus,
                                    geofenceStatus: selectedLocationRow.clockInGeofenceStatus,
                                    distanceMeters: selectedLocationRow.clockInDistanceMeters,
                                },
                                {
                                    label: 'Clock Out Location',
                                    time: selectedLocationRow.clockOut,
                                    lat: selectedLocationRow.clockOutLatitude,
                                    lng: selectedLocationRow.clockOutLongitude,
                                    accuracy: selectedLocationRow.clockOutLocationAccuracy,
                                    capturedAt: selectedLocationRow.clockOutLocationAt,
                                    status: selectedLocationRow.clockOutLocationStatus,
                                },
                            ].map((point) => {
                                const hasCoords = point.lat != null && point.lng != null;
                                const latNum = hasCoords ? Number(point.lat) : null;
                                const lngNum = hasCoords ? Number(point.lng) : null;
                                const delta = 0.005;
                                const embedUrl = hasCoords
                                    ? `https://www.openstreetmap.org/export/embed.html?bbox=${lngNum - delta}%2C${latNum - delta}%2C${lngNum + delta}%2C${latNum + delta}&layer=mapnik&marker=${latNum}%2C${lngNum}`
                                    : null;
                                const mapsUrl = hasCoords ? `https://www.google.com/maps?q=${latNum},${lngNum}` : null;

                                return (
                                    <div
                                        key={point.label}
                                        className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white/70 dark:bg-[#252B20] p-4 flex flex-col gap-3"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-1.5">
                                                <MapPin size={14} className="text-[#5E7D64]" />
                                                {point.label}
                                            </span>
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#EEE8DD] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7]">
                                                {point.status || (point.time ? 'LOCATION_UNAVAILABLE' : 'PENDING')}
                                            </span>
                                        </div>

                                        <div className="text-xs text-[#777367] dark:text-[#B8B3A7] space-y-1">
                                            <div>
                                                <span className="font-semibold">Time:</span>{' '}
                                                {point.time ? format(new Date(point.time), 'hh:mm:ss a') : '--'}
                                            </div>
                                            <div>
                                                <span className="font-semibold">Coordinates:</span>{' '}
                                                {hasCoords ? `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}` : 'Not available'}
                                            </div>
                                            <div>
                                                <span className="font-semibold">Accuracy:</span>{' '}
                                                {point.accuracy != null
                                                    ? `±${Math.round(Number(point.accuracy))} m${Number(point.accuracy) > 100 ? ' (Approximate)' : ''}`
                                                    : 'Not reported'}
                                            </div>
                                            {point.geofenceStatus && (
                                                <div>
                                                    <span className="font-semibold">Office Geofence:</span>{' '}
                                                    {point.geofenceStatus}
                                                    {point.distanceMeters != null ? ` (${Math.round(Number(point.distanceMeters))} m from office)` : ''}
                                                </div>
                                            )}
                                            {point.capturedAt && (
                                                <div>
                                                    <span className="font-semibold">Captured At:</span>{' '}
                                                    {format(new Date(point.capturedAt), 'hh:mm:ss a')}
                                                </div>
                                            )}
                                        </div>

                                        {hasCoords ? (
                                            <>
                                                <iframe
                                                    title={point.label}
                                                    src={embedUrl}
                                                    className="w-full h-44 rounded-lg border border-[#D6CDBC] dark:border-[#384232]"
                                                    loading="lazy"
                                                />
                                                <a
                                                    href={mapsUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5E7D64] dark:text-[#8BB394] hover:underline"
                                                >
                                                    <ExternalLink size={12} />
                                                    Open in Google Maps
                                                </a>
                                            </>
                                        ) : (
                                            <div className="h-44 rounded-lg border border-dashed border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-xs text-[#958F80] text-center px-4">
                                                No GPS coordinates recorded ({point.status || (point.time ? 'LOCATION_UNAVAILABLE' : 'Not clocked out yet')})
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

