import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    Send,
    AlertTriangle,
    CheckCircle2,
    XCircle,
    Clock,
    Banknote,
    Calendar,
    Download,
    History,
    Loader2,
    Unlock
} from 'lucide-react';
import { timesheetService, mondayOf, addDaysStr, fmtMoney, fmtH } from '../../services/timesheetService';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../utils/toastManager';
import { PageBar, PAGE_SIZE } from '../attendance/PageBar';

const STATUS_BADGE = {
    DRAFT: 'bg-[#E5DDCF] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232]',
    SUBMITTED: 'bg-[#FAF0E1] dark:bg-[#2C2415] text-[#C98A3C] dark:text-[#E5B56D] border-[#E8D4B8] dark:border-[#5C4A28]',
    APPROVED: 'bg-[#EAEFEA] dark:bg-[#1E2B20] text-[#5E7D64] dark:text-[#8BB394] border-[#C5D7C7] dark:border-[#325238]',
    REJECTED: 'bg-[#FAF3F2] dark:bg-[#2E1E1E] text-[#A84B4B] dark:text-[#E07A7A] border-[#F2D6D3] dark:border-[#572E2E]'
};

// What a day is called when it is not simply worked time (the status comes from the server)
const DAY_NOTE = {
    LEAVE_PAID: 'Paid leave',
    LEAVE_UNPAID: 'Unpaid leave',
    HALF_LEAVE_PAID: 'Half day paid leave',
    HALF_LEAVE_UNPAID: 'Half day unpaid leave',
    HOLIDAY: 'Holiday (paid)',
    HOLIDAY_UNPAID: 'Holiday (unpaid)'
};

// Full class names, so Tailwind finds them. Pay is shown to the admin only (and to a person for their own week).
const GRID_PAY = 'lg:grid-cols-[minmax(140px,1.2fr)_minmax(140px,1.1fr)_64px_64px_130px_minmax(220px,auto)]';
const GRID = 'lg:grid-cols-[minmax(140px,1.2fr)_minmax(100px,0.8fr)_64px_130px_minmax(220px,auto)]';

