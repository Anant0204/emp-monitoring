import React from 'react';
import { hours, usedTone } from './projectTimeStats';

const th = 'px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider';

/** Hours of a project by phase and person. An employee gets only their own hours, so the names are left out. */
export function ProjectTimeTab({ project, showPeople, showPlan }) {
    const { phases = [], lines = [] } = project.time || {};
    const withTime = phases.filter((p) => p.approvedSeconds || p.pendingSeconds || p.draftSeconds || p.rejectedSeconds || (showPlan && p.plannedHours));
    if (!withTime.length) return <p className="py-6 text-center text-xs text-[#777367] dark:text-[#B8B3A7]">No time on this project yet.</p>;
    // Draft and rejected time is not pending. These columns show only when there is such time.
    const extra = [['draftSeconds', 'Draft', 'Not submitted yet'], ['rejectedSeconds', 'Rejected', 'Rejected, not submitted again']]
        .filter(([key]) => withTime.some((p) => p[key] > 0));
    return (
        <div className="border border-[#D6CDBC] dark:border-[#384232] rounded-xl overflow-x-auto bg-white/40 dark:bg-[#1E2419]/40">
            <table className="w-full text-left text-xs text-[#29291F] dark:text-[#F5F1E9]">
                <thead>
                    <tr className="border-b border-[#D6CDBC] dark:border-[#384232]">
                        <th className={th}>{showPeople ? 'Phase / Person' : 'Phase'}</th>
                        <th className={`${th} text-right`}>Approved</th>
                        <th className={`${th} text-right`}>Billable</th>
                        <th className={`${th} text-right`} title="Submitted, waiting for approval">Pending</th>
                        {extra.map(([key, label, hint]) => <th key={key} className={`${th} text-right`} title={hint}>{label}</th>)}
                        {showPlan && <th className={`${th} text-right`}>Planned</th>}
                        {showPlan && <th className={`${th} text-right`}>Used</th>}
                    </tr>
                </thead>
                <tbody>
                    {withTime.map((phase) => (
                        <React.Fragment key={phase.id || 'none'}>
                            <tr className="border-t border-[#D6CDBC]/60 dark:border-[#384232]/60 font-bold tabular-nums">
                                <td className="px-3.5 py-2">{phase.name}</td>
                                <td className="px-3.5 py-2 text-right">{hours(phase.approvedSeconds)}</td>
                                <td className="px-3.5 py-2 text-right">{hours(phase.billableSeconds)}</td>
                                <td className="px-3.5 py-2 text-right">{hours(phase.pendingSeconds)}</td>
                                {extra.map(([key]) => <td key={key} className="px-3.5 py-2 text-right">{hours(phase[key])}</td>)}
                                {showPlan && <td className="px-3.5 py-2 text-right">{phase.plannedHours ? `${phase.plannedHours}h` : '-'}</td>}
                                {showPlan && <td className={`px-3.5 py-2 text-right ${usedTone(phase.usedPercent)}`}>{phase.usedPercent === null ? '-' : `${phase.usedPercent}%`}</td>}
                            </tr>
                            {showPeople && lines.filter((l) => l.phaseId === phase.id).map((line) => (
                                <tr key={line.employeeId} className="tabular-nums text-[#6B6355] dark:text-[#C5BEB0]">
                                    <td className="pl-7 pr-3.5 py-1.5">{line.employeeName}</td>
                                    <td className="px-3.5 py-1.5 text-right">{hours(line.approvedSeconds)}</td>
                                    <td className="px-3.5 py-1.5 text-right">{hours(line.billableSeconds)}</td>
                                    <td className="px-3.5 py-1.5 text-right">{hours(line.pendingSeconds)}</td>
                                    {extra.map(([key]) => <td key={key} className="px-3.5 py-1.5 text-right">{hours(line[key])}</td>)}
                                    {showPlan && <td colSpan={2} />}
                                </tr>
                            ))}
                        </React.Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default ProjectTimeTab;
