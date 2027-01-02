import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Play, Plus, Square } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { useAuthStore } from '../../store/authStore';
import { normalizeTaskStatus } from '../../utils/taskStatus';
import { TaskDetailModal } from '../tasks/TaskDetailModal';
import { phaseHoursText } from '../../utils/phaseTime';
import { cn } from '../../utils/cn';

const STATUSES = ['Backlog', 'In Operations', 'Quality Assurance', 'Finalized'];
const STATUS_CLS = {
    'Backlog': 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
    'In Operations': 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    'Quality Assurance': 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    'Finalized': 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
};
const selectCls = 'h-7 px-1.5 rounded-md border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] focus:outline-none cursor-pointer';

/**
 * Task management view: every project with its phases and the tasks inside each phase.
 * Admin / manager assign people and change status here; the employee sees own tasks and can start / stop the timer.
 */
/** readOnly: progress view only (no assigning, no status change, no timer) */
export function ProjectPhaseBoard({ onlyProjectId = null, readOnly = false }) {
    const { role } = useAuthStore();
    const { tasks, employees: allEmployees, updateTask, updateTaskStatus, startTask, stopTask, timer } = useRealTime();
    const { projects, fetchProjects } = useProjectStore();
    const normalizeStatus = normalizeTaskStatus;
    const canManage = !readOnly && ['ADMIN', 'MANAGER'].includes(role);
    const [detailTaskId, setDetailTaskId] = useState(null);
    const onOpenTask = setDetailTaskId;
    const onChangeStatus = (id, status) => updateTaskStatus(id, status);
    // A manager cannot assign work to an admin
    const employees = useMemo(() => (allEmployees || []).filter((e) => role !== 'MANAGER' || (e.role !== 'ADMIN' && e.user?.role !== 'ADMIN')), [allEmployees, role]);
    const onAssign = (task, employeeId) => {
        const emp = employees.find((e) => String(e.id) === String(employeeId));
        return updateTask(task.id, { ...task, assigneeId: employeeId || null, assignee: emp ? (emp.fullName || emp.name) : 'Unassigned' });
    };
    const onAddTask = null;
    const [open, setOpen] = useState({});
    const [search, setSearch] = useState('');

    useEffect(() => { fetchProjects(); }, [fetchProjects]);

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return (projects || [])
            .filter((p) => !onlyProjectId || p.id === onlyProjectId)
            .filter((p) => !q || String(p.projectName || p.name || '').toLowerCase().includes(q))
            .map((project) => {
                const mine = tasks.filter((t) => String(t.projectId) === String(project.id));
                const phases = [...(project.phases || [])].sort((a, b) => a.sortOrder - b.sortOrder).map((phase) => ({
                    phase, tasks: mine.filter((t) => t.phaseId === phase.id),
                }));
                const loose = mine.filter((t) => !t.phaseId || !phases.some((g) => g.phase.id === t.phaseId));
                const done = mine.filter((t) => normalizeStatus(t.status) === 'Finalized').length;
                return { project, phases, loose, total: mine.length, done };
            })
            // An employee only sees the projects where they have tasks
            .filter((r) => onlyProjectId || canManage || r.total > 0);
    }, [projects, tasks, search, canManage, normalizeStatus, onlyProjectId]);

    const toggle = (id) => setOpen((o) => ({ ...o, [id]: o[id] === undefined ? false : !o[id] }));
    const isOpen = (id) => !!onlyProjectId || open[id] !== false;

    const TaskRow = ({ task }) => {
        const status = normalizeStatus(task.status);
        const running = timer?.isRunning && timer.currentTask === task.id;
        return (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-[#E5DED2]/70 dark:border-[#384232]/70">
                <button onClick={() => onOpenTask(task.id)} className="flex-1 min-w-[140px] text-left text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:underline cursor-pointer truncate" title="Open task details">
                    {status === 'Finalized' ? '✓ ' : ''}{task.title}
                </button>
                {canManage ? (
                    <select className={cn(selectCls, 'w-36')} value={task.assigneeId || ''} onChange={(e) => onAssign(task, e.target.value)} title="Assign to">
                        <option value="">Unassigned</option>
                        {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName || emp.name}</option>)}
                    </select>
                ) : (
                    <span className="text-[11px] text-[#8C8270]">{task.assignee}</span>
                )}
                {canManage ? (
                    <select className={cn(selectCls, 'w-36', STATUS_CLS[status])} value={status} onChange={(e) => onChangeStatus(task.id, e.target.value)} title="Status">
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                ) : (
                    <span className={cn('px-2 py-1 rounded-md text-[10px] font-bold', STATUS_CLS[status])}>{status}</span>
                )}
                {task.timeSpent && <span className="text-[10px] text-[#8C8270] w-12 text-right">{task.timeSpent}</span>}
                {!readOnly && role === 'EMPLOYEE' && status !== 'Finalized' && (running ? (
                    <button onClick={() => stopTask()} title="Stop" className="h-6 w-6 rounded bg-rose-600 text-white flex items-center justify-center cursor-pointer"><Square size={9} fill="currentColor" /></button>
                ) : (
                    <button disabled={timer?.isRunning} onClick={() => startTask(task.id)} title={timer?.isRunning ? 'Another task is running' : 'Start'} className={cn('h-6 w-6 rounded flex items-center justify-center', timer?.isRunning ? 'bg-slate-100 text-slate-300 cursor-not-allowed' : 'bg-indigo-600 text-white cursor-pointer')}><Play size={9} fill="currentColor" className="ml-0.5" /></button>
                ))}
            </div>
        );
    };

    const Group = ({ title, sub, groupTasks, projectId, muted, plannedHours, time, phaseId = null }) => {
        const doneCount = groupTasks.filter((t) => normalizeStatus(t.status) === 'Finalized').length;
        const pct = groupTasks.length ? Math.round((doneCount / groupTasks.length) * 100) : 0;
        return (
        <div className="rounded-lg border border-[#E5DED2] dark:border-[#384232] overflow-hidden">
            <div className={cn('flex items-center gap-2 px-3 py-2 bg-[#F5F1E9]/70 dark:bg-[#1E2419]', muted && 'opacity-80')}>
                <Layers size={12} className="text-[#B9955B]" />
                <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</span>
                <span className="text-[10px] text-[#8C8270]">{sub}</span>
                <span className="text-[10px] font-semibold text-[#575043] dark:text-[#C5BEB0] px-1.5 py-0.5 rounded bg-[#E5DED2]/60 dark:bg-[#384232]/60" title="Approved, pending (waiting for approval), draft and rejected time of this phase (same as the Time tab)">⏱ {phaseHoursText(time, phaseId, plannedHours)}</span>
                {readOnly && (
                    <div className="ml-auto flex items-center gap-2 w-44">
                        <div className="h-1.5 flex-1 rounded-full bg-[#E5DED2] dark:bg-[#384232] overflow-hidden"><div className="h-full bg-[#5E7D64]" style={{ width: `${pct}%` }} /></div>
                        <span className="text-[10px] font-bold tabular-nums text-[#575043] dark:text-[#C5BEB0] w-9 text-right">{pct}%</span>
                    </div>
                )}
                {canManage && onAddTask && (
                    <button onClick={() => onAddTask(projectId)} className="ml-auto flex items-center gap-1 text-[10px] font-bold text-[#B9955B] hover:underline cursor-pointer"><Plus size={11} /> Add task</button>
                )}
            </div>
            {groupTasks.length === 0
                ? <div className="px-3 py-2 text-[11px] text-[#8C8270] border-t border-[#E5DED2]/70 dark:border-[#384232]/70">No tasks yet</div>
                : groupTasks.map((t) => <TaskRow key={t.id} task={t} />)}
        </div>
        );
    };

    return (
        <div className="space-y-3 animate-fade-in">
            {!onlyProjectId && <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">Project Phases &amp; Tasks</h3>
                    <p className="text-xs text-slate-400 font-semibold">{canManage ? 'Assign people and track every task, phase by phase.' : 'Your tasks, phase by phase.'}</p>
                </div>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search project..." className="h-8 w-full sm:w-56 px-3 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-transparent text-xs font-semibold focus:border-[#B9955B] focus:outline-none" />
            </div>}

            {rows.length === 0 && <div className="text-xs text-[#8C8270] py-8 text-center">No projects to show.</div>}

            {rows.map(({ project, phases, loose, total, done }) => (
                <div key={project.id} className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white/60 dark:bg-[#252B20]">
                    <button onClick={() => toggle(project.id)} className="w-full flex items-center gap-2 px-4 py-3 text-left cursor-pointer">
                        {isOpen(project.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <span className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{project.projectName || project.name}</span>
                        <span className="text-[11px] text-[#8C8270]">{phases.length} phases · {done}/{total} tasks done</span>
                        {readOnly && (
                            <span className="ml-auto flex items-center gap-2 w-48">
                                <span className="h-2 flex-1 rounded-full bg-[#E5DED2] dark:bg-[#384232] overflow-hidden"><span className="block h-full bg-[#5E7D64]" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} /></span>
                                <span className="text-[11px] font-bold tabular-nums text-[#29291F] dark:text-[#F5F1E9] w-10 text-right">{total ? Math.round((done / total) * 100) : 0}%</span>
                            </span>
                        )}
                    </button>
                    {isOpen(project.id) && (
                        <div className="px-4 pb-4 space-y-2">
                            {phases.length === 0 && loose.length === 0 && (
                                <p className="text-[11px] text-[#8C8270]">No phases yet. Add phases from the Projects page (project details &rarr; Phases).</p>
                            )}
                            {phases.map(({ phase, tasks: list }) => (
                                <Group key={phase.id} title={phase.name} sub={`${list.filter((t) => normalizeStatus(t.status) === 'Finalized').length}/${list.length} done`} groupTasks={list} projectId={project.id} plannedHours={phase.plannedHours} time={project.time} phaseId={phase.id} />
                            ))}
                            {(loose.length > 0 || (phases.length === 0 && canManage)) && (
                                <Group title="No phase" sub={`${loose.length} tasks`} groupTasks={loose} projectId={project.id} muted time={project.time} />
                            )}
                        </div>
                    )}
                </div>
            ))}
            <TaskDetailModal taskId={detailTaskId} onClose={() => setDetailTaskId(null)} />
        </div>
    );
}
