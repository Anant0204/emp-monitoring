import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, ChevronUp, ChevronDown, Pencil, Loader2 } from 'lucide-react';
import phaseService from '../../services/phaseService';
import { toast } from '../../utils/toastManager';

const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';

const inputCls = 'w-full h-9 px-3 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#B9955B] focus:outline-none text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]';
const labelCls = 'text-[9px] font-bold text-[#8C8270] dark:text-[#9E9789] uppercase tracking-wider mb-1 block';
const btnMain = 'px-3.5 py-2 rounded-lg bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#C9A96E] dark:hover:bg-[#d8b87d] text-[#FDFBF7] dark:text-[#161C14] text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer';
const btnSoft = 'px-3.5 py-2 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] text-[10px] font-bold uppercase tracking-wider disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer';
const iconBtn = 'h-7 w-7 inline-flex items-center justify-center rounded-md text-[#8C8270] hover:text-[#29291F] dark:hover:text-white hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] disabled:opacity-30 cursor-pointer';

// The editor keeps the tasks of a phase as one text box: one task per line
const toForm = (template) => ({
    name: template?.name || '',
    description: template?.description || '',
    phases: (template?.phases?.length ? template.phases : [{ name: '', plannedHours: null, tasks: [] }]).map((p) => ({
        name: p.name,
        plannedHours: p.plannedHours ?? '',
        tasksText: (p.tasks || []).join('\n'),
    })),
});

const toBody = (form) => ({
    name: form.name,
    description: form.description,
    phases: form.phases.map((p) => ({
        name: p.name,
        plannedHours: p.plannedHours === '' ? null : Number(p.plannedHours),
        tasks: p.tasksText.split('\n').map((line) => line.trim()).filter(Boolean),
    })),
});

const TemplateEditor = ({ template, onCancel, onSaved }) => {
    const [form, setForm] = useState(() => toForm(template));
    const [saving, setSaving] = useState(false);

    const setPhase = (index, patch) => setForm((f) => ({ ...f, phases: f.phases.map((p, i) => (i === index ? { ...p, ...patch } : p)) }));
    const addPhase = () => setForm((f) => ({ ...f, phases: [...f.phases, { name: '', plannedHours: '', tasksText: '' }] }));
    const removePhase = (index) => setForm((f) => ({ ...f, phases: f.phases.filter((_, i) => i !== index) }));
    const move = (index, step) => setForm((f) => {
        const target = index + step;
        if (target < 0 || target >= f.phases.length) return f;
        const phases = [...f.phases];
        [phases[index], phases[target]] = [phases[target], phases[index]];
        return { ...f, phases };
    });

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (template) await phaseService.updateTemplate(template.id, toBody(form));
            else await phaseService.createTemplate(toBody(form));
            toast.success(template ? 'Template updated' : 'Template created');
            await onSaved();
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div><label className={labelCls}>Template name</label><input required autoFocus className={inputCls} placeholder="e.g. Architecture Villa" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className={labelCls}>Description (optional)</label><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            </div>

            <div className="space-y-3">
                {form.phases.map((phase, index) => (
                    <div key={index} className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] p-3 space-y-2.5">
                        <div className="flex items-end gap-2">
                            <span className="text-[11px] font-bold text-[#B9955B] pb-2.5 w-4">{index + 1}</span>
                            <div className="flex-1"><label className={labelCls}>Phase name</label><input required className={inputCls} placeholder="e.g. Schematic Design" value={phase.name} onChange={(e) => setPhase(index, { name: e.target.value })} /></div>
                            <div className="w-28"><label className={labelCls}>Planned hours</label><input type="number" min="0.1" step="any" className={inputCls} placeholder="optional" value={phase.plannedHours} onChange={(e) => setPhase(index, { plannedHours: e.target.value })} /></div>
                            <div className="flex pb-0.5">
                                <button type="button" className={iconBtn} disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move up"><ChevronUp size={15} /></button>
                                <button type="button" className={iconBtn} disabled={index === form.phases.length - 1} onClick={() => move(index, 1)} aria-label="Move down"><ChevronDown size={15} /></button>
                                <button type="button" className={iconBtn} disabled={form.phases.length === 1} onClick={() => removePhase(index)} aria-label="Remove phase"><Trash2 size={14} /></button>
                            </div>
                        </div>
                        <div className="pl-6">
                            <label className={labelCls}>Tasks to create in this phase (one per line, optional)</label>
                            <textarea rows={3} className={`${inputCls} h-auto py-2 resize-y`} placeholder={'Initial Floor Plan\nConcept Design'} value={phase.tasksText} onChange={(e) => setPhase(index, { tasksText: e.target.value })} />
                        </div>
                    </div>
                ))}
                <button type="button" className={btnSoft} onClick={addPhase}><Plus size={12} /> Add phase</button>
            </div>

            <div className="flex gap-2 justify-end pt-2 border-t border-[#D6CDBC] dark:border-[#384232]">
                <button type="button" className={btnSoft} onClick={onCancel}>Back</button>
                <button type="submit" className={btnMain} disabled={saving}>{saving && <Loader2 size={12} className="animate-spin" />} Save template</button>
            </div>
        </form>
    );
};

