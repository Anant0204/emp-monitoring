import React, { useEffect, useState } from 'react';
import { 
    X, 
    Briefcase, 
    Users, 
    CheckCircle2, 
    Clock, 
    AlertCircle, 
    Target
} from 'lucide-react';
import { cn } from '../utils/cn';
import { formatMoney } from '../utils/currency';
import { useAuthStore } from '../store/authStore';
import { useProjectStore } from '../store/projectStore';
import { ProjectTimeTab } from './projects/ProjectTimeTab';
import { ProjectPhases } from './phases/ProjectPhases';
import { projectStatusLabel, formatProjectDate, isProjectOverdue } from '../utils/projectStatus';

export function ProjectDetailModal({ isOpen, onClose, project: projectProp, initialTab = null }) {
    const { role } = useAuthStore();
    // Bill rate and budget are for admins only
    const showMoney = role === 'ADMIN';
    // The saved copy of the project, so phases and tasks refresh after a change
    const live = useProjectStore((s) => s.projects.find((p) => p.id === projectProp?.id));
    const project = live || projectProp;
    const [tab, setTab] = useState(null);
    useEffect(() => { setTab(initialTab); }, [projectProp?.id, isOpen, initialTab]);
    if (!isOpen || !project) return null;
    const activeTab = tab || ((project.phases || []).length > 0 ? 'phases' : 'tasks');
    const phaseNames = Object.fromEntries((project.phases || []).map((p) => [p.id, p.name]));

    const taskStatusColors = {
        'BACKLOG': 'text-[#8C8270] dark:text-[#9E9789] bg-[#EEE8DD]/70 dark:bg-[#1E2419] border-[#D6CDBC] dark:border-[#384232]',
        'IN_OPERATIONS': 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60',
        'QUALITY_ASSURANCE': 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
        'FINALIZED': 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
        'DONE': 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
        'COMPLETED': 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
        'TODO': 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60',
        'IN_PROGRESS': 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60',
        'IN_REVIEW': 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60',
        'CANCELLED': 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60'
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div 
                className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md transition-opacity duration-300" 
                onClick={onClose}
            />

            {/* Modal Content */}
            <div className="relative w-full max-w-2xl bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] rounded-xl shadow-warm-xl overflow-hidden border border-[#D6CDBC] dark:border-[#384232] animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="px-4 py-3 border-b border-[#D6CDBC] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/70 dark:bg-[#1E2419]/80 sticky top-0 z-10 backdrop-blur-xs">
                    <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-[#30382B] text-[#D3B98D] border border-[#384232] flex items-center justify-center text-xs font-bold shadow-xs">
                            {(project.projectName || project.name || 'PR').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="flex flex-col">
                            <h2 className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight font-serif">
                                {project.projectName || project.name}
                            </h2>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">
                                    {project.tasks || (project.tasksData?.length) || 0} Tasks
                                </span>
                                <span className="h-1 w-1 rounded-full bg-[#D6CDBC] dark:bg-[#384232]" />
                                <span className="text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">
                                    {project.assignees || 0} Assignees
                                </span>
                            </div>
                        </div>
                    </div>
                    <button 
                        onClick={onClose}
                        className="p-1.5 hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] rounded-lg text-[#8C8270] dark:text-[#9E9789] hover:text-[#29291F] dark:hover:text-white transition-all cursor-pointer"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 overflow-y-auto scrollbar-thin flex-1 space-y-4">
                    {/* Stats Grid */}
                    <div className={cn("grid grid-cols-1 gap-2.5", showMoney && "md:grid-cols-3")}>
                        {showMoney && (<>
                        <div className="bg-[#EEE8DD]/50 dark:bg-[#1E2419] p-3 rounded-xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#30382B] dark:border-l-[#D3B98D]">
                            <span className="text-[9px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider block mb-0.5">Budget</span>
                            <div className="flex items-end gap-1">
                                <span className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{formatMoney(Number(project.totalCosts) || 0)}</span>
                                <span className="text-[10px] font-semibold text-[#8C8270] dark:text-[#9E9789] mb-0.5">Total</span>
                            </div>
                        </div>
                        <div className="bg-emerald-50/40 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-200/50 dark:border-emerald-800/40 border-l-[3px] border-l-[#5E7D64]">
                            <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider block mb-0.5">Bill Rate</span>
                            <div className="flex items-end gap-1">
                                <span className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatMoney(project.billRate || 0)}</span>
                                <span className="text-[10px] font-semibold text-emerald-600/70 dark:text-emerald-500/70 mb-0.5">/ hour</span>
                            </div>
                        </div>
                        </>)}
                        <div className="bg-[#EEE8DD]/50 dark:bg-[#1E2419] p-3 rounded-xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#B9955B]">
                            <span className="text-[9px] font-bold text-[#B9955B] dark:text-[#D3B98D] uppercase tracking-wider block mb-0.5">Description</span>
                            <p className="text-[11px] font-medium text-[#6B6355] dark:text-[#C5BEB0] line-clamp-2 leading-snug">
                                {project.description || "No description provided."}
                            </p>
                        </div>
                    </div>

                    {/* Project information */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {[
                            ['Client', project.clientName || '-'],
                            ['Status', projectStatusLabel(project.status)],
                            ['Start Date', formatProjectDate(project.startDate)],
                            ['Deadline', formatProjectDate(project.dueDate) + (isProjectOverdue(project) ? ' (Overdue)' : '')],
                            ['Manager', project.managerName || '-']
                        ].map(([title, value]) => (
                            <div key={title} className="min-w-0">
                                <span className="text-[9px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider block mb-0.5">{title}</span>
                                <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] break-words">{value}</span>
                            </div>
                        ))}
                    </div>

                    {/* Content Tabs Header */}
                    <div className="flex items-center gap-6 border-b border-[#D6CDBC] dark:border-[#384232]">
                        {[['phases', `Phases (${(project.phases || []).length})`], ['tasks', 'Project Tasks'], ['time', role === 'EMPLOYEE' ? 'My Time' : 'Time']].map(([key, text]) => (
                            <button
                                key={key}
                                onClick={() => setTab(key)}
                                className={cn(
                                    'pb-2 text-[10px] font-bold uppercase tracking-wider relative cursor-pointer',
                                    activeTab === key ? 'text-[#B9955B] dark:text-[#D3B98D]' : 'text-[#8C8270] dark:text-[#9E9789] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                                )}
                            >
                                {text}
                                {activeTab === key && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#B9955B] dark:bg-[#D3B98D]" />}
                            </button>
                        ))}
                    </div>

                    {activeTab === 'phases' && <ProjectPhases project={project} canManage={role === 'ADMIN' || role === 'MANAGER'} />}

                    {activeTab === 'time' && <ProjectTimeTab project={project} showPeople={role !== 'EMPLOYEE'} showPlan={role !== 'EMPLOYEE'} />}

                    {/* Tasks Table */}
                    <div className={cn('space-y-2', activeTab !== 'tasks' && 'hidden')}>
                        {(project.tasksData || []).length > 0 ? (
                            <div className="border border-[#D6CDBC] dark:border-[#384232] rounded-xl overflow-hidden bg-white/40 dark:bg-[#1E2419]/40">
                                <table className="w-full text-left">
                                    <thead className="bg-[#EEE8DD]/60 dark:bg-[#1E2419] border-b border-[#D6CDBC] dark:border-[#384232]">
                                        <tr>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Task Name</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Phase</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Assignee</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Status</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Priority</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Est. Hours</th>
                                            <th className="px-3.5 py-2 text-[10px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">Actual Hours</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#E5DED2] dark:divide-[#384232]">
                                        {(project.tasksData || []).map((task, idx) => (
                                            <tr key={idx} className="hover:bg-[#EEE8DD]/30 dark:hover:bg-[#30382B]/30 transition-colors">
                                                <td className="px-3.5 py-2">
                                                    <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{task.name}</span>
                                                </td>
                                                <td className="px-3.5 py-2 whitespace-nowrap">
                                                    <span className="text-xs font-semibold text-[#575043] dark:text-[#C5BEB0]">{phaseNames[task.phaseId] || '-'}</span>
                                                </td>
                                                <td className="px-3.5 py-2">
                                                    <div className="flex items-center gap-2">
                                                        {task.employee ? (
                                                            <>
                                                                <div className="h-5 w-5 rounded-full bg-primary-600 flex items-center justify-center text-[9px] font-bold text-white overflow-hidden shadow-xs shrink-0">
                                                                    {task.employee.avatar ? (
                                                                        <img src={task.employee.avatar} alt="" className="h-full w-full object-cover" />
                                                                    ) : (
                                                                        task.employee.fullName?.substring(0, 2).toUpperCase()
                                                                    )}
                                                                </div>
                                                                <span className="text-xs font-semibold text-[#575043] dark:text-[#C5BEB0]">{task.employee.fullName}</span>
                                                            </>
                                                        ) : (
                                                            <span className="text-[11px] font-semibold text-[#9E9789] italic">Unassigned</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3.5 py-2 whitespace-nowrap">
                                                    <span className={cn(
                                                        "inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider whitespace-nowrap border",
                                                        taskStatusColors[task.status] || 'text-[#8C8270] dark:text-[#9E9789] bg-[#EEE8DD]/70 dark:bg-[#1E2419] border-[#D6CDBC] dark:border-[#384232]'
                                                    )}>
                                                        {task.status ? task.status.replace(/_/g, ' ') : 'N/A'}
                                                    </span>
                                                </td>
                                                <td className="px-3.5 py-2 whitespace-nowrap">
                                                    <span className={cn(
                                                        "text-[10px] font-bold uppercase tracking-wider",
                                                        task.priority === 'HIGH' ? 'text-rose-600 dark:text-rose-400' : 
                                                        task.priority === 'MEDIUM' ? 'text-[#B9955B] dark:text-[#D3B98D]' : 'text-blue-600 dark:text-blue-400'
                                                    )}>
                                                        {task.priority || 'NORMAL'}
                                                    </span>
                                                </td>
                                                <td className="px-3.5 py-2 whitespace-nowrap">
                                                    <span className="text-xs font-semibold text-[#575043] dark:text-[#C5BEB0]">
                                                        {task.estimatedHours ? `${task.estimatedHours}h` : '-'}
                                                    </span>
                                                </td>
                                                <td className="px-3.5 py-2 whitespace-nowrap">
                                                    <span className="text-xs font-semibold text-[#575043] dark:text-[#C5BEB0]">
                                                        {task.actualHours ? `${task.actualHours}h` : (task.timeSpent || '-')}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="py-6 text-center bg-[#EEE8DD]/30 dark:bg-[#1E2419]/40 rounded-xl border border-dashed border-[#D6CDBC] dark:border-[#384232]">
                                <AlertCircle className="mx-auto text-[#8C8270] dark:text-[#9E9789] mb-1.5" size={22} />
                                <h4 className="text-xs font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider">No tasks found</h4>
                                <p className="text-[11px] font-medium text-[#9E9789] dark:text-[#6B6355] mt-0.5">There are no tasks associated with this project yet.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-4 py-3 bg-[#F5F1E9]/70 dark:bg-[#1E2419]/80 border-t border-[#D6CDBC] dark:border-[#384232] flex justify-end">
                    <button 
                        onClick={onClose}
                        className="h-8 px-4 bg-[#EEE8DD] hover:bg-[#E5DED2] dark:bg-[#30382B] dark:hover:bg-[#384232] border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all shadow-xs cursor-pointer"
                    >
                        Close Details
                    </button>
                </div>
            </div>
        </div>
    );
}
