import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatMoney, currencySymbol } from '../../utils/currency';
import { ratesFromMonthly } from '../../utils/payRates';
import { useOrganizationStore } from '../../store/organizationStore';

// An empty salary structure (what the form starts with)
export const emptyStructure = () => ({
    effectiveFrom: new Date().toISOString().slice(0, 10),
    basic: '', hra: '', conveyance: '', medical: '', specialAllowance: '',
    customEarnings: [],
    pfAuto: true, pfEmployee: '',
    esicAuto: true, esicEmployee: '',
    professionalTax: '', tds: '',
    customDeductions: []
});

// Form values (text) -> the numbers the API wants
export const toPayload = (form) => {
    const n = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? 0 : Number(v));
    const list = (items) => (items || []).filter(i => i.name && i.name.trim() && n(i.amount) > 0).map(i => ({ name: i.name.trim(), amount: n(i.amount) }));
    return {
        effectiveFrom: form.effectiveFrom,
        basic: n(form.basic), hra: n(form.hra), conveyance: n(form.conveyance), medical: n(form.medical), specialAllowance: n(form.specialAllowance),
        customEarnings: list(form.customEarnings),
        pfAuto: !!form.pfAuto, pfEmployee: n(form.pfEmployee),
        esicAuto: !!form.esicAuto, esicEmployee: n(form.esicEmployee),
        professionalTax: n(form.professionalTax), tds: n(form.tds),
        customDeductions: list(form.customDeductions)
    };
};

// A saved structure (from the API) -> form values
export const fromStructure = (s) => ({
    effectiveFrom: s.effectiveFrom,
    basic: s.basic || '', hra: s.hra || '', conveyance: s.conveyance || '', medical: s.medical || '', specialAllowance: s.specialAllowance || '',
    customEarnings: (s.customEarnings || []).map(i => ({ ...i })),
    pfAuto: s.pfAuto !== false, pfEmployee: s.pfEmployee || '',
    esicAuto: s.esicAuto !== false, esicEmployee: s.esicEmployee || '',
    professionalTax: s.professionalTax || '', tds: s.tds || '',
    customDeductions: (s.customDeductions || []).map(i => ({ ...i }))
});

export const hasSalary = (form) => toPayload(form).basic > 0
    || ['hra', 'conveyance', 'medical', 'specialAllowance'].some(k => toPayload(form)[k] > 0)
    || toPayload(form).customEarnings.length > 0;

// Estimate for a FULL month (every working day paid). The server does the real calculation per month.
const DEFAULT_RULES = { pfEmployeeRate: 12, pfWageCeiling: 15000, pfCeilingOn: true, esicEmployeeRate: 0.75, esicGrossLimit: 21000 };
export const estimate = (form, rules) => {
    const r = { ...DEFAULT_RULES, ...(rules || {}) };
    const p = toPayload(form);
    const gross = p.basic + p.hra + p.conveyance + p.medical + p.specialAllowance + p.customEarnings.reduce((s, i) => s + i.amount, 0);
    const pfWage = r.pfCeilingOn ? Math.min(p.basic, r.pfWageCeiling) : p.basic;
    const pf = p.pfAuto ? pfWage * r.pfEmployeeRate / 100 : p.pfEmployee;
    const esicApplies = gross > 0 && gross <= r.esicGrossLimit;
    const esic = p.esicAuto ? (esicApplies ? gross * r.esicEmployeeRate / 100 : 0) : p.esicEmployee;
    const other = p.professionalTax + p.tds + p.customDeductions.reduce((s, i) => s + i.amount, 0);
    const deductions = pf + esic + other;
    return { gross, pf, esic, deductions, net: Math.max(0, gross - deductions), esicApplies, rules: r };
};

const inputCls = 'w-full h-8 px-2.5 rounded-lg border border-[#C8BFB0] dark:border-[#444F3C] bg-white dark:bg-[#141912] text-xs font-semibold text-[#1F1F17] dark:text-[#F5F1E9] placeholder:text-[#8E897C] outline-none focus:border-[#B9955B] focus:ring-2 focus:ring-[#B9955B]/20 transition-all';
const labelCls = 'text-[10px] font-bold uppercase tracking-wider text-[#3A372E] dark:text-[#D5D0C5] px-0.5 block mb-0.5';

