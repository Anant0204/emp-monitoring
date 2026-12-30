import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Loader2, SlidersHorizontal, Trash2, X } from 'lucide-react';
import leaveBalanceService from '../../services/leaveBalanceService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

const ANNUAL = 'Annual Leave';
const SPLITS = [
    ['Paid Leave', 'paid'],
    ['Casual Leave', 'casual'],
    ['Sick Leave', 'sick'],
];
// Leave types that are separate from the Annual total
const SEPARATE_TYPES = ['Maternity Leave', 'Paternity Leave'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const inputCls = 'bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const num = (n) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
const leftClass = (n) => (n < 0 ? 'text-[#B04A4A] dark:text-[#E08A8A]' : 'text-[#29291F] dark:text-[#F5F1E9]');
const cardTitle = (it) => (it.isTotal ? 'Total leave (Annual)' : it.leaveType);

export function LeaveBalancePanel() {
    const { role } = useAuthStore();
    const { socket } = useRealTime();
    const isAdmin = role === 'ADMIN';
    const isReviewer = role === 'ADMIN' || role === 'MANAGER';

    const [year, setYear] = useState(new Date().getFullYear());
    const [mine, setMine] = useState(null);
    const [team, setTeam] = useState(null);
    const [loading, setLoading] = useState(false);
    const [policyOpen, setPolicyOpen] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [myRes, teamRes] = await Promise.all([
                isAdmin ? Promise.resolve(null) : leaveBalanceService.getBalances({ year }),
                isReviewer ? leaveBalanceService.getTeamBalances({ year }) : Promise.resolve(null),
            ]);
            setMine(myRes?.data || null);
            setTeam(teamRes?.data || null);
        } catch {
            // the api client already shows the error
        } finally {
            setLoading(false);
        }
    }, [year, isAdmin, isReviewer]);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        if (!socket) return;
        socket.on('attendance:update', load);
        return () => socket.off('attendance:update', load);
    }, [socket, load]);

    const items = mine?.items || [];
    const teamTypes = team?.leaveTypes || [];
    const creditedMonth = mine?.month ?? team?.month ?? 0;

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9]">Leave balance</h3>
                    <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setYear((y) => y - 1)} className="h-6 w-6 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#777367] cursor-pointer" title="Previous year"><ChevronLeft size={13} /></button>
                        <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] w-10 text-center">{year}</span>
                        <button type="button" onClick={() => setYear((y) => y + 1)} className="h-6 w-6 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#777367] cursor-pointer" title="Next year"><ChevronRight size={13} /></button>
                    </div>
                    {loading && <Loader2 size={13} className="animate-spin text-[#B9955B]" />}
                    {creditedMonth > 0 && (
                        <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">
                            Credited till {MONTHS[creditedMonth - 1]}
                        </span>
                    )}
                </div>
                {isAdmin && (
                    <button
                        type="button"
                        onClick={() => setPolicyOpen(true)}
                        className="h-8 px-3 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <SlidersHorizontal size={13} className="text-[#D3B98D]" />
                        Leave policy
                    </button>
                )}
            </div>

            {/* My balance (employee / manager) */}
            {!isAdmin && (
                items.length === 0 ? (
                    <div className="rounded-2xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#161C14] px-4 py-4 text-xs text-[#777367] dark:text-[#B8B3A7]">
                        No leave quota is set for you yet. Ask your admin.
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        {items.map((it) => (
                            <div
                                key={it.leaveType}
                                className={cn(
                                    'rounded-2xl border p-3.5',
                                    it.isTotal
                                        ? 'border-[#B9955B] bg-[#FAF3E6] dark:bg-[#2A2418]'
                                        : 'border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#161C14]'
                                )}
                            >
                                <div className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">{cardTitle(it)}</div>
                                <div className={cn('text-2xl font-bold mt-1', leftClass(it.balance))}>
                                    {num(it.balance)} <span className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">left</span>
                                </div>
                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5 leading-relaxed">
                                    Credited {num(it.credited)} of {num(it.daysPerYear)}{it.carried ? ` · Carried ${num(it.carried)}` : ''}<br />
                                    Used {num(it.used)}{it.pending ? ` · Pending ${num(it.pending)}` : ''}
                                </div>
                            </div>
                        ))}
                    </div>
                )
            )}

            {/* Everyone's balance (admin / manager) */}
            {isReviewer && team && (
                <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                    {teamTypes.length === 0 ? (
                        <div className="px-4 py-4 text-xs text-[#777367] dark:text-[#B8B3A7]">
                            No leave quota is set yet.{isAdmin ? ' Use "Leave policy" to set the annual leave and how it is divided.' : ''}
                        </div>
                    ) : (
                        <table className="w-full text-left text-xs min-w-[520px]">
                            <thead>
                                <tr className="text-[10px] uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#E5DED2] dark:border-[#384232]">
                                    <th className="p-3">Employee</th>
                                    {teamTypes.map((t) => <th key={t} className="p-3">{t === ANNUAL ? 'Total (Annual)' : t}</th>)}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5DED2] dark:divide-[#384232]">
                                {team.employees.map((e) => (
                                    <tr key={e.employeeId}>
                                        <td className="p-3 font-bold text-[#29291F] dark:text-[#F5F1E9]">{e.fullName}</td>
                                        {teamTypes.map((t) => {
                                            const it = e.items.find((x) => x.leaveType === t);
                                            return (
                                                <td key={t} className="p-3">
                                                    {it ? (
                                                        <span className={cn('font-bold', leftClass(it.balance))} title={`Credited ${num(it.credited)} of ${num(it.daysPerYear)} · Used ${num(it.used)} · Pending ${num(it.pending)}`}>
                                                            {num(it.balance)}
                                                            <span className="font-medium text-[#777367] dark:text-[#B8B3A7]"> / {num(it.carried + it.daysPerYear)}</span>
                                                        </span>
                                                    ) : '-'}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {policyOpen && <LeavePolicyModal employees={team?.employees || []} onClose={() => setPolicyOpen(false)} onChanged={load} />}
        </div>
    );
}

// Annual total + how it is divided. The three must add up to the total exactly.
function AnnualEditor({ value, onChange, onSave, saving, saveLabel, extra }) {
    const total = Number(value.total);
    const parts = SPLITS.map(([, key]) => Number(value[key]));
    const filled = value.total !== '' && SPLITS.every(([, key]) => value[key] !== '');
    const wholeDays = [total, ...parts].every((n) => Number.isInteger(n) && n >= 0);
    const divided = parts.reduce((a, b) => a + b, 0);
    const remaining = total - divided;
    const valid = filled && wholeDays && remaining === 0;

    const [months, setMonths] = useState(null);
    useEffect(() => {
        if (!valid) { setMonths(null); return undefined; }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await leaveBalanceService.preview({ 'Paid Leave': parts[0], 'Casual Leave': parts[1], 'Sick Leave': parts[2] });
                if (!cancelled) setMonths(res?.data || null);
            } catch {
                if (!cancelled) setMonths(null);
            }
        }, 250);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [valid, parts[0], parts[1], parts[2]]); // eslint-disable-line react-hooks/exhaustive-deps

    const numInput = (key, placeholder) => (
        <input
            type="number" min="0" step="1" placeholder={placeholder} value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            className={cn(inputCls, 'w-20')}
        />
    );

    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
                <div className="w-40 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">Annual total</div>
                {numInput('total', 'Days')}
                <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">days / year</span>
                <label className="flex items-center gap-1 text-[10px] font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                    <input type="checkbox" checked={value.carry} onChange={(e) => onChange({ ...value, carry: e.target.checked })} className="accent-[#B9955B]" />
                    Carry forward
                </label>
            </div>

            <div className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Divide the total into</div>
            {SPLITS.map(([label, key]) => (
                <div key={key} className="flex items-center gap-2">
                    <div className="w-40 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{label}</div>
                    {numInput(key, 'Days')}
                </div>
            ))}

            <div className={cn(
                'rounded-xl px-3 py-2 text-[11px] font-semibold',
                valid
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
            )}>
                {!filled
                    ? 'Enter the total and the three days.'
                    : !wholeDays
                        ? 'Use whole days (0 or more).'
                        : remaining === 0
                            ? `Divided ${divided} / ${total} days. Everything is divided.`
                            : remaining > 0
                                ? `Divided ${divided} / ${total} days. ${remaining} day(s) still to divide.`
                                : `Divided ${divided} / ${total} days. ${-remaining} day(s) too many.`}
            </div>

            {months && (
                <div className="overflow-x-auto">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] mb-1">Added to the account every month</div>
                    <table className="text-[10px] text-center border-collapse">
                        <thead>
                            <tr>
                                <th className="px-1.5 py-1 text-left"> </th>
                                {MONTHS.map((m) => <th key={m} className="px-1.5 py-1 font-bold text-[#777367] dark:text-[#B8B3A7]">{m}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                <td className="px-1.5 py-1 text-left">Total</td>
                                {months.total.map((d, i) => <td key={i} className="px-1.5 py-1">{d}</td>)}
                            </tr>
                            {SPLITS.map(([label]) => (
                                <tr key={label} className="text-[#777367] dark:text-[#B8B3A7]">
                                    <td className="px-1.5 py-1 text-left">{label.replace(' Leave', '')}</td>
                                    {months.perType[label].map((d, i) => <td key={i} className="px-1.5 py-1">{d}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="flex items-center gap-2">
                <button
                    type="button"
                    disabled={!valid || saving}
                    onClick={onSave}
                    className="h-8 px-4 rounded-xl bg-[#30382B] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {saveLabel}
                </button>
                {extra}
            </div>
        </div>
    );
}

const emptyAnnual = { total: '', paid: '', casual: '', sick: '', carry: true };

// Turn saved quota rows (of one owner) into the editor values
const annualFromRows = (rows) => {
    const row = (type) => rows.find((q) => q.leaveType === type);
    if (!row(ANNUAL)) return null;
    return {
        total: String(row(ANNUAL).daysPerYear),
        paid: String(row('Paid Leave')?.daysPerYear ?? 0),
        casual: String(row('Casual Leave')?.daysPerYear ?? 0),
        sick: String(row('Sick Leave')?.daysPerYear ?? 0),
        carry: row(ANNUAL).carryForward,
    };
};

function LeavePolicyModal({ employees, onClose, onChanged }) {
    const [quotas, setQuotas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [defaultAnnual, setDefaultAnnual] = useState(emptyAnnual);
    const [ownEmployee, setOwnEmployee] = useState('');
    const [ownAnnual, setOwnAnnual] = useState(emptyAnnual);
    const [edits, setEdits] = useState({});
    const [newSeparate, setNewSeparate] = useState({ employeeId: '', leaveType: SEPARATE_TYPES[0], daysPerYear: '' });

    const loadQuotas = useCallback(async () => {
        setLoading(true);
        try {
            const res = await leaveBalanceService.getQuotas();
            const list = Array.isArray(res?.data) ? res.data : [];
            setQuotas(list);
            setDefaultAnnual(annualFromRows(list.filter((q) => !q.employeeId)) || emptyAnnual);
            setEdits({});
        } catch {
            // the api client already shows the error
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadQuotas(); }, [loadQuotas]);

    const defaults = useMemo(() => quotas.filter((q) => !q.employeeId), [quotas]);
    const ownRows = useMemo(() => quotas.filter((q) => q.employeeId === ownEmployee), [quotas, ownEmployee]);
    const ownSeparate = useMemo(() => quotas.filter((q) => q.employeeId && SEPARATE_TYPES.includes(q.leaveType)), [quotas]);

    // Choosing an employee shows their own annual policy, or the company default to start from
    useEffect(() => {
        if (!ownEmployee) { setOwnAnnual(emptyAnnual); return; }
        setOwnAnnual(annualFromRows(ownRows) || annualFromRows(defaults) || emptyAnnual);
    }, [ownEmployee, quotas]); // eslint-disable-line react-hooks/exhaustive-deps

    const run = async (fn, okText) => {
        if (busy) return;
        setBusy(true);
        try {
            await fn();
            toast.success(okText);
            await loadQuotas();
            onChanged?.();
        } catch (err) {
            toast.error(err?.response?.data?.message || err?.message || 'Something went wrong');
        } finally {
            setBusy(false);
        }
    };

    const policyPayload = (v, employeeId) => ({
        ...(employeeId ? { employeeId } : {}),
        annualTotal: Number(v.total),
        splits: { 'Paid Leave': Number(v.paid), 'Casual Leave': Number(v.casual), 'Sick Leave': Number(v.sick) },
        carryForward: v.carry,
    });

    const editOf = (q) => edits[q.id] || { daysPerYear: String(q.daysPerYear), carryForward: q.carryForward };
    const saveSeparate = (q) => {
        const e = editOf(q);
        const days = Number(e.daysPerYear);
        if (e.daysPerYear === '' || Number.isNaN(days) || days < 0) { toast.error('Enter the days per year'); return; }
        run(() => leaveBalanceService.saveQuota({ employeeId: q.employeeId, leaveType: q.leaveType, daysPerYear: days, carryForward: e.carryForward }), 'Quota saved');
    };
    // The type shown in the dropdown is the one saved (the list only holds types that are not set yet)
    const pickType = (available) => (available.includes(newSeparate.leaveType) ? newSeparate.leaveType : available[0]);
    const addSeparate = (employeeId, available) => {
        const leaveType = pickType(available);
        const days = Number(newSeparate.daysPerYear);
        if (!leaveType) return;
        if (newSeparate.daysPerYear === '' || Number.isNaN(days) || days < 0) { toast.error('Enter the days per year'); return; }
        if (employeeId === '') { toast.error('Choose an employee'); return; }
        run(async () => {
            await leaveBalanceService.saveQuota({ employeeId: employeeId || null, leaveType, daysPerYear: days, carryForward: true });
            setNewSeparate((p) => ({ ...p, daysPerYear: '' }));
        }, `${leaveType} saved`);
    };

    const separateRow = (q, label) => {
        const e = editOf(q);
        return (
            <div key={q.id} className="flex items-center gap-2 flex-wrap">
                <div className="w-40 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{label}</div>
                <input
                    type="number" min="0" step="1" value={e.daysPerYear}
                    onChange={(ev) => setEdits((p) => ({ ...p, [q.id]: { ...editOf(q), daysPerYear: ev.target.value } }))}
                    className={cn(inputCls, 'w-20')}
                />
                <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">days / year</span>
                <label className="flex items-center gap-1 text-[10px] font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                    <input type="checkbox" checked={e.carryForward} onChange={(ev) => setEdits((p) => ({ ...p, [q.id]: { ...editOf(q), carryForward: ev.target.checked } }))} className="accent-[#B9955B]" />
                    Carry forward
                </label>
                <button type="button" disabled={busy} onClick={() => saveSeparate(q)} className="h-7 px-3 rounded-lg bg-[#30382B] text-[#FDFBF7] text-[10px] font-bold cursor-pointer disabled:opacity-60">Save</button>
                <button type="button" disabled={busy} onClick={() => run(() => leaveBalanceService.deleteQuota(q.id), 'Quota removed')} className="h-7 w-7 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#B04A4A] cursor-pointer disabled:opacity-60" title="Remove"><Trash2 size={12} /></button>
            </div>
        );
    };

    const defaultSeparate = defaults.filter((q) => SEPARATE_TYPES.includes(q.leaveType));
    const defaultFree = SEPARATE_TYPES.filter((t) => !defaultSeparate.some((q) => q.leaveType === t));
    const ownFree = SEPARATE_TYPES.filter((t) => !ownRows.some((q) => q.leaveType === t));
    const section = 'text-[11px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9]';

    return createPortal(
        <div className="fixed inset-0 z-50 bg-[#1A1F18]/50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] p-5 shadow-2xl space-y-5" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">Leave policy</h3>
                    <button type="button" onClick={onClose} className="text-[#777367] cursor-pointer"><X size={16} /></button>
                </div>
                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                    Days are for one year (Jan - Dec). The Annual total is added to each employee's account month by month (2 or 3 days a month for 28 days) and unused days carry forward. Unpaid leave is never limited.
                </p>

                {loading ? (
                    <div className="py-6 flex justify-center"><Loader2 size={16} className="animate-spin text-[#B9955B]" /></div>
                ) : (
                    <>
                        <div className="space-y-3">
                            <div className={section}>Annual leave (everyone)</div>
                            <AnnualEditor
                                value={defaultAnnual}
                                onChange={setDefaultAnnual}
                                saving={busy}
                                saveLabel="Save annual leave"
                                onSave={() => run(() => leaveBalanceService.savePolicy(policyPayload(defaultAnnual, null)), 'Annual leave saved')}
                            />
                        </div>

                        <div className="space-y-2.5 border-t border-[#E5DED2] dark:border-[#384232] pt-4">
                            <div className={section}>Maternity &amp; Paternity (separate, given in full)</div>
                            {defaultSeparate.length === 0 && <div className="text-[11px] text-[#777367]">Not set yet.</div>}
                            {defaultSeparate.map((q) => separateRow(q, q.leaveType))}
                            {defaultFree.length > 0 && (
                                <div className="flex items-center gap-2 flex-wrap pt-1">
                                    <select
                                        value={pickType(defaultFree)}
                                        onChange={(e) => setNewSeparate((p) => ({ ...p, leaveType: e.target.value }))}
                                        className={cn(inputCls, 'w-40')}
                                    >
                                        {defaultFree.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <input type="number" min="0" step="1" placeholder="Days" value={newSeparate.daysPerYear} onChange={(e) => setNewSeparate((p) => ({ ...p, daysPerYear: e.target.value }))} className={cn(inputCls, 'w-20')} />
                                    <button type="button" disabled={busy} onClick={() => addSeparate(null, defaultFree)} className="h-8 px-3 rounded-xl border border-[#B9955B] text-[#B9955B] text-[11px] font-bold cursor-pointer disabled:opacity-60">Add</button>
                                </div>
                            )}
                            <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">Maternity goes to female employees and Paternity to male employees. Set the gender on the Employees page.</p>
                        </div>

                        <div className="space-y-3 border-t border-[#E5DED2] dark:border-[#384232] pt-4">
                            <div className={section}>Own annual leave for one employee</div>
                            <select value={ownEmployee} onChange={(e) => setOwnEmployee(e.target.value)} className={cn(inputCls, 'w-56')}>
                                <option value="">Choose employee</option>
                                {employees.map((e) => <option key={e.employeeId} value={e.employeeId}>{e.fullName}</option>)}
                            </select>
                            {ownEmployee ? (
                                <AnnualEditor
                                    value={ownAnnual}
                                    onChange={setOwnAnnual}
                                    saving={busy}
                                    saveLabel="Save for this employee"
                                    onSave={() => run(() => leaveBalanceService.savePolicy(policyPayload(ownAnnual, ownEmployee)), 'Saved for this employee')}
                                    extra={ownRows.some((q) => q.leaveType === ANNUAL) && (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => run(() => leaveBalanceService.deletePolicy(ownEmployee), 'Back to the company default')}
                                            className="h-8 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-[11px] font-bold text-[#B04A4A] cursor-pointer disabled:opacity-60"
                                        >
                                            Use company default
                                        </button>
                                    )}
                                />
                            ) : (
                                <div className="text-[11px] text-[#777367]">Everyone follows the company annual leave. Choose an employee to give them a different one.</div>
                            )}

                            {ownSeparate.length > 0 && (
                                <div className="space-y-2.5 pt-2">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Own Maternity / Paternity</div>
                                    {ownSeparate.map((q) => separateRow(q, `${q.employeeName || 'Employee'} · ${q.leaveType}`))}
                                </div>
                            )}
                            {ownEmployee && ownFree.length > 0 && (
                                <div className="flex items-center gap-2 flex-wrap pt-1">
                                    <select value={pickType(ownFree)} onChange={(e) => setNewSeparate((p) => ({ ...p, leaveType: e.target.value }))} className={cn(inputCls, 'w-40')}>
                                        {ownFree.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <input type="number" min="0" step="1" placeholder="Days" value={newSeparate.daysPerYear} onChange={(e) => setNewSeparate((p) => ({ ...p, daysPerYear: e.target.value }))} className={cn(inputCls, 'w-20')} />
                                    <button type="button" disabled={busy} onClick={() => addSeparate(ownEmployee, ownFree)} className="h-8 px-3 rounded-xl border border-[#B9955B] text-[#B9955B] text-[11px] font-bold cursor-pointer disabled:opacity-60">Add own Maternity / Paternity</button>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>,
        document.body
    );
}
