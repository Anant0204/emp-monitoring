import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Pencil, Plus, Trash2, Loader2, Layers } from 'lucide-react';
import phaseService from '../../services/phaseService';
import taskService from '../../services/taskService';
import { useProjectStore } from '../../store/projectStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { trackedSeconds, phaseTimeText } from '../../utils/phaseTime';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';
const dayText = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

const STATUS = {
    NOT_STARTED: { label: 'Not started', cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20' },
    IN_PROGRESS: { label: 'In progress', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20' },
    COMPLETED: { label: 'Completed', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' },
};
const TASK_STATUS = { BACKLOG: 'Backlog', IN_OPERATIONS: 'In operations', QUALITY_ASSURANCE: 'QA', FINALIZED: 'Finalized' };

const inputCls = 'w-full h-9 px-3 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#B9955B] focus:outline-none text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]';
const labelCls = 'text-[9px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider mb-1 block';
const btnMain = 'px-3 py-2 rounded-lg bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#C9A96E] dark:hover:bg-[#d8b87d] text-[#FDFBF7] dark:text-[#161C14] text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer';
const btnSoft = 'px-3 py-2 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer';
const iconBtn = 'h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8C8270] hover:text-[#29291F] dark:hover:text-white hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] disabled:opacity-30 cursor-pointer';

/** Add or change one phase */
const PhaseForm = ({ projectId, phase, onSaved, onCancel }) => {
    const [form, setForm] = useState({
        name: phase?.name || '',
        plannedHours: phase?.plannedHours ?? '',
        startDate: dayText(phase?.startDate),
        dueDate: dayText(phase?.dueDate),
        status: phase?.status || 'NOT_STARTED',
    });
    const [saving, setSaving] = useState(false);
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    const save = async (e) => {
        e.preventDefault();
        const body = {
            name: form.name,
            plannedHours: form.plannedHours === '' ? null : Number(form.plannedHours),
            startDate: form.startDate || null,
            dueDate: form.dueDate || null,
            status: form.status,
        };
        setSaving(true);
        try {
            if (phase) await phaseService.update(phase.id, body);
            else await phaseService.create({ ...body, projectId });
            toast.success(phase ? 'Phase updated' : 'Phase added');
            await onSaved();
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save} className="rounded-xl border border-[#B9955B]/50 bg-[#EEE8DD]/40 dark:bg-[#1E2419] p-3 space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                <div className="col-span-2">
                    <label className={labelCls}>Phase name</label>
                    <input autoFocus required className={inputCls} placeholder="e.g. Schematic Design" value={form.name} onChange={(e) => set({ name: e.target.value })} />
                </div>
                <div>
                    <label className={labelCls}>Planned hours</label>
                    <input type="number" min="0.1" step="any" className={inputCls} placeholder="optional" value={form.plannedHours} onChange={(e) => set({ plannedHours: e.target.value })} />
                </div>
                <div>
                    <label className={labelCls}>Start</label>
                    <input type="date" className={inputCls} value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
                </div>
                <div>
                    <label className={labelCls}>Deadline</label>
                    <input type="date" className={inputCls} value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
                </div>
            </div>
            {phase && (
                <div className="max-w-[200px]">
                    <label className={labelCls}>Status</label>
                    <select className={inputCls} value={form.status} onChange={(e) => set({ status: e.target.value })}>
                        {Object.entries(STATUS).map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
                    </select>
                </div>
            )}
            <div className="flex gap-2 justify-end">
                <button type="button" className={btnSoft} onClick={onCancel}>Cancel</button>
                <button type="submit" className={btnMain} disabled={saving}>{saving && <Loader2 size={12} className="animate-spin" />} {phase ? 'Save phase' : 'Add phase'}</button>
            </div>
        </form>
    );
};

/** A small row to add one more task to a phase (tasks start in Backlog, assigned later from the Tasks page) */
const AddTaskRow = ({ projectId, phaseId, onAdded }) => {
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);
    const add = async (e) => {
        e.preventDefault();
        const title = name.trim();
        if (!title || saving) return;
        setSaving(true);
        try {
            await taskService.createTask({ name: title, projectId, phaseId: phaseId || undefined, status: 'BACKLOG', priority: 'MEDIUM' });
            setName('');
            await onAdded();
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setSaving(false);
        }
    };
    return (
        <form onSubmit={add} className="flex items-center gap-2 px-3 py-2 border-t border-[#E5DED2] dark:border-[#384232]">
            <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} placeholder="New task name, then Enter" className={cn(inputCls, 'h-8')} />
            <button type="submit" disabled={!name.trim() || saving} className={btnSoft}>{saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add task</button>
        </form>
    );
};

const TaskLines = ({ tasks }) => (
    tasks.length === 0
        ? <p className="px-3 py-2 text-[11px] text-[#9E9789] italic">No tasks in this phase yet.</p>
        : (
            <ul className="divide-y divide-[#E5DED2] dark:divide-[#384232]">
                {tasks.map((task) => (
                    <li key={task.id} className="px-3 py-1.5 flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">{task.name}</span>
                        <span className="flex items-center gap-3 shrink-0 text-[10px] font-semibold text-[#8C8270] dark:text-[#9E9789]">
                            <span>{task.employee?.fullName || 'Unassigned'}</span>
                            <span className="uppercase tracking-wider">{TASK_STATUS[task.status] || task.status}</span>
                        </span>
                    </li>
                ))}
            </ul>
        )
);

/**
 * The phases of one project: progress, tasks inside each phase, and (for admin / manager) add, edit,
 * delete, reorder and "start from a template".
 */
export function ProjectPhases({ project, canManage }) {
    const { fetchProjects } = useProjectStore();
    const { tasks: liveTasks } = useRealTime();
    const [templates, setTemplates] = useState([]);
    const [templateId, setTemplateId] = useState('');
    const [open, setOpen] = useState({});
    const [adding, setAdding] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [busy, setBusy] = useState('');

    const phases = useMemo(() => [...(project.phases || [])].sort((a, b) => a.sortOrder - b.sortOrder), [project.phases]);
    const tasks = project.tasksData || [];
    const byPhase = useMemo(() => {
        const map = new Map();
        for (const task of tasks) {
            const key = task.phaseId || '';
            map.set(key, [...(map.get(key) || []), task]);
        }
        return map;
    }, [tasks]);

    useEffect(() => {
        if (!canManage) return;
        phaseService.listTemplates().then((res) => setTemplates(res.data || [])).catch(() => setTemplates([]));
    }, [canManage]);

    const reload = () => fetchProjects();
    const run = async (key, action, okText) => {
        setBusy(key);
        try {
            await action();
            if (okText) toast.success(okText);
            await reload();
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setBusy('');
        }
    };

    const move = (index, step) => {
        const ids = phases.map((p) => p.id);
        const target = index + step;
        if (target < 0 || target >= ids.length) return;
        [ids[index], ids[target]] = [ids[target], ids[index]];
        run('move', () => phaseService.reorder(project.id, ids));
    };
    const remove = (phase) => {
        const count = (byPhase.get(phase.id) || []).length;
        const note = count ? ` Its ${count} task${count > 1 ? 's' : ''} will stay in the project, under "No phase".` : '';
        if (window.confirm(`Delete the phase "${phase.name}"?${note}`)) run('delete', () => phaseService.remove(phase.id), 'Phase deleted');
    };
    const applyTemplate = () => {
        const template = templates.find((t) => t.id === templateId);
        if (!template) return;
        const taskCount = template.phases.reduce((sum, p) => sum + p.tasks.length, 0);
        if (window.confirm(`Add ${template.phases.length} phases and ${taskCount} tasks from "${template.name}" to this project?`)) {
            run('template', () => phaseService.applyTemplate(project.id, templateId), 'Template applied').then(() => setTemplateId(''));
        }
    };

    const loose = byPhase.get('') || [];

    return (
        <div className="space-y-3">
            {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                    <button className={btnMain} onClick={() => { setAdding(true); setEditingId(null); }} disabled={adding}><Plus size={12} /> Add phase</button>
                    {false && templates.length > 0 && (
                        <div className="flex items-center gap-2 ml-auto">
                            <select className={cn(inputCls, 'w-48')} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                                <option value="">Start from a template...</option>
                                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                            </select>
                            <button className={btnSoft} disabled={!templateId || busy === 'template'} onClick={applyTemplate}>{busy === 'template' && <Loader2 size={12} className="animate-spin" />} Apply</button>
                        </div>
                    )}
                </div>
            )}

            {adding && <PhaseForm projectId={project.id} onCancel={() => setAdding(false)} onSaved={async () => { setAdding(false); await reload(); }} />}

            {phases.length === 0 && !adding && (
                <div className="py-6 text-center bg-[#EEE8DD]/30 dark:bg-[#1E2419]/40 rounded-xl border border-dashed border-[#D6CDBC] dark:border-[#384232]">
                    <Layers className="mx-auto text-[#8C8270] mb-1.5" size={22} />
                    <h4 className="text-xs font-bold text-[#8C8270] uppercase tracking-wider">No phases yet</h4>
                    <p className="text-[11px] font-medium text-[#9E9789] mt-0.5">{canManage ? 'Add a phase, or start from a template.' : 'Phases appear here when your manager adds them.'}</p>
                </div>
            )}

            {phases.map((phase, index) => {
                const list = byPhase.get(phase.id) || [];
                const done = list.filter((t) => t.status === 'FINALIZED').length;
                const progress = list.length ? Math.round((done / list.length) * 100) : 0;
                const expanded = !!open[phase.id];
                const status = STATUS[phase.status] || STATUS.NOT_STARTED;
                if (editingId === phase.id) {
                    return <PhaseForm key={phase.id} projectId={project.id} phase={phase} onCancel={() => setEditingId(null)} onSaved={async () => { setEditingId(null); await reload(); }} />;
                }
                return (
                    <div key={phase.id} className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-white/40 dark:bg-[#1E2419]/40 overflow-hidden">
                        <div className="px-3 py-2.5 flex items-center gap-2">
                            <button className={iconBtn} onClick={() => setOpen((o) => ({ ...o, [phase.id]: !o[phase.id] }))} aria-label="Show tasks">
                                {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                            </button>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-bold text-[#B9955B]">{index + 1}</span>
                                    <h4 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{phase.name}</h4>
                                    <span className={cn('px-2 py-0.5 rounded-full border text-[9px] font-bold uppercase tracking-wider', status.cls)}>{status.label}</span>
                                </div>
                                <p className="text-[10px] font-medium text-[#8C8270] dark:text-[#9E9789] mt-0.5">
                                    {list.length} task{list.length === 1 ? '' : 's'}
                                    {` • ⏱ ${phaseTimeText(trackedSeconds((liveTasks || []).filter((t) => t.phaseId === phase.id)), phase.plannedHours)}`}
                                    {phase.startDate || phase.dueDate ? ` • ${dayText(phase.startDate) || '?'} to ${dayText(phase.dueDate) || '?'}` : ''}
                                </p>
                                <div className="mt-1.5 flex items-center gap-2">
                                    <div className="h-1.5 flex-1 rounded-full bg-[#E5DED2] dark:bg-[#384232] overflow-hidden"><div className="h-full bg-[#5E7D64]" style={{ width: `${progress}%` }} /></div>
                                    <span className="text-[10px] font-bold tabular-nums text-[#575043] dark:text-[#C5BEB0] w-16 text-right">{done}/{list.length} • {progress}%</span>
                                </div>
                            </div>
                            {canManage && (
                                <div className="flex items-center shrink-0">
                                    <button className={iconBtn} disabled={index === 0 || !!busy} onClick={() => move(index, -1)} aria-label="Move up"><ChevronUp size={15} /></button>
                                    <button className={iconBtn} disabled={index === phases.length - 1 || !!busy} onClick={() => move(index, 1)} aria-label="Move down"><ChevronDown size={15} /></button>
                                    <button className={iconBtn} onClick={() => { setEditingId(phase.id); setAdding(false); }} aria-label="Edit phase"><Pencil size={14} /></button>
                                    <button className={cn(iconBtn, 'hover:text-rose-600')} disabled={!!busy} onClick={() => remove(phase)} aria-label="Delete phase"><Trash2 size={14} /></button>
                                </div>
                            )}
                        </div>
                        {expanded && <div className="border-t border-[#E5DED2] dark:border-[#384232]"><TaskLines tasks={list} />{canManage && <AddTaskRow projectId={project.id} phaseId={phase.id} onAdded={reload} />}</div>}
                    </div>
                );
            })}

            {loose.length > 0 && (
                <div className="rounded-xl border border-dashed border-[#D6CDBC] dark:border-[#384232] overflow-hidden">
                    <button className="w-full px-3 py-2.5 flex items-center gap-2 text-left cursor-pointer" onClick={() => setOpen((o) => ({ ...o, none: !o.none }))}>
                        {open.none ? <ChevronDown size={15} className="text-[#8C8270]" /> : <ChevronRight size={15} className="text-[#8C8270]" />}
                        <span className="text-sm font-bold text-[#8C8270] dark:text-[#9E9789]">No phase</span>
                        <span className="text-[10px] font-medium text-[#9E9789]">{loose.length} task{loose.length === 1 ? '' : 's'}</span>
                    </button>
                    {open.none && <div className="border-t border-[#E5DED2] dark:border-[#384232]"><TaskLines tasks={loose} /></div>}
                </div>
            )}
        </div>
    );
}

export default ProjectPhases;
