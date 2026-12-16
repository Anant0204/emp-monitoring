import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, Loader2, BellRing } from 'lucide-react';
import alertService from '../services/alertService';
import { useToast } from '../context/ToastContext';
import { useRealTime } from '../hooks/RealTimeContext';

const ALERT_TYPE_OPTIONS = [
    {
        value: 'Continuous Idle Time',
        label: 'Idle Time Alert',
        defaultName: 'Excessive Idle Alert',
        category: 'activity',
        hint: 'Triggers when an employee stays inactive for 30+ continuous minutes.',
    },
    {
        value: 'Late Clock-In',
        label: 'Late Clock-In Alert',
        defaultName: 'Late Clock-In Alert',
        category: 'attendance',
        hint: 'Triggers when an employee clocks in 15+ minutes after shift start.',
    },
    {
        value: 'Prohibited Application',
        label: 'Prohibited App / Website',
        defaultName: 'Prohibited App Alert',
        category: 'security',
        hint: 'Triggers when a blocked app or website is opened.',
    },
    {
        value: 'Productivity Threshold',
        label: 'Low Productivity Alert',
        defaultName: 'Low Productivity Alert',
        category: 'activity',
        hint: 'Triggers when daily productivity drops below 50%.',
    },
    {
        value: 'Manual Time Entry',
        label: 'Manual Attendance / Time',
        defaultName: 'Manual Time Entry Alert',
        category: 'attendance',
        hint: 'Triggers when manual attendance or time is logged.',
    },
];

export function CreateAlertModal({ isOpen, onClose, onSuccess }) {
    const { toast } = useToast();
    const { teams = [] } = useRealTime() || {};

    const [alertType, setAlertType] = useState(ALERT_TYPE_OPTIONS[0].value);
    const [name, setName] = useState(ALERT_TYPE_OPTIONS[0].defaultName);
    const [isNameEdited, setIsNameEdited] = useState(false);
    const [scope, setScope] = useState('All Employees');
    const [isSaving, setIsSaving] = useState(false);

    const selectedOption = useMemo(
        () => ALERT_TYPE_OPTIONS.find(opt => opt.value === alertType) || ALERT_TYPE_OPTIONS[0],
        [alertType]
    );

    const scopeOptions = useMemo(() => {
        const teamNames = Array.isArray(teams) ? teams.map(t => t.name).filter(Boolean) : [];
        return Array.from(new Set(['All Employees', ...teamNames]));
    }, [teams]);

    useEffect(() => {
        if (!isOpen) return;
        setAlertType(ALERT_TYPE_OPTIONS[0].value);
        setName(ALERT_TYPE_OPTIONS[0].defaultName);
        setIsNameEdited(false);
        setScope('All Employees');
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const handleTypeChange = (nextValue) => {
        setAlertType(nextValue);
        const opt = ALERT_TYPE_OPTIONS.find(o => o.value === nextValue);
        if (opt && !isNameEdited) {
            setName(opt.defaultName);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName || isSaving) return;

        setIsSaving(true);
        try {
            await alertService.createAlertRule({
                name: trimmedName,
                type: selectedOption.category,
                trigger: selectedOption.value,
                scope,
            });

            if (toast?.success) {
                toast.success(`Alert rule "${trimmedName}" created!`);
            }
            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error('Failed to create alert rule:', error);
            const msg = error.response?.data?.message || error.message || 'Failed to create alert rule';
            if (toast?.error) {
                toast.error(msg);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const modalContent = (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="absolute inset-0" onClick={onClose} />

            <div className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-[#FAF8F5] dark:bg-[#252B20] rounded-3xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-[#E5DED2] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 shrink-0">
                    <div className="flex items-center gap-2.5">
                        <BellRing size={18} className="text-[#B9955B]" />
                        <div>
                            <h2 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                                Create Alert Rule
                            </h2>
                            <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                                Get notified automatically when a rule is triggered
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        title="Close"
                        className="w-8 h-8 rounded-xl bg-[#EEE8DD] hover:bg-[#E5DDCF] dark:bg-[#1E2419] dark:hover:bg-[#2A3324] text-[#777367] hover:text-[#29291F] dark:text-[#B8B3A7] dark:hover:text-[#F5F1E9] flex items-center justify-center transition cursor-pointer"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
                    <div className="p-6 space-y-5 overflow-y-auto">
                        {/* Alert Type */}
                        <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                                What should trigger this alert?
                            </label>
                            <div className="relative">
                                <select
                                    value={alertType}
                                    onChange={(e) => handleTypeChange(e.target.value)}
                                    className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-4 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition appearance-none cursor-pointer"
                                >
                                    {ALERT_TYPE_OPTIONS.map(opt => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#777367] dark:text-[#B8B3A7] pointer-events-none" />
                            </div>
                            <p className="text-[11px] text-[#5C584D] dark:text-[#B8B3A7] bg-[#EEE8DD]/60 dark:bg-[#1E2419]/60 px-3 py-2 rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                                {selectedOption.hint}
                            </p>
                        </div>

                        {/* Rule Name */}
                        <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                                Alert Name
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => {
                                    setName(e.target.value);
                                    setIsNameEdited(true);
                                }}
                                placeholder="e.g. Excessive Idle Alert"
                                className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-4 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition"
                            />
                        </div>

                        {/* Scope */}
                        <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                                Apply To
                            </label>
                            <div className="relative">
                                <select
                                    value={scope}
                                    onChange={(e) => setScope(e.target.value)}
                                    className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-4 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition appearance-none cursor-pointer"
                                >
                                    {scopeOptions.map(sc => (
                                        <option key={sc} value={sc}>{sc}</option>
                                    ))}
                                </select>
                                <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#777367] dark:text-[#B8B3A7] pointer-events-none" />
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-4 bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-end gap-3 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSaving}
                            className="px-5 py-2 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EAE2D3] dark:hover:bg-[#1E2419] text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || isSaving}
                            className={`px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition shadow-warm-sm cursor-pointer flex items-center gap-2 ${
                                name.trim() && !isSaving
                                    ? 'bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] dark:bg-[#B9955B] dark:hover:bg-[#C9A86B] dark:text-[#1E2419]'
                                    : 'bg-[#E5DED2] dark:bg-[#384232] text-[#777367] dark:text-[#6E7569] cursor-not-allowed'
                            }`}
                        >
                            {isSaving && <Loader2 size={14} className="animate-spin text-[#D3B98D]" />}
                            <span>Save Alert</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
}

export default CreateAlertModal;
