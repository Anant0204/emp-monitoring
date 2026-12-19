import React, { useState, useEffect } from 'react';
import { X, ChevronDown, UserCheck } from 'lucide-react';
import { createPortal } from 'react-dom';

const getTodayISO = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const AddManualTimeModal = ({ isOpen, onClose, onSave, employees = [], initialEmployeeId = '', initialDate = '' }) => {
    const [employeeId, setEmployeeId] = useState(initialEmployeeId || '');
    const [date, setDate] = useState(() => initialDate || getTodayISO());
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            setEmployeeId(initialEmployeeId || '');
            setDate(initialDate || getTodayISO());
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen, initialEmployeeId, initialDate]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!employeeId || !date || submitting) return;

        setSubmitting(true);
        try {
            await onSave({
                employeeId,
                startDate: date,
                startTime: '09:00 AM',
                endDate: date,
                endTime: '05:00 PM',
                type: 'Regular',
            });
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <form
                onSubmit={handleSubmit}
                className="bg-[#FBF9F5] dark:bg-[#1E2419] rounded-2xl w-full max-w-[440px] shadow-2xl border border-[#D6CDBC] dark:border-[#384232] flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5DED2] dark:border-[#384232]">
                    <div className="flex items-center gap-2.5">
                        <UserCheck size={20} className="text-[#B9955B]" />
                        <h3 className="text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">
                            Mark Daily Attendance
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-[#777367] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-5 overflow-y-auto">
                    <div className="space-y-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[#5C584D] dark:text-[#B8B3A7]">
                            Employee
                        </label>
                        <div className="relative">
                            <select
                                required
                                className="w-full h-11 pl-3.5 pr-10 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white dark:bg-[#252B20] text-sm text-[#29291F] dark:text-[#F5F1E9] font-medium appearance-none focus:border-[#B9955B] outline-none transition-all"
                                value={employeeId}
                                onChange={(e) => setEmployeeId(e.target.value)}
                            >
                                <option value="">Select employee...</option>
                                {employees.map((emp) => (
                                    <option key={emp.id} value={emp.id}>
                                        {emp.fullName || emp.name}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" size={18} />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-xs font-bold uppercase tracking-wider text-[#5C584D] dark:text-[#B8B3A7]">
                            Date
                        </label>
                        <div className="relative">
                            <input
                                type="date"
                                required
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className="w-full h-11 pl-3.5 pr-3.5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white dark:bg-[#252B20] text-sm text-[#29291F] dark:text-[#F5F1E9] font-medium focus:border-[#B9955B] outline-none transition-all"
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-[#E5DED2] dark:border-[#384232] flex justify-end gap-3 bg-[#F5F1E9] dark:bg-[#1A2016] rounded-b-2xl">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitting}
                        className="px-5 py-2 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[#5C584D] dark:text-[#B8B3A7] font-semibold text-xs uppercase tracking-wider hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-all cursor-pointer disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={!employeeId || !date || submitting}
                        className="px-5 py-2 rounded-xl bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-warm-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {submitting ? 'Marking...' : 'Mark Attendance'}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
};
