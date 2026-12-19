import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import salaryService from '../../services/salaryService';
import { toast } from '../../utils/toastManager';
import { currencySymbol } from '../../utils/currency';

const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';
const inputCls = 'w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-primary-500';
const labelCls = 'text-[10px] font-black uppercase tracking-wider text-slate-400 px-1 block mb-1';

const FIELDS = [
    ['pfEmployeeRate', 'PF - employee share (%)', '%'],
    ['pfEmployerRate', 'PF - employer share (%)', '%'],
    ['pfWageCeiling', 'PF wage ceiling (per month)', 'money'],
    ['esicEmployeeRate', 'ESIC - employee share (%)', '%'],
    ['esicEmployerRate', 'ESIC - employer share (%)', '%'],
    ['esicGrossLimit', 'ESIC applies up to a monthly gross of', 'money']
];

/** Admin only: the PF and ESIC rules used in every monthly payslip. */
export function PayrollRules() {
    const navigate = useNavigate();
    const [form, setForm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        salaryService.getRules().then(setForm).catch(err => setError(errText(err)));
    }, []);

    const save = async () => {
        setSaving(true);
        try {
            const body = { pfCeilingOn: !!form.pfCeilingOn };
            for (const [key] of FIELDS) body[key] = Number(form[key]);
            if (Object.values(body).some(v => typeof v === 'number' && (Number.isNaN(v) || v < 0))) {
                toast.error('Enter valid numbers (0 or more)');
                return;
            }
            setForm(await salaryService.saveRules(body));
            toast.success('Payroll rules saved. They apply to payslips calculated from now on; finalized payslips do not change.');
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-2xl mx-auto space-y-4 pb-16">
            <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white">
                <ChevronLeft size={14} /> Back to settings
            </button>
            <div>
                <h1 className="text-2xl font-black text-slate-900 dark:text-white">Payroll Rules</h1>
                <p className="text-xs text-slate-500">PF and ESIC rates used in monthly payslips. Rates change by law: confirm the current values with your accountant before you rely on them.</p>
            </div>

            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
            {!form && !error && <p className="text-xs text-slate-400">Loading...</p>}

            {form && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                        {FIELDS.map(([key, label, kind]) => (
                            <div key={key}>
                                <label className={labelCls}>{label}{kind === 'money' ? ` (${currencySymbol()})` : ''}</label>
                                <input type="number" min="0" step="0.01" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputCls} />
                            </div>
                        ))}
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input type="checkbox" checked={!!form.pfCeilingOn} onChange={(e) => setForm({ ...form, pfCeilingOn: e.target.checked })} />
                        Apply the PF wage ceiling (PF is taken on the basic salary only up to the ceiling)
                    </label>
                    <ul className="text-[11px] text-slate-500 list-disc pl-4 space-y-0.5">
                        <li>PF is calculated on the basic salary earned in the month.</li>
                        <li>ESIC is taken only when the monthly gross salary is within the limit above.</li>
                        <li>Professional tax, TDS and other deductions are fixed amounts entered per person in their salary.</li>
                        <li>Employer PF and ESIC are shown on the payslip for information. They are not deducted from the salary.</li>
                    </ul>
                    <div className="flex justify-end">
                        <button onClick={save} disabled={saving}
                            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50">
                            {saving ? 'Saving...' : 'Save rules'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
