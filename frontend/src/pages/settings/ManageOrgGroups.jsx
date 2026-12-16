import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { ChevronLeft, Users, MoreVertical, Plus, Calendar, ShieldCheck, Search, ChevronDown } from 'lucide-react';
import { useUserStore } from '../../store/userStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { AddOrgGroupModal } from '../../components/users/AddOrgGroupModal';
import { cn } from '../../utils/cn';

function OrgGroupCard({ group, users, employees, onEdit, onDelete }) {
    const [menu, setMenu] = useState(false);
    const [membersOpen, setMembersOpen] = useState(false);
    const [memberSearch, setMemberSearch] = useState('');
    const membersRef = useRef(null);

    useEffect(() => {
        if (!membersOpen) return;
        const handleClickOutside = (e) => {
            if (membersRef.current && !membersRef.current.contains(e.target)) {
                setMembersOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [membersOpen]);

    const manager = users.find((u) => u.id === group.managerId) || employees.find((e) => e.id === group.managerId);
    const managerName = manager?.fullName || manager?.name || 'Unassigned';
    const createdDate = group.createdAt ? new Date(group.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

    const memberIds = Array.isArray(group.employees) ? group.employees : [];
    const resolvedMembers = memberIds.map((id) => {
        const found = employees.find((e) => e.id === id) || users.find((u) => u.id === id);
        const name = found?.fullName || found?.name || found?.email || 'Member';
        const email = found?.email || '';
        const role = (found?.user?.role || found?.role || 'employee').toLowerCase();
        const initials = name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2) || 'M';
        return { id, name, email, role, initials };
    });

    const filteredMembers = resolvedMembers.filter((m) => {
        const q = memberSearch.trim().toLowerCase();
        if (!q) return true;
        return m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q) || m.role.includes(q);
    });

    return (
        <div className="relative bg-[#FBF9F5] dark:bg-slate-900 rounded-2xl border border-[#D6CDBC] dark:border-slate-800 shadow-sm hover:shadow-md hover:border-[#B9955B]/70 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between">
            {/* Top Accent Bar */}
            <div className="h-1 w-full rounded-t-2xl bg-gradient-to-r from-[#30382B] via-[#B9955B] to-[#30382B]/40 dark:from-[#B9955B] dark:via-[#D3B98D] dark:to-transparent" />

            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                {/* Header: Icon + Title + Action Menu */}
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#30382B] to-[#46523E] dark:from-[#B9955B] dark:to-[#987743] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                            <Users size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-black text-[#29291F] dark:text-white truncate">{group.name}</h3>
                            <p className="text-[11px] font-medium text-[#777367] dark:text-slate-400 truncate mt-0.5">
                                {group.description || 'Organization group'}
                            </p>
                        </div>
                    </div>

                    <div className="relative shrink-0">
                        <button
                            onClick={() => setMenu(!menu)}
                            className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-[#29291F] dark:hover:text-white hover:bg-[#EEE8DD] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <MoreVertical size={15} />
                        </button>
                        {menu && (
                            <div className="absolute right-0 top-full mt-1 z-50 w-32 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 overflow-hidden">
                                <button onClick={() => { onEdit(group); setMenu(false); }} className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors">Edit</button>
                                <button onClick={() => { onDelete(group.id); setMenu(false); }} className="w-full px-3.5 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/10 text-left transition-colors">Delete</button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Members Avatar Stack (Click to view searchable member list) */}
                <div className="relative" ref={membersRef}>
                    <button
                        type="button"
                        onClick={() => { setMembersOpen((prev) => !prev); setMemberSearch(''); }}
                        title="Click to view group members"
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#F5F1E9] dark:bg-slate-800/60 border border-[#E5DED2]/80 dark:border-slate-800 hover:border-[#B9955B]/70 transition-colors cursor-pointer"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            {resolvedMembers.length > 0 ? (
                                <div className="flex -space-x-2">
                                    {resolvedMembers.slice(0, 4).map((m) => (
                                        <span
                                            key={m.id}
                                            title={m.name}
                                            className="h-6 w-6 rounded-full bg-[#30382B] dark:bg-[#B9955B] text-white text-[9px] font-black flex items-center justify-center ring-2 ring-[#F5F1E9] dark:ring-slate-800"
                                        >
                                            {m.initials}
                                        </span>
                                    ))}
                                    {resolvedMembers.length > 4 && (
                                        <span className="h-6 w-6 rounded-full bg-[#E5DDCF] dark:bg-slate-700 text-[#29291F] dark:text-slate-200 text-[9px] font-black flex items-center justify-center ring-2 ring-[#F5F1E9] dark:ring-slate-800">
                                            +{resolvedMembers.length - 4}
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <span className="text-[11px] font-medium text-[#777367] dark:text-slate-400">No members yet</span>
                            )}
                        </div>
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-[#D6CDBC]/70 dark:border-slate-700 text-[10px] font-black text-[#29291F] dark:text-slate-200 shrink-0">
                            {memberIds.length} {memberIds.length === 1 ? 'Member' : 'Members'}
                            <ChevronDown size={11} className={cn('text-slate-400 transition-transform', membersOpen && 'rotate-180')} />
                        </span>
                    </button>

                    {membersOpen && (
                        <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-slate-700 p-3 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
                            <div className="relative">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search members..."
                                    value={memberSearch}
                                    onChange={(e) => setMemberSearch(e.target.value)}
                                    autoFocus
                                    className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#FAF8F5] dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-[#B9955B]"
                                />
                            </div>
                            <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                                {filteredMembers.length === 0 ? (
                                    <p className="py-4 text-center text-[11px] font-semibold text-slate-400">
                                        {resolvedMembers.length === 0 ? 'No members in this group.' : 'No matching members.'}
                                    </p>
                                ) : (
                                    filteredMembers.map((m) => (
                                        <div key={m.id} className="flex items-center justify-between py-2 px-1">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="h-6 w-6 rounded-full bg-[#30382B] dark:bg-[#B9955B] text-white text-[9px] font-black flex items-center justify-center shrink-0">
                                                    {m.initials}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{m.name}</p>
                                                    {m.email && <p className="text-[10px] text-slate-400 truncate">{m.email}</p>}
                                                </div>
                                            </div>
                                            <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 shrink-0">
                                                {m.role}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer: Manager & Created Date */}
                <div className="flex items-center justify-between pt-2.5 border-t border-[#E5DED2] dark:border-slate-800 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <ShieldCheck size={13} className="text-[#B9955B] shrink-0" />
                        <span className="text-[#777367] dark:text-slate-400 font-semibold">Manager:</span>
                        <span className="font-black text-[#29291F] dark:text-slate-200 truncate">{managerName}</span>
                    </div>
                    <div className="flex items-center gap-1 text-[#777367] dark:text-slate-400 font-semibold shrink-0 ml-2">
                        <Calendar size={12} />
                        <span>{createdDate}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function ManageOrgGroups() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const rolePath = role ? `/${role.toLowerCase()}` : '/admin';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };
    const { orgGroups, users, removeOrgGroup, fetchUsers } = useUserStore();
    const { employees = [] } = useRealTime();
    const [modalOpen, setModalOpen] = useState(false);
    const [editingGroup, setEditingGroup] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);

    useEffect(() => {
        if (users.length === 0) {
            fetchUsers();
        }
    }, [users.length, fetchUsers]);

    return (
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 pb-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex items-center justify-between pt-8 pb-6">
                <div className="flex items-center gap-4">
                    <button onClick={handleBack} className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-all hover:scale-105 shadow-sm">
                        <ChevronLeft size={20} />
                    </button>
                    <div>
                        <nav className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                            <span className="cursor-pointer hover:text-slate-600 dark:hover:text-slate-300 transition-colors" onClick={() => navigate(`${rolePath}/settings`)}>Settings</span>
                            <span>/</span><span className="cursor-pointer hover:text-primary-600 transition-colors" onClick={() => navigate(`${rolePath}/settings/user-management/users`)}>Manage Users</span>
                            <span>/</span><span className="text-primary-600">Org Groups</span>
                        </nav>
                        <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">Manage Users</h1>
                    </div>
                </div>
                <button onClick={() => setModalOpen(true)} className="flex items-center gap-2 h-10 px-5 rounded-2xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black shadow-lg shadow-warm-xs dark:shadow-none hover:scale-[1.02] active:scale-95 transition-all">
                    <Plus size={14} strokeWidth={3} /> Add New
                </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 mb-8">
                {[
                    { id: 'users', label: 'Manage Users', path: `${rolePath}/settings/user-management/users` },
                    { id: 'orgGroups', label: 'Manage Org Groups', path: `${rolePath}/settings/user-management/org-groups` },
                ].map((tab) => (
                    <button key={tab.id} onClick={() => navigate(tab.path)}
                        className={cn('px-4 py-3 text-sm font-black border-b-2 transition-all', tab.id === 'orgGroups' ? 'border-primary-600 text-primary-600 dark:text-primary-400' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300')}>
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Grid or Empty state */}
            {orgGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-32 text-center">
                    <div className="h-20 w-20 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                        <Users size={36} className="text-slate-300 dark:text-slate-600" />
                    </div>
                    <h3 className="text-lg font-black text-slate-400 mb-2">No Org Groups Yet</h3>
                    <p className="text-sm font-medium text-slate-400 mb-6">Create your first org group to organize employees into teams.</p>
                    <button onClick={() => setModalOpen(true)} className="flex items-center gap-2 h-10 px-6 rounded-2xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black shadow-lg shadow-warm-xs dark:shadow-none hover:scale-[1.02] transition-all">
                        <Plus size={14} strokeWidth={3} /> Create Org Group
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {orgGroups.map((group) => (
                        <OrgGroupCard
                            key={group.id}
                            group={group}
                            users={users}
                            employees={employees}
                            onEdit={(g) => { setEditingGroup(g); setModalOpen(true); }}
                            onDelete={setConfirmDelete}
                        />
                    ))}
                </div>
            )}

            {/* Confirm delete */}
            {confirmDelete && (
                <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <div className="w-full max-w-xs bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
                        <h3 className="text-base font-black text-slate-900 dark:text-white mb-2">Delete Org Group</h3>
                        <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-5">This org group will be permanently deleted and removed from all users.</p>
                        <div className="flex gap-3">
                            <button onClick={() => setConfirmDelete(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-500 hover:bg-slate-50 transition-all">Cancel</button>
                            <button onClick={() => { removeOrgGroup(confirmDelete); setConfirmDelete(null); }} className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black hover:bg-rose-700 transition-all">Delete</button>
                        </div>
                    </div>
                </div>
            )}

            <AddOrgGroupModal
                isOpen={modalOpen}
                initialGroup={editingGroup}
                onClose={() => { setModalOpen(false); setEditingGroup(null); }}
            />
        </div>
    );
}
