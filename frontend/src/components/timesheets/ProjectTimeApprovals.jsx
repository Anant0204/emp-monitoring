import React, { useState } from 'react';
import { Check, Eye, Loader2, X } from 'lucide-react';
import projectTimeService from '../../services/projectTimeService';
import { addDaysStr } from '../../services/timesheetService';
import { toast } from '../../utils/toastManager';
import { ReasonModal } from './ReasonModal';
import { hm, dayText, shortHm } from './projectTimeFormat';

const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50';

/** Admin only: the weeks people submitted. weeks = null while loading; onChanged reloads them. */
export function ProjectTimeApprovals({ weeks, onView, onChanged }) {
    const [busyKey, setBusyKey] = useState(null);
    const [rejecting, setRejecting] = useState(null);

    const review = async (week, decision, reason) => {
        setBusyKey(week.key);
        try {
            await projectTimeService.review({ employeeId: week.employee.id, weekStart: week.weekStart, decision, reason, minutes: week.totalMinutes });
            toast.success(decision === 'APPROVED' ? 'Time approved' : 'Time rejected');
            return true;
        } catch {
            return false; // the api client already shows the error
        } finally {
            setBusyKey(null);
            onChanged();
        }
    };

    return (
        <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[720px]">
                <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#E5DED2] dark:border-[#384232]">
                        <th className="px-3.5 py-2.5">Employee</th>
                        <th className="px-3.5 py-2.5">Week</th>
                        <th className="px-3.5 py-2.5 text-right">Total</th>
                        <th className="px-3.5 py-2.5 text-right">Billable</th>
                        <th className="px-3.5 py-2.5 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {!weeks?.length && (
                        <tr><td colSpan={5} className="p-10 text-center text-[#777367] dark:text-[#B8B3A7]">{weeks ? 'No project time is waiting for approval.' : 'Loading approvals...'}</td></tr>
                    )}
                    {(weeks || []).map((week) => (
                        <tr key={week.key} className="border-b border-[#E5DED2]/60 dark:border-[#384232]/60 last:border-0 text-[#29291F] dark:text-[#F5F1E9]">
                            <td className="px-3.5 py-2.5 font-semibold">{week.employee.fullName}</td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">{dayText(week.weekStart)} - {dayText(addDaysStr(week.weekStart, 6))}</td>
                            <td className="px-3.5 py-2.5 text-right font-bold tabular-nums">
                                {hm(week.totalMinutes)}
                                {week.idleMinutes > 0 && <div className="mt-0.5 text-[10px] font-medium text-[#777367] dark:text-[#B8B3A7]">{shortHm(week.idleMinutes)} idle deducted</div>}
                            </td>
                            <td className="px-3.5 py-2.5 text-right tabular-nums">{hm(week.billableMinutes)}</td>
                            <td className="px-3.5 py-2 text-right whitespace-nowrap space-x-2">
                                {busyKey === week.key && <Loader2 size={14} className="animate-spin text-[#B9955B] inline" />}
                                <button className={`${btn} border border-[#D6CDBC] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7]`} onClick={() => onView(week)}><Eye size={12} /> View</button>
                                <button className={`${btn} bg-[#5E7D64] hover:bg-[#4E6B54] text-white`} disabled={Boolean(busyKey)} onClick={() => review(week, 'APPROVED')}><Check size={12} /> Approve</button>
                                <button className={`${btn} border border-[#EBC9C9] dark:border-[#5A3030] text-[#B04A4A] dark:text-[#E08A8A]`} disabled={Boolean(busyKey)} onClick={() => setRejecting(week)}><X size={12} /> Reject</button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {rejecting && (
                <ReasonModal
                    title="Reject project time"
                    text={`${rejecting.employee.fullName} can correct the time and submit it again.`}
                    action="Reject"
                    onClose={() => setRejecting(null)}
                    onSubmit={(reason) => review(rejecting, 'REJECTED', reason)}
                />
            )}
        </div>
    );
}

export default ProjectTimeApprovals;
