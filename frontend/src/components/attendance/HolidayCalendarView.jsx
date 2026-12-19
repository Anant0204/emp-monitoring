import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Loader2, X, CalendarDays, MousePointerClick } from 'lucide-react';
import attendanceService from '../../services/attendanceService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const currentMonth = () => new Date().toISOString().slice(0, 7);
const shiftMonth = (month, by) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthTitle = (month) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const dateText = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const inputCls = 'w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const labelCls = 'text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] block mb-1.5';

export function HolidayCalendarView() {
    const { role } = useAuthStore();
    const { socket } = useRealTime();
    const isAdmin = role === 'ADMIN';

    const [month, setMonth] = useState(currentMonth());
    const [holidays, setHolidays] = useState([]); // the whole year of the shown month
    const [workDays, setWorkDays] = useState(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
    const [loading, setLoading] = useState(false);
    const [editing, setEditing] = useState(null); // { id?, date, name, isPaid }
    const [busyId, setBusyId] = useState(null);
    // Select several days on the calendar, then add them all as holidays
    const [multi, setMulti] = useState(false);
    const [picked, setPicked] = useState([]);

    const year = month.slice(0, 4);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await attendanceService.getHolidays({ year });
            setHolidays(Array.isArray(res?.data?.holidays) ? res.data.holidays : []);
            if (Array.isArray(res?.data?.workDays) && res.data.workDays.length) setWorkDays(res.data.workDays);
        } catch {
            // the api client already shows the error
        } finally {
            setLoading(false);
        }
    }, [year]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (!socket) return;
        socket.on('attendance:update', load);
        return () => socket.off('attendance:update', load);
    }, [socket, load]);

    const byDate = useMemo(() => new Map(holidays.map(h => [h.date, h])), [holidays]);
    const inMonth = useMemo(() => holidays.filter(h => h.date.startsWith(month)), [holidays, month]);

    // Monday-first grid of the month
    const cells = useMemo(() => {
        const [y, m] = month.split('-').map(Number);
        const first = new Date(Date.UTC(y, m - 1, 1));
        const lead = (first.getUTCDay() + 6) % 7;
        const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
        return [
            ...Array.from({ length: lead }, () => null),
            ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
        ];
    }, [month]);

    const remove = async (holiday) => {
        if (!window.confirm(`Remove the holiday "${holiday.name}" on ${holiday.date}?`)) return;
        setBusyId(holiday.id);
        try {
            await attendanceService.deleteHoliday(holiday.id);
            toast.success('Holiday removed');
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setBusyId(null);
        }
    };

    const today = new Date().toISOString().slice(0, 10);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4 max-w-5xl">
            {/* Calendar */}
            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-0.5">
                        <button onClick={() => setMonth(m => shiftMonth(m, -1))} className="h-7 w-7 flex items-center justify-center rounded-lg text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer" aria-label="Previous month"><ChevronLeft size={14} /></button>
                        <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] min-w-[130px] text-center">{monthTitle(month)}</h3>
                        <button onClick={() => setMonth(m => shiftMonth(m, 1))} className="h-7 w-7 flex items-center justify-center rounded-lg text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer" aria-label="Next month"><ChevronRight size={14} /></button>
                    </div>
                    {isAdmin && (
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => { setMulti(m => !m); setPicked([]); }}
                                title="Click several days on the calendar, then add them together"
                                className={cn(
                                    'flex items-center gap-1 h-7 px-2.5 rounded-lg border text-[10px] font-bold tracking-wider transition-all cursor-pointer',
                                    multi ? 'bg-[#30382B] text-[#FDFBF7] border-[#30382B]' : 'border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] hover:border-[#B9955B]'
                                )}
                            >
                                <MousePointerClick size={12} /> Select dates
                            </button>
                            <button
                                onClick={() => setEditing({ date: month === currentMonth() ? today : `${month}-01`, name: '', isPaid: true })}
                                className="flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[10px] tracking-wider shadow-warm-xs transition-all cursor-pointer active:scale-95"
                            >
                                <Plus size={12} /> Add Holiday
                            </button>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-7 gap-1 mb-1">
                    {WEEKDAYS.map(d => (
                        <div key={d} className={cn('text-center text-[9px] font-bold uppercase tracking-wider py-0.5', workDays.includes(d) ? 'text-[#777367] dark:text-[#B8B3A7]' : 'text-[#B9B3A5]')}>{d.slice(0, 3)}</div>
                    ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                    {cells.map((key, i) => {
                        if (!key) return <div key={`blank-${i}`} />;
                        const holiday = byDate.get(key);
                        const dayName = WEEKDAYS[(new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7];
                        const off = !workDays.includes(dayName);
                        return (
                            <button
                                key={key}
                                disabled={!isAdmin}
                                onClick={() => {
                                    if (multi) {
                                        // A day that is already a holiday cannot be picked again
                                        if (!holiday) setPicked(p => (p.includes(key) ? p.filter(x => x !== key) : [...p, key].sort()));
                                        return;
                                    }
                                    setEditing(holiday ? { ...holiday } : { date: key, name: '', isPaid: true });
                                }}
                                title={holiday ? `${holiday.name}${holiday.isPaid ? ' (paid)' : ' (unpaid)'}` : off ? 'Weekly off' : undefined}
                                className={cn(
                                    'min-h-[42px] rounded-lg border p-1 text-left flex flex-col transition-all',
                                    isAdmin ? 'cursor-pointer hover:border-[#B9955B]' : 'cursor-default',
                                    holiday
                                        ? holiday.isPaid
                                            ? 'bg-[#DCEBFA] border-[#B9D4F0] dark:bg-[#1B2C40] dark:border-[#2E4A6B]'
                                            : 'bg-[#E3E9F0] border-[#C9D4E0] dark:bg-[#232B35] dark:border-[#3A4654]'
                                        : off
                                            ? 'bg-[#F1EDE4] border-[#E5DED2] dark:bg-[#1C2218] dark:border-[#384232]'
                                            : 'bg-transparent border-[#E5DED2] dark:border-[#384232]',
                                    key === today && 'ring-2 ring-[#B9955B]/60',
                                    picked.includes(key) && 'ring-2 ring-[#30382B] bg-[#E8EDE5] dark:bg-[#26301F] border-[#30382B]'
                                )}
                            >
                                <span className="text-[10px] font-bold text-[#29291F] dark:text-[#F5F1E9] leading-none">{key.slice(8)}</span>
                                {holiday && <span className="text-[9px] font-semibold text-[#2B6CB0] dark:text-[#8FBCEB] leading-tight mt-0.5 line-clamp-1">{holiday.name}</span>}
                                {!holiday && off && <span className="text-[8px] font-semibold text-[#A8A394] mt-auto leading-none">Off</span>}
                            </button>
                        );
                    })}
                </div>
                {multi && (
                    <div className="flex items-center justify-between gap-2 mt-2.5 px-2.5 py-1.5 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232]">
                        <p className="text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                            {picked.length ? `${picked.length} day${picked.length > 1 ? 's' : ''} selected` : 'Click the days you want to mark as holidays'}
                        </p>
                        <div className="flex items-center gap-2">
                            {picked.length > 0 && <button onClick={() => setPicked([])} className="text-[10px] font-bold text-[#777367] hover:text-[#29291F] cursor-pointer">Clear</button>}
                            <button
                                disabled={!picked.length}
                                onClick={() => setEditing({ dates: picked, name: '', isPaid: true })}
                                className="h-7 px-2.5 rounded-md bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[10px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Add as holidays
                            </button>
                        </div>
                    </div>
                )}
                <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-2.5">
                    Working days: {workDays.join(', ')}. Only an admin can change them (Settings &rarr; Organization) or add holidays.
                </p>
            </div>

            {/* List */}
            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl p-3.5">
                <div className="flex items-center justify-between mb-2">
                    <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">Holidays in {year}</h3>
                    <span className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7]">{inMonth.length} in {monthTitle(month).split(' ')[0]}</span>
                </div>
                {loading && holidays.length === 0 && <p className="text-xs text-[#777367] py-6 text-center"><Loader2 size={14} className="animate-spin inline mr-2" />Loading...</p>}
                {!loading && holidays.length === 0 && (
                    <div className="text-center text-xs text-[#777367] dark:text-[#B8B3A7] py-8">
                        <CalendarDays size={20} className="mx-auto mb-1.5 opacity-60" />
                        No holidays marked for {year}.{isAdmin ? ' Use Add Holiday.' : ''}
                    </div>
                )}
                <ul className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70 max-h-[300px] overflow-y-auto">
                    {holidays.map(h => (
                        <li key={h.id} className={cn('flex items-center gap-3 py-2.5', h.date.startsWith(month) ? '' : 'opacity-70')}>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{h.name}</p>
                                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">{dateText(h.date)}</p>
                            </div>
                            <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider', h.isPaid ? 'bg-[#DCEBFA] text-[#2B6CB0] dark:bg-[#1B2C40] dark:text-[#8FBCEB]' : 'bg-[#E3E9F0] text-[#5B7490] dark:bg-[#232B35] dark:text-[#9DB2C9]')}>
                                {h.isPaid ? 'Paid' : 'Unpaid'}
                            </span>
                            {isAdmin && (
                                <div className="flex items-center gap-1">
                                    {busyId === h.id && <Loader2 size={13} className="animate-spin text-[#B9955B]" />}
                                    <button onClick={() => setEditing({ ...h })} className="h-7 w-7 flex items-center justify-center rounded-lg text-[#777367] hover:text-[#B9955B] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer" aria-label="Edit holiday"><Pencil size={13} /></button>
                                    <button onClick={() => remove(h)} disabled={busyId === h.id} className="h-7 w-7 flex items-center justify-center rounded-lg text-[#777367] hover:text-[#B04A4A] hover:bg-[#FBEDED] dark:hover:bg-[#2B1D1D] cursor-pointer disabled:opacity-50" aria-label="Remove holiday"><Trash2 size={13} /></button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            </div>

            {editing && <HolidayModal holiday={editing} workDays={workDays} onClose={() => setEditing(null)} onDone={() => { setEditing(null); setPicked([]); setMulti(false); load(); }} />}
        </div>
    );
}

// "2025-03-03" to "2025-03-07" as a list of dates. Weekly offs can be left out.
const datesBetween = (from, to, workDays, skipOffs) => {
    const out = [];
    if (!from || !to || to < from) return out;
    for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`) && out.length < 400; d.setUTCDate(d.getUTCDate() + 1)) {
        const key = d.toISOString().slice(0, 10);
        const name = WEEKDAYS[(d.getUTCDay() + 6) % 7];
        if (skipOffs && !workDays.includes(name)) continue;
        out.push(key);
    }
    return out;
};

function HolidayModal({ holiday, workDays, onClose, onDone }) {
    const isEdit = !!holiday.id;
    const hasPicked = Array.isArray(holiday.dates);
    // One date, or a range of dates (adding only). Dates picked on the calendar come ready made.
    const [mode, setMode] = useState('single');
    const [form, setForm] = useState({ date: holiday.date, to: holiday.date, name: holiday.name || '', isPaid: holiday.isPaid !== false, skipOffs: true });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const dates = hasPicked
        ? holiday.dates
        : mode === 'range' ? datesBetween(form.date, form.to, workDays, form.skipOffs) : (form.date ? [form.date] : []);

    const save = async () => {
        if (!form.name.trim()) { setError('Enter the holiday name'); return; }
        if (!dates.length) { setError(mode === 'range' ? 'Choose a valid range (the end date cannot be before the start date)' : 'Choose the date'); return; }
        if (dates.length > 366) { setError('Choose at most 366 days at once'); return; }
        setError('');
        setSaving(true);
        try {
            if (!isEdit && dates.length > 1) {
                const res = await attendanceService.createHolidays({ dates, name: form.name.trim(), isPaid: form.isPaid });
                const { created = 0, skipped = [], lockedTimesheets = 0 } = res?.data || {};
                toast.success(created ? `${created} holiday${created > 1 ? 's' : ''} added` : 'These dates are already holidays');
                if (skipped.length) toast.info(`${skipped.length} date${skipped.length > 1 ? 's were' : ' was'} already a holiday and was left as it is`);
                if (lockedTimesheets > 0) toast.warning('An approved timesheet already covers some of these dates. It keeps the pay it was approved with.');
            } else {
                const res = isEdit
                    ? await attendanceService.updateHoliday(holiday.id, { date: form.date, name: form.name.trim(), isPaid: form.isPaid })
                    : await attendanceService.createHoliday({ date: dates[0], name: form.name.trim(), isPaid: form.isPaid });
                toast.success(isEdit ? 'Holiday updated' : 'Holiday added');
                if (res?.data?.lockedTimesheets > 0) toast.warning('An approved timesheet already covers this date. It keeps the pay it was approved with.');
            }
            onDone();
        } catch (err) {
            setError(err?.response?.data?.message || err.message || 'Could not save the holiday');
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
            <div className="w-full max-w-md bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4">
                    <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">{isEdit ? 'Edit holiday' : hasPicked ? `Add ${dates.length} holidays` : 'Add holiday'}</h3>
                    <button onClick={onClose} className="text-[#777367] hover:text-[#29291F] cursor-pointer"><X size={18} /></button>
                </div>
                <div className="space-y-4">
                    {!isEdit && !hasPicked && (
                        <div className="flex items-center gap-1 w-fit bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl p-1">
                            {[['single', 'One day'], ['range', 'Date range']].map(([key, label]) => (
                                <button key={key} onClick={() => setMode(key)} className={cn('h-7 px-3 rounded-lg text-[11px] font-bold transition-all cursor-pointer', mode === key ? 'bg-[#30382B] text-[#FDFBF7]' : 'text-[#777367] dark:text-[#B8B3A7]')}>{label}</button>
                            ))}
                        </div>
                    )}
                    {hasPicked ? (
                        <div>
                            <label className={labelCls}>Selected days</label>
                            <p className="text-xs text-[#29291F] dark:text-[#F5F1E9] bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 max-h-24 overflow-y-auto">{dates.join(', ')}</p>
                        </div>
                    ) : mode === 'range' && !isEdit ? (
                        <>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className={labelCls}>From</label>
                                    <input type="date" value={form.date} onChange={(e) => setForm(f => ({ ...f, date: e.target.value, to: f.to < e.target.value ? e.target.value : f.to }))} className={inputCls} />
                                </div>
                                <div>
                                    <label className={labelCls}>To</label>
                                    <input type="date" min={form.date} value={form.to} onChange={(e) => setForm(f => ({ ...f, to: e.target.value }))} className={inputCls} />
                                </div>
                            </div>
                            <label className="flex items-center gap-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                                <input type="checkbox" checked={form.skipOffs} onChange={(e) => setForm(f => ({ ...f, skipOffs: e.target.checked }))} className="accent-[#B9955B]" />
                                Leave out weekly offs
                            </label>
                            <p className="text-[11px] font-semibold text-[#B9955B]">{dates.length} day{dates.length === 1 ? '' : 's'} will be marked</p>
                        </>
                    ) : (
                        <div>
                            <label className={labelCls}>Date</label>
                            <input type="date" value={form.date} onChange={(e) => setForm(f => ({ ...f, date: e.target.value }))} className={inputCls} />
                        </div>
                    )}
                    <div>
                        <label className={labelCls}>Holiday name</label>
                        <input type="text" maxLength={100} placeholder="e.g. Diwali" value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} className={inputCls} />
                    </div>
                    <div>
                        <label className={labelCls}>Pay</label>
                        <select value={form.isPaid ? 'paid' : 'unpaid'} onChange={(e) => setForm(f => ({ ...f, isPaid: e.target.value === 'paid' }))} className={inputCls}>
                            <option value="paid">Paid holiday (one day of pay)</option>
                            <option value="unpaid">Unpaid holiday (no pay unless worked)</option>
                        </select>
                    </div>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">A holiday on a weekly off changes nothing. It is not counted as an absence. A date that is already a holiday is left as it is.</p>
                    {error && <p className="text-xs font-semibold text-[#B04A4A]">{error}</p>}
                    <div className="flex justify-end gap-2 pt-1">
                        <button onClick={onClose} className="px-4 h-9 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#777367] cursor-pointer">Close</button>
                        <button onClick={save} disabled={saving} className="flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-semibold cursor-pointer disabled:opacity-60">
                            {saving && <Loader2 size={13} className="animate-spin" />} {isEdit ? 'Save' : dates.length > 1 ? `Add ${dates.length} holidays` : 'Add holiday'}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
