import React, { useEffect, useState, useCallback } from 'react';
import { Banknote, Pencil } from 'lucide-react';
import salaryService from '../../services/salaryService';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../context/ToastContext';
import { formatMoney } from '../../utils/currency';
import { ratesFromMonthly } from '../../utils/payRates';
import { useOrganizationStore } from '../../store/organizationStore';
import SalaryStructureEditor, { emptyStructure, fromStructure, toPayload, hasSalary, estimate } from './SalaryStructureEditor';

const errorText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';

/** Admin only: monthly salary of one employee or manager, with the dated history. */
export default function EmployeeSalaryCard({ employeeId, role }) {
    const { role: myRole, user } = useAuthStore();
    const isAdmin = String(myRole || user?.role || '').toUpperCase() === 'ADMIN';
    const toast = useToast();
    const workDaysOfOrg = useOrganizationStore((s) => s.organization?.workDays);
    const [data, setData] = useState(null);
    const [rules, setRules] = useState(null);
    const [form, setForm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            setError('');
            const [salary, r] = await Promise.all([salaryService.getEmployeeSalary(employeeId), salaryService.getRules()]);
            setData(salary);
            setRules(r);
        } catch (err) {
            setError(errorText(err));
        }
    }, [employeeId]);

    useEffect(() => { if (isAdmin && employeeId && String(role).toUpperCase() !== 'ADMIN') load(); }, [isAdmin, employeeId, role, load]);

    if (!isAdmin || String(role).toUpperCase() === 'ADMIN') return null;

    const startEdit = () => setForm(data?.current ? { ...fromStructure(data.current), effectiveFrom: new Date().toISOString().slice(0, 10) } : emptyStructure());

    const save = async () => {
        if (!hasSalary(form)) { toast.error('Enter the basic salary or at least one earning'); return; }
        setSaving(true);
        try {
            await salaryService.saveStructure(employeeId, toPayload(form));
            toast.success('Salary saved');
            setForm(null);
            await load();
        } catch (err) {
            toast.error(errorText(err));
        } finally {
            setSaving(false);
        }
    };

    const current = data?.current;
    const est = current ? estimate(fromStructure(current), rules) : null;
    // The server knows this person's roster offs; fall back to the organization's days only when it sends nothing
    const rate = data?.currentRate && data.currentRate.workingDays
        ? data.currentRate
        : ratesFromMonthly(current?.monthlyGross, { workDays: workDaysOfOrg, fullDayMinutes: rules?.fullDayMinutes });

    return (
        <div className="bg-[#F5F1E9]/60 dark:bg-[#1E2419] rounded-xl p-3.5 shadow-warm-xs border border-[#D6CDBC] dark:border-[#384232]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="font-serif text-sm font-semibold text-[#29291F] dark:text-[#F5F1E9] border-l-2 border-[#B9955B] pl-2.5 flex items-center gap-1.5">
                    <Banknote size={14} /> Monthly Salary
                </h3>
                {!form && data && (
                    <button type="button" onClick={startEdit}
                        className="text-[11px] font-bold text-primary-600 hover:underline flex items-center gap-1">
                        <Pencil size={12} /> {current ? 'Revise salary' : 'Add salary'}
                    </button>
                )}
            </div>

            {error && <p className="text-[11px] font-semibold text-red-600">{error}</p>}
            {!data && !error && <p className="text-[11px] text-slate-400">Loading...</p>}

            {data && !form && (
                current ? (
                    <div className="space-y-2.5">
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div><p className="text-[10px] font-black uppercase text-slate-400">Gross / month</p><p className="text-sm font-black tabular-nums">{formatMoney(current.monthlyGross)}</p></div>
                            <div><p className="text-[10px] font-black uppercase text-slate-400">Est. deductions</p><p className="text-sm font-black text-red-600 tabular-nums">{formatMoney(est.deductions)}</p></div>
                            <div><p className="text-[10px] font-black uppercase text-slate-400">Est. net</p><p className="text-sm font-black text-emerald-600 tabular-nums">{formatMoney(est.net)}</p></div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-center">
                            <div><p className="text-[10px] font-black uppercase text-slate-400">Per day (this month)</p><p className="text-sm font-black tabular-nums">{formatMoney(rate.perDay)}</p></div>
                            <div><p className="text-[10px] font-black uppercase text-slate-400">Per hour</p><p className="text-sm font-black tabular-nums">{formatMoney(rate.perHour)}</p></div>
                        </div>
                        <p className="text-[10px] text-slate-500">{rate.days} working days this month (weekly offs removed), {rate.hours}h full day. Pay = hours worked x per hour.</p>
                        <p className="text-[10px] text-slate-500">
                            Paid {data.payRateType === 'MONTHLY' ? 'by monthly salary' : 'by daily rate (the monthly salary is saved but not used)'} · effective from {current.effectiveFrom}
                        </p>
                        {data.payRateType !== 'MONTHLY' && (
                            <button type="button" className="text-[11px] font-bold text-primary-600 hover:underline"
                                onClick={async () => { try { await salaryService.setMode(employeeId, 'MONTHLY'); await load(); } catch (e) { toast.error(errorText(e)); } }}>
                                Use monthly salary for this person
                            </button>
                        )}
                        {data.upcoming.length > 0 && <p className="text-[10px] text-amber-600">Upcoming change from {data.upcoming[data.upcoming.length - 1].effectiveFrom}: {formatMoney(data.upcoming[data.upcoming.length - 1].monthlyGross)} / month</p>}
                        {data.history.length > 1 && (
                            <details className="text-[11px]">
                                <summary className="cursor-pointer font-bold text-slate-500">History ({data.history.length})</summary>
                                <ul className="mt-1 space-y-0.5">
                                    {data.history.map(h => (
                                        <li key={h.id} className="flex justify-between text-slate-600 dark:text-slate-300">
                                            <span>From {h.effectiveFrom}{h.createdByName ? ` · by ${h.createdByName}` : ''}</span>
                                            <span className="tabular-nums font-bold">{formatMoney(h.monthlyGross)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        )}
                    </div>
                ) : (
                    <p className="text-[11px] text-slate-500">No monthly salary set. {data.dailyRate > 0 ? `Currently paid ${formatMoney(data.dailyRate)} per day (old daily rate).` : data.hourlyRate > 0 ? `Currently paid ${formatMoney(data.hourlyRate)} per hour.` : ''} Add the monthly salary to pay by the hour from it.</p>
                )
            )}

            {form && (
                <div className="space-y-3">
                    <SalaryStructureEditor value={form} onChange={setForm} rules={rules} />
                    <p className="text-[10px] text-slate-500">A change applies from the effective date. Older months keep the old salary.</p>
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">Cancel</button>
                        <button type="button" onClick={save} disabled={saving}
                            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                            {saving ? 'Saving...' : 'Save salary'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
