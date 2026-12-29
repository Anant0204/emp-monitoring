import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

/** Asks for a reason. onSubmit(reason) resolves to true when it worked; the modal stays open otherwise. */
export function ReasonModal({ title, text, action, onClose, onSubmit }) {
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        if (await onSubmit(reason.trim())) onClose();
        else setSaving(false);
    };
    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40">
            <form onSubmit={submit} className="w-full max-w-sm bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6 space-y-3">
                <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">{text}</p>
                <textarea
                    autoFocus rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" placeholder="Reason"
                    className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] resize-none"
                />
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-bold text-[#777367] dark:text-[#B8B3A7] cursor-pointer">Cancel</button>
                    <button type="submit" disabled={saving || reason.trim().length < 3} className="h-9 px-4 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5">
                        {saving && <Loader2 size={13} className="animate-spin" />} {action}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
}

export default ReasonModal;