/** Admin: the ready-made phase lists that a new project can start from */
export function PhaseTemplatesModal({ isOpen, onClose }) {
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(false);
    const [editing, setEditing] = useState(null); // null = list, 'new' = a new template, or a template

    const load = async () => {
        setLoading(true);
        try {
            const res = await phaseService.listTemplates();
            setTemplates(res.data || []);
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) { setEditing(null); load(); }
    }, [isOpen]);

    if (!isOpen) return null;

    const remove = async (template) => {
        if (!window.confirm(`Delete the template "${template.name}"? Projects already made from it are not changed.`)) return;
        try {
            await phaseService.deleteTemplate(template.id);
            toast.success('Template deleted');
            await load();
        } catch (err) {
            toast.error(errText(err));
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/70 backdrop-blur-md" onClick={onClose}>
            <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] rounded-xl p-5 shadow-2xl border border-[#D6CDBC] dark:border-[#384232]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#D6CDBC] dark:border-[#384232]">
                    <div>
                        <h3 className="text-lg font-bold font-serif">Phase templates</h3>
                        <p className="text-[11px] text-[#8C8270] dark:text-[#9E9789]">A ready list of phases (and first tasks) for a new project.</p>
                    </div>
                    <button onClick={onClose} className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] text-[#8C8270]"><X size={18} /></button>
                </div>

                {editing ? (
                    <TemplateEditor template={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onSaved={async () => { setEditing(null); await load(); }} />
                ) : (
                    <div className="space-y-3">
                        <button className={btnMain} onClick={() => setEditing('new')}><Plus size={12} /> New template</button>
                        {loading && <p className="text-xs text-[#8C8270] flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading...</p>}
                        {!loading && templates.length === 0 && <p className="text-xs text-[#8C8270] py-4 text-center">No templates yet. Make one, for example "Architecture Villa" with Schematic Design, Design Development and Construction Documents.</p>}
                        {templates.map((template) => (
                            <div key={template.id} className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h4 className="text-sm font-bold truncate">{template.name}</h4>
                                        {template.description && <p className="text-[11px] text-[#8C8270]">{template.description}</p>}
                                    </div>
                                    <div className="flex shrink-0">
                                        <button className={iconBtn} onClick={() => setEditing(template)} aria-label="Edit template"><Pencil size={14} /></button>
                                        <button className={`${iconBtn} hover:text-rose-600`} onClick={() => remove(template)} aria-label="Delete template"><Trash2 size={14} /></button>
                                    </div>
                                </div>
                                <ol className="mt-2 space-y-1">
                                    {template.phases.map((phase, i) => (
                                        <li key={phase.id} className="text-xs">
                                            <span className="font-bold text-[#B9955B] mr-1.5">{i + 1}.</span>
                                            <span className="font-semibold">{phase.name}</span>
                                            {phase.plannedHours ? <span className="text-[#8C8270]"> • {phase.plannedHours}h</span> : null}
                                            {phase.tasks.length > 0 && <span className="text-[#8C8270]"> — {phase.tasks.join(', ')}</span>}
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}

export default PhaseTemplatesModal;
