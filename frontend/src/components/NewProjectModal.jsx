import { currencySymbol } from '../utils/currency';
import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, Users, Search, Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { useProjectStore } from '../store/projectStore';
import { useAuthStore } from '../store/authStore';
import phaseService from '../services/phaseService';
import { PROJECT_STATUS_LABELS, toDateInput } from '../utils/projectStatus';

export function NewProjectModal({ isOpen, onClose, employees = [], teams = [], initialData = null }) {
    const { createProject, updateProject, fetchProjects } = useProjectStore();
    // Bill rate and costs are for admins only
    const showMoney = useAuthStore((s) => s.role) === 'ADMIN';
    // Phases typed while making a new project: { name, plannedHours, tasksText (one task per line) }
    const [phases, setPhases] = useState([]);
    const [templates, setTemplates] = useState([]);
    const [clientName, setClientName] = useState('');
    const [status, setStatus] = useState('ACTIVE');
    const [startDate, setStartDate] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [managerId, setManagerId] = useState('');
    const [projectName, setProjectName] = useState('');
    const [projectBillRate, setProjectBillRate] = useState('0');
    const [projectBudget, setProjectBudget] = useState('0');
    const [description, setDescription] = useState('');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);
    const [employeeSearch, setEmployeeSearch] = useState('');
    const [showError, setShowError] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (initialData) {
            setProjectName(initialData.projectName || initialData.name || '');
            setProjectBillRate(String(initialData.billRate || '0'));
            setProjectBudget(String(initialData.budget || initialData.totalCosts || '0'));
            setDescription(initialData.description || '');
            setSelectedEmployeeIds(initialData.assignedEmployeeIds || initialData.assignments?.map(a => a.employeeId) || []);
        } else {
            setProjectName('');
            setProjectBillRate('0');
            setProjectBudget('0');
            setDescription('');
            setSelectedEmployeeIds([]);
        }
        setClientName(initialData?.clientName || '');
        setStatus(initialData?.status || 'ACTIVE');
        setStartDate(toDateInput(initialData?.startDate));
        setDueDate(toDateInput(initialData?.dueDate));
        setManagerId(initialData?.managerId || '');
        setPhases([]);
        setShowError(false);
        setEmployeeSearch('');
    }, [initialData, isOpen]);

    // A template only fills the phase rows below; they can still be edited before saving
    useEffect(() => {
        if (!isOpen || initialData) return;
        phaseService.listTemplates().then((res) => setTemplates(res.data || [])).catch(() => setTemplates([]));
    }, [isOpen, initialData]);
    const fillFromTemplate = (id) => {
        const template = templates.find((t) => t.id === id);
        if (!template) return;
        setPhases(template.phases.map((p) => ({ name: p.name, plannedHours: p.plannedHours ?? '', tasks: p.tasks.length ? [...p.tasks] : [''] })));
    };
    const updatePhaseRow = (index, patch) => setPhases((list) => list.map((p, i) => (i === index ? { ...p, ...patch } : p)));
    const updateTaskRow = (index, taskIndex, value) => setPhases((list) => list.map((p, i) => (i === index ? { ...p, tasks: p.tasks.map((t, j) => (j === taskIndex ? value : t)) } : p)));
    const addTaskRow = (index) => setPhases((list) => list.map((p, i) => (i === index ? { ...p, tasks: [...p.tasks, ''] } : p)));
    const removeTaskRow = (index, taskIndex) => setPhases((list) => list.map((p, i) => (i === index ? { ...p, tasks: p.tasks.filter((_, j) => j !== taskIndex) } : p)));
    const movePhaseRow = (index, step) => setPhases((list) => {
        const to = index + step;
        if (to < 0 || to >= list.length) return list;
        const copy = [...list];
        [copy[index], copy[to]] = [copy[to], copy[index]];
        return copy;
    });

    const managerOptions = useMemo(() => {
        const list = (employees || [])
            .filter(emp => ['ADMIN', 'MANAGER'].includes((emp.role || emp.user?.role || '').toUpperCase())
                && (emp.status || '').toUpperCase() !== 'DEACTIVATED')
            .map(emp => ({ id: emp.id, name: emp.fullName || emp.name }));
        // Keep the saved manager selectable even if this user's list does not include them
        if (initialData?.managerId && !list.some(m => m.id === initialData.managerId)) {
            list.push({ id: initialData.managerId, name: initialData.managerName || 'Current manager' });
        }
        return list;
    }, [employees, initialData]);

    const assignableEmployees = useMemo(() => {
        return (employees || []).filter(emp => {
            const role = (emp.role || emp.user?.role || '').toUpperCase();
            const status = (emp.status || '').toUpperCase();
            return role !== 'ADMIN' && status !== 'DEACTIVATED';
        });
    }, [employees]);

    const filteredEmployees = useMemo(() => {
        const q = employeeSearch.trim().toLowerCase();
        if (!q) return assignableEmployees;
        return assignableEmployees.filter(emp => {
            const name = (emp.fullName || emp.name || '').toLowerCase();
            const email = (emp.email || '').toLowerCase();
            const teamName = ((typeof emp.team === 'object' ? emp.team?.name : emp.team) || '').toLowerCase();
            const speciality = (emp.speciality || '').toLowerCase();
            return name.includes(q) || email.includes(q) || teamName.includes(q) || speciality.includes(q);
        });
    }, [assignableEmployees, employeeSearch]);

    if (!isOpen) return null;

    const handleSave = async (e) => {
        if (e) e.preventDefault();
        if (!projectName.trim()) {
            setShowError(true);
            return;
        }

        const projectData = {
            name: projectName.trim(),
            description: description.trim(),
            // Not sent by a manager, so the saved rate and budget stay as they are
            ...(showMoney ? { billRate: Number(projectBillRate) || 0, budget: Number(projectBudget) || 0 } : {}),
            employeeIds: selectedEmployeeIds,
            clientName: clientName.trim(),
            status,
            startDate,
            dueDate,
            managerId,
            ...(!initialData ? { phases: phases
                .map((p) => ({
                    name: p.name.trim(),
                    plannedHours: p.plannedHours === '' ? undefined : Number(p.plannedHours),
                    tasks: p.tasks.map((t) => t.trim()).filter(Boolean)
                }))
                .filter((p) => p.name || p.tasks.length) } : {}),
        };

        try {
            setIsSubmitting(true);
            if (initialData) {
                await updateProject(initialData.id, projectData);
            } else {
                await createProject(projectData);
            }
            await fetchProjects();
            onClose();
            if (!initialData) {
                setProjectName('');
                setProjectBillRate('0');
                setProjectBudget('0');
                setDescription('');
                setSelectedEmployeeIds([]);
            }
        } catch (error) {
            console.error('Failed to save project:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            {/* Backdrop with prominent blur and dimming */}
            <div 
                className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md transition-opacity animate-fade-in" 
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Modal Card */}
            <div className="relative w-full max-w-2xl bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] rounded-xl shadow-warm-xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-scale-in z-10 my-auto">
                {/* Header */}
                <div className="px-4 py-3 border-b border-[#E5DED2] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                    <div>
                        <h2 className="text-base font-bold font-serif text-[#29291F] dark:text-[#F5F1E9] leading-tight">
                            {initialData ? 'Edit Project' : 'New Project'}
                        </h2>
                        <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                            {initialData ? 'Update project details and assignments' : 'Create a new project and assign team members'}
                        </p>
                    </div>
                    <button 
                        onClick={onClose} 
                        className="p-1.5 rounded-lg text-[#777367] hover:text-[#29291F] dark:text-[#B8B3A7] dark:hover:text-[#F5F1E9] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] transition-all cursor-pointer"
                        title="Close"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Form Content */}
                <form onSubmit={handleSave}>
                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {/* Left Column: Core Project Fields */}
                        <div className="space-y-2.5">
                            {/* Project Name */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">
                                    Project Name <span className="text-[#A84B4B]">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={projectName}
                                    onChange={(e) => {
                                        setProjectName(e.target.value);
                                        if (showError) setShowError(false);
                                    }}
                                    placeholder="e.g. Website Redesign"
                                    className={`w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border rounded-lg px-3 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B] ${
                                        showError ? 'border-[#A84B4B]' : 'border-[#E5DED2] dark:border-[#384232]'
                                    }`}
                                />
                                {showError && <p className="text-[10px] text-[#A84B4B] font-bold">Project name is required</p>}
                            </div>

                            {/* Phases and their tasks (new project only) */}
                            {!initialData && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Phases &amp; tasks <span className="font-semibold text-[#777367]">(optional)</span></label>
                                        {false && templates.length > 0 && (
                                            <select value="" onChange={(e) => fillFromTemplate(e.target.value)} className="h-7 mx-2 flex-1 max-w-[190px] bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none">
                                                <option value="">Fill from template...</option>
                                                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                                            </select>
                                        )}
                                        <button type="button" onClick={() => setPhases((list) => [...list, { name: '', plannedHours: '', tasks: [''] }])} className="flex items-center gap-1 text-[11px] font-bold text-[#B9955B] hover:underline">
                                            <Plus size={12} /> Add phase
                                        </button>
                                    </div>
                                    {phases.length === 0 && (
                                        <p className="text-[10px] text-[#777367]">Add as many phases as you need (e.g. Schematic Design) and the tasks inside each. You can also add them later.</p>
                                    )}
                                    {phases.map((phase, index) => (
                                        <div key={index} className="border border-[#E5DED2] dark:border-[#384232] rounded-lg p-2 space-y-1.5 bg-[#FBF9F4] dark:bg-[#252C20]">
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[10px] font-bold text-[#777367] w-5 shrink-0">{index + 1}.</span>
                                                <input type="text" maxLength={150} value={phase.name} onChange={(e) => updatePhaseRow(index, { name: e.target.value })} placeholder="Phase name, e.g. Schematic Design" className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B]" />
                                                <input type="number" min="0" step="any" value={phase.plannedHours} onChange={(e) => updatePhaseRow(index, { plannedHours: e.target.value })} placeholder="Hours" title="Planned hours (optional)" className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B] !w-16 shrink-0" />
                                                <button type="button" onClick={() => movePhaseRow(index, -1)} disabled={index === 0} title="Move up" className="p-1 text-[#777367] hover:text-[#29291F] disabled:opacity-30"><ChevronUp size={14} /></button>
                                                <button type="button" onClick={() => movePhaseRow(index, 1)} disabled={index === phases.length - 1} title="Move down" className="p-1 text-[#777367] hover:text-[#29291F] disabled:opacity-30"><ChevronDown size={14} /></button>
                                                <button type="button" onClick={() => setPhases((list) => list.filter((_, i) => i !== index))} title="Remove phase" className="p-1 text-[#A84B4B] hover:opacity-70"><Trash2 size={13} /></button>
                                            </div>
                                            <div className="pl-6 space-y-1">
                                                {phase.tasks.map((task, taskIndex) => (
                                                    <div key={taskIndex} className="flex items-center gap-1.5">
                                                        <input type="text" maxLength={150} value={task} onChange={(e) => updateTaskRow(index, taskIndex, e.target.value)}
                                                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTaskRow(index); } }}
                                                            placeholder={`Task ${taskIndex + 1}, e.g. Initial Floor Plan`} className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B]" />
                                                        <button type="button" onClick={() => removeTaskRow(index, taskIndex)} title="Remove task" className="p-1 text-[#A84B4B] hover:opacity-70"><X size={12} /></button>
                                                    </div>
                                                ))}
                                                <button type="button" onClick={() => addTaskRow(index)} className="flex items-center gap-1 text-[11px] font-bold text-[#B9955B] hover:underline"><Plus size={11} /> Add task</button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Client & Status */}
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Client Name</label>
                                    <input type="text" maxLength={150} value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="e.g. ABC Traders" className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-3 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B]" />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Status</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]">
                                        {Object.entries(PROJECT_STATUS_LABELS).map(([value, text]) => (
                                            <option key={value} value={value}>{text}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Start Date & Deadline */}
                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Start Date</label>
                                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]" />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Deadline</label>
                                    <input type="date" min={startDate || undefined} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]" />
                                </div>
                            </div>

                            {/* Project Manager */}
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">Project Manager</label>
                                <select value={managerId} onChange={(e) => setManagerId(e.target.value)} className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]">
                                    <option value="">Not assigned</option>
                                    {managerOptions.map(m => (
                                        <option key={m.id} value={m.id}>{m.name}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Bill Rate & Budget (admin only) */}
                            {showMoney && <div className="grid grid-cols-2 gap-2.5">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">
                                        Bill Rate ({currencySymbol()}/hour)
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367] font-bold text-xs">{currencySymbol()}</span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={projectBillRate}
                                            onChange={(e) => setProjectBillRate(e.target.value)}
                                            className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg pl-6 pr-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]"
                                        />
                                    </div>
                                    <p className="text-[10px] text-[#777367]">What the client pays for one hour. Billed value = billable hours x this rate (not per day).</p>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block">
                                        Budget - company cost limit ({currencySymbol()})
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367] font-bold text-xs">{currencySymbol()}</span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={projectBudget}
                                            onChange={(e) => setProjectBudget(e.target.value)}
                                            className="w-full h-8 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg pl-6 pr-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none transition-all focus:border-[#B9955B]"
                                        />
                                    </div>
                                </div>
                            </div>}
                        </div>

                        {/* Right Column: Description & Assign Employees */}
                        <div className="space-y-2.5 flex flex-col">
                            {/* Project Description */}
                            <div className="space-y-1">
                                <label className="font-bold text-[#29291F] dark:text-[#F5F1E9] block uppercase tracking-wider text-[10px]">
                                    Project Description
                                </label>
                                <textarea
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Enter project scope, goals, or notes..."
                                    rows={2}
                                    className="w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-lg px-3 py-1.5 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none transition-all focus:border-[#B9955B] resize-none"
                                />
                            </div>

                            {/* Assign Employees */}
                            <div className="space-y-1.5 flex-1 flex flex-col">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider flex items-center gap-1.5">
                                    <Users size={12} className="text-[#B9955B]" />
                                    Assign Employees ({selectedEmployeeIds.length} Selected)
                                </label>
                                {assignableEmployees.length > 0 && (
                                    <div className="flex items-center gap-2 text-[10px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedEmployeeIds(assignableEmployees.map(e => e.id))}
                                            className="text-[#B9955B] hover:underline cursor-pointer"
                                        >
                                            Select All
                                        </button>
                                        {selectedEmployeeIds.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedEmployeeIds([])}
                                                className="text-[#A84B4B] hover:underline cursor-pointer"
                                            >
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {assignableEmployees.length > 0 ? (
                                <div className="bg-[#F5F1E9] dark:bg-[#1E2419] rounded-xl border border-[#E5DED2] dark:border-[#384232] overflow-hidden">
                                    {/* Search Input */}
                                    <div className="relative border-b border-[#E5DED2] dark:border-[#384232]">
                                        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" />
                                        <input
                                            type="text"
                                            value={employeeSearch}
                                            onChange={(e) => setEmployeeSearch(e.target.value)}
                                            placeholder="Search by name, email, team, or speciality..."
                                            className="w-full bg-transparent pl-8 pr-3 py-2 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder-[#777367] outline-none"
                                        />
                                    </div>

                                    {/* Scrollable Checklist */}
                                    <div className="max-h-40 overflow-y-auto divide-y divide-[#E5DED2]/60 dark:divide-[#384232]/60">
                                        {filteredEmployees.length === 0 ? (
                                            <p className="text-xs text-[#777367] italic p-3 text-center">
                                                No matching employees found
                                            </p>
                                        ) : (
                                            filteredEmployees.map((emp) => {
                                                const isSelected = selectedEmployeeIds.includes(emp.id);
                                                const teamName = typeof emp.team === 'object' ? emp.team?.name : emp.team;
                                                return (
                                                    <button
                                                        key={emp.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedEmployeeIds(prev =>
                                                                prev.includes(emp.id)
                                                                    ? prev.filter(id => id !== emp.id)
                                                                    : [...prev, emp.id]
                                                            );
                                                        }}
                                                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                                                            isSelected
                                                                ? 'bg-[#30382B]/10 dark:bg-[#B9955B]/15'
                                                                : 'hover:bg-[#EEE8DD]/60 dark:hover:bg-[#252B20]'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                                                                isSelected
                                                                    ? 'border-[#30382B] bg-[#30382B] dark:border-[#B9955B] dark:bg-[#B9955B]'
                                                                    : 'border-[#777367]'
                                                            }`}>
                                                                {isSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                                                            </div>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    <span className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                        {emp.fullName || emp.name}
                                                                    </span>
                                                                    {emp.speciality && (
                                                                        <span className="px-1.5 py-0.5 rounded-md bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D] border border-[#B9955B]/25 text-[9px] font-bold truncate max-w-[180px]">
                                                                            {emp.speciality}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {(teamName || emp.role) && (
                                                                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                                                        {[teamName, emp.role].filter(Boolean).join(' · ')}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-[#777367] italic p-2 bg-[#F5F1E9] dark:bg-[#1E2419] rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                                    No employees found to assign
                                </p>
                            )}
                            </div>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="px-4 py-3 bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-end gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-8 px-4 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EEE8DD] dark:hover:bg-[#283025] transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="h-8 px-5 rounded-lg bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold transition-all shadow-warm-xs uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        >
                            {isSubmitting ? 'Saving...' : 'Save'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
