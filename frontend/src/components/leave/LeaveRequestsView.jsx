import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, X, Loader2, Plus, CalendarOff, Trash2, Pencil } from 'lucide-react';
import attendanceService from '../../services/attendanceService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';
import { LeaveBalancePanel } from './LeaveBalancePanel';

const UNPAID_TYPE = 'Unpaid Leave';
const LEAVE_TYPES = ['Sick Leave', 'Paid Leave', 'Casual Leave', 'Maternity Leave', 'Paternity Leave', UNPAID_TYPE, 'Other'];

const STATUS_STYLE = {
    PENDING: 'bg-[#FAF0E1] text-[#C98A3C] border-[#E8D4B8] dark:bg-[#2C2415] dark:text-[#E5B56D] dark:border-[#5C4A28]',
    APPROVED: 'bg-[#EAEFEA] text-[#5E7D64] border-[#C5D7C7] dark:bg-[#1E2B20] dark:text-[#8BB394] dark:border-[#325238]',
    REJECTED: 'bg-[#FBEDED] text-[#B04A4A] border-[#EBC9C9] dark:bg-[#2B1D1D] dark:text-[#E08A8A] dark:border-[#5A3030]'
};

const day = (d) => new Date(d).toISOString().slice(0, 10);
const dateText = (l) => (day(l.startDate) === day(l.endDate) ? day(l.startDate) : `${day(l.startDate)} to ${day(l.endDate)}`);
const calendarDays = (l) => Math.round((new Date(day(l.endDate)) - new Date(day(l.startDate))) / 86400000) + 1;
const lengthText = (l) => (l.halfDay ? `Half day (${l.halfDayPeriod === 'PM' ? 'afternoon' : 'morning'})` : `${calendarDays(l)} day${calendarDays(l) > 1 ? 's' : ''}`);
const isPaidLeave = (l) => l.isPaid !== false;

