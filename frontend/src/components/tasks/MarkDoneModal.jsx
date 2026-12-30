import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckSquare } from 'lucide-react';

/** In-page confirmation before an employee marks a task done in Quality Assurance. */
export function MarkDoneModal({ task, timeSpent, onClose, onConfirm }) {
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        document.body.style.overflow = task ? 'hidden' : 'unset';
        return () => { document.body.style.overflow = 'unset'; };
    }, [task]);

    if (!task) return null;

    const confirm = async () => {
        setSaving(true);
        try { await onConfirm(task); } finally { setSaving(false); onClose(); }
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4" onClick={saving ? undefined : onClose}>
            <div onClick={(e) => e.stopPropagation()} className="bg-[#FBF9F5] dark:bg-[#1C2419] rounded-[2rem] p-6 sm:p-7 w-full max-w-md shadow-2xl border border-[#D6CDBC] dark:border-[#384232] text-left">
                <div className="flex justify-between items-start mb-4 pb-3.5 border-b border-[#D6CDBC]/60 dark:border-[#384232]">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center shrink-0">
                            <CheckSquare size={20} strokeWidth={2.5} />
                        </div>
                        <div>
                            <h3 className="font-serif text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Mark task as done?</h3>
                            <p className="text-xs text-[#777367] dark:text-[#A8A295] mt-0.5 font-medium">Please confirm the work is fully finished</p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={saving} className="p-2 hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] text-[#777367] rounded-xl cursor-pointer"><X size={18} /></button>
                </div>

                <div className="rounded-xl bg-[#EEE8DD]/70 dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] p-3.5 mb-4">
                    <p className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] leading-snug">{task.title}</p>
                    <p className="text-[11px] text-[#777367] dark:text-[#A8A295] mt-1 font-medium">
                        {task.project || 'General'}{timeSpent ? ` · Time spent: ${timeSpent}` : ''}
                    </p>
                </div>

                <ul className="text-xs text-[#4A4A3F] dark:text-[#D6D0C2] space-y-1.5 mb-5 list-disc pl-5 font-medium">
                    <li>Your admin or manager will be notified to review this task.</li>
                    <li>The timer on this task will stop.</li>
                    <li>You cannot start the timer again unless the task is sent back to you.</li>
                </ul>

                <div className="flex justify-end gap-2.5">
                    <button onClick={onClose} disabled={saving} className="h-10 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-bold text-[#4A4A3F] dark:text-[#D6D0C2] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] cursor-pointer">
                        Cancel
                    </button>
                    <button onClick={confirm} disabled={saving} className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60">
                        {saving ? 'Saving...' : 'Yes, mark done'}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
