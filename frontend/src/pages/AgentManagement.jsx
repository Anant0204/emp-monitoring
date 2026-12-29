import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import agentService from '../services/agentService';
import { toast } from '../utils/toastManager';
import { 
    Monitor, 
    Smartphone, 
    Hash, 
    Activity, 
    Clock, 
    Info, 
    Search,
    Shield,
    CheckCircle2,
    XCircle,
    Calendar,
    Edit3,
    Trash2,
    CheckCircle,
    Eye,
    EyeOff,
    X,
    ChevronDown,
    UserMinus,
    Camera,
    ExternalLink,
    Loader2
} from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs) => twMerge(clsx(inputs));

// API_BASE_URL is now managed within services/apiClient.js

export function AgentManagement() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const rolePath = role ? `/${role.toLowerCase()}` : '';
    const [agents, setAgents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [editingAgent, setEditingAgent] = useState(null);
    const [editForm, setEditForm] = useState({ name: '', email: '', password: '' });
    const [showPassword, setShowPassword] = useState(false);
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [selectedAgent, setSelectedAgent] = useState(null);
    const [detailData, setDetailData] = useState(null);
    const [loadingDetails, setLoadingDetails] = useState(false);

    const formatDuration = (secs = 0) => {
        const s = Math.max(0, Math.round(Number(secs) || 0));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const rem = s % 60;
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${rem}s`;
        return `${rem}s`;
    };

    const handleOpenDetails = async (agent) => {
        if (!agent?.employeeId) return;
        setSelectedAgent(agent);
        setDetailData(null);
        setLoadingDetails(true);
        try {
            const res = await agentService.getActivitySummary(agent.employeeId);
            if (res?.success) {
                setDetailData(res.data);
            }
        } catch (err) {
            toast.error(err.userMessage || 'Failed to load employee activity details');
        } finally {
            setLoadingDetails(false);
        }
    };

    const fetchAgents = async () => {
        try {
            setLoading(true);
            const response = await agentService.listAgents();

            if (response.success) {
                setAgents(response.data);
            }
        } catch (err) {
            setError(err.userMessage || err.message || 'Failed to fetch agents');
            toast.error(err.userMessage || 'Failed to fetch agents');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAgents();
        
        // Auto-refresh every 30 seconds for real-time agent heartbeat & online status
        const interval = setInterval(fetchAgents, 30000);

        const handleClickOutside = () => setActiveDropdown(null);
        window.addEventListener('click', handleClickOutside);
        return () => {
            clearInterval(interval);
            window.removeEventListener('click', handleClickOutside);
        };
    }, []);

    const [agentPage, setAgentPage] = useState(1);
    const AGENT_PAGE_SIZE = 25;

    const filteredAgents = agents.filter(agent => 
        agent.employee?.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        agent.deviceId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        agent.employee?.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    useEffect(() => {
        setAgentPage(1);
    }, [searchTerm]);

    const totalAgentPages = Math.max(1, Math.ceil(filteredAgents.length / AGENT_PAGE_SIZE));
    const safeAgentPage = Math.min(agentPage, totalAgentPages);
    const pagedAgents = filteredAgents.slice(
        (safeAgentPage - 1) * AGENT_PAGE_SIZE,
        safeAgentPage * AGENT_PAGE_SIZE
    );

    const formatDate = (dateStr) => {
        if (!dateStr) return 'Never';
        return new Date(dateStr).toLocaleString();
    };

    const isOnline = (lastSeen) => {
        if (!lastSeen) return false;
        return (new Date() - new Date(lastSeen)) < 10 * 60 * 1000; // 10 mins
    };

    const handleStatusUpdate = async (id, status, agent = null) => {
        if (status === 'rejected' && agent?.status === 'active') {
            const name = agent.employee?.fullName || 'this employee';
            if (!window.confirm(`Revoke access for ${name}? Their tracking will stop.`)) return;
        }
        try {
            await agentService.updateAgentStatus(id, status);
            toast.success(`Agent status updated to ${status}`);
            setActiveDropdown(null);
            fetchAgents();
        } catch (err) {
            toast.error(err.userMessage || 'Status update failed');
        }
    };

    const handleDelete = async (agent) => {
        const empName = agent.employee?.fullName || 'this employee';
        const deviceId = agent.deviceId || 'device';
        
        const confirmed = window.confirm(`Are you sure you want to remove monitoring agent (${deviceId}) for ${empName}?`);
        if (!confirmed) return;
        
        try {
            await agentService.removeAgent(agent.id || agent.employeeId);
            toast.success(`Agent (${deviceId}) removed successfully`);
            fetchAgents();
        } catch (err) {
            toast.error(err.userMessage || err.message || 'Deletion failed');
        }
    };

    const handleEdit = (agent) => {
        setEditingAgent(agent);
        setEditForm({
            name: agent.employee?.fullName || '',
            email: agent.employee?.email || '',
            password: '' // Don't show old password
        });
    };

    const handleUpdate = async (e) => {
        e.preventDefault();
        try {
            const data = { ...editForm };
            if (!data.password) delete data.password;

            await agentService.updateAgent(editingAgent.id, data);
            toast.success('Agent details updated successfully');
            setEditingAgent(null);
            fetchAgents();
        } catch (err) {
            toast.error(err.userMessage || 'Update failed');
        }
    };

    return (
        <div className="p-6 space-y-6 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="font-serif text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight flex items-center gap-2.5">
                        <Monitor className="text-[#B9955B]" size={28} />
                        Monitoring Agents
                    </h1>
                    <p className="text-[#777367] dark:text-[#B8B3A7] text-xs font-medium mt-1">
                        Manage and track all registered desktop monitoring devices
                    </p>
                </div>
                
                <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777367]" size={16} />
                    <input 
                        type="text" 
                        placeholder="Search by employee name or device ID..."
                        className="pl-10 pr-4 py-2 bg-[#FBF9F5] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl w-full md:w-80 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition-all placeholder:text-[#9E988A]"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* Stats Overview */}
            {(() => {
                const onlineCount = agents.filter(a => isOnline(a.lastSeen)).length;
                const activeCount = agents.filter(a => (a.status || '').toLowerCase() === 'active').length;
                const pendingCount = agents.filter(a => (a.status || '').toLowerCase() === 'pending').length;
                const onlinePct = agents.length ? Math.round((onlineCount / agents.length) * 100) : 0;
                const activePct = agents.length ? Math.round((activeCount / agents.length) * 100) : 0;

                return (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-4 bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#30382B] shadow-warm-xs hover:border-[#B9955B] transition-all">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-[0.14em]">Total Agents</p>
                                    <div className="flex items-baseline gap-2 mt-1">
                                        <h3 className="font-serif text-2xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-none">{agents.length}</h3>
                                        <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">Devices</span>
                                    </div>
                                    <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5">
                                        {pendingCount > 0 ? `${pendingCount} pending approval` : 'All registered endpoints'}
                                    </p>
                                </div>
                                <div className="p-2.5 bg-[#EEE8DD] dark:bg-[#30382B] text-[#30382B] dark:text-[#D3B98D] rounded-xl border border-[#D6CDBC]/60 dark:border-[#384232]">
                                    <Monitor size={18} />
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#5E7D64] shadow-warm-xs hover:border-[#B9955B] transition-all">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <p className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-[0.14em]">Online Now</p>
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#5E7D64]/15 text-[#5E7D64] text-[9px] font-bold">
                                            <span className={`w-1.5 h-1.5 rounded-full bg-[#5E7D64] ${onlineCount > 0 ? 'animate-pulse' : ''}`} />
                                            {onlinePct}%
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-2 mt-1">
                                        <h3 className="font-serif text-2xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-none">{onlineCount}</h3>
                                        <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">/ {agents.length} total</span>
                                    </div>
                                    <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5">
                                        Active heartbeat within 10 mins
                                    </p>
                                </div>
                                <div className="p-2.5 bg-[#F4F7F4] dark:bg-[#1E2B20] text-[#5E7D64] rounded-xl border border-[#5E7D64]/20">
                                    <CheckCircle2 size={18} />
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#B9955B] shadow-warm-xs hover:border-[#B9955B] transition-all">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <p className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-[0.14em]">Active Status</p>
                                        <span className="px-1.5 py-0.5 rounded-full bg-[#B9955B]/15 text-[#A17D45] text-[9px] font-bold">
                                            {activePct}%
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-2 mt-1">
                                        <h3 className="font-serif text-2xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-none">{activeCount}</h3>
                                        <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">Approved</span>
                                    </div>
                                    <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5">
                                        Authorized for live telemetry
                                    </p>
                                </div>
                                <div className="p-2.5 bg-[#FDF8F0] dark:bg-[#2D2618] text-[#B9955B] rounded-xl border border-[#B9955B]/25">
                                    <Shield size={18} />
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Table */}
            <div className="bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-[#E5DDCF]/70 dark:bg-[#1E2419] border-b border-[#D6CDBC] dark:border-[#384232]">
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Agent ID</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Employee & ID</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Device ID</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Status</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">System Info</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Last Seen</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em]">Registered</th>
                                <th className="px-4 py-2.5 text-[10px] font-bold text-[#777367] uppercase tracking-[0.14em] text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D6CDBC]/60 dark:divide-[#384232]">
                            {loading ? (
                                Array(3).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        {Array(8).fill(0).map((_, j) => (
                                            <td key={j} className="px-4 py-3"><div className="h-3.5 bg-slate-100 dark:bg-slate-800 rounded w-full"></div></td>
                                        ))}
                                    </tr>
                                ))
                            ) : pagedAgents.length > 0 ? (
                                pagedAgents.map((agent) => (
                                    <tr
                                        key={agent.id}
                                        onClick={() => handleOpenDetails(agent)}
                                        className="bg-[#F5F1E9] dark:bg-[#1E2419] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-colors border-b border-[#D6CDBC]/50 cursor-pointer"
                                    >
                                        <td className="px-4 py-2 max-w-[110px]">
                                            <span className="block truncate text-[10px] font-mono font-bold text-slate-400" title={agent.id}>{agent.id}</span>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-2">
                                                <div className="h-7 w-7 rounded-lg bg-[#EEE8DD] text-[#30382B] border border-[#D6CDBC] flex items-center justify-center font-bold text-[11px] shrink-0">
                                                    {agent.employee?.fullName?.charAt(0)}
                                                </div>
                                                <div className="min-w-0 leading-tight">
                                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{agent.employee?.fullName}</p>
                                                    <p className="text-[10px] text-slate-500 font-mono truncate max-w-[130px]" title={agent.employeeId}>{agent.employeeId}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                                                <Hash size={12} className="shrink-0" />
                                                <span className="font-mono text-[11px] font-bold truncate max-w-[160px]" title={agent.deviceId}>{agent.deviceId}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className={cn(
                                                "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider",
                                                agent.status === 'pending'
                                                    ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                                                    : agent.status === 'rejected'
                                                        ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                                        : isOnline(agent.lastSeen) 
                                                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-500"
                                            )}>
                                                <div className={cn(
                                                    "h-1.5 w-1.5 rounded-full", 
                                                    agent.status === 'pending' ? "bg-amber-500" :
                                                    agent.status === 'rejected' ? "bg-red-500" :
                                                    isOnline(agent.lastSeen) ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                                                )}></div>
                                                {agent.status === 'pending' ? 'Pending Approval' : 
                                                 agent.status === 'rejected' ? 'Rejected' :
                                                 (isOnline(agent.lastSeen) ? 'Online' : 'Offline')}
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            {(() => {
                                                let sys = agent.systemInfo;
                                                if (typeof sys === 'string') {
                                                    try { sys = JSON.parse(sys); } catch (e) { sys = {}; }
                                                }
                                                return (
                                                    <div className="leading-tight">
                                                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 whitespace-nowrap">
                                                            <Smartphone size={11} />
                                                            {sys?.platform || 'Unknown'} {sys?.arch || ''}
                                                        </p>
                                                        <p className="text-[10px] text-slate-500 font-medium">{sys?.release || sys?.hostname || 'Desktop Client'}</p>
                                                    </div>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                                <Clock size={12} />
                                                <span className="text-[11px] font-medium">{formatDate(agent.lastSeen)}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                                <Calendar size={12} />
                                                <span className="text-[11px] font-medium">{formatDate(agent.createdAt).split(',')[0]}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                {['pending', 'rejected', 'active'].includes(agent.status) && (
                                                    <div className="relative">
                                                        <button 
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setActiveDropdown(activeDropdown === agent.id ? null : agent.id);
                                                            }}
                                                            className={cn(
                                                                "flex items-center gap-1.5 px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg transition-all text-[11px] font-black uppercase tracking-wider",
                                                                activeDropdown === agent.id && "ring-2 ring-amber-300"
                                                            )}
                                                        >
                                                            Actions
                                                            <ChevronDown size={14} />
                                                        </button>
                                                        
                                                        {activeDropdown === agent.id && (
                                                            <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                                                                {agent.status !== 'active' && (
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); handleStatusUpdate(agent.id, 'active', agent); }}
                                                                        className="w-full flex items-center gap-2 px-4 py-3 text-left text-[11px] font-black uppercase tracking-wider text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors border-b border-slate-100 dark:border-slate-800"
                                                                    >
                                                                        <CheckCircle size={14} />
                                                                        Approve
                                                                    </button>
                                                                )}
                                                                {agent.status !== 'rejected' && (
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); handleStatusUpdate(agent.id, 'rejected', agent); }}
                                                                        className="w-full flex items-center gap-2 px-4 py-3 text-left text-[11px] font-black uppercase tracking-wider text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                                                                    >
                                                                        <UserMinus size={14} />
                                                                        {agent.status === 'active' ? 'Revoke' : 'Reject'}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                                <button 
                                                    onClick={(e) => { e.stopPropagation(); handleEdit(agent); }}
                                                    className="p-2 bg-[#EEE8DD] hover:bg-[#E5DED2] text-[#B9955B] rounded-xl transition-all cursor-pointer"
                                                    title="Edit Agent"
                                                >
                                                    <Edit3 size={14} />
                                                </button>
                                                <button 
                                                    onClick={(e) => { e.stopPropagation(); handleDelete(agent); }}
                                                    className="p-2 bg-[#FAF3F2] hover:bg-[#F5E4E2] text-[#A84B4B] rounded-xl transition-all cursor-pointer"
                                                    title="Delete Employee & Agent"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="8" className="px-6 py-12 text-center">
                                        <div className="flex flex-col items-center gap-2 text-slate-400">
                                            <Info size={40} strokeWidth={1} />
                                            <p className="text-sm font-medium">No monitoring agents found.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {filteredAgents.length > AGENT_PAGE_SIZE && (
                    <div className="px-4 py-2.5 border-t border-[#D6CDBC] dark:border-[#384232] bg-[#E5DDCF]/40 dark:bg-[#1E2419]/60 flex items-center justify-between text-xs">
                        <span className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">
                            Sheet {safeAgentPage} of {totalAgentPages} · Showing {(safeAgentPage - 1) * AGENT_PAGE_SIZE + 1}–{Math.min(safeAgentPage * AGENT_PAGE_SIZE, filteredAgents.length)} of {filteredAgents.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={safeAgentPage <= 1}
                                onClick={() => setAgentPage(p => Math.max(1, p - 1))}
                                className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#F5F1E9] dark:bg-[#252B20] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            >
                                Previous
                            </button>
                            <button
                                type="button"
                                disabled={safeAgentPage >= totalAgentPages}
                                onClick={() => setAgentPage(p => Math.min(totalAgentPages, p + 1))}
                                className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#30382B] text-[11px] font-bold text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                            >
                                Next Sheet
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Edit Modal (Portaled with Full Screen Blur) */}
            {editingAgent && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
                    {/* Backdrop click area */}
                    <div className="absolute inset-0" onClick={() => setEditingAgent(null)} />

                    {/* Modal Card */}
                    <div className="relative w-full max-w-md bg-[#FAF8F5] dark:bg-[#252B20] rounded-3xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-5 border-b border-[#E5DED2] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/50 dark:bg-[#1E2419]/50">
                            <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                                <Edit3 className="text-[#B9955B]" size={18} />
                                Edit Monitoring Member
                            </h3>
                            <button
                                onClick={() => setEditingAgent(null)}
                                title="Close"
                                className="w-8 h-8 rounded-xl bg-[#EEE8DD] hover:bg-[#E5DDCF] dark:bg-[#1E2419] dark:hover:bg-[#2A3324] text-[#777367] hover:text-[#29291F] dark:text-[#B8B3A7] dark:hover:text-[#F5F1E9] flex items-center justify-center transition cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        
                        <form onSubmit={handleUpdate} className="p-6 space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-1.5 ml-1">
                                    Full Name <span className="text-rose-500">*</span>
                                </label>
                                <input 
                                    type="text" 
                                    className="w-full px-4 py-2.5 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition placeholder:text-[#777367]"
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                                    required
                                />
                            </div>
                            
                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-1.5 ml-1">
                                    Email Address <span className="text-rose-500">*</span>
                                </label>
                                <input 
                                    type="email" 
                                    className="w-full px-4 py-2.5 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition placeholder:text-[#777367]"
                                    value={editForm.email}
                                    onChange={(e) => setEditForm({...editForm, email: e.target.value})}
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7] mb-1.5 ml-1">
                                    Reset Password (Optional)
                                </label>
                                <div className="relative">
                                    <input 
                                        type={showPassword ? "text" : "password"} 
                                        placeholder="Enter new password to reset"
                                        className="w-full px-4 py-2.5 bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition pr-10 placeholder:text-[#777367]"
                                        value={editForm.password}
                                        onChange={(e) => setEditForm({...editForm, password: e.target.value})}
                                    />
                                    <button 
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777367] hover:text-[#29291F] transition-colors"
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                                <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5 ml-1">Leave empty to keep existing password.</p>
                            </div>

                            <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#E5DED2] dark:border-[#384232]">
                                <button 
                                    type="button"
                                    onClick={() => setEditingAgent(null)}
                                    className="px-6 py-2.5 border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EAE2D3] dark:hover:bg-[#1E2419] transition cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="submit"
                                    className="px-6 py-2.5 bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] dark:bg-[#B9955B] dark:hover:bg-[#C9A86B] dark:text-[#1E2419] rounded-xl text-xs font-bold uppercase tracking-wider transition shadow-warm-sm cursor-pointer active:scale-95"
                                >
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}

            {/* Employee Activity & Window Breakdown Drawer */}
            {selectedAgent && createPortal(
                <div className="fixed inset-0 z-[9999] flex justify-end">
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                        onClick={() => setSelectedAgent(null)}
                    />
                    <div className="relative w-full max-w-md bg-[#FBF9F5] dark:bg-[#1E2419] h-full shadow-2xl border-l border-[#D6CDBC] dark:border-[#384232] flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
                        {/* Drawer Header */}
                        <div className="px-4 py-3 bg-[#EEE8DD] dark:bg-[#252B20] border-b border-[#D6CDBC] dark:border-[#384232] flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-9 w-9 rounded-xl bg-[#30382B] text-[#FDFBF7] flex items-center justify-center font-bold text-sm shrink-0">
                                    {(selectedAgent.employee?.fullName || 'E').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 leading-tight">
                                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                        {selectedAgent.employee?.fullName || 'Employee'}
                                    </h3>
                                    <p className="text-[10px] text-[#777367] dark:text-[#B8B3A7] font-mono truncate">
                                        {detailData?.email || selectedAgent.deviceId}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setSelectedAgent(null)}
                                className="p-1.5 rounded-lg hover:bg-[#E5DDCF] dark:hover:bg-[#30382B] text-[#777367] transition cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Drawer Body */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {loadingDetails ? (
                                <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#777367]">
                                    <Loader2 size={24} className="animate-spin text-[#B9955B]" />
                                    <span className="text-xs font-bold uppercase tracking-wider">Loading activity &amp; window usage...</span>
                                </div>
                            ) : (
                                <>
                                    {/* Today's Summary Metrics (Compact) */}
                                    <div className="grid grid-cols-2 gap-2">
                                        <div className="p-2.5 rounded-xl bg-[#F5F1E9] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#5E7D64]">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Active Work Today</p>
                                            <p className="text-base font-bold text-[#5E7D64] mt-0.5 tabular-nums leading-tight">
                                                {formatDuration(detailData?.summary?.totalActiveTime)}
                                            </p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-[#F5F1E9] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#C98A3C]">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Idle Time Today</p>
                                            <p className="text-base font-bold text-[#C98A3C] mt-0.5 tabular-nums leading-tight">
                                                {formatDuration(detailData?.summary?.totalIdleTime)}
                                            </p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-[#F5F1E9] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#B9955B]">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Productivity</p>
                                            <p className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 tabular-nums leading-tight">
                                                {detailData?.summary?.productivityPct ?? 0}%
                                            </p>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-[#F5F1E9] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#30382B]">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Idle Sessions</p>
                                            <p className="text-base font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 tabular-nums leading-tight">
                                                {detailData?.summary?.idleSessionCount ?? 0}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Current / Last Active Window */}
                                    <div className="p-3 rounded-xl bg-[#30382B] text-[#FDFBF7] space-y-1">
                                        <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                            <span className="flex items-center gap-1.5">
                                                <Monitor size={11} /> Current / Last Window
                                            </span>
                                            <span className={`px-1.5 py-0.2 rounded-full text-[8px] ${isOnline(selectedAgent.lastSeen) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-[#C5CEBF]'}`}>
                                                {isOnline(selectedAgent.lastSeen) ? 'ONLINE' : 'OFFLINE'}
                                            </span>
                                        </div>
                                        <p className="text-xs font-bold truncate">
                                            {detailData?.currentWindow?.appName || 'No active window recorded'}
                                        </p>
                                        <p className="text-[11px] text-[#C5CEBF] truncate">
                                            {detailData?.currentWindow?.windowTitle || `Last seen: ${formatDate(selectedAgent.lastSeen)}`}
                                        </p>
                                    </div>

                                    {/* Window & App Time Breakdown */}
                                    <div className="space-y-2">
                                        <h4 className="text-[10px] font-black uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] flex items-center gap-1.5">
                                            <Activity size={12} className="text-[#B9955B]" />
                                            Apps &amp; Windows Time Breakdown (Today)
                                        </h4>
                                        {(!detailData?.appBreakdown || detailData.appBreakdown.length === 0) ? (
                                            <div className="p-3.5 rounded-xl bg-[#EEE8DD]/50 dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] text-[#777367] text-center">
                                                No app/window activity logged yet today.
                                            </div>
                                        ) : (
                                            <div className="space-y-1.5">
                                                {detailData.appBreakdown.map((item, idx) => (
                                                    <div key={idx} className="p-2.5 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#252B20] border border-[#D6CDBC]/80 dark:border-[#384232] space-y-1.5">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                {item.app}
                                                            </span>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <span className={cn(
                                                                    "px-2 py-0.5 rounded text-[9px] font-black uppercase",
                                                                    item.productivity === 'PRODUCTIVE'
                                                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                                                        : item.productivity === 'UNPRODUCTIVE'
                                                                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                                                            : "bg-slate-500/15 text-slate-600 dark:text-slate-400"
                                                                )}>
                                                                    {item.productivity}
                                                                </span>
                                                                <span className="text-xs font-black text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                                                    {formatDuration(item.durationSeconds)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div className="h-1.5 w-full bg-[#D6CDBC]/50 dark:bg-[#1E2419] rounded-full overflow-hidden">
                                                            <div
                                                                className={cn(
                                                                    "h-full rounded-full",
                                                                    item.productivity === 'PRODUCTIVE' ? "bg-[#5E7D64]" : item.productivity === 'UNPRODUCTIVE' ? "bg-[#A84B4B]" : "bg-[#B9955B]"
                                                                )}
                                                                style={{ width: `${Math.max(4, item.percentage)}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Recent Idle Sessions */}
                                    <div className="space-y-3">
                                        <h4 className="text-xs font-black uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] flex items-center gap-2">
                                            <Clock size={14} className="text-[#C98A3C]" />
                                            Recent Idle Sessions (Today)
                                        </h4>
                                        {(!detailData?.recentSessions || detailData.recentSessions.length === 0) ? (
                                            <div className="p-4 rounded-2xl bg-[#EEE8DD]/50 dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-xs text-[#777367] text-center">
                                                No idle sessions recorded today.
                                            </div>
                                        ) : (
                                            <div className="space-y-2">
                                                {detailData.recentSessions.map((sess) => (
                                                    <div key={sess.id} className="flex items-center justify-between p-3 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#252B20] border border-[#D6CDBC]/80 dark:border-[#384232] text-xs">
                                                        <div>
                                                            <p className="font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                                {new Date(sess.idleStartTime || sess.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                            </p>
                                                            <p className="text-[10px] text-[#777367] uppercase">{sess.status || 'RECORDED'}</p>
                                                        </div>
                                                        <span className="font-black text-[#C98A3C] tabular-nums">
                                                            {formatDuration(sess.idleDuration)}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Drawer Footer Actions */}
                        <div className="p-3 bg-[#EEE8DD] dark:bg-[#252B20] border-t border-[#D6CDBC] dark:border-[#384232] flex items-center gap-2">
                            <button
                                onClick={() => {
                                    const empId = selectedAgent.employeeId;
                                    setSelectedAgent(null);
                                    navigate(`${rolePath}/screenshots?employee=${empId}`);
                                }}
                                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold uppercase tracking-wider transition cursor-pointer"
                            >
                                <Camera size={13} className="text-[#D3B98D]" />
                                <span>Visual Monitoring</span>
                            </button>
                            <button
                                onClick={() => {
                                    const empId = selectedAgent.employeeId;
                                    setSelectedAgent(null);
                                    navigate(`${rolePath}/employees/${empId}`);
                                }}
                                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#B9955B] hover:bg-[#A17D45] text-white text-[11px] font-bold uppercase tracking-wider transition cursor-pointer"
                            >
                                <ExternalLink size={13} />
                                <span>Full Profile</span>
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
