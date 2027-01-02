import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Bell,
    Calendar,
    Search,
    Info,
    Plus,
    LayoutGrid,
    Download,
    Edit3,
    Trash2,
    Eye,
    ChevronDown
} from 'lucide-react';
import { ProjectInsights } from '../components/projects/ProjectInsights';
import { TimeCost } from './TimeCost';
import { ProjectTimeView } from '../components/timesheets/ProjectTimeView';
import { PhaseTemplatesModal } from '../components/phases/PhaseTemplatesModal';
import { NewProjectModal } from '../components/NewProjectModal';
import { ProjectDetailModal } from '../components/ProjectDetailModal';
import { hours, usedTone } from '../components/projects/projectTimeStats';
import { FilterDropdown } from '../components/FilterDropdown';
import { GlobalCalendar } from '../components/GlobalCalendar';
import { useRealTime } from '../hooks/RealTimeContext';
import { useAuthStore } from '../store/authStore';
import { useProjectStore } from '../store/projectStore';
import { cn } from '../utils/cn';
import { formatMoney, formatMoneyPlain, currencySymbol } from '../utils/currency';
import { projectStatusLabel, formatProjectDate, isProjectOverdue } from '../utils/projectStatus';

export function Projects() {
    const navigate = useNavigate();
    const { employees, teams } = useRealTime();
    const { projects, fetchProjects, loading, deleteProject } = useProjectStore();
    const { role } = useAuthStore();
    // Bill rate and costs are for admins only
    const showMoney = role === 'ADMIN';
    const [editingProject, setEditingProject] = useState(null);
    const [viewingProject, setViewingProject] = useState(null);
    const [viewingTab, setViewingTab] = useState(null); // the tab the details open on (null = its default)
    const openProject = (project, tab = null) => { setViewingTab(tab); setViewingProject(project); };
    const isEmployee = role === 'EMPLOYEE';
    const rolePath = role ? `/${role.toLowerCase()}` : '';
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [projectSearch, setProjectSearch] = useState('');
    const [openAssignId, setOpenAssignId] = useState(null);
    const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
    // Time & Cost tab is for admins only; the old /time-cost link opens it through ?view=time-cost
    const [searchParams] = useSearchParams();
    const [view, setView] = useState(() => (searchParams.get('view') === 'time-cost' && role === 'ADMIN' ? 'timecost' : 'projects')); // projects | enterprise | projecttime | timecost

    useEffect(() => {
        if (!openAssignId) return;
        const close = () => setOpenAssignId(null);
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
    }, [openAssignId]);
    const [isGridView, setIsGridView] = useState(false);

    useEffect(() => {
        fetchProjects();

        const interval = setInterval(() => {
            fetchProjects();
        }, 30000);
        return () => clearInterval(interval);
    }, [fetchProjects]);

    const handleDownload = () => {
        const rows = [
            ['Project Name', 'Client', 'Status', 'Deadline', 'Manager', 'Assignees', 'Tasks', 'Tracked Hours', 'Billable Hours', 'Pending Hours', 'Draft Hours', 'Rejected Hours', 'Phase', 'Phase Used (%)', ...(showMoney ? [`Bill Rate (${currencySymbol()}/hour)`, `Budget (${currencySymbol()})`, `Labour Cost (${currencySymbol()})`, 'Budget Used (%)'] : [])],
            ...projects.map(p => [
                p.projectName, p.clientName || '', projectStatusLabel(p.status), p.dueDate ? String(p.dueDate).slice(0, 10) : '',
                p.managerName || '', p.assignees, p.tasks,
                ...['approvedSeconds', 'billableSeconds', 'pendingSeconds', 'draftSeconds', 'rejectedSeconds'].map(key => ((p.time?.[key] || 0) / 3600).toFixed(2)),
                p.time?.phaseUsed?.name || '', p.time?.phaseUsed?.percent ?? '',
                ...(showMoney ? [formatMoneyPlain(p.billRate || 0), formatMoneyPlain(Number(p.totalCosts) || 0), formatMoneyPlain(p.labourCost || 0), p.budgetUsed ?? ''] : [])
            ])
        ];
        // Quote every cell, and stop text being run as a spreadsheet formula
        const cell = (value) => `"${String(value ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
        const csv = rows.map(r => r.map(cell).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'projects.csv'; a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="w-full space-y-6">
            {/* Top Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="font-serif text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">{isEmployee ? 'My Projects' : 'Projects'}</h1>
                    {isEmployee && <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7] mt-0.5">Your projects and your own time on each phase</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                    {role === 'ADMIN' && (
                        <button
                            onClick={() => setIsTemplatesOpen(true)}
                            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 h-9 border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] px-3.5 rounded-xl text-[11px] font-semibold transition-all uppercase tracking-wider active:scale-95 cursor-pointer"
                        >
                            <span>Phase Templates</span>
                        </button>
                    )}
                    {(role === 'ADMIN' || role === 'MANAGER') && (
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 h-9 bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] px-3.5 rounded-xl text-[11px] font-semibold shadow-warm-sm transition-all uppercase tracking-wider active:scale-95 cursor-pointer"
                        >
                            <Plus size={14} className="text-[#D3B98D]" />
                            <span>Add New Project</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Tabs */}
            <div className="inline-flex items-center gap-1 p-1 bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-2xl">
                {[['projects', 'Projects'], ['enterprise', 'Enterprise Projects'], ['projecttime', 'Project Time'], ...(role === 'ADMIN' ? [['timecost', 'Time & Cost']] : [])].map(([id, label]) => (
                    <button
                        key={id}
                        onClick={() => setView(id)}
                        className={cn(
                            'px-3 py-1.5 text-[11px] font-semibold rounded-xl uppercase tracking-wider transition-all cursor-pointer',
                            view === id ? 'bg-[#30382B] text-[#FDFBF7] shadow-warm-xs' : 'text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                        )}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {view === 'projects' && (<>
            {/* Search & Actions Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div className="relative group w-full md:max-w-md">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search size={16} className="text-[#777367] dark:text-[#B8B3A7] group-focus-within:text-[#B9955B] transition-colors" strokeWidth={2.5} />
                    </div>
                    <input
                        type="text"
                        placeholder="Search by project or client name..."
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                        className="w-full h-11 bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-xl pl-11 pr-4 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:ring-2 focus:ring-[#B9955B]/20 focus:border-[#B9955B] outline-none transition-all placeholder:text-[#777367] dark:placeholder:text-[#888173] shadow-warm-xs"
                    />
                </div>

                <div className="flex items-center gap-3 self-end md:self-auto">
                    {role !== 'EMPLOYEE' && (
                        <button
                            onClick={handleDownload}
                            title="Download CSV report"
                            className="h-9 px-3.5 flex items-center justify-center gap-1.5 bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#2E362A] transition-all rounded-xl shadow-warm-xs active:scale-95 cursor-pointer text-[11px] font-semibold"
                        >
                            <Download size={13} className="text-[#B9955B]" />
                            <span className="uppercase tracking-wider">Export Report</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Main Content Area (Dashboard-Style Compact Table) */}
            <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left min-w-[980px]">
                        <thead className="bg-[#E5DDCF]/40 dark:bg-[#1E2419]/60 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#D6CDBC] dark:border-[#384232]">
                            <tr>
                                <th className="px-4 py-2.5">Project Name</th>
                                <th className="px-3 py-2.5">Assign To</th>
                                <th className="px-3 py-2.5 text-center">Assignees</th>
                                <th className="px-3 py-2.5 text-center">Tasks</th>
                                {isEmployee ? (<>
                                    <th className="px-3 py-2.5 text-center">My approved time</th>
                                    <th className="px-3 py-2.5 text-center">Pending</th>
                                </>) : (<>
                                    <th className="px-3 py-2.5 text-center">Tracked</th>
                                    <th className="px-3 py-2.5 text-center">Billable</th>
                                    <th className="px-3 py-2.5 text-center">Phase used</th>
                                </>)}
                                {role !== 'EMPLOYEE' ? (
                                    <>
                                        {showMoney && <th className="px-3 py-2.5 text-center">Rate / hour</th>}
                                        {showMoney && <th className="px-3 py-2.5 text-center">Budget used</th>}
                                        <th className="px-4 py-2.5 text-right">Actions</th>
                                    </>
                                ) : (
                                    <th className="px-4 py-2.5 text-center">Status</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D6CDBC]/50 dark:divide-[#384232]">
                            {(() => {
                                if (loading) {
                                    return (
                                        <tr>
                                            <td colSpan={showMoney ? 10 : isEmployee ? 7 : 8} className="px-4 py-10 text-center font-semibold text-xs text-[#777367] dark:text-[#B8B3A7] animate-pulse">
                                                Fetching project data...
                                            </td>
                                        </tr>
                                    );
                                }

                                const filtered = projects.filter(p => `${p.projectName || p.name || ''} ${p.clientName || ''} ${p.assignedTo || ''}`.toLowerCase().includes(projectSearch.toLowerCase()));
                                if (filtered.length === 0) {
                                    return (
                                        <tr>
                                            <td colSpan={showMoney ? 10 : isEmployee ? 7 : 8} className="px-4 py-12 text-center">
                                                <div className="flex flex-col items-center justify-center">
                                                    <div className="h-12 w-12 rounded-full bg-[#EEE8DD] dark:bg-[#1E2419] flex items-center justify-center mb-2">
                                                        <Search size={20} className="text-[#B9955B]" />
                                                    </div>
                                                    <h3 className="text-sm font-serif font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                        {role === 'EMPLOYEE' && !projectSearch ? 'No Projects Assigned' : 'No Projects Found'}
                                                    </h3>
                                                    <p className="text-xs text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                                                        {role === 'EMPLOYEE' && !projectSearch
                                                            ? 'No projects assigned to you yet. Contact your manager.'
                                                            : 'Try adjusting your search'}
                                                    </p>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                }

                                return filtered.map((project, idx) => (
                                    <tr
                                        key={project.id || idx}
                                        onClick={() => openProject(project, isEmployee ? 'time' : null)}
                                        className="bg-[#F5F1E9] dark:bg-[#1E2419] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-colors cursor-pointer"
                                    >
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-2.5">
                                                <div className="h-7 w-7 rounded-lg bg-[#30382B] text-[#D3B98D] flex items-center justify-center text-[10px] font-bold font-serif shrink-0">
                                                    {(project.projectName || project.name || 'PR').substring(0, 2).toUpperCase()}
                                                </div>
                                                <div className="min-w-0 leading-tight">
                                                    <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                        {project.projectName || project.name}
                                                    </div>
                                                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                                        {[
                                                            project.clientName,
                                                            role !== 'EMPLOYEE' ? projectStatusLabel(project.status) : null,
                                                            project.managerName ? `Mgr: ${project.managerName}` : null
                                                        ].filter(Boolean).join(' · ')}
                                                        {project.dueDate && (
                                                            <span className={cn("ml-1.5", isProjectOverdue(project) ? "text-[#A84B4B] font-bold" : "")}>
                                                                · Due {formatProjectDate(project.dueDate)}{isProjectOverdue(project) ? ' (Overdue)' : ''}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-2 relative">
                                            {(() => {
                                                const names = Array.isArray(project.assignedEmployees) && project.assignedEmployees.length > 0
                                                    ? project.assignedEmployees
                                                    : (project.assignedTo ? String(project.assignedTo).split(',').map(s => s.trim()).filter(Boolean) : []);
                                                if (names.length === 0) {
                                                    return <span className="text-[11px] text-[#9E988A] italic">Unassigned</span>;
                                                }
                                                const rowKey = project.id || idx;
                                                const isOpen = openAssignId === rowKey;
                                                return (
                                                    <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
                                                        <button
                                                            type="button"
                                                            onClick={() => setOpenAssignId(isOpen ? null : rowKey)}
                                                            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-colors cursor-pointer whitespace-nowrap"
                                                        >
                                                            <span className="truncate max-w-[95px]">{names.length === 1 ? names[0] : `${names.length} Assigned`}</span>
                                                            <ChevronDown size={11} className={cn("text-[#777367] transition-transform", isOpen && "rotate-180")} />
                                                        </button>
                                                        {isOpen && (
                                                            <div className="absolute left-0 top-full mt-1 z-50 w-44 bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl shadow-xl border border-[#D6CDBC] dark:border-[#384232] py-1 max-h-44 overflow-y-auto">
                                                                {names.map((n, i) => (
                                                                    <div key={i} className="px-3 py-1.5 text-[11px] font-medium text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD]/60 dark:hover:bg-[#1E2419] truncate">
                                                                        {n}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-3 py-2 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                            {project.assignees}
                                        </td>
                                        <td className="px-3 py-2 text-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                            {project.tasks}
                                        </td>
                                        {isEmployee ? (<>
                                            <td className="px-3 py-2 text-center text-xs font-bold tabular-nums text-[#29291F] dark:text-[#F5F1E9]">{hours(project.time?.approvedSeconds)}</td>
                                            <td className="px-3 py-2 text-center text-xs font-bold tabular-nums text-[#C98A3C] dark:text-[#E5B56D]">
                                                {hours(project.time?.pendingSeconds)}
                                                {project.time?.draftSeconds > 0 && <div className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]" title="Not submitted yet">{hours(project.time.draftSeconds)} draft</div>}
                                                {project.time?.rejectedSeconds > 0 && <div className="text-[10px] font-semibold text-[#A84B4B] dark:text-[#E8A5A5]" title="Rejected, not submitted again">{hours(project.time.rejectedSeconds)} rejected</div>}
                                            </td>
                                        </>) : (<>
                                            <td className="px-3 py-2 text-center text-xs font-bold tabular-nums">
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); openProject(project, 'time'); }}
                                                    title="Approved hours. Click for the hours by phase and person."
                                                    className="text-[#29291F] dark:text-[#F5F1E9] underline decoration-dotted underline-offset-2 cursor-pointer"
                                                >
                                                    {hours(project.time?.approvedSeconds)}
                                                </button>
                                                {project.time?.pendingSeconds > 0 && <div className="text-[10px] font-semibold text-[#C98A3C] dark:text-[#E5B56D]">+{hours(project.time.pendingSeconds)} pending</div>}
                                                {project.time?.draftSeconds > 0 && <div className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]" title="Not submitted yet">{hours(project.time.draftSeconds)} draft</div>}
                                                {project.time?.rejectedSeconds > 0 && <div className="text-[10px] font-semibold text-[#A84B4B] dark:text-[#E8A5A5]" title="Rejected, not submitted again">{hours(project.time.rejectedSeconds)} rejected</div>}
                                            </td>
                                            <td className="px-3 py-2 text-center text-xs font-bold tabular-nums text-[#29291F] dark:text-[#F5F1E9]">{hours(project.time?.billableSeconds)}</td>
                                            <td className="px-3 py-2 text-center text-xs font-bold tabular-nums">
                                                {project.time?.phaseUsed ? (<>
                                                    <span className={usedTone(project.time.phaseUsed.percent)}>{project.time.phaseUsed.percent}%</span>
                                                    <div className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7] truncate max-w-[110px] mx-auto">{project.time.phaseUsed.name}</div>
                                                </>) : <span className="text-[#777367]" title="No phase with planned hours">-</span>}
                                            </td>
                                        </>)}
                                        {role !== 'EMPLOYEE' ? (
                                            <>
                                                {showMoney && (
                                                    <td className="px-3 py-2 text-center text-xs font-bold text-[#5E7D64] dark:text-[#8BB394] tabular-nums">
                                                        {formatMoney(project.billRate || 0)}
                                                    </td>
                                                )}
                                                {showMoney && (
                                                    <td className="px-3 py-2 text-center text-xs font-bold tabular-nums">
                                                        {project.budgetUsed === null || project.budgetUsed === undefined
                                                            ? <span className="text-[#777367]" title="This project has no budget">-</span>
                                                            : <span className={usedTone(project.budgetUsed)}>{project.budgetUsed}%</span>}
                                                        <div className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">{formatMoney(project.labourCost || 0)} of {formatMoney(Number(project.totalCosts) || 0)}</div>
                                                        {project.costMissing && <div className="text-[10px] font-semibold text-[#A84B4B] dark:text-[#E07A7A]" title="Some time was approved for a person without pay, so its cost is not included. Set their pay, reopen the week and approve it again.">Cost incomplete</div>}
                                                    </td>
                                                )}
                                                <td className="px-4 py-2 text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                openProject(project);
                                                            }}
                                                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] text-[#5E7D64] hover:text-[#30382B] dark:hover:text-[#F5F1E9] border border-[#D6CDBC] dark:border-[#384232] transition-all cursor-pointer"
                                                            title="Add phases and tasks to this project"
                                                        >
                                                            <Plus size={13} />
                                                        </button>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                openProject(project);
                                                            }}
                                                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] border border-[#D6CDBC] dark:border-[#384232] transition-all cursor-pointer"
                                                            title="View Project Details"
                                                        >
                                                            <Eye size={13} />
                                                        </button>
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setEditingProject(project);
                                                                setIsModalOpen(true);
                                                            }}
                                                            className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] text-[#B9955B] hover:text-[#A17D45] border border-[#D6CDBC] dark:border-[#384232] transition-all cursor-pointer"
                                                            title="Edit Project"
                                                        >
                                                            <Edit3 size={13} />
                                                        </button>
                                                        {role === 'ADMIN' && (
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (window.confirm('Are you sure you want to delete this project?')) {
                                                                        deleteProject(project.id);
                                                                    }
                                                                }}
                                                                className="h-7 w-7 flex items-center justify-center rounded-lg bg-[#FAF3F2] dark:bg-[#3D2525] text-[#A84B4B] hover:bg-[#A84B4B] hover:text-white border border-[#E8CECE] dark:border-[#522929] transition-all cursor-pointer"
                                                                title="Delete Project"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </>
                                        ) : (
                                            <td className="px-4 py-2 text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                    <span className="text-[10px] font-bold text-[#5E7D64] dark:text-[#8BB394] bg-[#5E7D64]/15 px-2.5 py-0.5 rounded-full border border-[#5E7D64]/30">
                                                        {projectStatusLabel(project.status)}
                                                    </span>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openProject(project);
                                                        }}
                                                        className="h-7 px-2.5 flex items-center gap-1 rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] text-[#B9955B] hover:bg-[#B9955B] hover:text-white border border-[#D6CDBC] dark:border-[#384232] text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                                                        title="View Project Tasks"
                                                    >
                                                        <Eye size={12} />
                                                        <span>View</span>
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ));
                            })()}
                        </tbody>
                    </table>
                </div>
            </div>

            </>)}

            {view === 'enterprise' && <ProjectInsights />}
            {view === 'projecttime' && <ProjectTimeView employees={employees} />}
            {view === 'timecost' && role === 'ADMIN' && <TimeCost embedded />}

            <PhaseTemplatesModal isOpen={isTemplatesOpen} onClose={() => setIsTemplatesOpen(false)} />

            <NewProjectModal
                isOpen={isModalOpen}
                onClose={() => {
                    setIsModalOpen(false);
                    setEditingProject(null);
                }}
                initialData={editingProject}
                employees={employees}
                teams={teams}
            />


            <ProjectDetailModal
                isOpen={!!viewingProject}
                onClose={() => setViewingProject(null)}
                project={viewingProject}
                initialTab={viewingTab}
            />
        </div>
    );
}
