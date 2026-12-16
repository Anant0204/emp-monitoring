import React, { useState } from 'react';
import { X, Plus, Check } from 'lucide-react';
import { useUserStore, ALL_FEATURES, ALL_PERMISSIONS } from '../../store/userStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { cn } from '../../utils/cn';

const SCOPE_FIELDS = ['employees', 'teams', 'projects', 'orgGroups'];

function WizardStepper({ steps, current }) {
    return (
        <div className="flex items-center gap-2 mb-6">
            {steps.map((s, i) => (
                <React.Fragment key={s}>
                    {i > 0 && <svg width="16" height="2" viewBox="0 0 16 2"><rect width="16" height="2" rx="1" fill={i < current ? '#7c3aed' : '#e2e8f0'} /></svg>}
                    <div className="flex items-center gap-2">
                        <div className={cn('h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-black transition-all border-2',
                            i + 1 < current ? 'bg-[#30382B] dark:bg-[#B9955B] border-primary-600 text-white'
                                : i + 1 === current ? 'bg-white dark:bg-slate-900 border-primary-600 text-primary-600'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400')}>
                            {i + 1 < current ? <Check size={12} strokeWidth={3} /> : i + 1}
                        </div>
                        <span className={cn('text-xs font-bold', i + 1 === current ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400')}>{s}</span>
                    </div>
                </React.Fragment>
            ))}
        </div>
    );
}

function ScopeModal({ scope, onChange, onClose }) {
    const [local, setLocal] = useState({ ...scope });
    const { employees = [], teams = [], projects = [] } = useRealTime();
    const { orgGroups = [] } = useUserStore();

    const getFieldList = (field) => {
        if (field === 'employees') return employees.map((e) => ({ id: e.id, label: e.fullName || e.name }));
        if (field === 'teams') return teams.map((t) => ({ id: t.id, label: t.name }));
        if (field === 'projects') return projects.map((p) => ({ id: p.id, label: p.name }));
        return orgGroups.map((g) => ({ id: g.id, label: g.name }));
    };

    const toggleItem = (field, id) => {
        const current = Array.isArray(local[field]) ? local[field] : [];
        const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
        setLocal((prev) => ({ ...prev, [field]: next }));
    };

    return (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 max-h-[85vh] overflow-y-auto animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-4">Set Scope</h3>
                <div className="space-y-4">
                    {SCOPE_FIELDS.map((field) => {
                        const isAll = local[field] === 'all';
                        const items = getFieldList(field);
                        const selectedIds = Array.isArray(local[field]) ? local[field] : [];
                        return (
                            <div key={field} className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 capitalize">{field.replace('orgGroups', 'Org Groups')}</label>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setLocal({ ...local, [field]: 'all' })}
                                        className={cn('flex-1 py-2 rounded-xl text-xs font-black capitalize border-2 transition-all',
                                            isAll ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-primary-300')}
                                    >
                                        All
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setLocal({ ...local, [field]: Array.isArray(local[field]) ? local[field] : [] })}
                                        className={cn('flex-1 py-2 rounded-xl text-xs font-black border-2 transition-all',
                                            !isAll ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-primary-300')}
                                    >
                                        Specific ({selectedIds.length})
                                    </button>
                                </div>
                                {!isAll && (
                                    <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                                        {items.length === 0 ? (
                                            <p className="p-2.5 text-xs text-slate-400 text-center">No items available.</p>
                                        ) : (
                                            items.map((item) => {
                                                const checked = selectedIds.includes(item.id);
                                                return (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={() => toggleItem(field, item.id)}
                                                        className={cn('w-full flex items-center justify-between px-3 py-1.5 text-xs font-bold text-left', checked ? 'bg-primary-50/60 dark:bg-primary-950/30 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')}
                                                    >
                                                        <span className="truncate">{item.label}</span>
                                                        {checked && <Check size={12} className="text-primary-600 shrink-0" />}
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
                <div className="flex gap-3 mt-6">
                    <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">Cancel</button>
                    <button type="button" onClick={() => { onChange(local); onClose(); }} className="flex-1 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black hover:scale-[1.02] active:scale-95 transition-all">Apply</button>
                </div>
            </div>
        </div>
    );
}

const BLANK_FORM = {
    name: '', email: '',
    scope: { employees: 'all', teams: 'all', projects: 'all', orgGroups: 'all' },
    features: [],
    permissions: {},
};

export function AddManagerWizard({ isOpen, onClose }) {
    const { addUser } = useUserStore();
    const [step, setStep] = useState(1);
    const [form, setForm] = useState({ ...BLANK_FORM, features: [], permissions: {} });
    const [errors, setErrors] = useState({});
    const [scopeOpen, setScopeOpen] = useState(false);

    if (!isOpen) return null;

    const STEPS = ['General', 'Add Features', 'Enable Permissions'];

    const validateStep1 = () => {
        const errs = {};
        if (!form.name.trim()) errs.name = 'Name is required.';
        if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Valid email required.';
        return errs;
    };

    const handleNext = () => {
        if (step === 1) {
            const errs = validateStep1();
            if (Object.keys(errs).length) { setErrors(errs); return; }
            setErrors({});
        }
        setStep((s) => Math.min(s + 1, 3));
    };

    const handleBack = () => setStep((s) => Math.max(s - 1, 1));

    const handleSave = async () => {
        const result = await addUser({
            name: form.name.trim(), email: form.email.trim(),
            role: 'manager', loginType: 'email',
            features: form.features.length === ALL_FEATURES.length ? 'all' : form.features,
            scope: form.scope, permissions: form.permissions,
        });
        if (result?.error) {
            setErrors({ email: result.error });
            setStep(1);
            return;
        }
        handleClose();
    };

    const handleClose = () => {
        setForm({ ...BLANK_FORM, features: [], permissions: {} });
        setStep(1);
        setErrors({});
        onClose();
    };

    const toggleFeature = (id) => {
        setForm((f) => ({
            ...f, features: f.features.includes(id) ? f.features.filter((x) => x !== id) : [...f.features, id],
        }));
    };

    const togglePermission = (id) => {
        setForm((f) => ({ ...f, permissions: { ...f.permissions, [id]: !f.permissions[id] } }));
    };

    const canNextStep2 = form.features.length > 0;
    const inputClass = (err) => cn('w-full h-11 px-4 rounded-xl border-2 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none transition-all', err ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700 focus:border-primary-500');

    return (
        <>
            <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={handleClose}>
                <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300" onClick={(e) => e.stopPropagation()}>
                    {/* Header */}
                    <div className="flex items-center justify-between px-7 pt-6 pb-4 shrink-0">
                        <h2 className="text-lg font-black text-slate-900 dark:text-white">Add New Manager</h2>
                        <button onClick={handleClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={18} /></button>
                    </div>

                    {/* Stepper */}
                    <div className="px-7 pb-2 shrink-0">
                        <WizardStepper steps={STEPS} current={step} />
                    </div>

                    {/* Body */}
                    <div className="flex-1 overflow-y-auto px-7 pb-6 space-y-5">
                        {step === 1 && (
                            <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-200">
                                <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/30">
                                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">ℹ In Scope section select which employees, teams, projects, and org groups this manager will be able to see.</p>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">Name</label>
                                    <input type="text" placeholder="Enter Manager Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass(errors.name)} />
                                    {errors.name && <p className="text-xs font-bold text-rose-500">{errors.name}</p>}
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">Email</label>
                                    <input type="email" placeholder="mail@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass(errors.email)} />
                                    {errors.email && <p className="text-xs font-bold text-rose-500">{errors.email}</p>}
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">Scope</label>
                                    <div className="p-3 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 min-h-[56px] space-y-2">
                                        {Object.entries(form.scope).some(([, v]) => v !== 'all') && (
                                            <div className="flex flex-wrap gap-2 mb-2">
                                                {Object.entries(form.scope).map(([k, v]) => (
                                                    <span key={k} className="px-2.5 py-1 rounded-full text-[10px] font-black bg-primary-100 dark:bg-primary-950/40 text-primary-700 dark:text-primary-400 capitalize">
                                                        {k}: {v}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                        <button onClick={() => setScopeOpen(true)} className="flex items-center gap-1.5 text-xs font-black text-primary-700 dark:text-primary-400 border border-primary-300 dark:border-primary-700 px-3 py-1.5 rounded-xl hover:bg-primary-50 dark:hover:bg-primary-950/30 transition-all">
                                            <Plus size={12} strokeWidth={3} /> Add scope
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {step === 2 && (
                            <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Select the features this manager can access:</p>
                                {ALL_FEATURES.map((f) => (
                                    <label key={f.id} className={cn('flex items-center gap-3 px-4 py-3 rounded-xl border-2 cursor-pointer transition-all',
                                        form.features.includes(f.id) ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40' : 'border-slate-200 dark:border-slate-700 hover:border-primary-300')}>
                                        <div className={cn('h-4 w-4 rounded border-2 flex items-center justify-center shrink-0 transition-all',
                                            form.features.includes(f.id) ? 'bg-[#30382B] dark:bg-[#B9955B] border-primary-600' : 'border-slate-300 dark:border-slate-600')}
                                            onClick={() => toggleFeature(f.id)}>
                                            {form.features.includes(f.id) && <Check size={10} color="white" strokeWidth={3} />}
                                        </div>
                                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{f.label}</span>
                                    </label>
                                ))}
                            </div>
                        )}

                        {step === 3 && (
                            <div className="space-y-3 animate-in fade-in slide-in-from-right-4 duration-200">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Set management permissions:</p>
                                {ALL_PERMISSIONS.map((p) => (
                                    <label key={p.id} className={cn('flex items-center gap-3 px-4 py-3 rounded-xl border-2 cursor-pointer transition-all',
                                        form.permissions[p.id] ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40' : 'border-slate-200 dark:border-slate-700 hover:border-primary-300')}>
                                        <div className={cn('h-4 w-4 rounded border-2 flex items-center justify-center shrink-0 transition-all',
                                            form.permissions[p.id] ? 'bg-[#30382B] dark:bg-[#B9955B] border-primary-600' : 'border-slate-300 dark:border-slate-600')}
                                            onClick={() => togglePermission(p.id)}>
                                            {form.permissions[p.id] && <Check size={10} color="white" strokeWidth={3} />}
                                        </div>
                                        <span className="text-sm font-bold text-slate-700 dark:text-slate-300">{p.label}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-3 px-7 py-5 shrink-0 bg-slate-50/70 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 rounded-b-[2rem]">
                        <button onClick={step === 1 ? handleClose : handleBack} className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">
                            {step === 1 ? 'Cancel' : 'Back'}
                        </button>
                        {step < 3 ? (
                            <button onClick={handleNext} disabled={step === 2 && !canNextStep2} className="px-6 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black uppercase tracking-widest disabled:opacity-40 hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-warm-xs dark:shadow-none">
                                Next Step
                            </button>
                        ) : (
                            <button onClick={handleSave} className="px-6 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-warm-xs dark:shadow-none">
                                Save
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {scopeOpen && (
                <ScopeModal scope={form.scope} onChange={(s) => setForm({ ...form, scope: s })} onClose={() => setScopeOpen(false)} />
            )}
        </>
    );
}
