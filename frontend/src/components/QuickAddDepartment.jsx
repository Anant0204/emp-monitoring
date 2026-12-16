import React, { useState, useRef, useEffect } from 'react';
import { Plus, X, Loader2, Building2 } from 'lucide-react';
import { useTeamStore } from '../store/teamStore';

/**
 * Inline quick-add bar for creating a new Department / Team directly inside employee modals.
 */
export function QuickAddDepartment({ onCreated, onCancel, variant = 'default' }) {
    const { addTeam } = useTeamStore();
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const inputRef = useRef(null);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const handleCreate = async () => {
        const trimmed = name.trim();
        if (trimmed.length < 2) {
            setError('Please enter at least 2 characters.');
            inputRef.current?.focus();
            return;
        }
        if (saving) return;

        setSaving(true);
        setError('');
        try {
            const res = await addTeam({ name: trimmed });
            const createdTeam = res?.data;
            setName('');
            if (onCreated) onCreated(createdTeam);
        } catch (err) {
            const msg = err?.response?.data?.message || err?.userMessage || err?.message || 'Failed to create department.';
            setError(msg);
        } finally {
            setSaving(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleCreate();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (!saving && onCancel) onCancel();
        }
    };

    const isWarm = variant === 'warm';

    return (
        <div
            className={
                isWarm
                    ? 'p-3 rounded-xl border border-[#B9955B]/40 bg-[#FAF8F5] dark:bg-[#1E2419]/80 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150'
                    : 'p-3 rounded-2xl border border-primary-200 dark:border-primary-900/50 bg-primary-50/40 dark:bg-primary-950/20 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150'
            }
        >
            <div className="flex items-center justify-between">
                <span
                    className={
                        isWarm
                            ? 'text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] flex items-center gap-1'
                            : 'text-[10px] font-black uppercase tracking-wider text-primary-700 dark:text-primary-400 flex items-center gap-1'
                    }
                >
                    <Building2 size={11} />
                    New Department / Team
                </span>
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={saving}
                    title="Cancel"
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                    <X size={14} />
                </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                    ref={inputRef}
                    type="text"
                    value={name}
                    maxLength={80}
                    disabled={saving}
                    onChange={(e) => {
                        setName(e.target.value);
                        if (error) setError('');
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="e.g. Sales, Marketing, Graphic Design..."
                    className={
                        isWarm
                            ? 'flex-1 h-9 px-3 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white dark:bg-[#252B20] text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] transition-all disabled:opacity-60'
                            : 'flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-primary-500 transition-all disabled:opacity-60'
                    }
                />
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={handleCreate}
                        disabled={saving || !name.trim()}
                        className={
                            isWarm
                                ? 'h-9 px-3.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white dark:text-[#1E2419] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50'
                                : 'h-9 px-3.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50'
                        }
                    >
                        {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                        <span>{saving ? 'Adding...' : 'Add'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={saving}
                        className={
                            isWarm
                                ? 'h-9 px-3 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-bold text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EAE2D3] dark:hover:bg-[#2A3324] transition-all cursor-pointer disabled:opacity-50'
                                : 'h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50'
                        }
                    >
                        Cancel
                    </button>
                </div>
            </div>

            {error && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 px-0.5">
                    {error}
                </p>
            )}
        </div>
    );
}
