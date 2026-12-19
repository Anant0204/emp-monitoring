import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Calendar, CheckCircle2, XCircle, Sun, Umbrella, CalendarDays, Download, Loader2, X, Lock, Unlock } from 'lucide-react';
import attendanceService from '../../services/attendanceService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { exportMonthlyAttendance } from '../../utils/attendanceExport';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';
import { STATUS, LEGEND, statusOf } from './attendanceStatus';
import { PageBar, PAGE_SIZE } from './PageBar';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const currentMonth = () => new Date().toISOString().slice(0, 7);
const shiftMonth = (month, by) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthTitle = (month) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '-');
const hoursText = (minutes) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;

const selectCls = 'h-8 px-2.5 rounded-lg border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#161C14] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] cursor-pointer';

function StatCard({ icon: Icon, label, value, tone, accent }) {
    return (
        <div className={cn('flex items-center gap-3 bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] border-l-[3px] rounded-xl px-4 py-3 shadow-warm-xs hover:border-[#B9955B]/60 hover:shadow-warm-sm transition-all', accent)}>
            <div className={cn('h-9 w-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs', tone)}>
                <Icon size={17} />
            </div>
            <div className="leading-tight">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">{label}</p>
                <p className="text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums mt-0.5">{value} <span className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">{value === 1 ? 'Day' : 'Days'}</span></p>
            </div>
        </div>
    );
}