// auto: the amount is worked out by the system. It is shown as a real (read-only) number with an Auto tag and how it is made.
function Money({ label, hint, sym, value, onChange, disabled, placeholder = '0', auto = false, autoValue = 0, note = '' }) {
    const shown = auto ? String(Math.round((Number(autoValue) || 0) * 100) / 100) : value;
    return (
        <div>
            <label className={labelCls}>
                {label}
                {hint && <span className="font-medium normal-case text-[#6B665A] dark:text-[#9E988A] ml-1">({hint})</span>}
                {auto && <span className="ml-1.5 px-1.5 py-px rounded bg-[#B9955B]/20 text-[#8A6B33] dark:text-[#D3B98D] text-[9px] font-extrabold tracking-wider">AUTO</span>}
            </label>
            <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#6B665A] dark:text-[#9E988A] pointer-events-none">{sym}</span>
                <input type="number" min="0" step="0.01" disabled={disabled || auto} placeholder={placeholder} value={shown}
                    onChange={(e) => onChange(e.target.value)}
                    className={`${inputCls} pl-6 ${auto ? 'bg-[#EDE6D8] dark:bg-[#22291E] font-extrabold' : disabled ? 'opacity-60 bg-[#F1EDE4] dark:bg-[#1B2117]' : ''}`} />
            </div>
            {auto && note && <p className="text-[9px] leading-tight text-[#6B665A] dark:text-[#9E988A] mt-0.5 px-0.5">{note}</p>}
        </div>
    );
}

function CustomList({ title, items, onChange, addLabel, sym }) {
    const set = (i, patch) => onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
    return (
        <div className="space-y-1.5">
            {items.map((it, i) => (
                <div key={i} className="flex gap-2 items-end">
                    <div className="flex-1">
                        <label className={labelCls}>{title} name</label>
                        <input value={it.name} maxLength={60} onChange={(e) => set(i, { name: e.target.value })} className={inputCls} placeholder="e.g. Bonus" />
                    </div>
                    <div className="w-32">
                        <label className={labelCls}>Monthly ({sym})</label>
                        <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#6B665A] dark:text-[#9E988A] pointer-events-none">{sym}</span>
                            <input type="number" min="0" step="0.01" value={it.amount} onChange={(e) => set(i, { amount: e.target.value })} className={`${inputCls} pl-6`} placeholder="0" />
                        </div>
                    </div>
                    <button type="button" onClick={() => onChange(items.filter((_, idx) => idx !== i))}
                        className="h-8 w-8 flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-500/15 cursor-pointer" aria-label="Remove">
                        <Trash2 size={14} />
                    </button>
                </div>
            ))}
            {items.length < 20 && (
                <button type="button" onClick={() => onChange([...items, { name: '', amount: '' }])}
                    className="text-[11px] font-bold text-[#B9955B] hover:underline flex items-center gap-1 cursor-pointer pt-0.5">
                    <Plus size={12} /> {addLabel}
                </button>
            )}
        </div>
    );
}

/**
 * Monthly salary form: earnings, deductions, effective date and a live full-month estimate.
 * `value` is the form object (see emptyStructure); `onChange` gets the new object.
 */