export function LeaveRequestsView() {
    const { role, user } = useAuthStore();
    const { socket } = useRealTime();
    const myId = user?.employeeId || user?.employee?.id || user?.id;

    const [leaves, setLeaves] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filter, setFilter] = useState('ALL');
    const [busyId, setBusyId] = useState(null);
    const [applyOpen, setApplyOpen] = useState(false);
    const [rejecting, setRejecting] = useState(null);
    const [editing, setEditing] = useState(null);
    // Admin and manager choose between the leave requests and the leave policy (everyone's balance); an employee sees both parts of their own
    const [view, setView] = useState('requests');

    const canApply = role === 'EMPLOYEE' || role === 'MANAGER';
    const isReviewer = role === 'ADMIN' || role === 'MANAGER';
    // Admin: every leave. Manager: only employees (their team comes from the server), never their own.
    const canReview = (l) => l.status === 'PENDING' && (
        role === 'ADMIN' || (role === 'MANAGER' && l.employeeId !== myId && l.employee?.role === 'EMPLOYEE')
    );

    // Admin: any leave, any status. Manager: only an employee's leave (the team is checked by the server), never their own.
    const canEdit = (l) => role === 'ADMIN' || (role === 'MANAGER' && l.employeeId !== myId && l.employee?.role === 'EMPLOYEE');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await attendanceService.getTimeOffs({});
            const list = Array.isArray(res?.data) ? res.data : [];
            // Pending first, then newest
            list.sort((a, b) => (a.status === 'PENDING' ? 0 : 1) - (b.status === 'PENDING' ? 0 : 1) || new Date(b.startDate) - new Date(a.startDate));
            setLeaves(list);
        } catch {
            // the api client already shows the error
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (!socket) return;
        socket.on('attendance:update', load);
        return () => socket.off('attendance:update', load);
    }, [socket, load]);

    // isPaid: the reviewer may flip paid or unpaid while approving
    const review = async (leave, decision, note, isPaid) => {
        setBusyId(leave.id);
        try {
            await attendanceService.reviewTimeOff(leave.id, { decision, note, ...(typeof isPaid === 'boolean' ? { isPaid } : {}) });
            toast.success(decision === 'APPROVED' ? 'Leave approved' : 'Leave rejected');
            setRejecting(null);
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setBusyId(null);
        }
    };

    const cancel = async (leave) => {
        setBusyId(leave.id);
        try {
            await attendanceService.cancelTimeOff(leave.id);
            toast.success('Leave request cancelled');
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setBusyId(null);
        }
    };

    const shown = useMemo(() => leaves.filter(l => filter === 'ALL' || l.status === filter), [leaves, filter]);
    const pendingCount = leaves.filter(l => l.status === 'PENDING').length;

    return (
        <div className="space-y-5">
            {isReviewer && (
                <div className="flex items-center gap-2">
                    {[['requests', 'Leave Requests'], ['policy', 'Leave Policy']].map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setView(key)}
                            className={cn(
                                'px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border transition-all cursor-pointer',
                                view === key
                                    ? 'bg-[#30382B] text-[#FDFBF7] border-[#30382B]'
                                    : 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                            )}
                        >
                            {label}{key === 'requests' && pendingCount > 0 ? ` (${pendingCount})` : ''}
                        </button>
                    ))}
                </div>
            )}

            {(!isReviewer || view === 'policy') && <LeaveBalancePanel />}

            {(!isReviewer || view === 'requests') && (<>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map(s => (
                        <button
                            key={s}
                            onClick={() => setFilter(s)}
                            className={cn(
                                'px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border transition-all cursor-pointer',
                                filter === s
                                    ? 'bg-[#30382B] text-[#FDFBF7] border-[#30382B]'
                                    : 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                            )}
                        >
                            {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
                            {s === 'PENDING' && pendingCount > 0 ? ` (${pendingCount})` : ''}
                        </button>
                    ))}
                </div>
                {canApply && (
                    <button
                        onClick={() => setApplyOpen(true)}
                        className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[11px] tracking-wider shadow-warm-xs transition-all cursor-pointer active:scale-95"
                    >
                        <Plus size={14} /> Apply Leave
                    </button>
                )}
            </div>

            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[760px]">
                    <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#E5DED2] dark:border-[#384232]">
                            {isReviewer && <th className="px-3.5 py-2.5">Employee</th>}
                            <th className="px-3.5 py-2.5">Dates</th>
                            <th className="px-3.5 py-2.5">Type</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5">Reviewed by</th>
                            <th className="px-3.5 py-2.5 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && leaves.length === 0 && (
                            <tr><td colSpan={6} className="p-8 text-center text-[#777367]"><Loader2 size={16} className="animate-spin inline mr-2" />Loading leaves...</td></tr>
                        )}
                        {!loading && shown.length === 0 && (
                            <tr>
                                <td colSpan={6} className="p-10 text-center text-[#777367] dark:text-[#B8B3A7]">
                                    <CalendarOff size={22} className="mx-auto mb-2 opacity-60" />
                                    No leave requests{filter !== 'ALL' ? ` with status ${filter.toLowerCase()}` : ''}.
                                </td>
                            </tr>
                        )}
                        {shown.map(l => (
                            <tr key={l.id} className="border-b border-[#E5DED2]/60 dark:border-[#384232]/60 last:border-0">
                                {isReviewer && (
                                    <td className="px-3.5 py-2 font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        {l.employee?.fullName || 'Unknown'}
                                        {l.employeeId === myId && <span className="ml-1.5 text-[10px] text-[#777367]">(you)</span>}
                                    </td>
                                )}
                                <td className="px-3.5 py-2">
                                    <div className="font-semibold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{dateText(l)}</div>
                                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">{lengthText(l)}</div>
                                </td>
                                <td className="px-3.5 py-2">
                                    <div className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{l.timeOffType || 'Leave'}{!isPaidLeave(l) && l.status !== 'REJECTED' && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#FDE3CF] text-[#B85C1E] text-[9px] font-bold uppercase tracking-wider">Unpaid</span>}</div>
                                    {l.note && <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] max-w-[220px] truncate" title={l.note}>{l.note}</div>}
                                </td>
                                <td className="px-3.5 py-2">
                                    <span className={cn('inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border', STATUS_STYLE[l.status] || STATUS_STYLE.PENDING)}>
                                        {l.status === 'APPROVED' ? `Approved · ${isPaidLeave(l) ? 'Paid' : 'Unpaid'}` : l.status === 'REJECTED' ? 'Rejected · Unpaid' : 'Pending'}
                                    </span>
                                </td>
                                <td className="px-3.5 py-2 text-[#777367] dark:text-[#B8B3A7]">
                                    {l.reviewedByName || '-'}
                                    {l.reviewNote && <div className="text-[10px] italic max-w-[180px] truncate" title={l.reviewNote}>"{l.reviewNote}"</div>}
                                </td>
                                <td className="px-3.5 py-2">
                                    <div className="flex items-center justify-end gap-2">
                                        {busyId === l.id && <Loader2 size={14} className="animate-spin text-[#B9955B]" />}
                                        {canReview(l) && (
                                            <>
                                                <button
                                                    disabled={busyId === l.id}
                                                    onClick={() => review(l, 'APPROVED')}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5E7D64] hover:bg-[#4E6B54] text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                                                >
                                                    <Check size={12} /> Approve
                                                </button>
                                                <button
                                                    disabled={busyId === l.id}
                                                    onClick={() => review(l, 'APPROVED', undefined, !isPaidLeave(l))}
                                                    title={isPaidLeave(l) ? 'Approve, but the days are not paid' : 'Approve, and the days are paid'}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:border-[#B9955B] disabled:opacity-50"
                                                >
                                                    {isPaidLeave(l) ? 'As unpaid' : 'As paid'}
                                                </button>
                                                <button
                                                    disabled={busyId === l.id}
                                                    onClick={() => setRejecting(l)}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EBC9C9] dark:border-[#5A3030] text-[#B04A4A] dark:text-[#E08A8A] text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:bg-[#FBEDED] dark:hover:bg-[#2B1D1D] disabled:opacity-50"
                                                >
                                                    <X size={12} /> Reject
                                                </button>
                                            </>
                                        )}
                                        {canEdit(l) && (
                                            <button
                                                disabled={busyId === l.id}
                                                onClick={() => setEditing(l)}
                                                title="Edit this leave or change its status"
                                                aria-label="Edit leave"
                                                className="h-7 w-7 rounded-lg flex items-center justify-center border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] cursor-pointer hover:border-[#B9955B] hover:text-[#29291F] dark:hover:text-[#F5F1E9] disabled:opacity-50"
                                            >
                                                <Pencil size={13} />
                                            </button>
                                        )}
                                        {l.status === 'PENDING' && l.employeeId === myId && (
                                            <button
                                                disabled={busyId === l.id}
                                                onClick={() => cancel(l)}
                                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:border-[#B9955B] disabled:opacity-50"
                                            >
                                                <Trash2 size={12} /> Cancel
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                An approved paid leave on a working day is paid as a full day (a half day leave as half). An unpaid leave is not paid. Pending, rejected or cancelled leave is not paid. Weekly offs and holidays inside a leave are not counted.
            </p>
            </>)}

            {editing && <EditLeaveModal leave={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); load(); }} />}
            {applyOpen && <ApplyLeaveModal onClose={() => setApplyOpen(false)} onDone={() => { setApplyOpen(false); load(); }} />}
            {rejecting && (
                <RejectModal
                    leave={rejecting}
                    busy={busyId === rejecting.id}
                    onClose={() => setRejecting(null)}
                    onReject={(note) => review(rejecting, 'REJECTED', note)}
                />
            )}
        </div>
    );
}

function ModalShell({ title, onClose, children }) {
    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
            <div
                className="w-full max-w-md bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-4">
                    <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                    <button onClick={onClose} className="text-[#777367] hover:text-[#29291F] cursor-pointer"><X size={18} /></button>
                </div>
                {children}
            </div>
        </div>,
        document.body
    );
}

const inputCls = 'w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const labelCls = 'text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] block mb-1.5';

