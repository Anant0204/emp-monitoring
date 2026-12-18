import React, { useState, useMemo, useEffect } from 'react';
import {
    Calendar as CalendarIcon,
    Filter,
    ChevronDown,
    ChevronUp,
    Search,
    Users,
    Shield,
    Clock,
    MoreHorizontal,
    ChevronLeft,
    Check,
    X,
    Activity,
    Info,
    Monitor
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useAuditLogStore } from '../../store/auditLogStore';
import { UserFilterModal } from '../../components/filters/UserFilterModal';
import { RoleFilterModal } from '../../components/filters/RoleFilterModal';
import { cn } from '../../utils/cn';

export function AuditLogs() {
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
    const { auditLogs, isLoading, fetchAuditLogs, filters, setFilters, sortConfig, setSort, clearFilters } = useAuditLogStore();

    const [isUserModalOpen, setIsUserModalOpen] = useState(false);
    const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
    const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
    const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 25;

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, filters]);

    useEffect(() => {
        fetchAuditLogs();
    }, [fetchAuditLogs]);

    // --- Filter Logic ---
    const filteredLogs = useMemo(() => {
        return auditLogs.filter(log => {
            // Date Filter
            const logDate = new Date(log.dateTime);
            const now = new Date();
            let matchesDate = true;

            if (filters.dateRange === 'all') {
                matchesDate = true;
            } else if (filters.dateRange === 'today') {
                matchesDate = !isNaN(logDate.getTime()) && logDate.toDateString() === now.toDateString();
            } else if (filters.dateRange === 'yesterday') {
                const yesterday = new Date();
                yesterday.setDate(now.getDate() - 1);
                matchesDate = !isNaN(logDate.getTime()) && logDate.toDateString() === yesterday.toDateString();
            } else if (filters.dateRange === 'last7') {
                const last7 = new Date();
                last7.setDate(now.getDate() - 7);
                matchesDate = !isNaN(logDate.getTime()) && logDate >= last7;
            } else if (filters.dateRange === 'last30') {
                const last30 = new Date();
                last30.setDate(now.getDate() - 30);
                matchesDate = !isNaN(logDate.getTime()) && logDate >= last30;
            }

            // User Filter
            const matchesUser = filters.users.length === 0 || filters.users.includes(log.userName);

            // Role Filter
            const matchesRole = filters.userRoles.length === 0 || filters.userRoles.some(r => r.toLowerCase() === (log.userRole || '').toLowerCase());

            // Search Query
            const matchesSearch = log.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                log.action.toLowerCase().includes(searchQuery.toLowerCase());

            return matchesDate && matchesUser && matchesRole && matchesSearch;
        }).sort((a, b) => {
            const valA = a[sortConfig.key];
            const valB = b[sortConfig.key];
            if (sortConfig.direction === 'asc') {
                return valA > valB ? 1 : -1;
            }
            return valA < valB ? 1 : -1;
        });
    }, [auditLogs, filters, sortConfig, searchQuery]);

    const dateOptions = [
        { label: 'All Time', value: 'all' },
        { label: 'Today', value: 'today' },
        { label: 'Yesterday', value: 'yesterday' },
        { label: 'Last 7 Days', value: 'last7' },
        { label: 'Last 30 Days', value: 'last30' }
    ];

    const getBadgeStyle = (type) => {
        if (type === 'Create') return "bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20";
        if (type === 'Update') return "bg-primary-50 text-primary-600 border-primary-100 dark:bg-primary-500/10 dark:text-primary-400 dark:border-primary-500/20";
        if (type === 'Delete') return "bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20";
        return "bg-slate-50 text-slate-600 border-slate-100 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
    };

    const handleDateSelect = (val) => {
        setFilters({ dateRange: val });
        setIsDateDropdownOpen(false);
    };

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClick = (e) => {
            if (!e.target.closest('.date-dropdown-container')) setIsDateDropdownOpen(false);
            if (!e.target.closest('.filter-dropdown-container')) setIsFilterDropdownOpen(false);
        };
        document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, []);

    const activeFiltersCount = (filters.users.length > 0 ? 1 : 0) + (filters.userRoles.length > 0 ? 1 : 0);

    return (
        <div className="max-w-[1400px] mx-auto space-y-3.5 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-6 relative">
            <button
                onClick={handleBack}
                aria-label="Back"
                className="mb-2 sm:mb-0 sm:absolute sm:left-0 sm:top-1 h-8 w-8 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs group cursor-pointer z-10"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform text-[#B9955B]" />
            </button>
            {/* Header */}
            <div className="pt-1 sm:pl-12">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div>
                        <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#777367] mb-0.5">
                            <span className="hover:text-[#29291F] transition-colors cursor-pointer" onClick={() => navigate(`${rolePath}/settings`)}>Settings</span>
                            <span>/</span>
                            <span className="text-[#B9955B]">Audit Logs</span>
                        </nav>
                        <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Audit Logs</h1>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" size={13} />
                            <input
                                type="text"
                                placeholder="Search logs..."
                                className="h-8 w-56 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-lg pl-8 pr-3 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] focus:border-[#B9955B] outline-none transition-all shadow-warm-xs"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-2">
                {/* Date Filter */}
                <div className="relative date-dropdown-container">
                    <button
                        onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                        className={cn(
                            "h-8 px-2.5 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-warm-xs hover:border-[#B9955B] cursor-pointer",
                            filters.dateRange !== 'all' ? "text-[#B9955B] border-[#B9955B]" : "text-[#29291F] dark:text-[#F5F1E9]"
                        )}
                    >
                        <CalendarIcon size={12} className="text-[#B9955B]" />
                        {dateOptions.find(o => o.value === filters.dateRange)?.label || 'All Time'}
                        <ChevronDown size={12} className={cn("transition-transform", isDateDropdownOpen && "rotate-180")} />
                    </button>

                    {isDateDropdownOpen && (
                        <div className="absolute top-full left-0 mt-1.5 z-50 w-44 bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl shadow-xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-in fade-in slide-in-from-top-2">
                            {dateOptions.map(opt => (
                                <button
                                    key={opt.value}
                                    onClick={() => handleDateSelect(opt.value)}
                                    className={cn(
                                        "w-full px-3.5 py-2 text-left text-xs font-semibold transition-all flex items-center justify-between cursor-pointer",
                                        filters.dateRange === opt.value ? "bg-[#EEE8DD] text-[#29291F] dark:bg-[#1E2419] dark:text-[#F5F1E9]" : "text-[#777367] hover:bg-[#EEE8DD]/50 dark:hover:bg-[#1E2419]/50"
                                    )}
                                >
                                    {opt.label}
                                    {filters.dateRange === opt.value && <Check size={12} className="text-[#B9955B]" />}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Add Filter */}
                <div className="relative filter-dropdown-container">
                    <button
                        onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                        className={cn(
                            "h-8 px-2.5 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center gap-1.5 text-[11px] font-semibold transition-all shadow-warm-xs hover:border-[#B9955B] cursor-pointer",
                            activeFiltersCount > 0 ? "text-[#B9955B] border-[#B9955B]" : "text-[#29291F] dark:text-[#F5F1E9]"
                        )}
                    >
                        <Filter size={12} className="text-[#B9955B]" />
                        Add Filter
                        {activeFiltersCount > 0 && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#B9955B] text-white text-[9px]">{activeFiltersCount}</span>}
                        <ChevronDown size={12} className={cn("transition-transform", isFilterDropdownOpen && "rotate-180")} />
                    </button>

                    {isFilterDropdownOpen && (
                        <div className="absolute top-full left-0 mt-1.5 z-50 w-48 bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl shadow-xl border border-[#D6CDBC] dark:border-[#384232] overflow-hidden animate-in fade-in slide-in-from-top-2">
                            <div className="px-3.5 py-2 border-b border-[#E5DED2] dark:border-[#384232]">
                                <span className="text-[10px] font-bold text-[#777367] uppercase tracking-wider">Filter By</span>
                            </div>
                            <button onClick={() => { setIsUserModalOpen(true); setIsFilterDropdownOpen(false); }} className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD]/60 dark:hover:bg-[#1E2419] transition-all flex items-center gap-2.5 cursor-pointer">
                                <Users size={13} className="text-[#777367]" /> Users
                                {filters.users.length > 0 && <span className="ml-auto flex h-2 w-2 rounded-full bg-[#B9955B]" />}
                            </button>
                            <button onClick={() => { setIsRoleModalOpen(true); setIsFilterDropdownOpen(false); }} className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD]/60 dark:hover:bg-[#1E2419] transition-all flex items-center gap-2.5 cursor-pointer">
                                <Shield size={13} className="text-[#777367]" /> User Roles
                                {filters.userRoles.length > 0 && <span className="ml-auto flex h-2 w-2 rounded-full bg-[#B9955B]" />}
                            </button>
                        </div>
                    )}
                </div>

                {activeFiltersCount > 0 && (
                    <button
                        onClick={clearFilters}
                        className="text-[11px] font-semibold text-[#777367] hover:text-[#29291F] transition-colors flex items-center gap-1 px-2 cursor-pointer"
                    >
                        <X size={12} /> Clear Applied
                    </button>
                )}
            </div>

            {/* Table */}
            <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                {isLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center">
                        <div className="h-7 w-7 border-3 border-[#B9955B] border-t-transparent rounded-full animate-spin mb-2" />
                        <p className="text-[#777367] font-semibold text-xs">Loading audit logs from database...</p>
                    </div>
                ) : filteredLogs.length === 0 ? (
                    <div className="py-10 flex flex-col items-center justify-center text-center">
                        <div className="h-12 w-12 bg-[#EEE8DD] dark:bg-[#1E2419] rounded-xl flex items-center justify-center text-[#777367] mb-3">
                            <Monitor size={24} />
                        </div>
                        <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] mb-1">No data for the selected period</h3>
                        <p className="text-[#777367] font-medium text-xs max-w-sm">
                            Try choosing a different time period in the calendar or clearing your filters.
                        </p>
                        <button
                            onClick={clearFilters}
                            className="mt-4 px-4 h-8 bg-[#30382B] text-white rounded-lg font-semibold text-xs shadow-warm-xs cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    </div>
                ) : (
                    <>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-[#F5F1E9]/60 dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] font-bold text-[10px] uppercase tracking-wider border-b border-[#E5DED2] dark:border-[#384232]">
                                <tr>
                                    <th className="px-4 py-2.5 cursor-pointer group" onClick={() => setSort('dateTime')}>
                                        <div className="flex items-center gap-1.5">
                                            Date & Time
                                            {sortConfig.key === 'dateTime' && (sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                                        </div>
                                    </th>
                                    <th className="px-4 py-2.5 cursor-pointer" onClick={() => setSort('userName')}>
                                        <div className="flex items-center gap-1.5">
                                            User
                                            {sortConfig.key === 'userName' && (sortConfig.direction === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                                        </div>
                                    </th>
                                    <th className="px-4 py-2.5">User Role</th>
                                    <th className="px-4 py-2.5">IP Address</th>
                                    <th className="px-4 py-2.5">Action Type</th>
                                    <th className="px-4 py-2.5">Action</th>
                                    <th className="px-4 py-2.5">Object Type</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70">
                                {filteredLogs.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((log) => (
                                    <tr key={log.id} className="hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/50 transition-colors group">
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-2">
                                                <Clock size={12} className="text-[#777367] shrink-0" />
                                                <div>
                                                    <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight">
                                                        {new Date(log.dateTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                                    </p>
                                                    <p className="text-[10px] font-medium text-[#777367] tabular-nums">
                                                        {new Date(log.dateTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] uppercase tracking-tight">{log.userName}</span>
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className={cn(
                                                "text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border",
                                                log.userRole === 'Owner' ? "bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20" :
                                                    log.userRole === 'Admin' ? "bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20" :
                                                        "bg-[#EEE8DD] text-[#777367] border-[#D6CDBC] dark:bg-[#1E2419] dark:text-[#B8B3A7] dark:border-[#384232]"
                                            )}>
                                                {log.userRole}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className="text-xs font-mono font-semibold text-[#777367] dark:text-[#B8B3A7]">{log.ipAddress}</span>
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className={cn(
                                                "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border",
                                                getBadgeStyle(log.actionType)
                                            )}>
                                                {log.actionType}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2">
                                            <p className="text-xs font-medium text-[#29291F] dark:text-[#E2E8DE] max-w-xs">{log.action}</p>
                                        </td>
                                        <td className="px-4 py-2">
                                            <div className="flex items-center gap-1.5">
                                                <Activity size={12} className="text-[#777367]" />
                                                <span className="text-[10px] font-bold text-[#777367] uppercase tracking-wider">{log.objectType}</span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {filteredLogs.length > pageSize && (
                        <div className="px-4 py-2.5 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-between text-xs">
                            <span className="text-[11px] font-medium text-[#777367]">
                                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredLogs.length)} of {filteredLogs.length}
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={currentPage <= 1}
                                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                                >
                                    Prev
                                </button>
                                <span className="text-[11px] font-bold px-1.5">
                                    {currentPage} / {Math.ceil(filteredLogs.length / pageSize)}
                                </span>
                                <button
                                    type="button"
                                    disabled={currentPage >= Math.ceil(filteredLogs.length / pageSize)}
                                    onClick={() => setCurrentPage((p) => Math.min(Math.ceil(filteredLogs.length / pageSize), p + 1))}
                                    className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                    </>
                )}
            </div>

            {/* Modals */}
            <UserFilterModal
                isOpen={isUserModalOpen}
                onClose={() => setIsUserModalOpen(false)}
                selectedUsers={filters.users}
                onApply={(users) => { setFilters({ users }); setIsUserModalOpen(false); }}
            />
            <RoleFilterModal
                isOpen={isRoleModalOpen}
                onClose={() => setIsRoleModalOpen(false)}
                selectedRoles={filters.userRoles}
                onApply={(userRoles) => { setFilters({ userRoles }); setIsRoleModalOpen(false); }}
            />
        </div>
    );
}
