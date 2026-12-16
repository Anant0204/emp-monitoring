import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, Check } from 'lucide-react';
import { useUserStore } from '../../store/userStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { cn } from '../../utils/cn';

export function AddOrgGroupModal({ isOpen, onClose, initialGroup = null }) {
    const { users, addOrgGroup, updateOrgGroup, isOrgGroupNameUnique, fetchUsers } = useUserStore();
    const { employees: liveEmployees = [] } = useRealTime();
    const [form, setForm] = useState({ name: '', description: '', managerId: null, employees: [] });
    const [empSearch, setEmpSearch] = useState('');
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (isOpen && users.length === 0) {
            fetchUsers();
        }
    }, [isOpen, users.length, fetchUsers]);

    useEffect(() => {
        if (isOpen) {
            if (initialGroup) {
                setForm({
                    name: initialGroup.name || '',
                    description: initialGroup.description || '',
                    managerId: initialGroup.managerId ?? null,
                    employees: Array.isArray(initialGroup.employees) ? initialGroup.employees : [],
                });
            } else {
                setForm({ name: '', description: '', managerId: null, employees: [] });
            }
            setEmpSearch('');
            setErrors({});
        }
    }, [isOpen, initialGroup]);

    const memberCandidates = useMemo(() => {
        const source = liveEmployees.length > 0 ? liveEmployees : users;
        const seen = new Set();
        return source
            .map((item) => ({
                id: item.id,
                name: item.fullName || item.name || item.email,
                email: item.email || '',
                role: (item.user?.role || item.role || 'employee').toLowerCase(),
            }))
            .filter((item) => {
                if (!item.id || seen.has(item.id)) return false;
                seen.add(item.id);
                return true;
            });
    }, [liveEmployees, users]);

    const filteredMembers = useMemo(() => {
        const q = empSearch.trim().toLowerCase();
        if (!q) return memberCandidates;
        return memberCandidates.filter(
            (m) => m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q) || m.role.includes(q)
        );
    }, [memberCandidates, empSearch]);

    if (!isOpen) return null;

    const validate = () => {
        const errs = {};
        if (!form.name.trim()) errs.name = 'Org group name is required.';
        else if (!isOrgGroupNameUnique(form.name, initialGroup?.id)) errs.name = 'This name is already taken.';
        return errs;
    };

    const handleSave = () => {
        const errs = validate();
        if (Object.keys(errs).length) { setErrors(errs); return; }
        const payload = {
            name: form.name.trim(),
            description: form.description.trim(),
            managerId: form.managerId,
            employees: form.employees,
        };
        if (initialGroup?.id) {
            updateOrgGroup(initialGroup.id, payload);
        } else {
            addOrgGroup(payload);
        }
        setForm({ name: '', description: '', managerId: null, employees: [] });
        setEmpSearch('');
        setErrors({});
        onClose();
    };

    const toggleMember = (id) => {
        setForm((prev) => ({
            ...prev,
            employees: prev.employees.includes(id)
                ? prev.employees.filter((eId) => eId !== id)
                : [...prev.employees, id],
        }));
    };

    const inputClass = (err) => cn('w-full h-11 px-4 rounded-xl border-2 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none transition-all', err ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700 focus:border-primary-500');
    const managers = memberCandidates.filter((u) => u.role === 'admin' || u.role === 'manager');

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-300" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-7 pt-6 pb-5 shrink-0">
                    <h2 className="text-lg font-black text-slate-900 dark:text-white">{initialGroup ? 'Edit Org Group' : 'Add Org Group'}</h2>
                    <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"><X size={18} /></button>
                </div>

                <div className="flex-1 overflow-y-auto px-7 pb-4 space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-xs font-black text-slate-700 dark:text-slate-300">Org Group Name <span className="text-rose-500">*</span></label>
                        <input type="text" placeholder="Enter group name" value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setErrors({ ...errors, name: undefined }); }}
                            className={inputClass(errors.name)} />
                        {errors.name && <p className="text-xs font-bold text-rose-500">{errors.name}</p>}
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-black text-slate-700 dark:text-slate-300">Description <span className="text-slate-400 font-medium">(optional)</span></label>
                        <textarea placeholder="Enter description..." rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
                            className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-primary-500 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none transition-all resize-none" />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-black text-slate-700 dark:text-slate-300">Manager <span className="text-slate-400 font-medium">(optional)</span></label>
                        <div className="relative">
                            <select value={form.managerId ?? ''} onChange={(e) => setForm({ ...form, managerId: e.target.value || null })}
                                className="w-full h-11 pl-4 pr-8 rounded-xl border-2 border-slate-200 dark:border-slate-700 focus:border-primary-500 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 outline-none appearance-none transition-all">
                                <option value="">No manager</option>
                                {managers.map((u) => (<option key={u.id} value={u.id}>{u.name}</option>))}
                            </select>
                            <svg className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9" /></svg>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-black text-slate-700 dark:text-slate-300">
                                Add Employees & Managers <span className="text-slate-400 font-medium">({form.employees.length} selected)</span>
                            </label>
                            {memberCandidates.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setForm((prev) => ({
                                        ...prev,
                                        employees: prev.employees.length === memberCandidates.length ? [] : memberCandidates.map((m) => m.id),
                                    }))}
                                    className="text-[11px] font-bold text-primary-600 dark:text-primary-400 hover:underline"
                                >
                                    {form.employees.length === memberCandidates.length ? 'Clear all' : 'Select all'}
                                </button>
                            )}
                        </div>
                        <div className="relative">
                            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search employees or managers..."
                                value={empSearch}
                                onChange={(e) => setEmpSearch(e.target.value)}
                                className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-primary-500"
                            />
                        </div>
                        <div className="max-h-40 overflow-y-auto rounded-xl border-2 border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredMembers.length === 0 ? (
                                <div className="p-3 text-xs font-medium text-slate-400 text-center">No matching employees or managers found.</div>
                            ) : (
                                filteredMembers.map((member) => {
                                    const checked = form.employees.includes(member.id);
                                    return (
                                        <label
                                            key={member.id}
                                            className={cn(
                                                'flex items-center justify-between px-3 py-2 cursor-pointer transition-colors text-xs',
                                                checked ? 'bg-primary-50/60 dark:bg-primary-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                            )}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleMember(member.id)}
                                                    className="sr-only"
                                                />
                                                <span className={cn(
                                                    'h-4 w-4 rounded flex items-center justify-center border shrink-0 transition-colors',
                                                    checked
                                                        ? 'bg-[#30382B] dark:bg-[#B9955B] border-transparent text-white'
                                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                                )}>
                                                    {checked && <Check size={11} strokeWidth={3} />}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{member.name}</p>
                                                    {member.email && <p className="text-[10px] text-slate-400 truncate">{member.email}</p>}
                                                </div>
                                            </div>
                                            <span className="ml-2 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                                {member.role}
                                            </span>
                                        </label>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-3 px-7 py-5 shrink-0 bg-slate-50/70 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 rounded-b-[2rem]">
                    <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">Cancel</button>
                    <button onClick={handleSave} className="px-6 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-warm-xs dark:shadow-none">
                        {initialGroup ? 'Save Changes' : 'Create Group'}
                    </button>
                </div>
            </div>
        </div>
    );
}
