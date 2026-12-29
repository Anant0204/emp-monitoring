import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import projectTimeService from '../../services/projectTimeService';
import { toast } from '../../utils/toastManager';

const inputCls = 'w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] disabled:opacity-60';
const labelCls = 'text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] block mb-1.5';

/**
 * Add or edit time on a project.
 * options { today, projects }; people: the employees an admin can choose from (empty for everyone else).
 * Timer and agent time keeps its date, project, task and hours: only phase, description and billable change.
 */
export function ProjectTimeFormModal({ entry, options, people = [], myId, defaultDate, onClose, onDone }) {
    const fixed = Boolean(entry) && entry.source !== 'MANUAL';
    const [f, setF] = useState({
        employeeId: entry?.employee?.id || myId || '',
        date: entry?.date || defaultDate || options.today,
        projectId: entry?.project?.id || (options.projects.length === 1 ? options.projects[0].id : ''),
        phaseId: entry?.phase?.id || '',
        taskId: entry?.task?.id || '',
        hours: entry ? String(Math.floor(entry.minutes / 60)) : '',
        mins: entry ? String(entry.minutes % 60) : '',
        description: entry?.description || '',
        billable: entry ? entry.billable : true,
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const patch = (changes) => setF((prev) => ({ ...prev, ...changes }));
    const set = (key) => (e) => patch({ [key]: e.target.value });

    const project = options.projects.find((p) => p.id === f.projectId);
    const phases = project?.phases || [];
    const allTasks = project?.tasks || [];
    // With a phase chosen: its tasks, and the tasks that are in no phase
    const tasks = allTasks.filter((t) => !f.phaseId || !t.phaseId || t.phaseId === f.phaseId);

    const choosePhase = (e) => {
        const phaseId = e.target.value;
        const task = allTasks.find((t) => t.id === f.taskId);
        patch({ phaseId, ...(task?.phaseId && task.phaseId !== phaseId && !fixed ? { taskId: '' } : {}) });
    };
    const chooseTask = (e) => {
        const task = allTasks.find((t) => t.id === e.target.value);
        patch({ taskId: e.target.value, ...(task?.phaseId ? { phaseId: task.phaseId } : {}) });
    };

    const submit = async (e) => {
        e.preventDefault();
        if (saving) return;
        const minutes = Number(f.hours || 0) * 60 + Number(f.mins || 0);
        const problem = (!fixed && !f.employeeId && 'Choose an employee')
            || (!fixed && !f.projectId && 'Choose a project')
            || (!fixed && phases.length > 0 && !f.phaseId && 'Choose a phase')
            || (!fixed && !(minutes > 0) && 'Enter the time')
            || (f.description.trim().length < 3 && 'Please write what was done');
        if (problem) { setError(problem); return; }

        setError('');
        setSaving(true);
        const common = { phaseId: f.phaseId || null, description: f.description.trim(), billable: f.billable };
        const body = fixed ? common : { ...common, date: f.date, projectId: f.projectId, taskId: f.taskId || null, minutes };
        try {
            if (entry) await projectTimeService.update(entry.id, body);
            else await projectTimeService.create({ ...body, employeeId: f.employeeId });
            toast.success(entry ? 'Time updated' : 'Time saved');
            onDone();
        } catch (err) {
            setError(err.userMessage || 'Could not save the time');
            setSaving(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40">
            <form onSubmit={submit} noValidate className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl shadow-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">{entry ? 'Edit project time' : 'Add project time'}</h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] cursor-pointer"><X size={18} /></button>
                </div>

                {entry && people.length > 0 && <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{entry.employee?.fullName}</p>}
                {!entry && people.length > 0 && (
                    <div>
                        <label htmlFor="pt-person" className={labelCls}>Employee</label>
                        <select id="pt-person" value={f.employeeId} onChange={set('employeeId')} className={inputCls}>
                            <option value="">Choose employee</option>
                            {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.id === myId ? ' (you)' : ''}</option>)}
                        </select>
                    </div>
                )}
                <div>
                    <label htmlFor="pt-date" className={labelCls}>Date</label>
                    <input id="pt-date" type="date" max={options.today} value={f.date} onChange={set('date')} disabled={fixed} className={inputCls} />
                </div>
                <div>
                    <label htmlFor="pt-project" className={labelCls}>Project</label>
                    <select id="pt-project" value={f.projectId} onChange={(e) => patch({ projectId: e.target.value, phaseId: '', taskId: '' })} disabled={fixed} className={inputCls}>
                        <option value="">{options.projects.length ? 'Choose project' : 'No project is assigned to you'}</option>
                        {entry?.project && !project && <option value={entry.project.id}>{entry.project.name}</option>}
                        {options.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="pt-phase" className={labelCls}>Phase</label>
                        <select id="pt-phase" value={f.phaseId} onChange={choosePhase} disabled={!phases.length} className={inputCls}>
                            <option value="">{!f.projectId ? 'Choose a project first' : phases.length ? 'Choose phase' : 'No phases'}</option>
                            {entry?.phase && !phases.some((p) => p.id === entry.phase.id) && <option value={entry.phase.id}>{entry.phase.name}</option>}
                            {phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="pt-task" className={labelCls}>Task (optional)</label>
                        <select id="pt-task" value={f.taskId} onChange={chooseTask} disabled={fixed || !project} className={inputCls}>
                            <option value="">No task</option>
                            {entry?.task && f.taskId === entry.task.id && !tasks.some((t) => t.id === entry.task.id) && <option value={entry.task.id}>{entry.task.name}</option>}
                            {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="pt-hours" className={labelCls}>Hours</label>
                        <input id="pt-hours" type="number" min="0" max="24" step="1" placeholder="0" value={f.hours} onChange={set('hours')} disabled={fixed} className={inputCls} />
                    </div>
                    <div>
                        <label htmlFor="pt-mins" className={labelCls}>Minutes</label>
                        <input id="pt-mins" type="number" min="0" max="59" step="1" placeholder="0" value={f.mins} onChange={set('mins')} disabled={fixed} className={inputCls} />
                    </div>
                </div>
                <div>
                    <label htmlFor="pt-description" className={labelCls}>Description</label>
                    <textarea id="pt-description" rows={3} maxLength={1000} value={f.description} onChange={set('description')} placeholder="e.g. Site visit and measurements" className={`${inputCls} resize-none`} />
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer w-fit">
                    <input type="checkbox" checked={f.billable} onChange={(e) => patch({ billable: e.target.checked })} className="h-4 w-4 accent-[#B9955B]" />
                    Billable (the client pays for this time)
                </label>
                {fixed && <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">This time was recorded automatically, so its date, project, task and hours cannot be changed.</p>}
                {error && <p role="alert" className="text-[11px] font-semibold text-[#B04A4A] dark:text-[#E08A8A]">{error}</p>}
                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-bold text-[#777367] dark:text-[#B8B3A7] cursor-pointer">Cancel</button>
                    <button type="submit" disabled={saving} className="h-9 px-4 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5">
                        {saving && <Loader2 size={13} className="animate-spin" />} {entry ? 'Save changes' : 'Save time'}
                    </button>
                </div>
            </form>
        </div>,
        document.body
    );
}

export default ProjectTimeFormModal;
