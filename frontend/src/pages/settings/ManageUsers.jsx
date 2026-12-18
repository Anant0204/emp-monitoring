import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { ChevronLeft, Search, Download, ChevronDown, Users, Plus, X, Eye, EyeOff, Check, Layers, Briefcase } from 'lucide-react';
import { useUserStore, ALL_FEATURES } from '../../store/userStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { UserTable } from '../../components/users/UserTable';
import { AddAdminModal } from '../../components/users/AddAdminModal';
import { AddManagerWizard } from '../../components/users/AddManagerWizard';
import { AddClientWizard } from '../../components/users/AddClientWizard';
import { AddOrgGroupModal } from '../../components/users/AddOrgGroupModal';
import { cn } from '../../utils/cn';

function Toast({ show, message, type = 'success' }) {
    if (!show) return null;
    return (
        <div className={`fixed bottom-8 right-8 z-[300] px-6 py-4 rounded-2xl shadow-2xl font-bold text-sm animate-in slide-in-from-bottom-4 fade-in duration-300 flex items-center gap-3 ${type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'}`}>
            <span>{type === 'error' ? '✗' : '✓'}</span> {message}
        </div>
    );
}

function ConfirmModal({ show, title, message, onConfirm, onCancel }) {
    if (!show) return null;
    return (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="w-full max-w-xs bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-2">{title}</h3>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-5">{message}</p>
                <div className="flex gap-3">
                    <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-500 hover:bg-slate-50 transition-all">Cancel</button>
                    <button onClick={onConfirm} className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black hover:bg-rose-700 transition-all">Remove</button>
                </div>
            </div>
        </div>
    );
}

