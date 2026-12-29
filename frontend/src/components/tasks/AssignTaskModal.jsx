import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useProjectStore } from '../../store/projectStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { normalizeTaskStatus } from '../../utils/taskStatus';

const label = 'block text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-[0.14em] mb-1.5';
const field = 'w-full h-11 px-3.5 rounded-xl bg-[#EEE8DD]/70 dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none focus:border-[#B9955B] focus:ring-1 focus:ring-[#B9955B] transition-all disabled:opacity-60 disabled:cursor-not-allowed';

/**
 * Assign an existing task: choose Project, then Phase, then the Task, then who does it.
 * Tasks are created inside the project (Projects page); this only gives them an owner and a deadline.
 */
export function AssignTaskModal({ isOpen, onClose, employees = [], defaultProjectId = '' }) {
    const { projects, fetchProjects } = useProjectStore();
    const { tasks, updateTask } = useRealTime();
    const [projectId, setProjectId] = useState('');
    const [phaseId, setPhaseId] = useState('');   // '' = not chosen, 'none' = tasks without a phase
    const [taskId, setTaskId] = useState('');
    const [assignee, setAssignee] = useState('');
    const [assigneeId, setAssigneeId] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [priority, setPriority] = useState('Medium');
    const [dueDate, setDueDate] = useState('');
    const [estimatedHours, setEstimatedHours] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        fetchProjects();
        setProjectId(defaultProjectId || '');
        setPhaseId(''); setTaskId(''); setAssignee(''); setAssigneeId('');
        setPriority('Medium'); setDueDate(''); setEstimatedHours('');
    }, [isOpen, defaultProjectId, fetchProjects]);

    useEffect(() => {
        document.body.style.overflow = isOpen ? 'hidden' : 'unset';
        return () => { document.body.style.overflow = 'unset'; };
    }, [isOpen]);

    const project = (projects || []).find((p) => p.id === projectId);
    const phases = useMemo(() => [...(project?.phases || [])].sort((a, b) => a.sortOrder - b.sortOrder), [project]);
    const projectTasks = useMemo(() => (tasks || []).filter((t) => String(t.projectId) === String(projectId) && normalizeTaskStatus(t.status) !== 'Finalized'), [tasks, projectId]);
    const phaseTasks = useMemo(() => {
        if (!phaseId) return [];
        return projectTasks.filter((t) => (phaseId === 'none' ? !t.phaseId || !phases.some((p) => p.id === t.phaseId) : t.phaseId === phaseId));
    }, [projectTasks, phaseId, phases]);
    const task = phaseTasks.find((t) => t.id === taskId);
    const noPhaseCount = projectTasks.filter((t) => !t.phaseId || !phases.some((p) => p.id === t.phaseId)).length;

    if (!isOpen) return null;

    const pickTask = (id) => {
        setTaskId(id);
        const t = phaseTasks.find((x) => x.id === id);
        if (!t) return;
        setAssignee(t.assignee && t.assignee !== 'Unassigned' ? t.assignee : '');
        setAssigneeId(t.assigneeId || '');
        setPriority(['Low', 'Medium', 'High', 'Critical'].find((p) => p.toLowerCase() === String(t.priority || '').toLowerCase()) || 'Medium');
        setDueDate(t.dueDate && t.dueDate !== 'No Date' ? t.dueDate : '');
        setEstimatedHours(t.estimatedHours ? String(t.estimatedHours) : '');
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!task) return;
        let finalId = assigneeId;
        if (!finalId && assignee) {
            finalId = employees.find((emp) => (emp.name || emp.fullName || '').toLowerCase() === assignee.trim().toLowerCase())?.id || '';
        }
        if (!finalId) { alert('Choose an assignee from the list'); return; }
        const est = estimatedHours !== '' ? Number(estimatedHours) : null;
        if (est !== null && (isNaN(est) || est <= 0)) { alert('Estimated hours must be greater than zero'); return; }
        const emp = employees.find((x) => x.id === finalId);
        setSaving(true);
        try {
            await updateTask(task.id, { ...task, assigneeId: finalId, assignee: emp?.name || emp?.fullName || assignee, priority, dueDate, estimatedHours: est });
            onClose();
        } finally {
            setSaving(false);
        }
    };

    const people = employees.filter((e) => e.status?.toLowerCase() !== 'deactivated' && (e.name || e.fullName || '').toLowerCase().includes((assignee || '').toLowerCase()));

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4">
            <div className="bg-[#FBF9F5] dark:bg-[#1C2419] rounded-[2rem] p-6 sm:p-7 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl border border-[#D6CDBC] dark:border-[#384232] text-left">
                <div className="flex justify-between items-center mb-5 pb-3.5 border-b border-[#D6CDBC]/60 dark:border-[#384232]">
                    <div>
                        <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Assign Task</h3>
                        <p className="text-xs text-[#777367] dark:text-[#A8A295] mt-0.5 font-medium">Pick the project, phase and task, then choose who does it</p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] text-[#777367] rounded-xl cursor-pointer"><X size={18} /></button>
                </div>
                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label className={label}>1. Project</label>
                        <select className={field} value={projectId} onChange={(e) => { setProjectId(e.target.value); setPhaseId(''); setTaskId(''); }} required>
                            <option value="">Select a project...</option>
                            {(projects || []).map((p) => <option key={p.id} value={p.id}>{p.projectName || p.name}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className={label}>2. Phase</label>
                        <select className={field} value={phaseId} disabled={!projectId} onChange={(e) => { setPhaseId(e.target.value); setTaskId(''); }} required>
                            <option value="">Select a phase...</option>
                            {phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                            {noPhaseCount > 0 && <option value="none">No phase ({noPhaseCount} tasks)</option>}
                        </select>
                    </div>
                    <div>
                        <label className={label}>3. Task</label>
                        <select className={field} value={taskId} disabled={!phaseId} onChange={(e) => pickTask(e.target.value)} required>
                            <option value="">{phaseId && phaseTasks.length === 0 ? 'No open tasks in this phase' : 'Select a task...'}</option>
                            {phaseTasks.map((t) => <option key={t.id} value={t.id}>{t.title} {t.assignee && t.assignee !== 'Unassigned' ? `(now: ${t.assignee})` : '(unassigned)'}</option>)}
                        </select>
                        {phaseId && phaseTasks.length === 0 && <p className="text-[10px] text-[#777367] mt-1">Add tasks to this phase from the Projects page first.</p>}
                    </div>

                    {task && (
                        <>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="relative">
                                    <label className={label}>Assignee</label>
                                    <input
                                        type="text" value={assignee} className={field} placeholder="Type or select assignee..."
                                        onChange={(e) => { setAssignee(e.target.value); setAssigneeId(''); setShowSuggestions(true); }}
                                        onFocus={() => setShowSuggestions(true)}
                                        onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                                    />
                                    {showSuggestions && (
                                        <div onMouseDown={(e) => e.preventDefault()} className="absolute top-full left-0 right-0 mt-1.5 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 p-1 divide-y divide-[#D6CDBC]/30 dark:divide-[#384232]/50">
                                            {people.map((e) => (
                                                <div key={e.id} onMouseDown={(evt) => { evt.preventDefault(); setAssignee(e.name || e.fullName || ''); setAssigneeId(e.id); setShowSuggestions(false); }} className="p-2.5 hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] cursor-pointer flex items-center gap-2.5 rounded-lg transition-colors">
                                                    <div className="h-6 w-6 rounded-full bg-[#D6CDBC] dark:bg-[#384232] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[10px] text-[#30382B] dark:text-[#F5F1E9]">
                                                        {e.avatar ? <img src={e.avatar} alt="" className="h-full w-full object-cover" /> : (e.name || e.fullName || 'U').charAt(0).toUpperCase()}
                                                    </div>
                                                    <span className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]">{e.name || e.fullName}</span>
                                                </div>
                                            ))}
                                            {people.length === 0 && <div className="p-2.5 text-xs text-[#777367] font-medium text-center">No matches found</div>}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className={label}>Priority</label>
                                    <select className={field} value={priority} onChange={(e) => setPriority(e.target.value)}>
                                        <option>Low</option><option>Medium</option><option>High</option><option>Critical</option>
                                    </select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className={label}>Due Date</label>
                                    <input type="date" className={field} value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
                                </div>
                                <div>
                                    <label className={label}>Estimated Hours</label>
                                    <input type="number" step="any" min="0.1" className={field} value={estimatedHours} onChange={(e) => setEstimatedHours(e.target.value)} placeholder="e.g. 8" />
                                </div>
                            </div>
                        </>
                    )}

                    <div className="pt-3 flex gap-3">
                        <button type="button" onClick={onClose} className="flex-1 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] cursor-pointer">Cancel</button>
                        <button type="submit" disabled={!task || saving} className="flex-1 py-3 px-4 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] dark:bg-[#C9A96E] dark:text-[#161C14] font-bold text-xs uppercase tracking-wider disabled:opacity-50 cursor-pointer">
                            {saving ? 'Saving...' : 'Assign Task'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}

export default AssignTaskModal;
