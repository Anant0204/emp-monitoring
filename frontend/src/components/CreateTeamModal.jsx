import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Users, Search, Check } from 'lucide-react';

export function CreateTeamModal({ isOpen, onClose, onCreateTeam, initialData, employees = [] }) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (initialData) {
            setName(initialData.name || '');
            setDescription(initialData.description || '');
            const preselected = (employees || [])
                .filter((e) => String(e.teamId || '') === String(initialData.id))
                .map((e) => e.id);
            setSelectedEmployeeIds(preselected);
        } else {
            setName('');
            setDescription('');
            setSelectedEmployeeIds([]);
        }
        setEmployeeSearch('');
    }, [initialData, isOpen, employees]);

    const assignableEmployees = useMemo(() => {
        return (employees || []).filter((emp) => {
            const role = (emp.role || emp.user?.role || '').toUpperCase();
            const status = (emp.status || '').toUpperCase();
            return role !== 'ADMIN' && status !== 'DEACTIVATED';
        });
    }, [employees]);

    const filteredEmployees = useMemo(() => {
        const q = employeeSearch.trim().toLowerCase();
        if (!q) return assignableEmployees;
        return assignableEmployees.filter((emp) => {
            const empName = (emp.fullName || emp.name || '').toLowerCase();
            const email = (emp.email || '').toLowerCase();
            const speciality = (emp.speciality || '').toLowerCase();
            const role = (emp.role || '').toLowerCase();
            return empName.includes(q) || email.includes(q) || speciality.includes(q) || role.includes(q);
        });
    }, [assignableEmployees, employeeSearch]);

    // Close on Escape key
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && !isSubmitting) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, isSubmitting]);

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

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName || isSubmitting) return;
        
        setIsSubmitting(true);
        try {
            await onCreateTeam({ name: trimmedName, description, employeeIds: selectedEmployeeIds });
            setName('');
            setDescription('');
            setSelectedEmployeeIds([]);
            onClose();
        } catch (err) {
            console.error('Failed to submit team:', err);
        } finally {
            setIsSubmitting(false);
        }
    };

    const modalContent = (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
            {/* Backdrop click area */}
            <div className="absolute inset-0" onClick={() => { if (!isSubmitting) onClose(); }} />

            {/* Modal Card */}
            <div 
                className="relative w-full max-w-lg max-h-[85vh] flex flex-col bg-[#FAF8F5] dark:bg-[#252B20] rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-in zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-3.5 border-b border-[#E5DED2] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/50 dark:bg-[#1E2419]/50 shrink-0">
                    <div>
                        <h2 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                            {initialData ? 'Edit Team' : 'Create New Team'}
                        </h2>
                        <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                            {initialData ? 'Update team specifications and assignments' : 'Configure a new organizational unit for employees'}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={isSubmitting}
                        title="Close"
                        className="w-7 h-7 rounded-lg bg-[#EEE8DD] hover:bg-[#E5DDCF] dark:bg-[#1E2419] dark:hover:bg-[#2A3324] text-[#777367] hover:text-[#29291F] dark:text-[#B8B3A7] dark:hover:text-[#F5F1E9] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    >
                        <X size={15} />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                    <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
                        <div className="space-y-1">
                            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                                Team Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Design System, Backend Engineering"
                                required
                                disabled={isSubmitting}
                                className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-3.5 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition placeholder:text-[#777367] dark:placeholder:text-[#6E7569] disabled:opacity-60"
                            />
                        </div>

                        <div className="space-y-1">
                            <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                                Team Description
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Describe the team's core responsibilities and focus areas..."
                                rows={2}
                                disabled={isSubmitting}
                                className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-3.5 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition placeholder:text-[#777367] dark:placeholder:text-[#6E7569] resize-none disabled:opacity-60"
                            />
                        </div>

                        {/* Add / Assign Employees with Speciality */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] flex items-center gap-1.5">
                                    <Users size={12} className="text-[#B9955B]" />
                                    Add Employees ({selectedEmployeeIds.length} Selected)
                                </label>
                                {assignableEmployees.length > 0 && (
                                    <div className="flex items-center gap-2 text-[10px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedEmployeeIds(assignableEmployees.map((e) => e.id))}
                                            className="text-[#B9955B] hover:underline cursor-pointer"
                                        >
                                            Select All
                                        </button>
                                        {selectedEmployeeIds.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedEmployeeIds([])}
                                                className="text-[#A84B4B] hover:underline cursor-pointer"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {assignableEmployees.length > 0 ? (
                                <div className="bg-[#F5F1E9] dark:bg-[#1E2419] rounded-xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden">
                                    <div className="relative border-b border-[#D6CDBC] dark:border-[#384232]">
                                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" />
                                        <input
                                            type="text"
                                            value={employeeSearch}
                                            onChange={(e) => setEmployeeSearch(e.target.value)}
                                            placeholder="Search by name, email, or speciality..."
                                            className="w-full bg-transparent pl-8 pr-3 py-2 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none"
                                        />
                                    </div>
                                    <div className="max-h-32 overflow-y-auto divide-y divide-[#D6CDBC]/50 dark:divide-[#384232]/50">
                                        {filteredEmployees.length === 0 ? (
                                            <p className="text-xs text-[#777367] italic p-3 text-center">No matching employees found</p>
                                        ) : (
                                            filteredEmployees.map((emp) => {
                                                const isSelected = selectedEmployeeIds.includes(emp.id);
                                                return (
                                                    <button
                                                        key={emp.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedEmployeeIds((prev) =>
                                                                prev.includes(emp.id)
                                                                    ? prev.filter((id) => id !== emp.id)
                                                                    : [...prev, emp.id]
                                                            );
                                                        }}
                                                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                                                            isSelected
                                                                ? 'bg-[#30382B]/10 dark:bg-[#B9955B]/15'
                                                                : 'hover:bg-[#EEE8DD]/60 dark:hover:bg-[#252B20]'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                            <div className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                                                                isSelected
                                                                    ? 'border-[#30382B] bg-[#30382B] dark:border-[#B9955B] dark:bg-[#B9955B]'
                                                                    : 'border-[#777367]'
                                                            }`}>
                                                                {isSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                        {emp.fullName || emp.name}
                                                                    </span>
                                                                    {emp.speciality && (
                                                                        <span className="px-1.5 py-0.2 rounded bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D] border border-[#B9955B]/25 text-[9px] font-bold truncate max-w-[170px]">
                                                                            {emp.speciality}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                                                    {[emp.role || 'EMPLOYEE', emp.email].filter(Boolean).join(' · ')}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-[#777367] italic">No assignable employees available.</p>
                            )}
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-6 py-3 bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-end gap-2.5 shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isSubmitting}
                            className="px-4 py-2 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EAE2D3] dark:hover:bg-[#1E2419] text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={!name.trim() || isSubmitting}
                            className={`px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition shadow-warm-sm cursor-pointer flex items-center gap-2 ${
                                name.trim() && !isSubmitting
                                    ? 'bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] dark:bg-[#B9955B] dark:hover:bg-[#C9A86B] dark:text-[#1E2419]'
                                    : 'bg-[#E5DED2] dark:bg-[#384232] text-[#777367] dark:text-[#6E7569] cursor-not-allowed'
                            }`}
                        >
                            {isSubmitting && <Loader2 size={14} className="animate-spin text-[#D3B98D]" />}
                            <span>{initialData ? 'Save Changes' : 'Create Team'}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
}