function AddNewDropdown({ onSelect }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    React.useEffect(() => {
        const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);
    const items = ['Admin', 'Manager', 'Org Group'];
    return (
        <div className="relative" ref={ref}>
            <button onClick={() => setOpen(!open)} className="flex items-center gap-2 h-10 px-5 rounded-2xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black shadow-lg shadow-warm-xs dark:shadow-none hover:scale-[1.02] active:scale-95 transition-all">
                Add New <ChevronDown size={14} className={cn('transition-transform duration-200', open && 'rotate-180')} />
            </button>
            {open && (
                <div className="absolute right-0 top-full mt-2 z-50 w-40 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                    {items.map((item) => (
                        <button key={item} onClick={() => { onSelect(item); setOpen(false); }} className="w-full flex items-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-left">
                            <Plus size={13} className="text-primary-600" /> {item}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

function ScopeDetailModal({ target, employees = [], teams = [], projects = [], onClose, onEditUser }) {
    const [tab, setTab] = useState(target?.section || 'features');

    useEffect(() => {
        if (target?.section) setTab(target.section);
    }, [target]);

    if (!target?.user) return null;
    const { user } = target;

    const enabledFeatureIds = user.features === 'all'
        ? ALL_FEATURES.map((f) => f.id)
        : (Array.isArray(user.features) ? user.features : []);

    const empScope = user.scope?.employees;
    const resolvedEmployees = empScope === 'all'
        ? employees
        : empScope === 'self'
            ? employees.filter((e) => e.id === user.id || (e.email || '').toLowerCase() === (user.email || '').toLowerCase())
            : Array.isArray(empScope)
                ? employees.filter((e) => empScope.includes(e.id))
                : [];

    const teamScope = user.scope?.teams;
    const resolvedTeams = teamScope === 'all'
        ? teams
        : Array.isArray(teamScope)
            ? teams.filter((t) => teamScope.includes(t.id))
            : [];

    const projScope = user.scope?.projects;
    const resolvedProjects = projScope === 'all'
        ? projects
        : projScope === 'assigned'
            ? projects.filter((p) => {
                const inAssign = Array.isArray(p.assignments) && p.assignments.some((a) => a.employeeId === user.id || a.employee?.id === user.id);
                const inTasks = Array.isArray(p.tasks) && p.tasks.some((t) => t.employeeId === user.id || t.assigneeId === user.id);
                return inAssign || inTasks;
            })
            : Array.isArray(projScope)
                ? projects.filter((p) => projScope.includes(p.id))
                : [];

    const tabs = [
        { id: 'features', label: `Features (${enabledFeatureIds.length})` },
        { id: 'employees', label: `Employees (${resolvedEmployees.length})` },
        { id: 'teams', label: `Teams (${resolvedTeams.length})` },
        { id: 'projects', label: `Projects (${resolvedProjects.length})` },
    ];

    return (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white">{user.name}</h3>
                        <p className="text-xs font-semibold text-slate-400 capitalize">{user.role} • {user.email}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
                </div>

                <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-100 dark:border-slate-800 overflow-x-auto">
                    {tabs.map((t) => (
                        <button
                            key={t.id}
                            onClick={() => setTab(t.id)}
                            className={cn(
                                'px-3 py-2.5 text-xs font-black border-b-2 whitespace-nowrap transition-colors',
                                tab === t.id
                                    ? 'border-[#B9955B] text-[#29291F] dark:text-[#D3B98D]'
                                    : 'border-transparent text-slate-400 hover:text-slate-600'
                            )}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="p-6 max-h-72 overflow-y-auto space-y-2">
                    {tab === 'features' && ALL_FEATURES.map((f) => {
                        const enabled = enabledFeatureIds.includes(f.id);
                        return (
                            <div key={f.id} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                    <Layers size={13} className="text-[#B9955B]" /> {f.label}
                                </span>
                                <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-black uppercase', enabled ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-200/70 text-slate-500 dark:bg-slate-700 dark:text-slate-400')}>
                                    {enabled ? 'Enabled' : 'Disabled'}
                                </span>
                            </div>
                        );
                    })}

                    {tab === 'employees' && (
                        resolvedEmployees.length === 0
                            ? <p className="text-xs font-semibold text-slate-400 text-center py-6">No employees in this user's scope.</p>
                            : resolvedEmployees.map((e) => (
                                <div key={e.id} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                    <div>
                                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">{e.fullName || e.name}</p>
                                        <p className="text-[10px] text-slate-400">{e.email}</p>
                                    </div>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500">
                                        {e.team?.name || e.team || 'General'}
                                    </span>
                                </div>
                            ))
                    )}

                    {tab === 'teams' && (
                        resolvedTeams.length === 0
                            ? <p className="text-xs font-semibold text-slate-400 text-center py-6">No teams assigned.</p>
                            : resolvedTeams.map((t) => (
                                <div key={t.id} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                        <Users size={13} className="text-[#B9955B]" /> {t.name}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-500">
                                        {Array.isArray(t.employees) ? `${t.employees.length} members` : `${employees.filter((e) => e.teamId === t.id).length} members`}
                                    </span>
                                </div>
                            ))
                    )}

                    {tab === 'projects' && (
                        resolvedProjects.length === 0
                            ? <p className="text-xs font-semibold text-slate-400 text-center py-6">No projects in this user's scope.</p>
                            : resolvedProjects.map((p) => (
                                <div key={p.id} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                        <Briefcase size={13} className="text-[#B9955B]" /> {p.name}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-400">{p.client || 'Internal'}</span>
                                </div>
                            ))
                    )}
                </div>

                <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-800/30 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-500 hover:bg-white">Close</button>
                    <button onClick={() => { onClose(); onEditUser(user); }} className="px-4 py-2 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-xs font-black">
                        Edit Access & Scope
                    </button>
                </div>
            </div>
        </div>
    );
}

function EditUserModal({ user, employees = [], teams = [], projects = [], onSave, onClose }) {
    const [name, setName] = useState(user?.name || '');
    const [email, setEmail] = useState(user?.email || '');
    const [userRole, setUserRole] = useState(user?.role || 'employee');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [features, setFeatures] = useState('all');
    const [scope, setScope] = useState({ employees: 'all', teams: 'all', projects: 'all', orgGroups: 'all' });
    const [accessTab, setAccessTab] = useState('features');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (user) {
            setName(user.name || '');
            setEmail(user.email || '');
            setUserRole(user.role || 'employee');
            setPassword('');
            setShowPassword(false);
            setFeatures(user.features || 'all');
            setScope(user.scope || { employees: 'all', teams: 'all', projects: 'all', orgGroups: 'all' });
            setAccessTab('features');
            setError('');
        }
    }, [user]);

    if (!user) return null;

    const generatePassword = () => {
        const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
        let retVal = '';
        for (let i = 0; i < 12; i++) {
            retVal += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        setPassword(retVal);
    };

    const toggleFeature = (featureId) => {
        const current = features === 'all' ? ALL_FEATURES.map((f) => f.id) : (Array.isArray(features) ? features : []);
        const next = current.includes(featureId) ? current.filter((id) => id !== featureId) : [...current, featureId];
        setFeatures(next.length === ALL_FEATURES.length ? 'all' : next);
    };

    const toggleScopeItem = (field, id) => {
        const current = Array.isArray(scope[field]) ? scope[field] : [];
        const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
        setScope((prev) => ({ ...prev, [field]: next }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!name.trim() || !email.trim()) {
            setError('Name and email are required.');
            return;
        }
        if (password.trim() && password.trim().length < 6) {
            setError('Password must be at least 6 characters.');
            return;
        }
        setSaving(true);
        const payload = { name: name.trim(), email: email.trim(), role: userRole, features, scope };
        if (password.trim()) {
            payload.password = password.trim();
        }
        const res = await onSave(user.id, payload);
        setSaving(false);
        if (res?.error) {
            setError(res.error);
            return;
        }
        onClose();
    };

    const activeFeatureList = features === 'all' ? ALL_FEATURES.map((f) => f.id) : (Array.isArray(features) ? features : []);

    return (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-7 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-5">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white">Edit User</h3>
                    <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button>
                </div>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-xs font-black text-slate-700 dark:text-slate-300">Name</label>
                            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full h-10 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-primary-500" />
                        </div>
                        <div>
                            <label className="text-xs font-black text-slate-700 dark:text-slate-300">Email</label>
                            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full h-10 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-primary-500" />
                        </div>
                    </div>
                    {user.role !== 'client' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-black text-slate-700 dark:text-slate-300">Role</label>
                                <select value={userRole} onChange={(e) => setUserRole(e.target.value)} className="mt-1 w-full h-10 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:border-primary-500">
                                    <option value="admin">Admin</option>
                                    <option value="manager">Manager</option>
                                    <option value="employee">Employee</option>
                                </select>
                            </div>
                            <div>
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">Reset Password</label>
                                    <button type="button" onClick={generatePassword} className="text-[10px] font-bold text-[#B9955B] hover:text-[#A6834A] uppercase tracking-wider cursor-pointer">
                                        Generate
                                    </button>
                                </div>
                                <div className="relative mt-1">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Leave blank to keep"
                                        className="w-full h-10 pl-3.5 pr-9 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:border-primary-500"
                                    />
                                    <button type="button" onClick={() => setShowPassword((prev) => !prev)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer">
                                        {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Features & Scope Configuration */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-1.5 mb-3">
                            {[
                                { id: 'features', label: 'Features' },
                                { id: 'employees', label: 'Employees' },
                                { id: 'teams', label: 'Teams' },
                                { id: 'projects', label: 'Projects' },
                            ].map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => setAccessTab(t.id)}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg text-[11px] font-black transition-colors',
                                        accessTab === t.id
                                            ? 'bg-[#30382B] dark:bg-[#B9955B] text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700'
                                    )}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        {accessTab === 'features' && (
                            <div className="grid grid-cols-2 gap-2">
                                {ALL_FEATURES.map((f) => {
                                    const checked = activeFeatureList.includes(f.id);
                                    return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => toggleFeature(f.id)}
                                            className={cn(
                                                'flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition-colors',
                                                checked
                                                    ? 'border-[#B9955B] bg-[#B9955B]/10 text-slate-900 dark:text-white'
                                                    : 'border-slate-200 dark:border-slate-700 text-slate-400'
                                            )}
                                        >
                                            <span>{f.label}</span>
                                            {checked && <Check size={13} className="text-[#B9955B]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {(accessTab === 'employees' || accessTab === 'teams' || accessTab === 'projects') && (() => {
                            const field = accessTab;
                            const isAll = scope[field] === 'all';
                            const list = field === 'employees'
                                ? employees.map((e) => ({ id: e.id, label: e.fullName || e.name }))
                                : field === 'teams'
                                    ? teams.map((t) => ({ id: t.id, label: t.name }))
                                    : projects.map((p) => ({ id: p.id, label: p.name }));
                            const selectedIds = Array.isArray(scope[field]) ? scope[field] : [];

                            return (
                                <div className="space-y-2">
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setScope((prev) => ({ ...prev, [field]: 'all' }))}
                                            className={cn('flex-1 py-1.5 rounded-xl text-xs font-black border', isAll ? 'border-[#B9955B] bg-[#B9955B]/10 text-slate-900 dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-400')}
                                        >
                                            All {field}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setScope((prev) => ({ ...prev, [field]: Array.isArray(prev[field]) ? prev[field] : [] }))}
                                            className={cn('flex-1 py-1.5 rounded-xl text-xs font-black border', !isAll ? 'border-[#B9955B] bg-[#B9955B]/10 text-slate-900 dark:text-white' : 'border-slate-200 dark:border-slate-700 text-slate-400')}
                                        >
                                            Specific ({selectedIds.length})
                                        </button>
                                    </div>
                                    {!isAll && (
                                        <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                                            {list.length === 0 ? (
                                                <p className="p-3 text-xs text-slate-400 text-center">No items available.</p>
                                            ) : (
                                                list.map((item) => {
                                                    const checked = selectedIds.includes(item.id);
                                                    return (
                                                        <button
                                                            key={item.id}
                                                            type="button"
                                                            onClick={() => toggleScopeItem(field, item.id)}
                                                            className={cn('w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-left', checked ? 'bg-[#B9955B]/10 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')}
                                                        >
                                                            <span className="truncate">{item.label}</span>
                                                            {checked && <Check size={13} className="text-[#B9955B] shrink-0" />}
                                                        </button>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>

                    {error && <p className="text-xs font-bold text-rose-500">{error}</p>}
                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-500 hover:bg-slate-50">Cancel</button>
                        <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-xs font-black disabled:opacity-60">
                            {saving ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export function ManageUsers() {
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
    const { users, loading, fetchUsers, updateUser, removeUser } = useUserStore();
    const { employees = [], teams = [], projects = [] } = useRealTime();
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
    const roleFilterRef = useRef(null);
    const [activeTab, setActiveTab] = useState('users');
    const [modal, setModal] = useState(null); // null | 'admin' | 'manager' | 'client' | 'orgGroup'
    const [editingUser, setEditingUser] = useState(null);
    const [inspectTarget, setInspectTarget] = useState(null);
    const [confirmRemove, setConfirmRemove] = useState(null); // userId
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (roleFilterRef.current && !roleFilterRef.current.contains(e.target)) {
                setRoleDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredUsers = useMemo(() => {
        if (roleFilter === 'all') return users;
        return users.filter((u) => (u.role || '').toLowerCase() === roleFilter);
    }, [users, roleFilter]);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 3000);
    };

    const handleSelect = (type) => {
        const map = { Admin: 'admin', Manager: 'manager', Client: 'client', 'Org Group': 'orgGroup' };
        setModal(map[type]);
    };

    const handleSaveEdit = async (id, updates) => {
        const result = await updateUser(id, updates);
        if (result?.error) {
            showToast(result.error, 'error');
            return result;
        }
        showToast('User updated successfully.');
        return result;
    };

    const handleRemove = (id) => setConfirmRemove(id);
    const confirmDoRemove = async () => {
        const result = await removeUser(confirmRemove);
        if (result?.error) showToast(result.error, 'error');
        else showToast('User removed successfully.');
        setConfirmRemove(null);
    };

    const handleDownload = () => {
        const csv = ['Name,Email,Role,LoginType,Features', ...users.map((u) => `${u.name},${u.email},${u.role},${u.loginType},${u.features}`)].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'users.csv'; a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">
            <button
                onClick={handleBack}
                aria-label="Back"
                className="mt-2 mb-2 sm:mb-0 sm:mt-0 sm:absolute sm:left-4 sm:top-3 h-8 w-8 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs group cursor-pointer z-10"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform text-[#B9955B]" />
            </button>
            {/* Header */}
            <div className="pt-3 pb-3 sm:pl-12">
                <div className="flex items-center justify-between gap-2.5">
                    <div>
                        <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#777367] mb-0.5">
                            <span className="cursor-pointer hover:text-[#29291F] dark:hover:text-[#F5F1E9] transition-colors" onClick={() => navigate(`${rolePath}/settings`)}>Settings</span>
                            <span>/</span><span className="text-[#B9955B]">Manage Users</span>
                        </nav>
                        <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Manage Users</h1>
                    </div>
                    <AddNewDropdown onSelect={handleSelect} />
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[#D6CDBC]/70 dark:border-[#384232] mb-3.5">
                {[{ id: 'users', label: 'Manage Users', path: `${rolePath}/settings/user-management/users` }, { id: 'orgGroups', label: 'Manage Org Groups', path: `${rolePath}/settings/user-management/org-groups` }].map((tab) => (
                    <button key={tab.id} onClick={() => { setActiveTab(tab.id); navigate(tab.path); }}
                        className={cn('px-3 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer', activeTab === tab.id ? 'border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9]' : 'border-transparent text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]')}>
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 relative" ref={roleFilterRef}>
                    <button
                        onClick={() => setRoleDropdownOpen((o) => !o)}
                        className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs capitalize cursor-pointer"
                    >
                        <Users size={12} className="text-[#B9955B]" /> {roleFilter === 'all' ? 'Organization' : `${roleFilter}s`} <ChevronDown size={12} className="text-[#777367]" />
                    </button>
                    {roleDropdownOpen && (
                        <div className="absolute left-0 top-full mt-1.5 z-40 w-44 bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl shadow-xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden">
                            {[
                                { value: 'all', label: 'All Organization' },
                                { value: 'admin', label: 'Admins' },
                                { value: 'manager', label: 'Managers' },
                                { value: 'employee', label: 'Employees' },
                                { value: 'client', label: 'Clients' },
                            ].map((opt) => (
                                <button
                                    key={opt.value}
                                    onClick={() => { setRoleFilter(opt.value); setRoleDropdownOpen(false); }}
                                    className={cn(
                                        'w-full px-3.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer',
                                        roleFilter === opt.value
                                            ? 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9]'
                                            : 'text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EEE8DD]/50 dark:hover:bg-[#1E2419]/50'
                                    )}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#777367]" size={13} />
                        <input type="text" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)}
                            className="h-8 w-44 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-lg pl-8 pr-2.5 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder:text-[#777367] outline-none shadow-warm-xs" />
                    </div>
                    <button onClick={handleDownload} className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer">
                        <Download size={12} className="text-[#B9955B]" /> Download
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                {loading && filteredUsers.length === 0 ? (
                    <div className="py-10 text-center text-xs font-semibold text-[#777367]">Loading organization users...</div>
                ) : (
                    <UserTable
                        users={filteredUsers}
                        search={search}
                        counts={{ employees: employees.length, teams: teams.length, projects: projects.length }}
                        employees={employees}
                        teams={teams}
                        projects={projects}
                        onInspectScope={(user, section) => setInspectTarget({ user, section })}
                        onEdit={(user) => setEditingUser(user)}
                        onRemove={handleRemove}
                    />
                )}
            </div>

            {/* Modals */}
            <ScopeDetailModal
                target={inspectTarget}
                employees={employees}
                teams={teams}
                projects={projects}
                onClose={() => setInspectTarget(null)}
                onEditUser={(user) => setEditingUser(user)}
            />
            <EditUserModal
                user={editingUser}
                employees={employees}
                teams={teams}
                projects={projects}
                onSave={handleSaveEdit}
                onClose={() => setEditingUser(null)}
            />
            <AddAdminModal isOpen={modal === 'admin'} onClose={() => setModal(null)} />
            <AddManagerWizard isOpen={modal === 'manager'} onClose={() => setModal(null)} />
            <AddClientWizard isOpen={modal === 'client'} onClose={() => setModal(null)} />
            <AddOrgGroupModal isOpen={modal === 'orgGroup'} onClose={() => setModal(null)} />
            <ConfirmModal show={!!confirmRemove} title="Remove User" message="Are you sure you want to remove this user? This action cannot be undone." onConfirm={confirmDoRemove} onCancel={() => setConfirmRemove(null)} />
            <Toast {...toast} />
        </div>
    );
}
