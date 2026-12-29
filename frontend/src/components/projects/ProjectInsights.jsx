import { useMemo, useState } from 'react';
import { Activity, X } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import { useRealTime } from '../../hooks/RealTimeContext';
import { useAuthStore } from '../../store/authStore';
import { useTaskStore } from '../../store/taskStore';
import { normalizeTaskStatus } from '../../utils/taskStatus';
import { ProjectPhaseBoard } from '../phases/ProjectPhaseBoard';
import { useProjectStore } from '../../store/projectStore';
import { cn } from '../../utils/cn';
import { formatMoney } from '../../utils/currency';

/** Charts and project cards (progress, efficiency, time per project). Shown under the Projects table. */
export function ProjectInsights() {
    const { role } = useAuthStore();
    const { tasks, projects, employees } = useRealTime();
    const taskDurations = useTaskStore((state) => state.taskDurations);
    const scopedEmployees = employees || [];
    const storeProjects = useProjectStore((state) => state.projects);
    const [openId, setOpenId] = useState(null);
    // The saved project (with its phases and tasks) opens in the detail modal
    const openProject = openId ? (storeProjects || []).find((p) => p.id === openId) : null;

    // Dynamic Project Productivity & Resource Allocation based on real database projects & tasks
    const dynamicProjectProductivity = useMemo(() => {
        if (!projects || projects.length === 0) return [];
        return projects.map((p, idx) => {
            const pTasks = (tasks || []).filter(t => t.projectId === p.id || (t.project && t.project.toLowerCase() === p.name.toLowerCase()));
            const totalTasks = pTasks.length || p.tasks || 0;
            const completed = pTasks.filter(t => normalizeTaskStatus(t.status) === 'Finalized').length;
            const inOps = pTasks.filter(t => normalizeTaskStatus(t.status) === 'In Operations').length;
            const inQA = pTasks.filter(t => normalizeTaskStatus(t.status) === 'Quality Assurance').length;

            // Tracked time in hours: both totals include task timer time, so take the larger, not the sum
            const trackedSec = Math.max(p.totalSeconds || 0, pTasks.reduce((acc, t) => {
                const duration = taskDurations?.[t.id] || 0;
                const actual = t.actualSeconds || (t.actualHours ? t.actualHours * 3600 : 0);
                return acc + Math.max(duration, actual);
            }, 0));

            const hours = Math.round((trackedSec / 3600) * 10) / 10;

            // Dynamic Productivity / Progress Score for the project
            let score = 0;
            if (totalTasks > 0) {
                score = Math.min(100, Math.max(0, Math.round(((completed * 100) + (inQA * 85) + (inOps * 60) + ((totalTasks - completed - inQA - inOps) * 30)) / totalTasks)));
            } else if (p.progress) {
                score = p.progress;
            }

            // Real Lead Stakeholder
            const leadName = pTasks.find(t => t.assignee && t.assignee !== 'Unassigned')?.assignee || 
                             p.leadStakeholder || 
                             (p.assignedEmployees && p.assignedEmployees[0]) || 
                             scopedEmployees.find(e => p.memberIds?.includes(e.id))?.name || 
                             'Unassigned';

            // Real Rate
            const rate = p.billableRate || p.billRate || 0;

            // Real Trend
            const trend = Math.round((score * 0.05) * 10) / 10;

            // Real Efficiency
            const efficiency = totalTasks > 0 
                ? Math.min(100, Math.round(((completed + inQA + inOps) / totalTasks) * 100)) 
                : (p.efficiency || 0);

            return {
                id: p.id,
                name: p.name,
                client: p.client || 'Internal',
                status: p.status || 'Active',
                color: p.color || (['bg-indigo-600', 'bg-blue-600', 'bg-emerald-600', 'bg-amber-600', 'bg-purple-600'][idx % 5]),
                progress: totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : (p.progress || 0),
                efficiency,
                activeMilestones: `${String(completed).padStart(2, '0')} / ${String(Math.max(1, totalTasks)).padStart(2, '0')}`,
                leadStakeholder: leadName,
                billableRate: rate,
                timeSpent: hours,
                // Allocation weight ensures pie chart is never blank even before timer runs
                allocationWeight: hours > 0 ? hours : Math.max(1, totalTasks),
                productivityScore: score,
                trend: `+${trend}`
            };
        });
    }, [projects, tasks, taskDurations, scopedEmployees]);


    if (!dynamicProjectProductivity.length) return null;

    return (
    <>
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">Enterprise Projects</h3>
                        <p className="text-xs text-slate-400 font-semibold tracking-tight">Requirement-driven resource allocation & project intelligence.</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {/* Intelligence by Client/Project */}
                    <div className="bg-[#FBF9F5] dark:bg-[#252B20] p-3.5 sm:p-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs">
                        <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] mb-2">Intelligence By Client</h3>
                        <div className="h-[175px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={dynamicProjectProductivity} margin={{ top: 8, right: 12, left: 6, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#D6CDBC" opacity={0.3} />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', fill: '#777367' }} dy={6} />
                                    <YAxis hide />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(0,0,0,0.03)' }}
                                        contentStyle={{ borderRadius: '12px', border: '1px solid #D6CDBC', background: '#FBF9F5', boxShadow: '0 10px 25px rgba(0,0,0,0.08)', padding: '8px' }}
                                        formatter={(value) => [`${value}%`, 'Score Index']}
                                    />
                                    <Bar dataKey="productivityScore" name="Score Index" radius={[6, 6, 0, 0]} barSize={24}>
                                        {dynamicProjectProductivity.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={['#6366f1', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899'][index % 5]} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-2.5 border-t border-[#D6CDBC]/50 dark:border-[#384232]">
                            {dynamicProjectProductivity.map((p, idx) => (
                                <div key={p.name} className="flex flex-col">
                                    <span className="text-[9px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider truncate">{p.name}</span>
                                    <div className="flex items-end gap-1 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                        {p.productivityScore}%
                                        <span className="text-[9px] text-emerald-600 font-bold">{p.trend}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Resource Exposure / Time Spent */}
                    <div className="bg-[#FBF9F5] dark:bg-[#252B20] p-3.5 sm:p-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs flex flex-col justify-between">
                        <div>
                            <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] mb-0.5">Resource Exposure</h3>
                            <p className="text-[11px] text-[#777367] dark:text-[#A8A295] font-medium mb-2">Allocated effort &amp; tracked duration per project</p>
                            <div className="h-[175px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={dynamicProjectProductivity}
                                            cx="50%" cy="50%"
                                            innerRadius={42}
                                            outerRadius={68}
                                            paddingAngle={4}
                                            dataKey="allocationWeight"
                                            nameKey="name"
                                        >
                                            {dynamicProjectProductivity.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={['#6366f1', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'][index % 5]} className="outline-none" />
                                            ))}
                                        </Pie>
                                        <Tooltip 
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length) {
                                                    const d = payload[0].payload;
                                                    return (
                                                        <div className="bg-[#29291F] dark:bg-[#1E2419] text-[#FDFBF7] p-2.5 rounded-xl text-xs font-semibold shadow-xl border border-[#384232]">
                                                            <p className="text-[#D3B98D] font-bold">{d.name}</p>
                                                            <p className="mt-1">{d.timeSpent}h logged</p>
                                                            <p className="text-[10px] text-[#A8A295]">{d.progress}% completed ({d.activeMilestones} tasks)</p>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                        <div className="flex justify-center gap-4 mt-3 pt-3 border-t border-[#D6CDBC]/50 dark:border-[#384232] flex-wrap">
                            {dynamicProjectProductivity.map((item, idx) => (
                                <div key={item.name} className="flex items-center gap-1.5">
                                    <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: ['#6366f1', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'][idx % 5] }} />
                                    <span className="text-[11px] font-semibold text-[#777367] dark:text-[#A8A295] tracking-wider truncate max-w-[130px]" title={item.name}>
                                        {item.name}: <strong className="text-[#29291F] dark:text-[#F5F1E9]">{item.timeSpent}h</strong>
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Detailed Project Cards (Compact & Realistic) */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {dynamicProjectProductivity.map(project => (
                        <div key={project.id} onClick={() => setOpenId(project.id)} title="Click to see phases and tasks" className="cursor-pointer group relative bg-[#FBF9F5] dark:bg-slate-900 rounded-xl p-3.5 border border-[#D6CDBC] dark:border-slate-800 border-l-[3px] border-l-[#B9955B] shadow-warm-xs overflow-hidden hover:border-[#B9955B] transition-all">
                            <div className="flex items-center justify-between mb-2">
                                <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center text-white shadow-xs", project.color)}>
                                    <Activity size={15} />
                                </div>
                                <div className="flex flex-col items-end">
                                    <span className="text-[9px] font-bold text-[#777367] tracking-wider uppercase mb-1">{project.status}</span>
                                    <div className="h-1.5 w-16 bg-[#EEE8DD] dark:bg-slate-800 rounded-full overflow-hidden">
                                        <div className={cn("h-full rounded-full transition-all duration-1000", project.color)} style={{ width: `${project.progress}%` }} />
                                    </div>
                                </div>
                            </div>
                            <h4 className="text-sm font-bold text-[#29291F] dark:text-white mb-0.5 uppercase tracking-tight truncate" title={project.name}>{project.name}</h4>
                            <p className="text-[11px] font-semibold text-[#777367] mb-0.5">Client: <span className="text-[#29291F] dark:text-slate-200 font-bold">{project.client}</span></p>
                            {role !== 'EMPLOYEE' && (
                                <p className="text-[10px] font-bold text-[#5E7D64] mb-2.5 uppercase tracking-wider">Rate: {formatMoney(project.billableRate || 0)}/day</p>
                            )}

                            <div className="space-y-1.5 pt-2.5 border-t border-[#D6CDBC]/60 dark:border-slate-800">
                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-[#777367] text-[10px] uppercase tracking-wider">Efficiency</span>
                                    <span className="font-bold text-[#29291F] dark:text-white">{project.efficiency}%</span>
                                </div>
                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-[#777367] text-[10px] uppercase tracking-wider">Active Milestones</span>
                                    <span className="font-bold text-[#29291F] dark:text-white">{project.activeMilestones}</span>
                                </div>
                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-[#777367] text-[10px] uppercase tracking-wider">Lead Stakeholder</span>
                                    <div className="flex items-center gap-1.5">
                                        <div className="h-5 w-5 rounded-full border border-white dark:border-slate-800 bg-slate-100 overflow-hidden">
                                            <img src={`https://ui-avatars.com/api/?background=30382B&color=D3B98D&name=${encodeURIComponent(project.leadStakeholder || 'Project')}`} className="h-full w-full object-cover" alt="" />
                                        </div>
                                        <span className="text-[11px] font-bold text-[#29291F] dark:text-slate-200">{project.leadStakeholder}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
    {openProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={() => setOpenId(null)}>
            <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#FBF9F5] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 bg-[#FBF9F5] dark:bg-[#1E2419] border-b border-[#D6CDBC] dark:border-[#384232]">
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{openProject.projectName || openProject.name}</h3>
                        <p className="text-[11px] text-[#777367] font-semibold">Progress by phase{openProject.clientName ? ` · ${openProject.clientName}` : ''}</p>
                    </div>
                    <button onClick={() => setOpenId(null)} className="p-1.5 rounded-lg hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] cursor-pointer" title="Close"><X size={16} /></button>
                </div>
                <div className="p-4">
                    <ProjectPhaseBoard onlyProjectId={openProject.id} readOnly />
                </div>
            </div>
        </div>
    )}
    </>
    );
}
