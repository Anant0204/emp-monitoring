import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Check, X, Loader2, Plus, FileClock, Trash2, Pencil } from 'lucide-react';
import attendanceCorrectionService from '../../services/attendanceCorrectionService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

export const STATUS_STYLE = {
    PENDING: 'bg-[#FAF0E1] text-[#C98A3C] border-[#E8D4B8] dark:bg-[#2C2415] dark:text-[#E5B56D] dark:border-[#5C4A28]',
    APPROVED: 'bg-[#EAEFEA] text-[#5E7D64] border-[#C5D7C7] dark:bg-[#1E2B20] dark:text-[#8BB394] dark:border-[#325238]',
    REJECTED: 'bg-[#FBEDED] text-[#B04A4A] border-[#EBC9C9] dark:bg-[#2B1D1D] dark:text-[#E08A8A] dark:border-[#5A3030]',
};
export const DAY_STATUS = { FULL: 'Present', HALF: 'Half day', ABSENT: 'Absent' };

const inputCls = 'w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const labelCls = 'text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] block mb-1.5';

// The time(s) the day had before the change, e.g. "09:40 - 14:30"
export const beforeText = (c) => {
    const rows = (c.before || []).filter((r) => r.clockInText);
    if (!rows.length) return 'No attendance';
    return rows.map((r) => `${r.clockInText} - ${r.clockOutText || 'open'}`).join(', ');
};

const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