export function MonthlyAttendanceView({ onMarkCell, refreshKey = 0, onGoLeave }) {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const { socket } = useRealTime();
    const [month, setMonth] = useState(currentMonth());
    const [group, setGroup] = useState('EMPLOYEE'); // EMPLOYEE or MANAGER list
    const [teamId, setTeamId] = useState('');
    const [employeeId, setEmployeeId] = useState('');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [picked, setPicked] = useState(null); // { person, day }
    const [page, setPage] = useState(1);

    const canPickGroup = role !== 'EMPLOYEE';

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await attendanceService.getMonthlyAttendance({ month });
            setData(res?.data || null);
        } catch {
            // the api client already shows the error
        } finally {
            setLoading(false);
        }
    }, [month]);

    useEffect(() => { load(); }, [load, refreshKey]);

    // Attendance, leave or holiday changed somewhere
    useEffect(() => {
        if (!socket) return;
        socket.on('attendance:update', load);
        return () => socket.off('attendance:update', load);
    }, [socket, load]);

    const people = useMemo(() => (data?.employees || []), [data]);

    // Teams that appear in the data, for the team filter
    const teams = useMemo(() => {
        const map = new Map();
        people.forEach(p => { if (p.teamId) map.set(p.teamId, p.teamName || 'Team'); });
        return Array.from(map, ([id, name]) => ({ id, name }));
    }, [people]);

    const inTeam = (p) => !teamId || p.teamId === teamId;
    // The list on screen: one group (employees or managers), team and person filters
    const shown = useMemo(() => people.filter(p =>
        (!canPickGroup || (group === 'MANAGER') === (p.role === 'MANAGER')) && inTeam(p) && (!employeeId || p.id === employeeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    ), [people, group, teamId, employeeId, canPickGroup]);

    const personOptions = useMemo(() => people.filter(p => (!canPickGroup || (group === 'MANAGER') === (p.role === 'MANAGER')) && inTeam(p)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, group, teamId, canPickGroup]);

    // 25 people per page; back to page 1 when the month or a filter changes
    useEffect(() => { setPage(1); }, [month, group, teamId, employeeId]);
    const pageRows = useMemo(() => shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [shown, page]);

    const totals = useMemo(() => shown.reduce((t, p) => ({
        present: t.present + p.summary.present,
        absent: t.absent + p.summary.absent,
        half: t.half + p.summary.half,
        leave: t.leave + p.summary.paidLeave + p.summary.unpaidLeave
    }), { present: 0, absent: 0, half: 0, leave: 0 }), [shown]);

    const dayKeys = useMemo(() => data
        ? Array.from({ length: data.daysInMonth }, (_, i) => `${data.month}-${String(i + 1).padStart(2, '0')}`)
        : [], [data]);
    const holidayByDate = useMemo(() => new Map((data?.holidays || []).map(h => [h.date, h])), [data]);
    const workSet = useMemo(() => new Set(data?.workDays || []), [data]);

    const handleExport = () => {
        if (!data) return;
        try {
            // Both lists go into the workbook, narrowed by the team filter only
            exportMonthlyAttendance({ ...data, employees: data.employees.filter(inTeam) });
            toast.success('Attendance workbook downloaded');
        } catch (err) {
            toast.error(err.message || 'Could not create the workbook');
        }
    };

    const groupLabel = group === 'MANAGER' ? 'Managers' : 'Employees';

    // Month lock (admin): freeze a finished month, or open it again with a reason
    const [lockBusy, setLockBusy] = useState(false);
    const showAction = role === 'ADMIN';
    const monthOver = month < currentMonth();
    const lockError = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';
    const [closing, setClosing] = useState(null);
    const loadClosing = useCallback(async () => {
        if (role !== 'ADMIN') return;
        try { setClosing((await attendanceService.getLockStatus(month))?.data || null); } catch { setClosing(null); }
    }, [role, month]);
    useEffect(() => { loadClosing(); }, [loadClosing, refreshKey, data?.locked]);
    const handleLock = async () => {
        setLockBusy(true);
        try {
            const st = (await attendanceService.getLockStatus(month))?.data;
            const open = [];
            if (st?.pending?.leaveRequests) open.push(`${st.pending.leaveRequests} leave request(s) still pending`);
            if (st?.pending?.openTimesheets) open.push(`${st.pending.openTimesheets} timesheet(s) not approved yet`);
            const warning = open.length ? `\n\nStill open: ${open.join(', ')}.\nAfter the lock, new or approved leave in this month is not possible.` : '';
            if (!window.confirm(`Lock ${monthTitle(month)}?\nThe attendance of every person is frozen and used for payslips.${warning}`)) return;
            await attendanceService.lockMonth(month);
            toast.success(`${monthTitle(month)} is locked`);
            await load();
        } catch (err) {
            toast.error(lockError(err));
        } finally {
            setLockBusy(false);
        }
    };
    // One person of a locked month: open for a correction, then lock again
    const handleReopenPerson = async (p) => {
        const reason = window.prompt(`Open ${p.fullName}'s attendance for ${monthTitle(month)} for a correction? The others stay locked. Enter the reason:`, '');
        if (reason === null) return;
        if (reason.trim().length < 3) { toast.error('A reason is required'); return; }
        setLockBusy(true);
        try {
            await attendanceService.reopenPerson(month, p.id, reason.trim());
            toast.success(`${p.fullName} is open for correction`);
            await load();
        } catch (err) {
            toast.error(lockError(err));
        } finally {
            setLockBusy(false);
        }
    };
    const handleRelockPerson = async (p) => {
        if (!window.confirm(`Lock ${p.fullName}'s attendance for ${monthTitle(month)} again with the corrected numbers?`)) return;
        setLockBusy(true);
        try {
            await attendanceService.relockPerson(month, p.id);
            toast.success(`${p.fullName} is locked again`);
            await load();
        } catch (err) {
            toast.error(lockError(err));
        } finally {
            setLockBusy(false);
        }
    };
    const handleUnlock = async () => {
        const reason = window.prompt(`Unlock ${monthTitle(month)}? Changes become possible again. Enter the reason:`, '');
        if (reason === null) return;
        if (reason.trim().length < 3) { toast.error('A reason is required to unlock'); return; }
        setLockBusy(true);
        try {
            await attendanceService.unlockMonth(month, reason.trim());
            toast.success(`${monthTitle(month)} is unlocked`);
            await load();
        } catch (err) {
            toast.error(lockError(err));
        } finally {
            setLockBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-lg p-0.5">
                    <button onClick={() => setMonth(m => shiftMonth(m, -1))} className="h-7 w-7 flex items-center justify-center rounded-md text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer" aria-label="Previous month"><ChevronLeft size={14} /></button>
                    <label className="flex items-center gap-1.5 px-2 text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] min-w-[125px] justify-center relative cursor-pointer">
                        <Calendar size={13} className="text-[#B9955B]" />
                        {monthTitle(month)}
                        <input
                            type="month"
                            value={month}
                            onChange={(e) => e.target.value && setMonth(e.target.value)}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            aria-label="Choose month"
                        />
                    </label>
                    <button onClick={() => setMonth(m => shiftMonth(m, 1))} className="h-7 w-7 flex items-center justify-center rounded-md text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer" aria-label="Next month"><ChevronRight size={14} /></button>
                </div>

                {canPickGroup && (
                    <div className="flex items-center gap-0.5 bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-lg p-0.5">
                        {[['EMPLOYEE', 'Employees'], ['MANAGER', 'Managers']].map(([key, label]) => (
                            <button
                                key={key}
                                onClick={() => { setGroup(key); setEmployeeId(''); }}
                                className={cn(
                                    'h-7 px-2.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer',
                                    group === key ? 'bg-[#30382B] text-[#FDFBF7]' : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                )}

                {canPickGroup && teams.length > 0 && role === 'ADMIN' && (
                    <select value={teamId} onChange={(e) => { setTeamId(e.target.value); setEmployeeId(''); }} className={selectCls}>
                        <option value="">All Teams</option>
                        {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                )}
                {canPickGroup && (
                    <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={selectCls}>
                        <option value="">All {groupLabel}</option>
                        {personOptions.map(p => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                    </select>
                )}

                <button
                    onClick={handleExport}
                    disabled={!data || loading}
                    title="Download the whole month as an Excel workbook (Employee Attendance and Manager Attendance sheets)"
                    className="ml-auto flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#161C14] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-colors cursor-pointer disabled:opacity-50"
                >
                    <Download size={13} className="text-[#B9955B]" /> Export Excel
                </button>
                {role === 'ADMIN' && data && (data.locked ? (
                    <button onClick={handleUnlock} disabled={lockBusy} title="Open this month again (admin, reason needed)"
                        className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-400 text-[11px] font-bold hover:bg-amber-50 dark:hover:bg-amber-900/20 cursor-pointer disabled:opacity-50">
                        <Unlock size={13} /> Unlock
                    </button>
                ) : (
                    <button onClick={handleLock} disabled={lockBusy || !monthOver} title={monthOver ? 'Freeze this month. Payslips use the frozen attendance.' : 'You can lock a month after its last day'}
                        className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#30382B] text-[#FDFBF7] text-[11px] font-bold hover:bg-[#3C4536] cursor-pointer disabled:opacity-50">
                        <Lock size={13} className="text-[#C9A96E]" /> Lock month
                    </button>
                ))}
            </div>

            {data?.locked && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-300/70 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-900/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    <Lock size={12} />
                    {monthTitle(month)} is locked{data.lock?.lockedByName ? ` by ${data.lock.lockedByName}` : ''}{data.lock?.lockedAt ? ` on ${new Date(data.lock.lockedAt).toLocaleDateString()}` : ''}. These numbers are frozen and are used for payslips.{(data.reopenedIds || []).length > 0 ? ` ${data.reopenedIds.length} person(s) are open for a correction.` : ''}
                </div>
            )}

            {/* Totals for the list on screen */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
                <StatCard icon={CheckCircle2} label="Present" value={totals.present} tone="bg-[#DDF1E1] text-[#2E7D45] dark:bg-[#1E3A26] dark:text-[#8BD3A0]" accent="border-l-[#2E7D45]" />
                <StatCard icon={XCircle} label="Absent" value={totals.absent} tone="bg-[#FADADA] text-[#C0392B] dark:bg-[#3C1F1F] dark:text-[#F28B82]" accent="border-l-[#C0392B]" />
                <StatCard icon={Sun} label="Half Day" value={totals.half} tone="bg-[#FFF1CC] text-[#A87400] dark:bg-[#3A3014] dark:text-[#F0C560]" accent="border-l-[#A87400]" />
                <StatCard icon={Umbrella} label="Leave" value={totals.leave} tone="bg-[#E8DDF8] text-[#6B3FA0] dark:bg-[#2B2140] dark:text-[#C3A6F0]" accent="border-l-[#6B3FA0]" />
                <StatCard icon={CalendarDays} label="Holiday" value={(data?.holidays || []).length} tone="bg-[#DCEBFA] text-[#2B6CB0] dark:bg-[#1B2C40] dark:text-[#8FBCEB]" accent="border-l-[#2B6CB0]" />
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5">
                {LEGEND.map(key => (
                    <span key={key} className="flex items-center gap-1.5 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] whitespace-nowrap">
                        <span className={cn('h-5 min-w-[22px] px-1 rounded-md text-[10px] font-bold flex items-center justify-center', STATUS[key].cls)}>{STATUS[key].code}</span>
                        {STATUS[key].label}
                    </span>
                ))}
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] whitespace-nowrap">
                    <span className="h-5 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7]">&#189;L / &#189;U</span>
                    Half day leave (paid / unpaid)
                </span>
            </div>

            {/* The month table */}
            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#323B2D] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-0">
                    <thead>
                        <tr className="bg-[#EDE6D8] dark:bg-[#22291E]">
                            <th className="sticky left-0 z-10 bg-[#EDE6D8] dark:bg-[#22291E] border-b border-r border-[#E5DED2] dark:border-[#323B2D] px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] min-w-[190px]">{group === 'MANAGER' && canPickGroup ? 'Manager' : 'Employee'}</th>
                            {dayKeys.map(key => {
                                const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
                                const off = !workSet.has(FULL_WEEKDAY[dow]);
                                const holiday = holidayByDate.get(key);
                                const isToday = key === data?.today;
                                return (
                                    <th
                                        key={key}
                                        title={holiday ? `${holiday.name}${holiday.isPaid ? '' : ' (unpaid)'}` : undefined}
                                        className={cn(
                                            'px-0.5 py-2 text-center min-w-[30px] border-b border-r border-[#E5DED2] dark:border-[#323B2D]',
                                            off && 'bg-[#E2DACB] dark:bg-[#1B2117]',
                                            holiday && 'bg-[#D7E6F7] dark:bg-[#1E3148]',
                                            isToday && 'border-b-2 border-b-[#B9955B]'
                                        )}
                                    >
                                        <div className="text-[11px] font-bold text-[#1F1F17] dark:text-[#F5F1E9]">{key.slice(8)}</div>
                                        <div className="text-[9px] font-semibold text-[#4A473E] dark:text-[#C8C3B7]">{WEEKDAY[dow]}</div>
                                    </th>
                                );
                            })}
                            <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-r border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap">Present</th>
                            <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-r border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap">Leave</th>
                            <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-r border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap">Absent</th>
                            <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-r border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap">Hours</th>
                            <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap" title="(present + half days x 0.5 + paid leave) / working days so far. Holidays and weekly offs are not counted.">Att %</th>
                            {showAction && <th className="px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] border-b border-l border-[#E5DED2] dark:border-[#323B2D] text-center whitespace-nowrap" title="Admin: lock / unlock one person's attendance of a locked month">Lock</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {loading && !data && (
                            <tr><td colSpan={dayKeys.length + 6 || 12} className="p-10 text-center text-[#777367]"><Loader2 size={16} className="animate-spin inline mr-2" />Loading attendance...</td></tr>
                        )}
                        {data && shown.length === 0 && (
                            <tr><td colSpan={dayKeys.length + 6 + (showAction ? 1 : 0)} className="p-10 text-center text-xs text-[#777367] dark:text-[#B8B3A7]">No {groupLabel.toLowerCase()} to show.</td></tr>
                        )}
                        {pageRows.map((p, idx) => {
                            const isLast = idx === pageRows.length - 1;
                            const rowBorder = isLast ? '' : 'border-b border-[#E5DED2]/70 dark:border-[#323B2D]/70';
                            return (
                            <tr key={p.id}>
                                <td className={cn('sticky left-0 z-10 bg-[#FDFBF7] dark:bg-[#161C14] px-4 py-1.5 border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>
                                    <div className="flex items-center gap-2.5">
                                        <div className="h-7 w-7 rounded-lg flex items-center justify-center text-[10px] font-bold border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#252B20] text-[#30382B] dark:text-[#F5F1E9] shrink-0">
                                            {(p.fullName || '?').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                        </div>
                                        <div className="leading-tight min-w-0">
                                            <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{p.fullName}</p>
                                            <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">{p.speciality || p.teamName || p.role}</p>
                                        </div>
                                    </div>
                                </td>
                                {p.days.map(day => {
                                    const st = statusOf(day.status);
                                    const canMark = !!onMarkCell && (role === 'ADMIN' || role === 'MANAGER');
                                    return (
                                        <td
                                            key={day.date}
                                            onClick={canMark ? () => onMarkCell(p, day) : undefined}
                                            title={canMark ? `Mark attendance for ${p.fullName} on ${day.date}` : undefined}
                                            className={cn(
                                                'px-0.5 py-1.5 text-center border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70',
                                                canMark && 'cursor-pointer hover:bg-[#EEE8DD]/70 dark:hover:bg-[#252B20]/70 transition-colors',
                                                rowBorder
                                            )}
                                        >
                                            {st.code ? (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (canMark) onMarkCell(p, day);
                                                        else setPicked({ person: p, day });
                                                    }}
                                                    title={`${p.fullName} - ${day.date}: ${st.label}${day.minutes ? ` (${hoursText(day.minutes)})` : ''}${canMark ? ' (Click to mark attendance)' : ''}`}
                                                    className={cn('h-6 min-w-[24px] px-0.5 text-[11px] font-extrabold cursor-pointer hover:opacity-75 transition', st.cls)}
                                                >
                                                    {st.code}
                                                </button>
                                            ) : null}
                                        </td>
                                    );
                                })}
                                <td className={cn('px-3 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>{p.summary.present}{p.summary.half ? <span className="text-[10px] text-[#A87400]"> +{p.summary.half}&#189;</span> : null}</td>
                                <td className={cn('px-3 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>{p.summary.paidLeave + p.summary.unpaidLeave}</td>
                                <td className={cn('px-3 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>{p.summary.absent}</td>
                                <td className={cn('px-3 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums border-r border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>{p.summary.totalHours}</td>
                                <td className={cn('px-3 text-center text-xs font-extrabold text-[#D97706] dark:text-[#FBBF24] bg-[#FEF3C7]/60 dark:bg-[#3A3014]/50 tabular-nums', rowBorder)}>{p.summary.attendancePct == null ? '-' : `${p.summary.attendancePct}%`}</td>
                                {showAction && (
                                    <td className={cn('px-2 text-center whitespace-nowrap border-l border-[#E5DED2]/70 dark:border-[#323B2D]/70', rowBorder)}>
                                        {!data?.locked ? (
                                            <button disabled title="This month is open. Lock the whole month first (after the month ends), then you can unlock one person." className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#A39E90] opacity-60 cursor-not-allowed"><Unlock size={14} /></button>
                                        ) : !p.inLock ? (
                                            <span title="This person was not part of the month lock (joined later), so there is nothing to unlock" className="text-[#A39E90]">-</span>
                                        ) : p.reopened ? (
                                            <button onClick={() => handleRelockPerson(p)} disabled={lockBusy} title="Open for correction. Click to lock this person again" className="h-7 w-7 inline-flex items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200 cursor-pointer disabled:opacity-50"><Unlock size={14} /></button>
                                        ) : (
                                            <button onClick={() => handleReopenPerson(p)} disabled={lockBusy} title="Locked. Click to unlock this person for correction" className="h-7 w-7 inline-flex items-center justify-center rounded-lg bg-[#B9955B]/15 text-[#8A6A33] dark:text-[#D3B98D] hover:bg-[#B9955B]/30 cursor-pointer disabled:opacity-50"><Lock size={14} /></button>
                                        )}
                                    </td>
                                )}
                            </tr>
                            );
                        })}
                    </tbody>
                </table>
                <PageBar page={page} total={shown.length} onPage={setPage} noun={groupLabel.toLowerCase()} />
            </div>

            {/* Month closing (admin): review what is open, lock the attendance, then go to payroll */}
            {role === 'ADMIN' && data && (
                <div className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="font-serif text-sm font-semibold text-[#29291F] dark:text-[#F5F1E9] border-l-2 border-[#B9955B] pl-2.5">
                            Close {monthTitle(month)}: approvals, lock and payroll
                        </h3>
                        <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border', data.locked ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/25 dark:text-emerald-400 dark:border-emerald-800/40' : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/25 dark:text-amber-400 dark:border-amber-800/40')}>
                            {data.locked ? 'Locked' : 'Open'}
                        </span>
                    </div>

                    {(() => {
                        const lastDay = data.endKey;
                        const step = (n, done, title, hint, action) => (
                            <div className="flex items-center gap-3 rounded-lg border border-[#D6CDBC]/70 dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] px-3 py-2">
                                <span className={cn('h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0', done ? 'bg-emerald-600 text-white' : 'bg-[#EEE8DD] dark:bg-[#252B20] text-[#777367]')}>{done ? '\u2713' : n}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</p>
                                    <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">{hint}</p>
                                </div>
                                {action}
                            </div>
                        );
                        const btn = 'shrink-0 h-8 px-3 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
                        const leaves = closing?.pending?.leaveRequests ?? 0;
                        const sheets = closing?.pending?.openTimesheets ?? 0;
                        return (
                            <div className="space-y-2">
                                {step(1, monthOver, 'The month is over', monthOver ? `${monthTitle(month)} has ended.` : `Available after ${lastDay}. A running month can not be locked.`, null)}
                                {step(2, leaves === 0, 'Leave requests approved', leaves === 0 ? 'No pending leave request in this month.' : `${leaves} leave request(s) are still pending. Approve or reject them first.`,
                                    <button onClick={() => onGoLeave && onGoLeave()} className={`${btn} bg-[#FDFBF7] dark:bg-[#161C14] border border-[#B9955B] text-[#8A6A33] dark:text-[#D3B98D] hover:bg-[#F5F1E9]`}>Review leave requests</button>)}
                                {step(3, sheets === 0, 'Timesheets approved', sheets === 0 ? 'No open timesheet in this month.' : `${sheets} weekly timesheet(s) are not approved yet.`,
                                    <button onClick={() => navigate(`/${role.toLowerCase()}/payroll?tab=timesheets&month=${month}`)} className={`${btn} bg-[#FDFBF7] dark:bg-[#161C14] border border-[#B9955B] text-[#8A6A33] dark:text-[#D3B98D] hover:bg-[#F5F1E9]`}>Review timesheets</button>)}
                                {step(4, !!data.locked, 'Lock the attendance', data.locked ? `Locked${data.lock?.lockedByName ? ` by ${data.lock.lockedByName}` : ''}. The numbers are frozen.${(data.reopenedIds || []).length ? ` ${data.reopenedIds.length} person(s) are open for a correction: lock them again.` : ''}` : 'Freezes every person\'s attendance for this month. Payslips use it.',
                                    data.locked
                                        ? <button onClick={handleUnlock} disabled={lockBusy} className={`${btn} border border-amber-300 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20`}>Unlock</button>
                                        : <button onClick={handleLock} disabled={lockBusy || !monthOver} className={`${btn} bg-[#30382B] text-[#FDFBF7] hover:bg-[#3C4536]`}>Lock {monthTitle(month)}</button>)}
                                {step(5, (closing?.finalizedPayslips ?? 0) > 0, 'Finalize payslips in Payroll', data.locked ? 'Open Payroll for this month and finalize each payslip.' : 'Lock the attendance first.',
                                    <button onClick={() => navigate(`/${role.toLowerCase()}/payroll?tab=payslips&month=${month}`)} disabled={!data.locked} className={`${btn} bg-[#30382B] text-[#FDFBF7] hover:bg-[#3C4536]`}>Go to Payroll</button>)}
                            </div>
                        );
                    })()}
                </div>
            )}

            {picked && <DayDetail person={picked.person} day={picked.day} holiday={holidayByDate.get(picked.day.date)} onClose={() => setPicked(null)} />}
        </div>
    );
}

function DayDetail({ person, day, holiday, onClose }) {
    const st = statusOf(day.status);
    const dow = FULL_WEEKDAY[new Date(`${day.date}T00:00:00Z`).getUTCDay()];
    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
            <div className="w-full max-w-sm bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-start justify-between mb-4">
                    <div>
                        <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">{person.fullName}</h3>
                        <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">{dow}, {day.date}</p>
                    </div>
                    <button onClick={onClose} className="text-[#777367] hover:text-[#29291F] cursor-pointer"><X size={18} /></button>
                </div>
                <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#777367]">Status</span>
                        <span className={cn('px-2.5 py-1 rounded-lg font-bold', st.cls)}>{st.code} {st.label}</span>
                    </div>
                    {holiday && <div className="flex items-center justify-between"><span className="font-semibold text-[#777367]">Holiday</span><span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{holiday.name}</span></div>}
                    <div className="flex items-center justify-between"><span className="font-semibold text-[#777367]">Worked (after breaks)</span><span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">{hoursText(day.minutes)}</span></div>
                    <div className="flex items-center justify-between"><span className="font-semibold text-[#777367]">First clock in</span><span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{time(day.firstIn)}</span></div>
                    <div className="flex items-center justify-between"><span className="font-semibold text-[#777367]">Last clock out</span><span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{day.firstIn && !day.lastOut ? 'Still clocked in' : time(day.lastOut)}</span></div>
                    <div className="flex items-center justify-between"><span className="font-semibold text-[#777367]">Counts as</span><span className="font-bold text-[#B9955B]">{day.value} day{day.value === 1 ? '' : 's'} of pay</span></div>
                </div>
            </div>
        </div>,
        document.body
    );
}
