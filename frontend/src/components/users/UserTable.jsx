import React, { useRef, useState, useEffect } from 'react';
import { MoreVertical, User } from 'lucide-react';
import { cn } from '../../utils/cn';

function Avatar({ name, role }) {
    const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    return (
        <div className="h-7 w-7 rounded-lg bg-[#30382B] dark:bg-[#B9955B] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
            {initials || <User size={12} />}
        </div>
    );
}

const ROLE_COLORS = {
    admin: 'text-primary-700 dark:text-primary-400',
    manager: 'text-blue-600 dark:text-blue-400',
    employee: 'text-amber-600 dark:text-amber-400',
    client: 'text-emerald-600 dark:text-emerald-400',
};

function ActionMenu({ user, onEdit, onRemove }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    React.useEffect(() => {
        const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);
    return (
        <div className="relative" ref={ref}>
            <button onClick={() => setOpen(!open)} className="h-7 w-7 flex items-center justify-center rounded-lg text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#1E2419] transition-all cursor-pointer">
                <MoreVertical size={15} />
            </button>
            {open && (
                <div className="absolute right-0 top-full mt-1 z-50 w-36 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                    <button onClick={() => { onEdit(user); setOpen(false); }} className="w-full px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-all">
                        Edit
                    </button>
                    <button onClick={() => { onRemove(user.id); setOpen(false); }} className="w-full px-4 py-3 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/10 text-left transition-all">
                        Remove
                    </button>
                </div>
            )}
        </div>
    );
}

function getAssignedProjectsCount(user, projects) {
    if (!Array.isArray(projects)) return 0;
    return projects.filter((p) => {
        const inAssignments = Array.isArray(p.assignments) && p.assignments.some((a) => a.employeeId === user.id || a.employee?.id === user.id);
        const inTasks = Array.isArray(p.tasks) && p.tasks.some((t) => t.employeeId === user.id || t.assigneeId === user.id);
        return inAssignments || inTasks;
    }).length;
}

function ScopeCell({ user, section, value, label, totalCount, teams = [], employees = [], projects = [], onClick }) {
    let content = null;

    if (value === 'all') {
        content = (
            <span>
                <strong className="font-black">All</strong>{typeof totalCount === 'number' ? ` (${totalCount})` : ''} {label}
            </span>
        );
    } else if (value === 'self') {
        content = <span className="font-semibold text-slate-600 dark:text-slate-300">Self Only</span>;
    } else if (value === 'none' || value === 'Unassigned' || !value) {
        content = <span className="font-semibold text-slate-400">Unassigned</span>;
    } else if (value === 'assigned' && section === 'projects') {
        const assignedCount = getAssignedProjectsCount(user, projects);
        content = (
            <span className="font-semibold text-slate-600 dark:text-slate-300">
                {assignedCount > 0 ? `Assigned (${assignedCount})` : 'None'}
            </span>
        );
    } else if (Array.isArray(value)) {
        if (value.length === 0) {
            content = <span className="font-semibold text-slate-400">None</span>;
        } else if (section === 'teams') {
            const firstTeam = teams.find((t) => t.id === value[0]);
            content = (
                <span className="font-bold text-slate-700 dark:text-slate-200">
                    {value.length === 1 && firstTeam ? firstTeam.name : `${value.length} Teams`}
                </span>
            );
        } else if (section === 'employees') {
            const firstEmp = employees.find((e) => e.id === value[0]);
            content = (
                <span className="font-bold text-slate-700 dark:text-slate-200">
                    {value.length === 1 && firstEmp ? (firstEmp.fullName || firstEmp.name) : `${value.length} Employees`}
                </span>
            );
        } else if (section === 'projects') {
            const firstProj = projects.find((p) => p.id === value[0]);
            content = (
                <span className="font-bold text-slate-700 dark:text-slate-200">
                    {value.length === 1 && firstProj ? firstProj.name : `${value.length} Projects`}
                </span>
            );
        } else {
            content = <span className="font-bold text-slate-700 dark:text-slate-200">{value.length} selected</span>;
        }
    } else {
        content = <span className="font-semibold text-slate-500">{String(value)}</span>;
    }

    return (
        <button
            type="button"
            onClick={onClick}
            title={`Click to view ${label.toLowerCase()} details`}
            className="text-left text-sm text-slate-700 dark:text-slate-300 hover:text-[#B9955B] dark:hover:text-[#D3B98D] hover:underline underline-offset-2 transition-colors cursor-pointer"
        >
            {content}
        </button>
    );
}

export function UserTable({ users, search, onEdit, onRemove, onInspectScope, counts = {}, employees = [], teams = [], projects = [] }) {
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 25;

    const filtered = users.filter((u) =>
        (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(search.toLowerCase())
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [search, users.length]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const columns = ['User', 'Email', 'Login Type', 'Features', 'Managing Employees', 'Managing Teams', 'Managing Projects', ''];

    return (
        <div>
        <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead>
                    <tr className="border-b border-[#E5DED2] dark:border-[#384232]">
                        {columns.map((h, i) => (
                            <th key={i} className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] whitespace-nowrap bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70">
                    {paginated.map((user) => (
                        <tr key={user.id} className="hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/50 transition-all group">
                            <td className="px-4 py-2">
                                <div className="flex items-center gap-2.5">
                                    <Avatar name={user.name} role={user.role} />
                                    <div>
                                        <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight">{user.name}</p>
                                        <p className={cn('text-[10px] font-bold capitalize', ROLE_COLORS[user.role])}>{user.role}</p>
                                    </div>
                                </div>
                            </td>
                            <td className="px-4 py-2 text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">{user.email}</td>
                            <td className="px-4 py-2 text-xs font-semibold text-[#777367] dark:text-[#B8B3A7] capitalize">{user.loginType}</td>
                            <td className="px-4 py-2">
                                <button
                                    type="button"
                                    onClick={() => onInspectScope?.(user, 'features')}
                                    title="Click to view enabled features"
                                    className="text-left text-xs text-[#29291F] dark:text-[#F5F1E9] hover:text-[#B9955B] dark:hover:text-[#D3B98D] hover:underline underline-offset-2 transition-colors cursor-pointer"
                                >
                                    {user.features === 'all' ? (
                                        <span><strong className="font-bold">All</strong> Features</span>
                                    ) : (
                                        <span className="font-semibold text-[#777367] dark:text-[#B8B3A7]">{Array.isArray(user.features) ? `${user.features.length} features` : user.features}</span>
                                    )}
                                </button>
                            </td>
                            <td className="px-4 py-2">
                                <ScopeCell user={user} section="employees" value={user.scope?.employees} label="Employees" totalCount={counts.employees} employees={employees} teams={teams} projects={projects} onClick={() => onInspectScope?.(user, 'employees')} />
                            </td>
                            <td className="px-4 py-2">
                                <ScopeCell user={user} section="teams" value={user.scope?.teams} label="Teams" totalCount={counts.teams} employees={employees} teams={teams} projects={projects} onClick={() => onInspectScope?.(user, 'teams')} />
                            </td>
                            <td className="px-4 py-2">
                                <ScopeCell user={user} section="projects" value={user.scope?.projects} label="Projects" totalCount={counts.projects} employees={employees} teams={teams} projects={projects} onClick={() => onInspectScope?.(user, 'projects')} />
                            </td>
                            <td className="px-4 py-2 text-right">
                                <ActionMenu user={user} onEdit={onEdit} onRemove={onRemove} />
                            </td>
                        </tr>
                    ))}
                    {filtered.length === 0 && (
                        <tr>
                            <td colSpan={8} className="px-4 py-10 text-center text-xs font-semibold text-[#777367]">No users match your search.</td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
        {filtered.length > pageSize && (
            <div className="px-4 py-2.5 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-between text-xs">
                <span className="text-[11px] font-medium text-[#777367]">
                    Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                        Prev
                    </button>
                    <span className="text-[11px] font-bold px-1.5">{safePage} / {totalPages}</span>
                    <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                        Next
                    </button>
                </div>
            </div>
        )}
        </div>
    );
}