export function WeeklyTimesheetsView({ employees = [] }) {
    const { role, user } = useAuthStore();
    const [weekStart, setWeekStart] = useState(() => mondayOf());
    const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
    const [timesheetsList, setTimesheetsList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submittingId, setSubmittingId] = useState(null);
    const [actionLoadingId, setActionLoadingId] = useState(null);
    const [rejectModal, setRejectModal] = useState({ open: false, timesheet: null, comment: '' });
    const [activeDayModal, setActiveDayModal] = useState(null);
    const [expandedIds, setExpandedIds] = useState({});
    const [page, setPage] = useState(1);

    const toggleExpand = (id) => setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));

    useEffect(() => { setPage(1); }, [weekStart, selectedEmployeeId]);
    const showPay = timesheetsList.some(t => t.totalPay !== undefined);
    const pagedList = useMemo(() => timesheetsList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [timesheetsList, page]);

    // Filter employees: If manager, only show employees in their assigned team. Filter out ADMIN role.
    const effectiveManagerTeamId = useMemo(() => {
        if (user?.teamId) return user.teamId;
        if (user?.employee?.teamId) return user.employee.teamId;
        const currentEmp = employees.find(e => e.id === user?.employeeId || e.id === user?.id || e.email === user?.email);
        return currentEmp?.teamId || currentEmp?.team?.id || null;
    }, [user, employees]);

    const selectableEmployees = useMemo(() => {
        let list = employees.filter(emp => (emp.role || 'EMPLOYEE').toUpperCase() !== 'ADMIN');
        if (role === 'MANAGER') {
            if (effectiveManagerTeamId) {
                list = list.filter(emp => (emp.teamId === effectiveManagerTeamId || emp.team?.id === effectiveManagerTeamId));
            } else {
                list = list.filter(emp => emp.id === (user?.employeeId || user?.id));
            }
        }
        return list;
    }, [employees, role, effectiveManagerTeamId, user]);

    const fmtTimeShort = (dateStr) => {
        if (!dateStr) return '--';
        return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const fmtDurShort = (sess) => {
        if (sess.isLive) return 'Live';
        if (sess.minutes >= 60) {
            const h = Math.floor(sess.minutes / 60);
            const m = sess.minutes % 60;
            return m > 0 ? `${h}h ${m}m` : `${h}h`;
        }
        if (sess.minutes > 0) return `${sess.minutes}m`;
        if (sess.durationSeconds > 0) return `${sess.durationSeconds}s`;
        return '<1m';
    };

    const makeEmptyDays = (start) => {
        const days = [];
        for (let i = 0; i < 7; i++) {
            const dStr = addDaysStr(start, i);
            days.push({
                date: dStr,
                minutes: 0,
                regularMinutes: 0,
                overtimeMinutes: 0,
                grossMinutes: 0,
                breakMinutes: 0,
                sessions: []
            });
        }
        return days;
    };

    // Initial load and filter change
    const loadTimesheet = async () => {
        // A manager without a team still has their own week
        const onlyMe = role === 'MANAGER' && !effectiveManagerTeamId ? user?.employeeId || user?.employee?.id : null;
        if (role === 'MANAGER' && !onlyMe && selectableEmployees.length === 0) {
            setTimesheetsList([]);
            return;
        }
        setLoading(true);
        try {
            if (selectedEmployeeId || onlyMe) {
                // Fetch single selected employee
                const res = await timesheetService.getWeek(weekStart, selectedEmployeeId || onlyMe);
                if (res.success && res.data) {
                    const item = Array.isArray(res.data) ? res.data[0] : res.data;
                    setTimesheetsList(item ? [item] : []);
                } else {
                    setTimesheetsList([]);
                }
            } else {
                // "All Roles / Employees" selected: fetch for all selectable employees
                const teamIdParam = role === 'MANAGER' ? effectiveManagerTeamId : null;
                const res = await timesheetService.getWeek(weekStart, null, teamIdParam);
                let list = (res.success && res.data) ? (Array.isArray(res.data) ? [...res.data] : [res.data]) : [];

                // Filter out ADMIN records
                list = list.filter(item => {
                    const empObj = employees.find(e => e.id === item.employeeId);
                    return (empObj?.role || '').toUpperCase() !== 'ADMIN' && (item.role || '').toUpperCase() !== 'ADMIN';
                });

                // Find any missing employees from selectableEmployees
                const missingEmps = selectableEmployees.filter(emp => !list.some(item => item.employeeId === emp.id));
                if (missingEmps.length > 0) {
                    const extraResults = await Promise.all(
                        missingEmps.map(async (emp) => {
                            try {
                                const individualRes = await timesheetService.getWeek(weekStart, emp.id);
                                if (individualRes?.success && individualRes.data) {
                                    return Array.isArray(individualRes.data) ? individualRes.data[0] : individualRes.data;
                                }
                            } catch (e) {
                                // fallback below
                            }
                            return {
                                timesheetId: `draft-${emp.id}`,
                                employeeId: emp.id,
                                employeeName: emp.fullName || emp.name,
                                employeeEmail: emp.email,
                                teamName: emp.team?.name || 'Developer Team',
                                dailyRate: role === 'ADMIN' ? emp.dailyRate || 0 : undefined,
                                fullDays: 0,
                                halfDays: 0,
                                payableDays: 0,
                                weekStart,
                                weekEnd: addDaysStr(weekStart, 6),
                                status: 'DRAFT',
                                days: makeEmptyDays(weekStart),
                                totalMinutes: 0,
                                regularMinutes: 0,
                                overtimeMinutes: 0,
                                overThreshold: false,
                                totalPay: role === 'ADMIN' ? 0 : undefined,
                                totalGrossMinutes: 0,
                                totalBreakMinutes: 0,
                                approvals: []
                            };
                        })
                    );
                    list.push(...extraResults.filter(Boolean));
                }

                // Sort list by employee name
                list.sort((a, b) => (a.employeeName || '').localeCompare(b.employeeName || ''));
                setTimesheetsList(list);
            }
        } catch (err) {
            console.error('Failed to load weekly timesheets:', err);
            setTimesheetsList([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadTimesheet();
    }, [weekStart, selectedEmployeeId, effectiveManagerTeamId, selectableEmployees.length]);

    const handleSubmit = async (targetEmpId) => {
        if (!targetEmpId) return;
        setSubmittingId(targetEmpId);
        try {
            const res = await timesheetService.submit(weekStart, targetEmpId);
            if (res.success) {
                toast.success('Timesheet submitted for approval!');
                loadTimesheet();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Submission failed');
        } finally {
            setSubmittingId(null);
        }
    };

    const handleApprove = async (ts) => {
        if (!ts.timesheetId) return;
        setActionLoadingId(ts.timesheetId);
        try {
            const res = await timesheetService.approve(ts.timesheetId, 'Approved by Administrator');
            if (res.success) {
                toast.success(`Timesheet for ${ts.employeeName} approved and locked!`);
                loadTimesheet();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Approval failed');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleUnlock = async (ts) => {
        if (!ts.timesheetId) return;
        setActionLoadingId(ts.timesheetId);
        try {
            const res = await timesheetService.reopen(ts.timesheetId, 'Unlocked by Administrator');
            if (res.success) {
                toast.success(`Timesheet for ${ts.employeeName} unlocked and reverted to Draft!`);
                loadTimesheet();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Failed to unlock timesheet');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectModal.timesheet || !rejectModal.comment.trim()) {
            toast.error('Please enter a rejection comment');
            return;
        }
        const ts = rejectModal.timesheet;
        setActionLoadingId(ts.timesheetId);
        try {
            const res = await timesheetService.reject(ts.timesheetId, rejectModal.comment.trim());
            if (res.success) {
                toast.success(`Timesheet for ${ts.employeeName} rejected.`);
                setRejectModal({ open: false, timesheet: null, comment: '' });
                loadTimesheet();
            }
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Rejection failed');
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleExport = async () => {
        try {
            await timesheetService.exportPayrollCsv(weekStart);
            toast.success('CSV downloaded successfully');
        } catch (err) {
            toast.error('Failed to export the CSV');
        }
    };

    return (
        <div className="space-y-3">
            {/* Control Bar: Week Navigator & Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EEE8DD] dark:bg-[#252B20] px-3 py-2 rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs">
                <div className="flex items-center gap-1.5">
                    <button
                        onClick={() => setWeekStart(prev => addDaysStr(prev, -7))}
                        className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#F5F1E9] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] border border-[#D6CDBC] dark:border-[#384232] transition cursor-pointer"
                        title="Previous Week"
                    >
                        <ChevronLeft size={14} />
                    </button>
                    <WeekCalendarPicker
                        weekStart={weekStart}
                        weekEnd={timesheetsList[0]?.weekEnd || addDaysStr(weekStart, 6)}
                        onSelectWeek={(mon) => setWeekStart(mon)}
                    />
                    <button
                        onClick={() => setWeekStart(prev => addDaysStr(prev, 7))}
                        className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#F5F1E9] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] border border-[#D6CDBC] dark:border-[#384232] transition cursor-pointer"
                        title="Next Week"
                    >
                        <ChevronRight size={14} />
                    </button>
                    <button
                        onClick={() => setWeekStart(mondayOf())}
                        className="px-2.5 h-7 text-[11px] font-bold text-[#B9955B] hover:text-[#A17D45] transition cursor-pointer"
                    >
                        Current Week
                    </button>
                </div>

                <div className="flex items-center gap-2">
                    {/* Admin/Manager Employee Picker */}
                    {(role === 'ADMIN' || role === 'MANAGER') && selectableEmployees.length > 0 && (
                        <select
                            value={selectedEmployeeId}
                            onChange={(e) => setSelectedEmployeeId(e.target.value)}
                            className="h-8 text-[11px] font-semibold bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-lg px-2.5 text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] cursor-pointer"
                        >
                            <option value="">All Roles / Employees ({selectableEmployees.length})</option>
                            {selectableEmployees.map(emp => (
                                <option key={emp.id} value={emp.id}>
                                    {emp.fullName || emp.name} ({emp.team?.name || emp.role || 'General'})
                                </option>
                            ))}
                        </select>
                    )}

                    {(role === 'ADMIN' || role === 'MANAGER') && (
                        <button
                            onClick={handleExport}
                            className="flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold bg-[#F5F1E9] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] rounded-lg transition border border-[#D6CDBC] dark:border-[#384232] cursor-pointer shadow-warm-xs"
                        >
                            <Download size={13} className="text-[#B9955B]" />
                            {role === 'ADMIN' ? 'Payroll CSV' : 'Timesheet CSV'}
                        </button>
                    )}
                </div>
            </div>

            {loading ? (
                <div className="p-12 flex flex-col items-center justify-center text-[#777367] gap-2 bg-[#EEE8DD] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232]">
                    <Loader2 size={24} className="animate-spin text-[#B9955B]" />
                    <span className="text-xs font-bold">Calculating timesheet hours...</span>
                </div>
            ) : timesheetsList.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#777367] bg-[#EEE8DD] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232]">
                    No timesheet records found for this period.
                </div>
            ) : (
                <div className="bg-[#FDFBF7] dark:bg-[#161C14] rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden divide-y divide-[#D6CDBC]/70 dark:divide-[#384232]">
                    {/* List Header */}
                    <div className={`hidden lg:grid ${showPay ? GRID_PAY : GRID} items-center gap-3 px-4 py-2 bg-[#EDE6D8] dark:bg-[#22291E] text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9]`}>
                        <div>Employee</div>
                        <div>{showPay ? 'Rate & Days' : 'Paid days'}</div>
                        <div className="text-center">Hours</div>
                        {showPay && <div className="text-center">Pay</div>}
                        <div className="text-center">Breakdown</div>
                        <div className="text-right">Action</div>
                    </div>
                    {pagedList.map((data) => {
                        const rowKey = data.employeeId || data.timesheetId;
                        const isExpanded = !!expandedIds[rowKey];
                        return (
                        <div key={rowKey} className="px-4 py-2.5 hover:bg-[#F5F1E9]/60 dark:hover:bg-[#1E2419]/60 transition-colors">
                            {/* List Row */}
                            <div className={`flex flex-col lg:grid ${showPay ? GRID_PAY : GRID} lg:items-center gap-2 lg:gap-3`}>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight truncate">
                                            {data.employeeName}
                                        </h2>
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border shrink-0 ${STATUS_BADGE[data.status] || STATUS_BADGE.DRAFT}`}>
                                            {data.status}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] truncate mt-0.5">
                                        Team: <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{data.teamName}</span>
                                    </p>
                                </div>

                                <div className="text-[11px] text-[#777367] dark:text-[#B8B3A7] min-w-0">
                                    {showPay && <>
                                        <span>Rate: <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{fmtMoney(data.dailyRate)}/day · {fmtMoney((data.dailyRate || 0) / ((data.otThresholdMinutes || 480) / 60))}/hour</span></span>
                                        <span className="mx-1">·</span>
                                    </>}
                                    <span>Days: <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{data.payableDays ?? 0}</span></span>
                                    {data.overtimePay > 0 && <div className="text-[10px] font-semibold text-[#5E7D64] dark:text-[#8BB394]">OT {fmtH(data.overtimeMinutes)} (+{fmtMoney(data.overtimePay)})</div>}
                                </div>

                                <div className="flex items-center lg:justify-center gap-1.5 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                    <Clock size={12} className="text-[#B9955B] lg:hidden" />
                                    <span>{fmtH(data.totalMinutes)}</span>
                                </div>

                                {showPay && <div className="flex items-center lg:justify-center gap-1.5 text-xs font-bold text-[#5E7D64] dark:text-[#8BB394] tabular-nums">
                                    <Banknote size={12} className="text-[#5E7D64] dark:text-[#8BB394] lg:hidden" />
                                    <span>{fmtMoney(data.totalPay)}</span>
                                </div>}

                                <div className="flex lg:justify-center">
                                    <button
                                        onClick={() => toggleExpand(rowKey)}
                                        className={`flex items-center gap-1 h-7 px-2.5 rounded-lg border text-[10px] font-bold uppercase tracking-wider transition cursor-pointer whitespace-nowrap ${
                                            isExpanded
                                                ? 'bg-[#B9955B] text-white border-[#B9955B]'
                                                : 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                                        }`}
                                        title="View daily breakdown report"
                                    >
                                        <span>Daily Breakdown</span>
                                        {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                                    </button>
                                </div>

                                {/* Action Buttons Hub */}
                                <div className="flex flex-wrap lg:flex-nowrap items-center lg:justify-end gap-1.5 whitespace-nowrap">
                                        {/* If DRAFT or REJECTED: Show Submit for Approval */}
                                        {(data.status === 'DRAFT' || data.status === 'REJECTED') && (
                                            <button
                                                onClick={() => handleSubmit(data.employeeId)}
                                                disabled={submittingId === data.employeeId || data.totalMinutes === 0}
                                                className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] font-semibold text-[10px] uppercase tracking-wider shadow-warm-xs transition disabled:opacity-50 cursor-pointer active:scale-95"
                                            >
                                                {submittingId === data.employeeId ? (
                                                    <Loader2 size={11} className="animate-spin text-[#D3B98D]" />
                                                ) : (
                                                    <Send size={11} className="text-[#D3B98D]" />
                                                )}
                                                <span>{data.status === 'REJECTED' ? 'Resubmit' : 'Submit for Approval'}</span>
                                            </button>
                                        )}

                                        {/* If SUBMITTED: Admin and Manager see Approve & Reject directly */}
                                        {data.status === 'SUBMITTED' && (
                                            <div className="flex items-center gap-1.5">
                                                {(role === 'ADMIN' || role === 'MANAGER') ? (
                                                    <>
                                                        <button
                                                            onClick={() => handleApprove(data)}
                                                            disabled={actionLoadingId === data.timesheetId}
                                                            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#5E7D64] hover:bg-[#4E6A54] text-white text-[10px] font-bold uppercase tracking-wider shadow-warm-xs transition cursor-pointer active:scale-95 disabled:opacity-50"
                                                        >
                                                            {actionLoadingId === data.timesheetId ? (
                                                                <Loader2 size={11} className="animate-spin" />
                                                            ) : (
                                                                <CheckCircle2 size={11} />
                                                            )}
                                                            <span>Approve</span>
                                                        </button>
                                                        <button
                                                            onClick={() => setRejectModal({ open: true, timesheet: data, comment: '' })}
                                                            disabled={actionLoadingId === data.timesheetId}
                                                            className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#FAF3F2] dark:bg-[#2E1E1E] hover:bg-[#F2D6D3] dark:hover:bg-[#3D2525] text-[#A84B4B] dark:text-[#E07A7A] border border-[#F2D6D3] dark:border-[#572E2E] text-[10px] font-bold uppercase tracking-wider transition cursor-pointer active:scale-95 disabled:opacity-50"
                                                        >
                                                            <XCircle size={11} />
                                                            <span>Reject</span>
                                                        </button>
                                                    </>
                                                ) : (
                                                    <span className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#FAF0E1] dark:bg-[#2C2415] text-[#C98A3C] dark:text-[#E5B56D] text-[10px] font-bold border border-[#E8D4B8] dark:border-[#5C4A28]">
                                                        <Clock size={11} />
                                                        Submitted · Awaiting Review
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {/* If APPROVED: Show badge, and for ADMIN show Unlock button */}
                                        {data.status === 'APPROVED' && (
                                            <div className="flex items-center gap-1.5">
                                                <span className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#EAEFEA] dark:bg-[#1E2B20] text-[#5E7D64] dark:text-[#8BB394] text-[10px] font-bold border border-[#C5D7C7] dark:border-[#325238] whitespace-nowrap">
                                                    <CheckCircle2 size={11} className="shrink-0" />
                                                    Approved &amp; Locked
                                                </span>
                                                {role === 'ADMIN' && (
                                                    <button
                                                        onClick={() => handleUnlock(data)}
                                                        disabled={actionLoadingId === data.timesheetId}
                                                        className="flex items-center justify-center h-7 w-7 rounded-lg bg-[#F5F1E9] hover:bg-[#E5DDCF] dark:bg-[#1E2419] dark:hover:bg-[#283025] text-[#B9955B] dark:text-[#D3B98D] border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs transition cursor-pointer active:scale-95 disabled:opacity-50"
                                                        title="Unlock timesheet and return to draft"
                                                        aria-label="Unlock timesheet"
                                                    >
                                                        {actionLoadingId === data.timesheetId ? (
                                                            <Loader2 size={13} className="animate-spin" />
                                                        ) : (
                                                            <Unlock size={13} />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                </div>
                            </div>

                            {isExpanded && (
                                <div className="space-y-3 mt-2.5 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232]">
                                    {/* Rejection Alert Banner */}
                                    {data.status === 'REJECTED' && data.approvals && data.approvals.length > 0 && (
                                        <div className="p-3 rounded-xl bg-[#FAF3F2] dark:bg-[#2E1E1E] border border-[#F2D6D3] dark:border-[#572E2E] flex items-start gap-2.5">
                                            <XCircle size={16} className="text-[#A84B4B] dark:text-[#E07A7A] shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                                <h4 className="text-xs font-bold uppercase tracking-wider text-[#A84B4B] dark:text-[#E07A7A]">
                                                    Timesheet Rejected by {data.approvals[0].approverName}
                                                </h4>
                                                <p className="text-xs text-[#A84B4B] dark:text-[#E8A5A5] mt-0.5 font-medium italic">
                                                    “{data.approvals[0].comment || 'Please review your daily attendance and resubmit.'}”
                                                </p>
                                            </div>
                                        </div>
                                    )}

                    {/* 7-Day Weekly Grid (Compact Punchcard Layout) */}
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-1.5 flex items-center justify-between">
                            <span>Daily Breakdown (Monday to Sunday)</span>
                            <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7] font-semibold">Paid by hours worked (full day {Math.round(((data.otThresholdMinutes || 480) / 60) * 100) / 100}h) · Paid days: {data.payableDays ?? 0}</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                            {data.days.map((day) => {
                                const dayDate = new Date(day.date + 'T00:00:00Z');
                                const dayName = dayDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
                                const dateFormatted = day.date.slice(5); // MM-DD
                                const isHeavy = false;

                                return (
                                    <div
                                        key={day.date}
                                        onClick={() => day.sessions.length > 0 && setActiveDayModal(day)}
                                        className={`rounded-lg border p-2 flex flex-col justify-between min-h-[78px] transition-all ${day.sessions.length > 0 ? 'cursor-pointer hover:border-[#B9955B] hover:shadow-warm-xs' : ''
                                            } ${isHeavy
                                                ? 'bg-[#FAF0E1] dark:bg-[#2A2418] border-[#E8D4B8] dark:border-[#5C4A28] shadow-sm'
                                                : day.minutes > 0
                                                    ? 'bg-[#F5F1E9] dark:bg-[#1E2419] border-[#D6CDBC] dark:border-[#384232]'
                                                    : 'bg-[#F5F1E9]/70 dark:bg-[#1E2419]/70 border-[#D6CDBC]/60 dark:border-[#384232]/60 opacity-80'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between pb-1 border-b border-[#D6CDBC]/60 dark:border-[#384232]">
                                            <span className="font-serif text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]">{dayName}</span>
                                            <span className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7]">{dateFormatted}</span>
                                        </div>

                                        <div className="my-1">
                                            <div className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums leading-tight">
                                                {day.minutes > 0 ? fmtH(day.minutes) : <span className="text-[#C5BEAF] dark:text-[#505A4A] text-xs">—</span>}
                                            </div>
                                            {(day.minutes > 0 || day.leave || DAY_NOTE[day.status]) && (
                                                <span className="text-[8px] font-bold text-[#5E7D64] dark:text-[#8BB394] mt-0.5 block leading-tight">
                                                    {DAY_NOTE[day.status] || (day.leave ? 'Paid leave' : day.dayValue >= 1 ? 'Full day' : day.dayValue > 0 ? `${Math.round(day.dayValue * 100) / 100} day (by hours)` : 'Not paid')}
                                                </span>
                                            )}
                                        </div>

                                        {/* Session items list */}
                                        <div className="space-y-1 mt-auto">
                                            {day.sessions.slice(0, 3).map((sess, idx) => (
                                                <div
                                                    key={idx}
                                                    onClick={(e) => { e.stopPropagation(); setActiveDayModal(day); }}
                                                    className="text-[9px] font-medium text-[#777367] dark:text-[#B8B3A7] truncate flex items-center justify-between gap-1 bg-[#EEE8DD] dark:bg-[#252B20] px-1.5 py-0.5 rounded border border-[#D6CDBC]/70 dark:border-[#384232] hover:border-[#B9955B] transition cursor-pointer"
                                                    title={sess.type === 'attendance' ? `Clocked: ${fmtTimeShort(sess.clockIn)} - ${sess.clockOut ? fmtTimeShort(sess.clockOut) : 'Now'} (${fmtDurShort(sess)})` : `Manual: ${sess.note}`}
                                                >
                                                    <div className="flex items-center gap-1 truncate">
                                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sess.type === 'attendance' ? 'bg-[#5E7D64]' : 'bg-[#B9955B]'}`} />
                                                        <span className="truncate">
                                                            {fmtTimeShort(sess.clockIn || sess.startTime)}
                                                            {sess.clockOut ? ` - ${fmtTimeShort(sess.clockOut)}` : (sess.isLive ? ' - Now' : '')}
                                                        </span>
                                                    </div>
                                                    <span className="font-bold text-[#B9955B] dark:text-[#D3B98D] shrink-0 text-[8px] tabular-nums">
                                                        {fmtDurShort(sess)}
                                                    </span>
                                                </div>
                                            ))}
                                            {day.sessions.length > 3 && (
                                                <div
                                                    onClick={(e) => { e.stopPropagation(); setActiveDayModal(day); }}
                                                    className="text-[8px] text-[#B9955B] hover:text-[#A17D45] dark:text-[#D3B98D] dark:hover:text-[#E5C79E] font-bold text-center cursor-pointer pt-0.5"
                                                >
                                                    +{day.sessions.length - 3} more (View all)
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Audit History Timeline */}
                    {data.approvals && data.approvals.length > 0 && (
                        <div className="pt-4 border-t border-[#D6CDBC]/70 dark:border-[#384232]">
                            <h4 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-3 flex items-center gap-1.5">
                                <History size={13} className="text-[#B9955B]" /> Approval & Audit History
                            </h4>
                            <div className="divide-y divide-[#D6CDBC]/50 dark:divide-[#384232]">
                                {data.approvals.map((appr) => (
                                    <div key={appr.id} className="py-2.5 flex flex-wrap items-center justify-between text-xs gap-2">
                                        <div className="flex items-center gap-2">
                                            {appr.decision === 'APPROVED' ? (
                                                <CheckCircle2 size={14} className="text-[#5E7D64] dark:text-[#8BB394]" />
                                            ) : (
                                                <XCircle size={14} className="text-[#A84B4B] dark:text-[#E07A7A]" />
                                            )}
                                            <span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                {appr.decision}
                                            </span>
                                            <span className="text-[#777367] dark:text-[#B8B3A7]">by</span>
                                            <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{appr.approverName}</span>
                                            {appr.comment && (
                                                <span className="text-[#777367] dark:text-[#B8B3A7] italic">“{appr.comment}”</span>
                                            )}
                                        </div>
                                        <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">
                                            {new Date(appr.createdAt).toLocaleString()}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                                </div>
                            )}
                        </div>
                        );
                    })}
                    <PageBar page={page} total={timesheetsList.length} onPage={setPage} noun="timesheets" />
                </div>
            )}

    {/* Day Attendance Breakdown Modal - Rendered via Portal to cover full viewport including top Header */}
    {activeDayModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-[#F5F1E9] dark:bg-[#1E2419] rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-[#D6CDBC] dark:border-[#384232] space-y-4 max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                    <div>
                        <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">
                            Real Database Sessions Breakdown
                        </h3>
                        <p className="text-xs text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                            {new Date(activeDayModal.date + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                            {' · '}
                            <span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">Total: {fmtH(activeDayModal.minutes)}</span>
                            {' · '}
                            <span className="font-semibold text-[#5E7D64] dark:text-[#8BB394]">{activeDayModal.sessions.length} Recorded Sessions</span>
                        </p>
                    </div>
                    <button
                        onClick={() => setActiveDayModal(null)}
                        className="w-8 h-8 rounded-full hover:bg-[#E5DDCF] dark:hover:bg-[#252B20] flex items-center justify-center text-[#777367] dark:text-[#B8B3A7] font-bold cursor-pointer transition"
                    >
                        ✕
                    </button>
                </div>

                <div className="overflow-y-auto flex-1 pr-1">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-[#EEE8DD] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7] text-[10px] uppercase tracking-wider font-bold border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                            <tr>
                                <th className="p-2.5 rounded-l-lg">#</th>
                                <th className="p-2.5">Type</th>
                                <th className="p-2.5">Clock In</th>
                                <th className="p-2.5">Clock Out</th>
                                <th className="p-2.5">Duration</th>
                                <th className="p-2.5 rounded-r-lg">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D6CDBC]/50 dark:divide-[#384232]">
                            {activeDayModal.sessions.map((sess, idx) => {
                                const inTime = sess.clockIn ? new Date(sess.clockIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : (sess.startTime ? new Date(sess.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--');
                                const outTime = sess.clockOut ? new Date(sess.clockOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : (sess.endTime ? new Date(sess.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (sess.isLive ? 'Active' : '--'));
                                const durationStr = sess.isLive ? 'In Progress' : (sess.minutes >= 60 ? `${Math.floor(sess.minutes / 60)}h ${sess.minutes % 60}m` : (sess.minutes > 0 ? `${sess.minutes}m` : (sess.durationSeconds ? `${sess.durationSeconds}s` : '<1m')));
                                return (
                                    <tr key={sess.id || idx} className="hover:bg-[#EEE8DD]/50 dark:hover:bg-[#252B20]/50 transition">
                                        <td className="p-2.5 font-bold text-[#777367] dark:text-[#B8B3A7]">{idx + 1}</td>
                                        <td className="p-2.5">
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold uppercase ${sess.type === 'attendance' ? 'bg-[#EAEFEA] dark:bg-[#1E2B20] text-[#5E7D64] dark:text-[#8BB394] border border-[#C5D7C7] dark:border-[#325238]' : 'bg-[#FAF0E1] dark:bg-[#2C2415] text-[#C98A3C] dark:text-[#E5B56D] border border-[#E8D4B8] dark:border-[#5C4A28]'}`}>
                                                {sess.type === 'attendance' ? 'Attendance' : (sess.note || 'Manual')}
                                            </span>
                                        </td>
                                        <td className="p-2.5 font-semibold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{inTime}</td>
                                        <td className="p-2.5 font-semibold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{outTime}</td>
                                        <td className="p-2.5 font-bold text-[#B9955B] dark:text-[#D3B98D] tabular-nums">{durationStr}</td>
                                        <td className="p-2.5">
                                            <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${sess.isLive ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800' : 'bg-[#EEE8DD] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7]'}`}>
                                                {sess.isLive ? 'Working' : 'Completed'}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="pt-3 border-t border-[#D6CDBC]/70 dark:border-[#384232] flex justify-end">
                    <button
                        onClick={() => setActiveDayModal(null)}
                        className="px-4 py-2 rounded-xl bg-[#30382B] dark:bg-[#3C4536] hover:bg-[#3C4536] dark:hover:bg-[#495442] text-white text-xs font-semibold transition cursor-pointer"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )}

    {/* Reject Timesheet Modal - Rendered via Portal */}
    {rejectModal.open && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-200">
            <div className="bg-[#F5F1E9] dark:bg-[#1E2419] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#D6CDBC] dark:border-[#384232] space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-[#FAF3F2] dark:bg-[#2E1E1E] flex items-center justify-center text-[#A84B4B] dark:text-[#E07A7A] border border-[#F2D6D3] dark:border-[#572E2E]">
                            <XCircle size={18} />
                        </div>
                        <div>
                            <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                Reject Timesheet
                            </h3>
                            <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">
                                Employee: <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{rejectModal.timesheet?.employeeName}</span>
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={() => setRejectModal({ open: false, timesheet: null, comment: '' })}
                        className="w-8 h-8 rounded-full hover:bg-[#E5DDCF] dark:hover:bg-[#252B20] flex items-center justify-center text-[#777367] dark:text-[#B8B3A7] font-bold cursor-pointer transition"
                    >
                        ✕
                    </button>
                </div>

                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                        Rejection Reason <span className="text-[#A84B4B]">*</span>
                    </label>
                    <textarea
                        rows={3}
                        value={rejectModal.comment}
                        onChange={(e) => setRejectModal(prev => ({ ...prev, comment: e.target.value }))}
                        placeholder="Please provide specific feedback on why this timesheet is being rejected..."
                        className="w-full text-xs p-3 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] focus:outline-none focus:ring-1 focus:ring-[#B9955B]"
                    />
                </div>

                <div className="pt-3 border-t border-[#D6CDBC]/70 dark:border-[#384232] flex items-center justify-end gap-2">
                    <button
                        onClick={() => setRejectModal({ open: false, timesheet: null, comment: '' })}
                        className="px-4 py-2 rounded-xl bg-[#E5DDCF] dark:bg-[#252B20] hover:bg-[#D6CDBC] dark:hover:bg-[#384232] text-[#29291F] dark:text-[#F5F1E9] text-xs font-semibold transition cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConfirmReject}
                        disabled={actionLoadingId === rejectModal.timesheet?.timesheetId || !rejectModal.comment.trim()}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A84B4B] hover:bg-[#933D3D] text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
                    >
                        {actionLoadingId === rejectModal.timesheet?.timesheetId && (
                            <Loader2 size={13} className="animate-spin" />
                        )}
                        <span>Confirm Rejection</span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    )}
</div>
);
}

const CAL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function WeekCalendarPicker({ weekStart, weekEnd, onSelectWeek }) {
    const [open, setOpen] = useState(false);
    const [viewMonth, setViewMonth] = useState(() => weekStart.slice(0, 7));
    const wrapRef = useRef(null);

    useEffect(() => {
        setViewMonth(weekStart.slice(0, 7));
    }, [weekStart]);

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, [open]);

    const shiftMonth = (by) => {
        const [y, m] = viewMonth.split('-').map(Number);
        setViewMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7));
    };

    const monthLabel = useMemo(() => {
        const [y, m] = viewMonth.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }, [viewMonth]);

    // Build full Monday-to-Sunday weeks covering the viewed month
    const weeks = useMemo(() => {
        const [y, m] = viewMonth.split('-').map(Number);
        const firstOfMonth = `${viewMonth}-01`;
        const lastOfMonth = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
        let cur = mondayOf(firstOfMonth);
        const rows = [];
        while (cur <= lastOfMonth) {
            rows.push({
                monday: cur,
                days: Array.from({ length: 7 }, (_, i) => addDaysStr(cur, i))
            });
            cur = addDaysStr(cur, 7);
        }
        return rows;
    }, [viewMonth]);

    const today = new Date().toISOString().slice(0, 10);

    return (
        <div className="relative" ref={wrapRef}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className="flex items-center gap-1.5 h-7 px-2.5 bg-[#F5F1E9] dark:bg-[#1E2419] hover:bg-[#E5DDCF] dark:hover:bg-[#283025] rounded-lg border border-[#D6CDBC] dark:border-[#384232] transition cursor-pointer"
                title="Click to select a week from calendar"
            >
                <Calendar size={13} className="text-[#B9955B]" />
                <span className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] uppercase tracking-wider">
                    Week
                </span>
                <span className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                    ({weekStart} to {weekEnd})
                </span>
                <ChevronDown size={12} className="text-[#777367]" />
            </button>

            {open && (
                <div className="absolute left-0 top-full mt-1.5 z-50 w-64 bg-[#FDFBF7] dark:bg-[#161C14] border border-[#D6CDBC] dark:border-[#384232] rounded-xl shadow-xl p-2.5">
                    <div className="flex items-center justify-between mb-2">
                        <button
                            type="button"
                            onClick={() => shiftMonth(-1)}
                            className="h-6 w-6 flex items-center justify-center rounded-md text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer"
                            aria-label="Previous month"
                        >
                            <ChevronLeft size={13} />
                        </button>
                        <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{monthLabel}</span>
                        <button
                            type="button"
                            onClick={() => shiftMonth(1)}
                            className="h-6 w-6 flex items-center justify-center rounded-md text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer"
                            aria-label="Next month"
                        >
                            <ChevronRight size={13} />
                        </button>
                    </div>

                    <div className="grid grid-cols-7 gap-0.5 mb-1">
                        {CAL_DAYS.map(d => (
                            <div key={d} className="text-center text-[9px] font-bold uppercase text-[#777367] dark:text-[#B8B3A7] py-0.5">{d.slice(0, 2)}</div>
                        ))}
                    </div>

                    <div className="space-y-0.5">
                        {weeks.map(w => {
                            const isSelected = w.monday === weekStart;
                            return (
                                <button
                                    key={w.monday}
                                    type="button"
                                    onClick={() => {
                                        onSelectWeek(w.monday);
                                        setOpen(false);
                                    }}
                                    className={`w-full grid grid-cols-7 gap-0.5 rounded-lg p-0.5 transition cursor-pointer ${
                                        isSelected
                                            ? 'bg-[#30382B] text-[#FDFBF7]'
                                            : 'hover:bg-[#E5DDCF] dark:hover:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9]'
                                    }`}
                                    title={`Select week ${w.monday} to ${w.days[6]}`}
                                >
                                    {w.days.map(d => {
                                        const inMonth = d.startsWith(viewMonth);
                                        const isToday = d === today;
                                        return (
                                            <span
                                                key={d}
                                                className={`h-6 flex items-center justify-center text-[10px] font-semibold rounded ${
                                                    !inMonth && !isSelected ? 'opacity-35' : ''
                                                } ${isToday && !isSelected ? 'ring-1 ring-[#B9955B] font-bold text-[#B9955B]' : ''}`}
                                            >
                                                {Number(d.slice(8))}
                                            </span>
                                        );
                                    })}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