// Change a leave after it was decided: dates, type, full / half day, paid or unpaid, and the status itself
function EditLeaveModal({ leave, onClose, onDone }) {
    const types = LEAVE_TYPES.includes(leave.timeOffType) || !leave.timeOffType ? LEAVE_TYPES : [leave.timeOffType, ...LEAVE_TYPES];
    const [form, setForm] = useState({
        timeOffType: leave.timeOffType || LEAVE_TYPES[0],
        startDate: day(leave.startDate),
        endDate: day(leave.endDate),
        halfDay: Boolean(leave.halfDay),
        halfDayPeriod: leave.halfDayPeriod || 'AM',
        isPaid: isPaidLeave(leave),
        status: leave.status,
        reviewNote: leave.reviewNote || '',
    });
    const [allowOver, setAllowOver] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value, ...(k === 'startDate' && f.endDate < e.target.value ? { endDate: e.target.value } : {}) }));
    const oneDay = form.startDate === form.endDate;
    const statusChanged = form.status !== leave.status;
    const overBalance = /Not enough .* balance/.test(error);

    const submit = async () => {
        if (form.endDate < form.startDate) { setError('End date cannot be before the start date'); return; }
        setError('');
        setSaving(true);
        try {
            await attendanceService.updateTimeOff(leave.id, {
                startDate: form.startDate,
                endDate: form.endDate,
                timeOffType: form.timeOffType,
                isPaid: form.isPaid,
                halfDay: oneDay && form.halfDay,
                ...(oneDay && form.halfDay ? { halfDayPeriod: form.halfDayPeriod } : {}),
                ...(statusChanged ? { status: form.status, reviewNote: form.reviewNote.trim() || null } : {}),
                ...(allowOver ? { allowOverBalance: true } : {}),
            });
            toast.success('Leave updated');
            onDone();
        } catch (err) {
            setError(err?.response?.data?.message || err.message || 'Could not update the leave');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalShell title={`Edit leave · ${leave.employee?.fullName || 'Employee'}`} onClose={onClose}>
            <div className="space-y-4">
                <div>
                    <label className={labelCls}>Status</label>
                    <div className="flex items-center gap-2">
                        {['PENDING', 'APPROVED', 'REJECTED'].map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => setForm(f => ({ ...f, status: s }))}
                                className={cn(
                                    'px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border cursor-pointer',
                                    form.status === s ? 'bg-[#30382B] text-[#FDFBF7] border-[#30382B]' : 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                                )}
                            >
                                {s.charAt(0) + s.slice(1).toLowerCase()}
                            </button>
                        ))}
                    </div>
                </div>
                {statusChanged && form.status !== 'PENDING' && (
                    <div>
                        <label className={labelCls}>Note (optional)</label>
                        <input value={form.reviewNote} onChange={set('reviewNote')} maxLength={500} placeholder="Reason for the change" className={inputCls} />
                    </div>
                )}
                <div>
                    <label className={labelCls}>Leave type</label>
                    <select value={form.timeOffType} onChange={(e) => setForm(f => ({ ...f, timeOffType: e.target.value, isPaid: e.target.value !== UNPAID_TYPE }))} className={inputCls}>
                        {types.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>From</label>
                        <input type="date" value={form.startDate} onChange={set('startDate')} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>To</label>
                        <input type="date" min={form.startDate} value={form.endDate} onChange={set('endDate')} className={inputCls} />
                    </div>
                </div>
                {oneDay && (
                    <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                            <input type="checkbox" checked={form.halfDay} onChange={(e) => setForm(f => ({ ...f, halfDay: e.target.checked }))} className="accent-[#B9955B]" />
                            Half day only
                        </label>
                        {form.halfDay && (
                            <select value={form.halfDayPeriod} onChange={set('halfDayPeriod')} className={inputCls + ' !w-auto'}>
                                <option value="AM">Morning</option>
                                <option value="PM">Afternoon</option>
                            </select>
                        )}
                    </div>
                )}
                <label className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                    <input type="checkbox" checked={form.isPaid} onChange={(e) => setForm(f => ({ ...f, isPaid: e.target.checked }))} className="accent-[#B9955B]" />
                    Paid leave
                </label>
                {overBalance && (
                    <label className="flex items-center gap-2 text-xs font-bold text-[#B04A4A] dark:text-[#E08A8A] cursor-pointer">
                        <input type="checkbox" checked={allowOver} onChange={(e) => setAllowOver(e.target.checked)} className="accent-[#B9955B]" />
                        Save anyway (go over the balance)
                    </label>
                )}
                {error && <p className="text-[11px] font-semibold text-[#B04A4A] dark:text-[#E08A8A]">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                    <button onClick={onClose} className="h-9 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-bold text-[#777367] cursor-pointer">Cancel</button>
                    <button
                        onClick={submit}
                        disabled={saving}
                        className="h-9 px-4 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                        {saving && <Loader2 size={13} className="animate-spin" />} Save changes
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}

function ApplyLeaveModal({ onClose, onDone }) {
    const today = new Date().toISOString().slice(0, 10);
    const [form, setForm] = useState({ timeOffType: LEAVE_TYPES[0], startDate: today, endDate: today, note: '', halfDay: false, halfDayPeriod: 'AM' });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value, ...(k === 'startDate' && f.endDate < e.target.value ? { endDate: e.target.value } : {}) }));
    // A half day is only for a single date
    const oneDay = form.startDate === form.endDate;

    const submit = async () => {
        if (form.endDate < form.startDate) { setError('End date cannot be before the start date'); return; }
        setError('');
        setSaving(true);
        try {
            await attendanceService.createTimeOff({
                startDate: form.startDate,
                endDate: form.endDate,
                timeOffType: form.timeOffType,
                note: form.note || null,
                singleDay: form.startDate === form.endDate,
                isPaid: form.timeOffType !== UNPAID_TYPE,
                ...(oneDay && form.halfDay ? { halfDay: true, halfDayPeriod: form.halfDayPeriod } : {})
            });
            toast.success('Leave request sent for approval');
            onDone();
        } catch (err) {
            setError(err?.response?.data?.message || err.message || 'Could not send the request');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalShell title="Apply for leave" onClose={onClose}>
            <div className="space-y-4">
                <div>
                    <label className={labelCls}>Leave type</label>
                    <select value={form.timeOffType} onChange={set('timeOffType')} className={inputCls}>
                        {LEAVE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>From</label>
                        <input type="date" value={form.startDate} onChange={set('startDate')} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>To</label>
                        <input type="date" min={form.startDate} value={form.endDate} onChange={set('endDate')} className={inputCls} />
                    </div>
                </div>
                {oneDay && (
                    <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                            <input type="checkbox" checked={form.halfDay} onChange={(e) => setForm(f => ({ ...f, halfDay: e.target.checked }))} className="accent-[#B9955B]" />
                            Half day only
                        </label>
                        {form.halfDay && (
                            <select value={form.halfDayPeriod} onChange={set('halfDayPeriod')} className={inputCls + ' !w-auto'}>
                                <option value="AM">Morning</option>
                                <option value="PM">Afternoon</option>
                            </select>
                        )}
                    </div>
                )}
                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                    {form.timeOffType === UNPAID_TYPE ? 'Unpaid leave: these days will not be paid.' : 'If approved, these days are paid. The approver can change it to unpaid.'}
                </p>
                <div>
                    <label className={labelCls}>Reason (optional)</label>
                    <textarea rows={3} value={form.note} onChange={set('note')} className={inputCls} />
                </div>
                {error && <p className="text-xs font-semibold text-[#B04A4A]">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                    <button onClick={onClose} className="px-4 h-9 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#777367] cursor-pointer">Close</button>
                    <button
                        onClick={submit}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                        {saving && <Loader2 size={13} className="animate-spin" />} Send request
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}

function RejectModal({ leave, busy, onClose, onReject }) {
    const [note, setNote] = useState('');
    return (
        <ModalShell title={`Reject ${leave.employee?.fullName || 'leave'}`} onClose={onClose}>
            <div className="space-y-4">
                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">{dateText(leave)} · {leave.timeOffType || 'Leave'}. A rejected leave is unpaid.</p>
                <div>
                    <label className={labelCls}>Reason (optional)</label>
                    <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
                </div>
                <div className="flex justify-end gap-2">
                    <button onClick={onClose} className="px-4 h-9 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#777367] cursor-pointer">Close</button>
                    <button
                        onClick={() => onReject(note.trim() || undefined)}
                        disabled={busy}
                        className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#B04A4A] hover:bg-[#963E3E] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                        {busy && <Loader2 size={13} className="animate-spin" />} Reject leave
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}
