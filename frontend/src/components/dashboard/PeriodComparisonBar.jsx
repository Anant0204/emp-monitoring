import React, { useState, useRef, useEffect } from 'react';
import {
    Calendar,
    SlidersHorizontal,
    Download,
    FileSpreadsheet,
    FileText,
    LogIn,
    LogOut,
    Clock,
    Activity,
    Search,
    RefreshCw,
    X
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useFilterStore } from '../../store/filterStore';
import { useSessionTimer } from '../../hooks/useLiveTime';
import { formatSecondsToHMS } from '../../utils/timeFormat';
import { CalendarGrid } from '../GlobalCalendar';

export function PeriodComparisonBar({
    startDate,
    endDate,
    onDateRangeChange,
    onResetAllDates,
    onFilterChange,
    searchQuery = '',
    onSearchChange,
    onExport,
    employees = [],
    teams = [],
    role = 'admin',
    adminViewMode = 'productivity',
    onToggleAdminView
}) {
    const { quickFilter, setQuickFilter } = useFilterStore();
    const [showCalendarDropdown, setShowCalendarDropdown] = useState(false);
    const [calendarViewDate, setCalendarViewDate] = useState(new Date());
    const [pickerStep, setPickerStep] = useState('start');
    const [dateSearchInput, setDateSearchInput] = useState('');
    const [showFilterPopover, setShowFilterPopover] = useState(false);
    const [showSearchDropdown, setShowSearchDropdown] = useState(false);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [menuAlignLeft, setMenuAlignLeft] = useState(false);

    // Filter states (arrays support multi-select from search & parameters)
    const [selectedTeams, setSelectedTeams] = useState([]);
    const [selectedRole, setSelectedRole] = useState('');
    const [selectedEmployees, setSelectedEmployees] = useState([]);

    // Attendance session for Manager / Admin
    const { isClockedIn, isOnBreak, clockIn, clockOut, toggleBreak } = useAuthStore();
    const sessionSeconds = useSessionTimer();
    const [isSessionLoading, setIsSessionLoading] = useState(false);

    const handleToggleExport = () => {
        if (!showExportMenu && exportRef.current) {
            const rect = exportRef.current.getBoundingClientRect();
            // If button is closer than 220px to left screen edge, anchor dropdown to left edge to prevent clipping off-screen
            setMenuAlignLeft(rect.left < 220);
        }
        setShowExportMenu(prev => !prev);
    };

    const renderExportButton = () => (
        <div className="relative self-end" ref={exportRef}>
            <button
                type="button"
                onClick={handleToggleExport}
                className={`p-2.5 rounded-xl border transition-all shadow-warm-xs active:scale-95 cursor-pointer ${showExportMenu
                    ? 'bg-[#B9955B] text-white border-[#B9955B]'
                    : 'bg-[#EEE8DD] dark:bg-[#252B20] border-[#D6CDBC] dark:border-[#384232] text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                    }`}
                title="Download / Export Report"
            >
                <Download size={15} />
            </button>

            {showExportMenu && (
                <div className={`absolute top-full ${menuAlignLeft ? 'left-0' : 'right-0'} mt-2 w-52 max-w-[calc(100vw-2rem)] bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] p-2 z-[9999] animate-in fade-in duration-150`}>
                    <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#D6CDBC]/50 dark:border-[#384232]/50 mb-1">
                        Export Report
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            if (onExport) onExport('csv');
                            setShowExportMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#29291F] dark:text-[#E2E8DE] hover:bg-[#EEE8DD] dark:hover:bg-[#2E362A] rounded-xl transition-colors cursor-pointer"
                    >
                        <FileSpreadsheet size={15} className="text-[#5E7D64]" />
                        <span>Export as CSV (.csv)</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if (onExport) onExport('pdf');
                            setShowExportMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#29291F] dark:text-[#E2E8DE] hover:bg-[#EEE8DD] dark:hover:bg-[#2E362A] rounded-xl transition-colors cursor-pointer"
                    >
                        <FileText size={15} className="text-[#A84B4B]" />
                        <span>Export as PDF (.pdf)</span>
                    </button>
                </div>
            )}
        </div>
    );

    const handleClockIn = async () => {
        setIsSessionLoading(true);
        try {
            await clockIn();
        } catch (e) {
            console.error('Clock in error', e);
        } finally {
            setIsSessionLoading(false);
        }
    };

    const handleClockOut = async () => {
        setIsSessionLoading(true);
        try {
            await clockOut();
        } catch (e) {
            console.error('Clock out error', e);
        } finally {
            setIsSessionLoading(false);
        }
    };

    const handleToggleBreak = async () => {
        setIsSessionLoading(true);
        try {
            await toggleBreak();
        } catch (e) {
            console.error('Toggle break error', e);
        } finally {
            setIsSessionLoading(false);
        }
    };

    const calendarRef = useRef(null);
    const searchRef = useRef(null);
    const filterRef = useRef(null);
    const exportRef = useRef(null);

    const toLocalDateStr = (d) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };
    const todayStr = toLocalDateStr(new Date());
    const yesterdayStr = toLocalDateStr(new Date(Date.now() - 86400000));
    const last7Str = toLocalDateStr(new Date(Date.now() - 6 * 86400000));
    const firstOfMonthStr = toLocalDateStr(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const last30Str = toLocalDateStr(new Date(Date.now() - 29 * 86400000));

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (calendarRef.current && !calendarRef.current.contains(e.target)) setShowCalendarDropdown(false);
            if (searchRef.current && !searchRef.current.contains(e.target)) setShowSearchDropdown(false);
            if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilterPopover(false);
            if (exportRef.current && !exportRef.current.contains(e.target)) setShowExportMenu(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!showCalendarDropdown) setPickerStep('start');
    }, [showCalendarDropdown]);

    const formatDate = (dStr) => {
        if (!dStr) return '';
        if (typeof dStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
            const [y, m, day] = dStr.split('-');
            const d = new Date(Number(y), Number(m) - 1, Number(day));
            return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
        }
        const d = new Date(dStr);
        if (isNaN(d.getTime())) return dStr;
        return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
    };

    const PRESET_LABELS = {
        today: 'Today',
        yesterday: 'Yesterday',
        last_7: 'Last 7d',
        this_month: 'This Month',
        last_30: 'Last 30d',
        all: 'All Dates'
    };

    const dateLabel = PRESET_LABELS[quickFilter]
        ? PRESET_LABELS[quickFilter]
        : (!startDate && !endDate)
            ? 'All Dates'
            : startDate === endDate
                ? formatDate(startDate)
                : `${formatDate(startDate)} → ${formatDate(endDate)}`;

    const handlePickCalendarDate = (ymd) => {
        if (pickerStep === 'start') {
            onDateRangeChange?.(ymd, ymd);
            setPickerStep('end');
        } else {
            const base = startDate || ymd;
            if (ymd < base) onDateRangeChange?.(ymd, base);
            else onDateRangeChange?.(base, ymd);
            setShowCalendarDropdown(false);
            setPickerStep('start');
        }
    };

    const handleResetAllDates = () => {
        setQuickFilter('all');
        setShowCalendarDropdown(false);
    };

    const emitFilterChange = (nextEmployees, nextTeams, nextRole) => {
        onFilterChange?.({
            employeeId: nextEmployees.length ? nextEmployees.join(',') : null,
            teamId: nextTeams.length ? nextTeams.join(',') : null,
            role: nextRole || null,
            employeeIds: nextEmployees,
            teamIds: nextTeams
        });
    };

    const addEmployeeSelection = (empId) => {
        const idStr = String(empId);
        const next = selectedEmployees.includes(idStr)
            ? selectedEmployees
            : [...selectedEmployees, idStr];
        setSelectedEmployees(next);
        emitFilterChange(next, selectedTeams, selectedRole);
        onSearchChange?.('');
        setShowSearchDropdown(false);
    };

    const addTeamSelection = (teamId) => {
        const idStr = String(teamId);
        const next = selectedTeams.includes(idStr)
            ? selectedTeams
            : [...selectedTeams, idStr];
        setSelectedTeams(next);
        emitFilterChange(selectedEmployees, next, selectedRole);
        onSearchChange?.('');
        setShowSearchDropdown(false);
    };

    const handleApplyFilter = () => {
        emitFilterChange(selectedEmployees, selectedTeams, selectedRole);
        setShowFilterPopover(false);
    };

    const handleClearFilter = () => {
        setSelectedTeams([]);
        setSelectedRole('');
        setSelectedEmployees([]);
        emitFilterChange([], [], '');
        setShowFilterPopover(false);
    };

    const filteredEmployeeOptions = employees.filter((emp) => {
        const empRole = (emp.role || emp.user?.role || '').toUpperCase();
        if (empRole === 'ADMIN') return false;
        if (selectedTeams.length && !selectedTeams.includes(String(emp.teamId || ''))) return false;
        if (selectedRole && empRole !== selectedRole.toUpperCase()) return false;
        return true;
    });

    const isFilterActive = Boolean(selectedTeams.length || selectedRole || selectedEmployees.length);

    return (
        <div className="space-y-4 mb-6 sm:mb-7">
            {/* Top Header Row with Serif Heading */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                        {role?.toUpperCase() === 'ADMIN' ? 'Productivity Trends' : 'Overview'}
                    </h1>
                    <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        {role?.toUpperCase() === 'ADMIN'
                            ? 'Workforce performance & productivity intelligence'
                            : role?.toUpperCase() === 'MANAGER'
                            ? 'Team performance & productivity intelligence'
                            : 'Your personal activity, attendance & productivity summary'}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {/* Small icon-only switcher for Admin (replaces Add Employee, Notification & full-width view switcher) */}
                    {role?.toUpperCase() === 'ADMIN' && onToggleAdminView && (
                        <button
                            type="button"
                            onClick={onToggleAdminView}
                            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all shadow-warm-xs cursor-pointer active:scale-95 ${
                                adminViewMode === 'radar'
                                    ? 'bg-[#30382B] text-[#D3B98D] border-[#30382B]'
                                    : 'bg-[#EEE8DD] dark:bg-[#252B20] border-[#D6CDBC] dark:border-[#384232] text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] hover:border-[#B9955B]'
                            }`}
                            title={adminViewMode === 'radar' ? 'Switch to Productivity Trends' : 'Switch to Live Staff Radar & Operations'}
                        >
                            <Activity size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Period Selectors & Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                    {/* 1. Single Calendar Date Picker + Small Refresh (All Dates) Button */}
                    <div className="flex items-center gap-1.5 relative min-w-0 max-w-full" ref={calendarRef}>
                        <button
                            type="button"
                            onClick={() => setShowCalendarDropdown(!showCalendarDropdown)}
                            className="flex items-center gap-2 px-3 sm:px-3.5 py-2 bg-[#EEE8DD] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer max-w-full"
                        >
                            <Calendar size={13} className="text-[#B9955B] shrink-0" />
                            <span className="truncate">{dateLabel}</span>
                        </button>

                        <button
                            type="button"
                            onClick={handleResetAllDates}
                            className="p-2 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer active:scale-95"
                            title="Reset to All Dates"
                        >
                            <RefreshCw size={13} />
                        </button>

                        {showCalendarDropdown && (
                            <div className="absolute top-full left-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] p-3 z-50 animate-in fade-in duration-150 space-y-3">
                                {/* Date Search / Jump */}
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="date"
                                        value={dateSearchInput}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setDateSearchInput(val);
                                            if (val) {
                                                const [y, m] = val.split('-').map(Number);
                                                setCalendarViewDate(new Date(y, m - 1, 1));
                                                onDateRangeChange?.(val, val);
                                            }
                                        }}
                                        className="flex-1 px-2.5 py-1.5 rounded-xl bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] focus:outline-none focus:border-[#B9955B]"
                                        aria-label="Search specific date"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleResetAllDates}
                                        className="px-2.5 py-1.5 rounded-xl bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-[10px] font-bold text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] cursor-pointer"
                                    >
                                        All Dates
                                    </button>
                                </div>

                                {/* Quick Presets */}
                                <div className="grid grid-cols-3 gap-1">
                                    {[
                                        { key: 'today', label: 'Today' },
                                        { key: 'yesterday', label: 'Yesterday' },
                                        { key: 'last_7', label: 'Last 7d' },
                                        { key: 'this_month', label: 'This Month' },
                                        { key: 'last_30', label: 'Last 30d' },
                                        { key: 'all', label: 'All Dates' }
                                    ].map(p => (
                                        <button
                                            key={p.key}
                                            type="button"
                                            onClick={() => {
                                                setQuickFilter(p.key);
                                                setShowCalendarDropdown(false);
                                            }}
                                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                                                quickFilter === p.key
                                                    ? 'bg-[#30382B] text-white shadow-warm-xs'
                                                    : 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#29291F] dark:text-[#E2E8DE] hover:bg-[#E5DDCF] dark:hover:bg-[#2E362A]'
                                            }`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Visual Calendar Grid */}
                                <div className="pt-1 border-t border-[#D6CDBC]/60 dark:border-[#384232]">
                                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] mb-1.5">
                                        {pickerStep === 'start' ? 'Select start date' : 'Select end date'}
                                    </p>
                                    <CalendarGrid
                                        viewDate={calendarViewDate}
                                        setViewDate={setCalendarViewDate}
                                        rangeStart={startDate}
                                        rangeEnd={endDate}
                                        onPickDate={handlePickCalendarDate}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Search Bar + Parameters Filter Popover (Strictly for Admin & Manager) */}
                    {role?.toUpperCase() !== 'EMPLOYEE' && (
                        <>
                            {/* Search Bar near Filter Option */}
                            <div className="relative flex-1 sm:flex-initial sm:w-64 min-w-[180px]" ref={searchRef}>
                                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onFocus={() => {
                                        if (searchQuery.trim()) setShowSearchDropdown(true);
                                    }}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        onSearchChange?.(val);
                                        setShowSearchDropdown(Boolean(val.trim()));
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            setShowSearchDropdown(false);
                                            return;
                                        }
                                        if (e.key === 'Enter' && searchQuery.trim()) {
                                            e.preventDefault();
                                            const q = searchQuery.trim().toLowerCase();
                                            const empMatch = employees.find((emp) => {
                                                const empRole = (emp.role || emp.user?.role || '').toUpperCase();
                                                if (empRole === 'ADMIN') return false;
                                                const name = (emp.fullName || emp.name || '').toLowerCase();
                                                const email = (emp.email || '').toLowerCase();
                                                const app = (emp.currentApp || emp.currentActivity || '').toLowerCase();
                                                return name.includes(q) || email.includes(q) || app.includes(q);
                                            });
                                            if (empMatch) {
                                                addEmployeeSelection(empMatch.id);
                                                return;
                                            }
                                            const teamMatch = teams.find((t) => (t.name || '').toLowerCase().includes(q));
                                            if (teamMatch) {
                                                addTeamSelection(teamMatch.id);
                                            }
                                        }
                                    }}
                                    placeholder="Search employee, email, team, or app..."
                                    className="w-full pl-8 pr-7 py-2 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder:text-[#777367]/80 focus:outline-none focus:border-[#B9955B] transition-all shadow-warm-xs"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onSearchChange?.('');
                                            setShowSearchDropdown(false);
                                        }}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9] cursor-pointer"
                                        title="Clear search"
                                    >
                                        <X size={12} />
                                    </button>
                                )}

                                {showSearchDropdown && searchQuery.trim() && (() => {
                                    const q = searchQuery.trim().toLowerCase();
                                    const matchedEmps = employees
                                        .filter((emp) => {
                                            const empRole = (emp.role || emp.user?.role || '').toUpperCase();
                                            if (empRole === 'ADMIN') return false;
                                            const name = (emp.fullName || emp.name || '').toLowerCase();
                                            const email = (emp.email || '').toLowerCase();
                                            const app = (emp.currentApp || emp.currentActivity || '').toLowerCase();
                                            return name.includes(q) || email.includes(q) || app.includes(q);
                                        })
                                        .slice(0, 6);
                                    const matchedTeams = teams
                                        .filter((t) => (t.name || '').toLowerCase().includes(q))
                                        .slice(0, 4);

                                    return (
                                        <div className="absolute top-full left-0 mt-1.5 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-[#FBF9F5] dark:bg-[#252B20] rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] p-2 z-50 max-h-72 overflow-y-auto">
                                            {matchedEmps.length === 0 && matchedTeams.length === 0 ? (
                                                <div className="px-3 py-3 text-xs text-[#777367] dark:text-[#B8B3A7] text-center">
                                                    No matching employees or teams for &ldquo;{searchQuery.trim()}&rdquo;
                                                </div>
                                            ) : (
                                                <>
                                                    {matchedEmps.length > 0 && (
                                                        <div className="mb-1">
                                                            <p className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#777367]">
                                                                Employees
                                                            </p>
                                                            {matchedEmps.map((emp) => {
                                                                const label = emp.fullName || emp.name || emp.email;
                                                                const isAdded = selectedEmployees.includes(String(emp.id));
                                                                return (
                                                                    <button
                                                                        key={emp.id}
                                                                        type="button"
                                                                        onClick={() => addEmployeeSelection(emp.id)}
                                                                        className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[#EEE8DD] dark:hover:bg-[#2E362A] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                                                                    >
                                                                        <div className="min-w-0">
                                                                            <div className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                                {label}
                                                                            </div>
                                                                            {emp.email && (
                                                                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                                                                    {emp.email}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                                                            isAdded
                                                                                ? 'bg-[#5E7D64]/20 text-[#5E7D64]'
                                                                                : 'bg-[#B9955B]/15 text-[#B9955B]'
                                                                        }`}>
                                                                            {isAdded ? 'Added' : (emp.role || 'EMPLOYEE').toUpperCase()}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    {matchedTeams.length > 0 && (
                                                        <div>
                                                            <p className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#777367]">
                                                                Departments / Teams
                                                            </p>
                                                            {matchedTeams.map((team) => {
                                                                const isAdded = selectedTeams.includes(String(team.id));
                                                                return (
                                                                    <button
                                                                        key={team.id}
                                                                        type="button"
                                                                        onClick={() => addTeamSelection(team.id)}
                                                                        className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[#EEE8DD] dark:hover:bg-[#2E362A] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                                                                    >
                                                                        <span className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                            {team.name}
                                                                        </span>
                                                                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                                                            isAdded
                                                                                ? 'bg-[#5E7D64]/20 text-[#5E7D64]'
                                                                                : 'bg-[#5E7D64]/15 text-[#5E7D64]'
                                                                        }`}>
                                                                            {isAdded ? 'Added' : 'Team'}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* Active Filter Chips (Multi-select) */}
                            {isFilterActive && (
                                <div className="flex flex-wrap items-center gap-2 self-end">
                                    {selectedTeams.map((tId) => {
                                        const teamName = teams.find(t => String(t.id) === String(tId))?.name || 'Selected';
                                        return (
                                            <span key={`team-${tId}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                                <span>Dept: {teamName}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const next = selectedTeams.filter(id => id !== tId);
                                                        setSelectedTeams(next);
                                                        emitFilterChange(selectedEmployees, next, selectedRole);
                                                    }}
                                                    className="text-[#A84B4B] hover:opacity-75 font-bold cursor-pointer"
                                                    title="Remove Department filter"
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        );
                                    })}
                                    {selectedRole && (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                            <span>Role: {selectedRole === 'MANAGER' ? 'Manager' : 'Employee'}</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedRole('');
                                                    emitFilterChange(selectedEmployees, selectedTeams, '');
                                                }}
                                                className="text-[#A84B4B] hover:opacity-75 font-bold cursor-pointer"
                                                title="Remove Role filter"
                                            >
                                                ×
                                            </button>
                                        </span>
                                    )}
                                    {selectedEmployees.map((empId) => {
                                        const empObj = employees.find(e => String(e.id) === String(empId));
                                        const empName = empObj ? (empObj.fullName || empObj.name || empObj.email) : 'Selected';
                                        const empLabel = (empObj?.role || '').toUpperCase() === 'MANAGER' ? 'Manager' : 'Employee';
                                        return (
                                            <span key={`emp-${empId}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                                <span>{empLabel}: {empName}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const next = selectedEmployees.filter(id => id !== empId);
                                                        setSelectedEmployees(next);
                                                        emitFilterChange(next, selectedTeams, selectedRole);
                                                    }}
                                                    className="text-[#A84B4B] hover:opacity-75 font-bold cursor-pointer"
                                                    title="Remove Employee filter"
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {/* 4. Session Controls (Clock In / Clock Out / Take Break) - Commented out for Admin Dashboard, active for Manager */}
                    {role?.toUpperCase() === 'MANAGER' && (
                        <div className="flex items-center gap-2 self-end">
                            {!isClockedIn ? (
                                <button
                                    onClick={handleClockIn}
                                    disabled={isSessionLoading}
                                    className="flex items-center gap-2 px-4 py-2 bg-[#30382B] hover:bg-[#3C4536] text-white rounded-xl text-xs font-bold shadow-warm-xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer disabled:opacity-50"
                                >
                                    <LogIn size={13} className="text-[#D3B98D]" />
                                    <span>Clock In</span>
                                </button>
                            ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                    {/* Clock Out Button (Replaces Clock In) */}
                                    <button
                                        onClick={handleClockOut}
                                        disabled={isSessionLoading}
                                        className="flex items-center gap-1.5 px-3.5 py-2 bg-[#A84B4B] hover:bg-[#8E3B3B] text-white rounded-xl text-xs font-bold shadow-warm-xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer disabled:opacity-50"
                                    >
                                        <LogOut size={13} />
                                        <span>Clock Out</span>
                                    </button>

                                    {/* Take a Break / Resume Work Button */}
                                    <button
                                        onClick={handleToggleBreak}
                                        disabled={isSessionLoading}
                                        className={`flex items-center gap-1.5 px-3.5 py-2 ${isOnBreak
                                            ? 'bg-[#5E7D64] hover:bg-[#4A6B53]'
                                            : 'bg-[#B9955B] hover:bg-[#A17D45]'
                                            } text-white rounded-xl text-xs font-bold shadow-warm-xs transition-all hover:scale-[1.02] active:scale-95 cursor-pointer disabled:opacity-50`}
                                    >
                                        <Clock size={13} />
                                        <span>{isOnBreak ? 'Resume Work' : 'Take a Break'}</span>
                                    </button>

                                    {/* Persistent live session timer */}
                                    <div className="flex items-center gap-2 px-3.5 py-2 bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-xl text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums shadow-warm-xs">
                                        <Clock size={13} className={isOnBreak ? 'text-amber-500' : 'text-[#B9955B] animate-pulse'} />
                                        <span>{formatSecondsToHMS(sessionSeconds)}</span>
                                        <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded-md font-bold ${isOnBreak
                                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
                                            : 'bg-[#5E7D64]/15 text-[#5E7D64] dark:text-[#A4C2A8]'
                                            }`}>
                                            {isOnBreak ? 'Paused' : 'Active'}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    {/* For Employee view, render the Export button alongside filters so it stays cleanly grouped and never gets orphaned */}
                    {role?.toUpperCase() === 'EMPLOYEE' && renderExportButton()}
                </div>

                {/* For Manager / Admin, render Parameters + Export button together on the right */}
                {role?.toUpperCase() !== 'EMPLOYEE' && (
                    <div className="flex items-center gap-2 ml-auto">
                        <div className="relative" ref={filterRef}>
                            <button
                                onClick={() => setShowFilterPopover(!showFilterPopover)}
                                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shadow-warm-xs cursor-pointer ${
                                    isFilterActive
                                        ? 'bg-[#B9955B] text-white shadow-sm'
                                        : 'bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B]'
                                }`}
                            >
                                <SlidersHorizontal size={13} strokeWidth={2.2} className={isFilterActive ? 'text-white' : 'text-[#B9955B]'} />
                                <span>Parameters</span>
                                {isFilterActive && <span className="w-1.5 h-1.5 rounded-full bg-white ml-1" />}
                            </button>

                            {showFilterPopover && (
                                <div className="absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl shadow-2xl border border-[#D6CDBC] dark:border-[#384232] p-4 z-50 animate-in fade-in duration-150 space-y-3">
                                    <div className="flex items-center justify-between pb-2 border-b border-[#D6CDBC] dark:border-[#384232]">
                                        <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-1.5">
                                            <SlidersHorizontal size={13} className="text-[#B9955B]" /> Query Parameters
                                        </span>
                                        {isFilterActive && (
                                            <button onClick={handleClearFilter} className="text-[10px] font-bold text-[#A84B4B] hover:underline">
                                                Clear All
                                            </button>
                                        )}
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-bold text-[#777367] uppercase tracking-wider">Department / Team</label>
                                        <select
                                            value={selectedTeams[0] || ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setSelectedTeams(val ? [val] : []);
                                            }}
                                            className="w-full mt-1 p-2 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]"
                                        >
                                            <option value="">All Departments</option>
                                            {teams.map(t => (
                                                <option key={t.id} value={t.id}>{t.name}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {role?.toUpperCase() === 'ADMIN' && (
                                        <div>
                                            <label className="text-[10px] font-bold text-[#777367] uppercase tracking-wider">Role</label>
                                            <select
                                                value={selectedRole}
                                                onChange={(e) => setSelectedRole(e.target.value)}
                                                className="w-full mt-1 p-2 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]"
                                            >
                                                <option value="">All Roles</option>
                                                <option value="MANAGER">Manager</option>
                                                <option value="EMPLOYEE">Employee</option>
                                            </select>
                                        </div>
                                    )}

                                    <div>
                                        <label className="text-[10px] font-bold text-[#777367] uppercase tracking-wider">
                                            {selectedRole === 'MANAGER' ? 'Manager' : 'Employee'}
                                        </label>
                                        <select
                                            value={selectedEmployees[0] || ''}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setSelectedEmployees(val ? [val] : []);
                                            }}
                                            className="w-full mt-1 p-2 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]"
                                        >
                                            <option value="">
                                                {selectedRole === 'MANAGER' ? 'All Managers' : 'All Employees'} ({filteredEmployeeOptions.length})
                                            </option>
                                            {filteredEmployeeOptions.map(e => (
                                                <option key={e.id} value={e.id}>
                                                    {e.fullName || e.name || e.email}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="pt-2 flex items-center justify-end gap-2">
                                        <button
                                            onClick={handleClearFilter}
                                            className="px-3 py-1.5 text-xs font-semibold text-[#777367] hover:text-[#29291F]"
                                        >
                                            Reset
                                        </button>
                                        <button
                                            onClick={handleApplyFilter}
                                            className="px-4 py-1.5 bg-[#B9955B] text-white rounded-xl text-xs font-semibold hover:bg-[#A17D45] shadow-xs cursor-pointer"
                                        >
                                            Apply
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                        {renderExportButton()}
                    </div>
                )}
            </div>
        </div>
    );
}

export default PeriodComparisonBar;