export default function SalaryStructureEditor({ value, onChange, rules, showDate = true }) {
    const set = (patch) => onChange({ ...value, ...patch });
    const est = estimate(value, rules);
    const sym = currencySymbol();
    const workDays = useOrganizationStore((s) => s.organization?.workDays);
    // Per day and per hour of the month the salary starts in (a preview; the payslip uses each month's own working days)
    const rate = ratesFromMonthly(est.gross, { month: String(value.effectiveFrom || '').slice(0, 7) || undefined, workDays, fullDayMinutes: rules?.fullDayMinutes });

    return (
        <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EDE6D8]/70 dark:bg-[#22291E] px-2.5 py-1.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232]">
                <p className="text-[11px] font-semibold text-[#3A372E] dark:text-[#D5D0C5]">
                    Enter <strong>full-month ({sym}/mo)</strong> amounts. Pay = hours worked x per-hour rate (shown below).
                </p>
                {showDate && (
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#3A372E] dark:text-[#D5D0C5] whitespace-nowrap">Effective From:</span>
                        <input type="date" value={value.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className="h-7 px-2 rounded-md border border-[#C8BFB0] dark:border-[#444F3C] bg-white dark:bg-[#141912] text-[11px] font-semibold text-[#1F1F17] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]" />
                    </div>
                )}
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/15 p-2.5 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                    Earnings — Monthly Additions ({sym}/mo)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <Money sym={sym} label="Basic Salary" hint="Base pay" value={value.basic} onChange={(v) => set({ basic: v })} />
                    <Money sym={sym} label="HRA" hint="House rent" value={value.hra} onChange={(v) => set({ hra: v })} />
                    <Money sym={sym} label="Conveyance" hint="Travel" value={value.conveyance} onChange={(v) => set({ conveyance: v })} />
                    <Money sym={sym} label="Medical" hint="Health" value={value.medical} onChange={(v) => set({ medical: v })} />
                    <Money sym={sym} label="Special Allowance" hint="Extra" value={value.specialAllowance} onChange={(v) => set({ specialAllowance: v })} />
                </div>
                <CustomList sym={sym} title="Allowance" items={value.customEarnings} onChange={(customEarnings) => set({ customEarnings })} addLabel="Add another allowance" />
            </div>

            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/15 p-2.5 space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                    Deductions — Monthly Cuts ({sym}/mo)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                        <Money sym={sym} label="PF" hint="Provident fund" value={value.pfEmployee} auto={value.pfAuto} autoValue={est.pf}
                            note={`${est.rules.pfEmployeeRate}% of basic${est.rules.pfCeilingOn ? `, up to ${formatMoney(est.rules.pfWageCeiling)}` : ''}. Full month; the payslip prorates it.`}
                            onChange={(v) => set({ pfEmployee: v })} />
                        <label className="flex items-center gap-1.5 text-[10px] font-bold text-[#3A372E] dark:text-[#D5D0C5] mt-1 px-0.5 cursor-pointer">
                            <input type="checkbox" checked={value.pfAuto} onChange={(e) => set({ pfAuto: e.target.checked })} className="accent-[#B9955B]" /> Auto-calculate
                        </label>
                    </div>
                    <div>
                        <Money sym={sym} label="ESIC" hint="State ins." value={value.esicEmployee} auto={value.esicAuto} autoValue={est.esic}
                            note={est.esicApplies ? `${est.rules.esicEmployeeRate}% of gross (gross up to ${formatMoney(est.rules.esicGrossLimit)}). Full month.` : `Not applicable: gross is above ${formatMoney(est.rules.esicGrossLimit)} (or not entered yet).`}
                            onChange={(v) => set({ esicEmployee: v })} />
                        <label className="flex items-center gap-1.5 text-[10px] font-bold text-[#3A372E] dark:text-[#D5D0C5] mt-1 px-0.5 cursor-pointer">
                            <input type="checkbox" checked={value.esicAuto} onChange={(e) => set({ esicAuto: e.target.checked })} className="accent-[#B9955B]" /> Auto-calculate
                        </label>
                    </div>
                    <Money sym={sym} label="Prof. Tax" hint="State tax" value={value.professionalTax} onChange={(v) => set({ professionalTax: v })} />
                    <Money sym={sym} label="TDS" hint="Income tax" value={value.tds} onChange={(v) => set({ tds: v })} />
                </div>
                <CustomList sym={sym} title="Deduction" items={value.customDeductions} onChange={(customDeductions) => set({ customDeductions })} addLabel="Add other deduction (loan, advance...)" />
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#C8BFB0] dark:border-[#444F3C] bg-[#EDE6D8] dark:bg-[#22291E] p-2.5 text-center">
                <div><p className="text-[10px] font-bold uppercase text-[#5C584D] dark:text-[#B8B3A7]">Gross / Month</p><p className="text-sm font-extrabold text-[#1F1F17] dark:text-[#F5F1E9] tabular-nums">{formatMoney(est.gross)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-[#5C584D] dark:text-[#B8B3A7]">Deductions</p><p className="text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">{formatMoney(est.deductions)}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-[#5C584D] dark:text-[#B8B3A7]">Net / Month</p><p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatMoney(est.net)}</p></div>
            </div>

            <div className="rounded-xl border border-[#B9955B]/50 bg-[#B9955B]/10 p-2.5">
                <div className="grid grid-cols-2 gap-2 text-center">
                    <div><p className="text-[10px] font-bold uppercase text-[#5C584D] dark:text-[#B8B3A7]">Per Day</p><p className="text-sm font-extrabold text-[#1F1F17] dark:text-[#F5F1E9] tabular-nums">{formatMoney(rate.perDay)}</p></div>
                    <div><p className="text-[10px] font-bold uppercase text-[#5C584D] dark:text-[#B8B3A7]">Per Hour</p><p className="text-sm font-extrabold text-[#1F1F17] dark:text-[#F5F1E9] tabular-nums">{formatMoney(rate.perHour)}</p></div>
                </div>
                <p className="text-[10px] text-[#5C584D] dark:text-[#B8B3A7] mt-1.5 text-center">
                    {rate.days} working days in the month (weekly offs removed) &middot; {rate.hours}h full day. Per day = gross / working days. Per hour = per day / {rate.hours}. The payslip uses each month&apos;s own working days.
                </p>
            </div>
        </div>
    );
}