export function AttendanceCorrectionsView({ employees = [] }) {
    const { role, user } = useAuthStore();
    const { socket } = useRealTime();
    const myId = user?.employeeId || user?.employee?.id || user?.id;
    const isAdmin = role === 'ADMIN';
    const isReviewer = role === 'ADMIN' || role === 'MANAGER';

    const [list, setList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filter, setFilter] = useState('ALL');
    const [busyId, setBusyId] = useState(null);
    const [form, setForm] = useState(null); // { admin: boolean, initial?: {...} }
    const [rejecting, setRejecting] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await attendanceCorrectionService.list({});
            setList(Array.isArray(res?.data) ? res.data : []);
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

    const canReview = (c) => c.status === 'PENDING' && (
        isAdmin || (role === 'MANAGER' && c.employeeId !== myId && c.employee?.role === 'EMPLOYEE')
    );

    const review = async (c, decision, note) => {
        setBusyId(c.id);
        try {
            await attendanceCorrectionService.review(c.id, { decision, ...(note ? { note } : {}) });
            toast.success(decision === 'APPROVED' ? 'Correction approved. Attendance updated.' : 'Correction rejected');
            setRejecting(null);
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setBusyId(null);
        }
    };

    const cancel = async (c) => {
        setBusyId(c.id);
        try {
            await attendanceCorrectionService.cancel(c.id);
            toast.success('Request cancelled');
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setBusyId(null);
        }
    };

    const shown = useMemo(() => list.filter((c) => filter === 'ALL' || c.status === filter), [list, filter]);
    const pendingCount = list.filter((c) => c.status === 'PENDING').length;
    const cols = isReviewer ? 8 : 7;

    return (
        <div className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((s) => (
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
                    {loading && <Loader2 size={14} className="animate-spin text-[#B9955B]" />}
                </div>
                <div className="flex items-center gap-2">
                    {isAdmin ? (
                        <button
                            onClick={() => setForm({ admin: true })}
                            className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] font-semibold text-[11px] tracking-wider cursor-pointer active:scale-95"
                        >
                            <Pencil size={13} /> Edit attendance
                        </button>
                    ) : (
                        <button
                            onClick={() => setForm({ admin: false })}
                            className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[11px] tracking-wider shadow-warm-xs cursor-pointer active:scale-95"
                        >
                            <Plus size={14} /> Request correction
                        </button>
                    )}
                </div>
            </div>

            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[900px]">
                    <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#E5DED2] dark:border-[#384232]">
                            {isReviewer && <th className="px-3.5 py-2.5">Employee</th>}
                            <th className="px-3.5 py-2.5">Date</th>
                            <th className="px-3.5 py-2.5">Time (before &rarr; after)</th>
                            <th className="px-3.5 py-2.5">Day status</th>
                            <th className="px-3.5 py-2.5">Reason</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5">Reviewed by</th>
                            <th className="px-3.5 py-2.5 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && list.length === 0 && (
                            <tr><td colSpan={cols} className="p-8 text-center text-[#777367]"><Loader2 size={16} className="animate-spin inline mr-2" />Loading corrections...</td></tr>
                        )}
                        {!loading && shown.length === 0 && (
                            <tr>
                                <td colSpan={cols} className="p-10 text-center text-[#777367] dark:text-[#B8B3A7]">
                                    <FileClock size={22} className="mx-auto mb-2 opacity-60" />
                                    No corrections{filter !== 'ALL' ? ` with status ${filter.toLowerCase()}` : ''}.
                                </td>
                            </tr>
                        )}
                        {shown.map((c) => (
                            <tr key={c.id} className="border-b border-[#E5DED2]/60 dark:border-[#384232]/60 last:border-0 align-top">
                                {isReviewer && (
                                    <td className="px-3.5 py-2 font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        {c.employee?.fullName || 'Unknown'}
                                        {c.employeeId === myId && <span className="ml-1.5 text-[10px] text-[#777367]">(you)</span>}
                                    </td>
                                )}
                                <td className="px-3.5 py-2 font-semibold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{c.dateKey}</td>
                                <td className="px-3.5 py-2 tabular-nums">
                                    <div className="text-[#777367] dark:text-[#B8B3A7]">{beforeText(c)}</div>
                                    <div className="font-bold text-[#29291F] dark:text-[#F5F1E9]">&rarr; {c.clockInText} - {c.clockOutText}</div>
                                </td>
                                <td className="px-3.5 py-2 text-[#29291F] dark:text-[#F5F1E9]">{c.dayStatus ? DAY_STATUS[c.dayStatus] : <span className="text-[#777367]">Auto (by hours)</span>}</td>
                                <td className="px-3.5 py-2 max-w-[220px]">
                                    <div className="text-[#29291F] dark:text-[#F5F1E9] truncate" title={c.reason}>{c.reason}</div>
                                    {c.source === 'ADMIN_EDIT' && <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[#EEE8DD] dark:bg-[#252B20] text-[9px] font-bold uppercase tracking-wider text-[#777367]">Edited by admin</span>}
                                </td>
                                <td className="px-3.5 py-2">
                                    <span className={cn('inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border', STATUS_STYLE[c.status] || STATUS_STYLE.PENDING)}>
                                        {c.status.charAt(0) + c.status.slice(1).toLowerCase()}
                                    </span>
                                </td>
                                <td className="px-3.5 py-2 text-[#777367] dark:text-[#B8B3A7]">
                                    {c.reviewedByName || '-'}
                                    {c.reviewNote && <div className="text-[10px] italic max-w-[160px] truncate" title={c.reviewNote}>"{c.reviewNote}"</div>}
                                </td>
                                <td className="px-3.5 py-2">
                                    <div className="flex items-center justify-end gap-2">
                                        {busyId === c.id && <Loader2 size={14} className="animate-spin text-[#B9955B]" />}
                                        {canReview(c) && (
                                            <>
                                                <button
                                                    disabled={busyId === c.id}
                                                    onClick={() => review(c, 'APPROVED')}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5E7D64] hover:bg-[#4E6B54] text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                                                >
                                                    <Check size={12} /> Approve
                                                </button>
                                                <button
                                                    disabled={busyId === c.id}
                                                    onClick={() => setRejecting(c)}
                                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EBC9C9] dark:border-[#5A3030] text-[#B04A4A] dark:text-[#E08A8A] text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:bg-[#FBEDED] dark:hover:bg-[#2B1D1D] disabled:opacity-50"
                                                >
                                                    <X size={12} /> Reject
                                                </button>
                                            </>
                                        )}
                                        {isAdmin && (
                                            <button
                                                disabled={busyId === c.id}
                                                onClick={() => setForm({ admin: true, editing: c })}
                                                title="Edit this correction"
                                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] text-[10px] font-bold uppercase tracking-wider cursor-pointer hover:border-[#B9955B] disabled:opacity-50"
                                            >
                                                <Pencil size={12} /> Edit
                                            </button>
                                        )}
                                        {c.status === 'PENDING' && c.employeeId === myId && (
                                            <button
                                                disabled={busyId === c.id}
                                                onClick={() => cancel(c)}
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
                Only a day before today can be corrected. The attendance changes only after approval, and a correction of a locked month needs the admin to unlock it first.
                Days with an approved leave, a holiday or a weekly off cannot be corrected here. The old times are kept in the history.
            </p>

            {form && (
                <CorrectionFormModal
                    admin={form.admin}
                    editing={form.editing}
                    initial={form.initial}
                    employees={employees}
                    onClose={() => setForm(null)}
                    onDone={() => { setForm(null); load(); }}
                />
            )}
            {rejecting && (
                <RejectModal
                    correction={rejecting}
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
            <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6" onClick={(e) => e.stopPropagation()}>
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

// Employee: ask for a correction. Admin: edit a day directly.
// fixedEmployee { id, name }: the day of that person is already chosen (opened from the month table)
export function CorrectionFormModal({ admin, initial, employees = [], fixedEmployee, editing, onClose, onDone }) {
    const people = useMemo(
        () => (employees || []).filter((e) => e && e.role !== 'ADMIN' && (e.role || '').toUpperCase() !== 'ADMIN').map((e) => ({ id: e.id, name: e.name || e.fullName || e.email })),
        [employees]
    );
    const [f, setF] = useState(editing ? {
        employeeId: editing.employeeId,
        date: editing.dateKey,
        clockIn: editing.clockInText,
        clockOut: editing.clockOutText,
        dayStatus: editing.dayStatus || '',
        reason: editing.reason,
        status: editing.status,
    } : {
        employeeId: fixedEmployee?.id || '',
        date: initial?.date || yesterday(),
        clockIn: initial?.clockIn || '09:00',
        clockOut: initial?.clockOut || '18:00',
        dayStatus: '',
        reason: '',
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

    const submit = async () => {
        if (admin && !editing && !f.employeeId) { setError('Choose an employee'); return; }
        if (f.reason.trim().length < 3) { setError('Please write the reason'); return; }
        if (f.clockOut <= f.clockIn) { setError('Clock out must be after clock in'); return; }
        setError('');
        setSaving(true);
        try {
            const body = { date: f.date, clockIn: f.clockIn, clockOut: f.clockOut, reason: f.reason.trim(), dayStatus: f.dayStatus || null };
            if (editing) {
                await attendanceCorrectionService.edit(editing.id, {
                    clockIn: body.clockIn,
                    clockOut: body.clockOut,
                    dayStatus: body.dayStatus,
                    reason: body.reason,
                    ...(editing.status !== 'PENDING' ? { status: f.status } : {}),
                });
                toast.success('Correction updated');
            } else if (admin) {
                await attendanceCorrectionService.adminEdit({ ...body, employeeId: f.employeeId });
                toast.success('Attendance updated');
            } else {
                await attendanceCorrectionService.create(body);
                toast.success('Correction request sent for approval');
            }
            onDone();
        } catch (err) {
            setError(err?.response?.data?.message || err.message || 'Could not save');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ModalShell title={editing ? 'Edit correction' : admin ? 'Edit attendance' : 'Request attendance correction'} onClose={onClose}>
            <div className="space-y-4">
                {editing && (
                    <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{editing.employee?.fullName}</p>
                )}
                {admin && fixedEmployee && !editing && (
                    <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{fixedEmployee.name}</p>
                )}
                {admin && !fixedEmployee && !editing && (
                    <div>
                        <label className={labelCls}>Employee</label>
                        <select value={f.employeeId} onChange={set('employeeId')} className={inputCls}>
                            <option value="">Choose employee</option>
                            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                )}
                <div>
                    <label className={labelCls}>Date</label>
                    <input type="date" max={yesterday()} value={f.date} onChange={set('date')} disabled={Boolean(editing) || Boolean(initial?.date && fixedEmployee) || Boolean(initial?.lockDate)} className={inputCls + ' disabled:opacity-70'} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className={labelCls}>Correct clock in</label>
                        <input type="time" value={f.clockIn} onChange={set('clockIn')} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>Correct clock out</label>
                        <input type="time" value={f.clockOut} onChange={set('clockOut')} className={inputCls} />
                    </div>
                </div>
                <div>
                    <label className={labelCls}>Day status</label>
                    <select value={f.dayStatus} onChange={set('dayStatus')} className={inputCls}>
                        <option value="">Auto (by the hours worked)</option>
                        <option value="FULL">Present</option>
                        <option value="HALF">Half day</option>
                        <option value="ABSENT">Absent</option>
                    </select>
                </div>
                {editing && editing.status !== 'PENDING' && (
                    <div>
                        <label className={labelCls}>Status</label>
                        <select value={f.status} onChange={set('status')} className={inputCls}>
                            <option value="APPROVED">Approved</option>
                            <option value="REJECTED">Rejected</option>
                        </select>
                        {editing.status === 'APPROVED' && f.status === 'REJECTED' && (
                            <p className="mt-1 text-[11px] text-[#B04A4A] dark:text-[#E08A8A]">The day goes back to what it was before this correction.</p>
                        )}
                    </div>
                )}
                <div>
                    <label className={labelCls}>Reason</label>
                    <textarea
                        rows={3}
                        maxLength={500}
                        value={f.reason}
                        onChange={set('reason')}
                        placeholder={admin ? 'Why is this changed?' : 'e.g. I forgot to clock out, I left at 6:30 PM'}
                        className={inputCls + ' resize-none'}
                    />
                </div>
                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                    {editing
                        ? 'This updates the same row. The change is written to the audit log.'
                        : admin
                        ? 'This changes the attendance at once (no approval step). The old times are saved in the history.'
                        : 'Your attendance changes only after the admin or your manager approves.'}
                </p>
                {error && <p className="text-[11px] font-semibold text-[#B04A4A] dark:text-[#E08A8A]">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                    <button onClick={onClose} className="h-9 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-bold text-[#777367] cursor-pointer">Cancel</button>
                    <button
                        onClick={submit}
                        disabled={saving}
                        className="h-9 px-4 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                        {saving && <Loader2 size={13} className="animate-spin" />} {admin ? 'Save changes' : 'Send request'}
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}

export function RejectModal({ correction, busy, onClose, onReject }) {
    const [note, setNote] = useState('');
    return (
        <ModalShell title="Reject correction" onClose={onClose}>
            <div className="space-y-4">
                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">
                    {correction.employee?.fullName}, {correction.dateKey}: {correction.clockInText} - {correction.clockOutText}
                </p>
                <div>
                    <label className={labelCls}>Reason (optional)</label>
                    <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Why is it rejected?" className={inputCls} />
                </div>
                <div className="flex justify-end gap-2">
                    <button onClick={onClose} className="h-9 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-bold text-[#777367] cursor-pointer">Cancel</button>
                    <button
                        onClick={() => onReject(note.trim())}
                        disabled={busy}
                        className="h-9 px-4 rounded-xl bg-[#B04A4A] hover:bg-[#9A3F3F] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                    >
                        {busy && <Loader2 size={13} className="animate-spin" />} Reject
                    </button>
                </div>
            </div>
        </ModalShell>
    );
}
