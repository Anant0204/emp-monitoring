import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Users,
    Clock,
    Activity,
    TrendingUp,
    TrendingDown,
    Filter,
    Download,
    ChevronDown,
    Plus,
    Calendar,
    ArrowRightLeft,
    MoreHorizontal,
    Monitor,
    Globe,
    Zap
} from 'lucide-react';
import {
    ResponsiveContainer,
    ComposedChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    Bar
} from 'recharts';
import { useFilterStore } from '../store/filterStore';
import { GlobalCalendar } from '../components/GlobalCalendar';
import { useRealTime } from '../hooks/RealTimeContext';
import { useAuthStore } from '../store/authStore';
import { useLiveTimeDisplay, useSessionTimer } from '../hooks/useLiveTime';
import { parseTimeValueToSeconds, formatSecondsToHMS } from '../utils/timeFormat';
import { executeExport } from '../utils/exportEngine';
import { useToast } from '../context/ToastContext';
import { WorkSummaryCards } from '../components/dashboard/WorkSummaryCards';
import { API_BASE_URL, BASE_URL } from '../config/api';

const getImageUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('data:')) return url;
    return `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};
import { WorkSessionBanner } from '../components/dashboard/WorkSessionBanner';
import { ComparativeKpiGrid } from '../components/dashboard/ComparativeKpiGrid';
import { ProductivityStackedChart } from '../components/dashboard/ProductivityStackedChart';
import { PeriodComparisonBar } from '../components/dashboard/PeriodComparisonBar';
import { EmployeeWorkforceAnalytics } from '../components/dashboard/EmployeeWorkforceAnalytics';
import { AdminExecutiveDashboard } from '../components/dashboard/AdminExecutiveDashboard';
import { TimeChampAnalyticsSection } from '../components/dashboard/TimeChampAnalyticsSection';
import { subscribeStaffStatus } from '../utils/staffSync';



import dashboardService from '../services/dashboardService';
import analyticsService from '../services/analyticsService';

export function Dashboard() {
    const { socket, employees: contextEmployees, teams: contextTeams, stats: realTimeStats, notifications: contextNotifications, isLoading: isRealTimeLoading } = useRealTime();
    const { role, isClockedIn, isOnBreak, user } = useAuthStore();
    const { toast } = useToast();
    const sessionSeconds = useSessionTimer();
    const { dateRange, setDateRange } = useFilterStore();
    const { start: startDate, end: endDate } = dateRange || {};
    const [compareStartDate, setCompareStartDate] = useState(null);
    const [compareEndDate, setCompareEndDate] = useState(null);
    const [activeFilter, setActiveFilter] = useState({ employeeId: null, teamId: null, role: null });
    const [searchQuery, setSearchQuery] = useState('');
    const [liveStatusFilter, setLiveStatusFilter] = useState('all'); // 'all' | 'working' | 'idle' | 'offline'
    const [staffPage, setStaffPage] = useState(1);
    const STAFF_PAGE_SIZE = 25;
    const [adminViewMode, setAdminViewMode] = useState('productivity'); // 'productivity' | 'radar'
    const [activeChartTab, setActiveChartTab] = useState('Activities');
    const [dashboardData, setDashboardData] = useState(null);
    const [timeChampInsights, setTimeChampInsights] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [pieData2, setPieData2] = useState([]);
    const navigate = useNavigate();

    const unreadCount = (contextNotifications || []).filter(n => n.unread).length;

    const isFetchingRef = useRef(false);
    const hasLoadedRef = useRef(false);

    const fetchDashboardData = useCallback(async (isBackground = false) => {
        if (isFetchingRef.current) return;
        isFetchingRef.current = true;
        // Only set loading spinner on initial fetch to avoid UI flicker during background updates
        if (!isBackground && !hasLoadedRef.current) setIsLoading(true);

        try {
            const insightsParams = {
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                employeeId: activeFilter.employeeId || undefined,
                teamId: activeFilter.teamId || undefined,
                role: activeFilter.role || undefined,
            };

            let dataPromise;
            if (role === 'ADMIN') {
                dataPromise = dashboardService.getAdminDashboard(
                    startDate,
                    endDate,
                    compareStartDate,
                    compareEndDate,
                    activeFilter.employeeId,
                    activeFilter.teamId,
                    activeFilter.role
                );
            } else if (role === 'MANAGER') {
                dataPromise = dashboardService.getManagerDashboard(
                    startDate,
                    endDate,
                    compareStartDate,
                    compareEndDate,
                    activeFilter.employeeId,
                    activeFilter.teamId,
                    activeFilter.role
                );
            } else {
                dataPromise = dashboardService.getEmployeeDashboard(startDate, endDate, compareStartDate, compareEndDate);
            }

            const [data, insightsRes] = await Promise.all([
                dataPromise,
                analyticsService.getTimeChampInsights(insightsParams).catch(() => null),
            ]);

            if (data) {
                hasLoadedRef.current = true;
                setDashboardData(data);
            }
            if (insightsRes?.success && insightsRes?.data) {
                setTimeChampInsights(insightsRes.data);
            }
        } catch (error) {
            console.error('Error fetching dashboard data:', error);
        } finally {
            isFetchingRef.current = false;
            setIsLoading(false);
        }
    }, [role, startDate, endDate, compareStartDate, compareEndDate, activeFilter.employeeId, activeFilter.teamId, activeFilter.role]);

    useEffect(() => {
        setStaffPage(1);
    }, [liveStatusFilter, searchQuery, activeFilter.employeeId, activeFilter.teamId, activeFilter.role]);

    const fetchRef = useRef(fetchDashboardData);
    fetchRef.current = fetchDashboardData;

    // Initial mount and 30-second resilient background refresh
    useEffect(() => {
        fetchDashboardData();

        const interval = setInterval(() => {
            fetchDashboardData(true);
        }, 30000);

        return () => clearInterval(interval);
    }, [fetchDashboardData]);

    // Cross-tab immediate status update subscription
    useEffect(() => {
        const unsubscribe = subscribeStaffStatus(() => {
            fetchRef.current(true);
        });
        return unsubscribe;
    }, []);

    // Real-Time Socket Event Listeners for Instant Live Updates
    useEffect(() => {
        if (!socket) return;

        let debounceTimer = null;
        const debouncedFetch = () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                fetchRef.current(true);
            }, 600);
        };

        const immediateFetch = () => {
            fetchRef.current(true);
        };

        // Instant triggers: status, attendance, department, shifts
        socket.on('employee:status', immediateFetch);
        socket.on('attendance:update', immediateFetch);
        socket.on('team:update', immediateFetch);
        socket.on('timesheet:new', immediateFetch);
        socket.on('timesheet:submitted', immediateFetch);
        socket.on('timesheet:update', immediateFetch);

        // Telemetry triggers: app activity, screenshots, tasks
        socket.on('activity:update', debouncedFetch);
        socket.on('task:update', debouncedFetch);
        socket.on('screenshot:new', debouncedFetch);

        return () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            socket.off('employee:status', immediateFetch);
            socket.off('attendance:update', immediateFetch);
            socket.off('team:update', immediateFetch);
            socket.off('timesheet:new', immediateFetch);
            socket.off('timesheet:submitted', immediateFetch);
            socket.off('timesheet:update', immediateFetch);
            socket.off('activity:update', debouncedFetch);
            socket.off('task:update', debouncedFetch);
            socket.off('screenshot:new', debouncedFetch);
        };
    }, [socket]);

    const isToday = !startDate || new Date(startDate).toISOString().split('T')[0] === new Date().toISOString().split('T')[0];

    // Merge API data with Real-time stats
    const stats = useMemo(() => {
        const isSessionUser = role?.toUpperCase() === 'EMPLOYEE';

        // Strict RBAC: Employee must NEVER receive organization-wide realTimeStats (Admin/Manager data)
        if (isSessionUser) {
            const raw = dashboardData?.summary || {};
            const rawSecBackend = raw.rawSeconds || dashboardData?.rawSeconds || {};
            const summarySeconds = {
                workTime: typeof rawSecBackend.workTime === 'number' ? rawSecBackend.workTime : parseTimeValueToSeconds(raw.workTime),
                activeTime: typeof rawSecBackend.activeTime === 'number' ? rawSecBackend.activeTime : parseTimeValueToSeconds(raw.activeTime),
                idleTime: typeof rawSecBackend.idleTime === 'number' ? rawSecBackend.idleTime : parseTimeValueToSeconds(raw.idleTime),
                breakTime: typeof rawSecBackend.breakTime === 'number' ? rawSecBackend.breakTime : parseTimeValueToSeconds(raw.breakTime),
                manualTime: typeof rawSecBackend.manualTime === 'number' ? rawSecBackend.manualTime : parseTimeValueToSeconds(raw.manualTime),
                productiveTime: typeof rawSecBackend.productiveTime === 'number' ? rawSecBackend.productiveTime : parseTimeValueToSeconds(raw.productiveTime),
                unproductiveTime: typeof rawSecBackend.unproductiveTime === 'number' ? rawSecBackend.unproductiveTime : parseTimeValueToSeconds(raw.unproductiveTime),
                neutralTime: typeof rawSecBackend.neutralTime === 'number' ? rawSecBackend.neutralTime : parseTimeValueToSeconds(raw.neutralTime),
            };

            return {
                summary: raw,
                summarySeconds,
                isLive: Boolean(dashboardData?.isLive || rawSecBackend.isLive),
                screenshots: dashboardData?.screenshots || [],
                empMetrics: [],
                topProductive: [],
                topUnproductive: [],
                teams: [],
                intradayActivity: dashboardData?.intradayActivity || [],
                productivityBreakdown: dashboardData?.productivityBreakdown || [],
                comparison: dashboardData?.comparison || {}
            };
        }

        const base = dashboardData || realTimeStats;
        if (!base) return realTimeStats;

        const raw = base.summary || {};
        const rawSecBackend = raw.rawSeconds || base.rawSeconds || {};
        const summarySeconds = {
            workTime: typeof rawSecBackend.workTime === 'number' ? rawSecBackend.workTime : parseTimeValueToSeconds(raw.workTime),
            activeTime: typeof rawSecBackend.activeTime === 'number' ? rawSecBackend.activeTime : parseTimeValueToSeconds(raw.activeTime),
            idleTime: typeof rawSecBackend.idleTime === 'number' ? rawSecBackend.idleTime : parseTimeValueToSeconds(raw.idleTime),
            breakTime: typeof rawSecBackend.breakTime === 'number' ? rawSecBackend.breakTime : parseTimeValueToSeconds(raw.breakTime),
            manualTime: typeof rawSecBackend.manualTime === 'number' ? rawSecBackend.manualTime : parseTimeValueToSeconds(raw.manualTime),
            productiveTime: typeof rawSecBackend.productiveTime === 'number' ? rawSecBackend.productiveTime : parseTimeValueToSeconds(raw.productiveTime),
            unproductiveTime: typeof rawSecBackend.unproductiveTime === 'number' ? rawSecBackend.unproductiveTime : parseTimeValueToSeconds(raw.unproductiveTime),
            neutralTime: typeof rawSecBackend.neutralTime === 'number' ? rawSecBackend.neutralTime : parseTimeValueToSeconds(raw.neutralTime),
        };

        return {
            ...base,
            summary: raw,
            summarySeconds,
            screenshots: (isToday && realTimeStats.screenshots?.length > 0)
                ? realTimeStats.screenshots
                : (base.screenshots || []),
            empMetrics: (isToday && realTimeStats.empMetrics?.length > 0)
                ? realTimeStats.empMetrics
                : (base.empMetrics || base.topProductive || []),
            topProductive: base.topProductive || (realTimeStats.topProductive || []),
            topUnproductive: base.topUnproductive || (realTimeStats.topUnproductive || [])
        };
    }, [dashboardData, realTimeStats, isToday, role]);

    const sec = useMemo(() => {
        const rawSec = stats?.summarySeconds || {};
        return rawSec;
    }, [stats?.summarySeconds]);

    const liveTick = useMemo(() => {
        if (!isToday) return false;
        const isSessionUser = role?.toUpperCase() === 'EMPLOYEE';
        if (!isSessionUser) {
            // When filtering a specific employee, only tick if that employee has a live clocked-in session
            if (activeFilter?.employeeId) {
                return Boolean(stats?.isLive || stats?.summarySeconds?.isLive || stats?.summarySeconds?.isOnBreak);
            }
            return Boolean(stats?.isLive || stats?.summarySeconds?.isLive || stats?.summarySeconds?.isOnBreak || isClockedIn);
        }
        // Employee portal: tick when clocked in (including break so Work & Break clocks tick)
        return isClockedIn;
    }, [role, isToday, isClockedIn, isOnBreak, stats?.isLive, stats?.summarySeconds?.isLive, activeFilter?.employeeId]);

    const chartData = stats.intradayActivity?.length
        ? stats.intradayActivity
        : [
            { name: '08:00', active: 0, break: 0, manual: 0, idle: 0 },
            { name: '12:00', active: 0, break: 0, manual: 0, idle: 0 },
            { name: '18:00', active: 0, break: 0, manual: 0, idle: 0 },
        ];

    // ... (rest of the logic remains similar, but using 'stats' which is now role-aware)
    const employeesProd = stats.topProductive || [];
    const teamsList = (stats.teams || stats.departmentStats || []).map(dept => ({
        initials: (dept.name || dept.fullName || '??').substring(0, 2).toUpperCase(),
        name: dept.name || dept.fullName,
        team: '',
        productive: dept.productivity ? `${dept.productivity}%` : '0%',
        unproductive: dept.productivity ? `${100 - dept.productivity}%` : '0%',
        utilization: dept.productivity || 0,
    }));

    const liveScore = useMemo(() => {
        const rawUtil = Number(stats.summary?.utilization);
        if (!isNaN(rawUtil) && rawUtil > 0) return rawUtil;
        const rawProd = Number(stats.summary?.productivity);
        if (!isNaN(rawProd) && rawProd > 0) return rawProd;
        return 0;
    }, [stats.summary?.utilization, stats.summary?.productivity]);

    const handleDownload = useCallback((format = 'csv') => {
        try {
            const normalizedFormat = typeof format === 'string' && (format.toLowerCase() === 'pdf' || format.toLowerCase() === 'xlsx')
                ? format.toLowerCase()
                : 'csv';

            const dateStr = new Date().toISOString().slice(0, 10);
            const periodLabel = `${startDate || 'Today'} to ${endDate || 'Today'}`;

            if (role === 'EMPLOYEE') {
                const empName = user?.fullName || user?.name || user?.email || 'Employee';
                const employeeColumns = [
                    { header: 'Metric', key: 'metric' },
                    { header: 'Value', key: 'value' },
                    { header: 'Period / Context', key: 'period' },
                    { header: 'Details', key: 'details' }
                ];

                const employeeData = [
                    { metric: 'Employee Name', value: empName, period: periodLabel, details: `Email: ${user?.email || '-'}` },
                    { metric: 'Designation / Role', value: user?.role || 'Employee', period: 'Current Profile', details: user?.department || user?.team?.name || 'General Team' },
                    { metric: 'Work Time', value: formatSecondsToHMS(sec.workTime), period: 'Total Duration', details: 'Clocked hours' },
                    { metric: 'Active Computer Time', value: formatSecondsToHMS(sec.activeTime), period: 'Active Duration', details: 'Keystrokes / mouse activity' },
                    { metric: 'Idle Time', value: stats?.summary?.idleTime || '00h 00m 00s', period: 'Idle Duration', details: 'No device activity' },
                    { metric: 'Manual Time', value: stats?.summary?.manualTime || '00h 00m 00s', period: 'Manual Logs', details: 'Offline work time' },
                    { metric: 'Productive Time', value: formatSecondsToHMS(sec.productiveTime), period: 'Productive Duration', details: 'Approved productive applications' },
                    { metric: 'Unproductive Time', value: stats?.summary?.unproductiveTime || '00h 00m 00s', period: 'Unproductive Duration', details: 'Non-work related applications' },
                    { metric: 'Neutral Time', value: stats?.summary?.neutralTime || '00h 00m 00s', period: 'Neutral Duration', details: 'Uncategorized apps & websites' },
                    { metric: 'Productivity Score', value: `${liveScore}%`, period: 'Performance Score', details: 'Overall productive efficiency' },
                    { metric: 'Attendance Status', value: isClockedIn ? (isOnBreak ? 'ON BREAK' : 'CLOCKED IN') : 'CLOCKED OUT', period: 'Session Status', details: isClockedIn ? 'Active shift in progress' : 'Shift closed' }
                ];

                executeExport({
                    data: employeeData,
                    columns: employeeColumns,
                    fileName: `employee-productivity-report-${dateStr}`,
                    format: normalizedFormat,
                    metadata: {
                        title: `${empName} - Productivity Report`,
                        dateRange: periodLabel,
                        filters: `Role: ${user?.role || 'Employee'} | Status: ${isClockedIn ? 'Clocked In' : 'Clocked Out'}`
                    }
                });
                toast.success(`${normalizedFormat.toUpperCase()} report downloaded successfully!`);
            } else {
                const managerColumns = [
                    { header: 'Employee Name', key: 'name' },
                    { header: 'Email', key: 'email' },
                    { header: 'Team', key: 'team' },
                    { header: 'Status', key: 'status' },
                    { header: 'Work Time', key: 'workHours' },
                    { header: 'Active Time', key: 'activeHours' },
                    { header: 'Idle Time', key: 'idleHours' },
                    { header: 'Productive Time', key: 'productive' },
                    { header: 'Unproductive Time', key: 'unproductive' },
                    { header: 'Productivity (%)', key: 'productivity' },
                    { header: 'Utilization (%)', key: 'utilization' }
                ];

                const empMetricsData = (stats?.empMetrics && stats.empMetrics.length > 0)
                    ? stats.empMetrics
                    : (realTimeStats?.empMetrics && realTimeStats.empMetrics.length > 0)
                        ? realTimeStats.empMetrics
                        : (dashboardData?.employees || []);

                let managerData = [];
                if (empMetricsData.length > 0) {
                    managerData = empMetricsData.map(e => ({
                        name: e.fullName || e.name || 'Unknown',
                        email: e.email || '-',
                        team: e.team?.name || e.team || 'General',
                        status: (e.status || 'offline').toUpperCase(),
                        workHours: e.totalWorkHours !== undefined ? (typeof e.totalWorkHours === 'number' ? `${e.totalWorkHours.toFixed(1)}h` : String(e.totalWorkHours)) : (e.workHours || '0h'),
                        activeHours: e.activeHours !== undefined ? (typeof e.activeHours === 'number' ? `${e.activeHours.toFixed(1)}h` : String(e.activeHours)) : '0h',
                        idleHours: e.idleHours !== undefined ? (typeof e.idleHours === 'number' ? `${e.idleHours.toFixed(1)}h` : String(e.idleHours)) : '0h',
                        productive: e.productive || (e.productiveHours ? `${Number(e.productiveHours).toFixed(1)}h` : '00:00'),
                        unproductive: e.unproductive || (e.unproductiveHours ? `${Number(e.unproductiveHours).toFixed(1)}h` : '00:00'),
                        productivity: `${e.productivity || e.productivityScore || 0}%`,
                        utilization: `${e.utilization || e.utilizationScore || 0}%`
                    }));
                } else {
                    managerData = [
                        {
                            name: 'Workforce Total',
                            email: '-',
                            team: 'Organization',
                            status: 'SUMMARY',
                            workHours: stats?.summary?.workTime || '00:00:00',
                            activeHours: stats?.summary?.activeTime || '00:00:00',
                            idleHours: stats?.summary?.idleTime || '00:00:00',
                            productive: stats?.summary?.productiveTime || '00:00:00',
                            unproductive: stats?.summary?.unproductiveTime || '00:00:00',
                            productivity: `${stats?.summary?.productivity || 0}%`,
                            utilization: `${stats?.summary?.utilization || 0}%`
                        }
                    ];
                }

                executeExport({
                    data: managerData,
                    columns: managerColumns,
                    fileName: `workforce-productivity-report-${dateStr}`,
                    format: normalizedFormat,
                    metadata: {
                        title: `${role === 'ADMIN' ? 'Executive Workforce' : 'Team Performance'} Productivity Report`,
                        dateRange: periodLabel,
                        filters: activeFilter.employeeId || activeFilter.teamId ? 'Filtered View' : 'All Staff'
                    }
                });
                toast.success(`${normalizedFormat.toUpperCase()} report downloaded successfully!`);
            }
        } catch (error) {
            console.error('Export download error:', error);
            toast.error(error.message || 'Failed to download report');
        }
    }, [role, user, startDate, endDate, sec, stats, liveScore, isClockedIn, isOnBreak, realTimeStats, dashboardData, activeFilter, toast]);

    return (
        <div className="w-full">
            {role === 'EMPLOYEE' && <WorkSessionBanner />}

            {/* Insightful Module Quick Switcher */}
            {(() => {
                const roleBase = `/${(role || 'employee').toLowerCase()}`;
                return (
                    <div className="flex items-center gap-2 mb-3 overflow-x-auto pb-1 scrollbar-none">
                        <button
                            onClick={() => navigate(roleBase)}
                            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-[11px] font-semibold bg-[#30382B] text-white shadow-warm-xs whitespace-nowrap cursor-pointer"
                        >
                            <Zap size={13} className="text-[#D3B98D]" />
                            <span>Productivity Trends</span>
                        </button>
                        <button
                            onClick={() => navigate(`${roleBase}/activities`)}
                            className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-[11px] font-medium bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] border border-[#E5DED2] dark:border-[#384232] hover:bg-[#EEE8DD] transition-all shadow-warm-xs whitespace-nowrap cursor-pointer"
                        >
                            <Activity size={13} className="text-[#B9955B]" />
                            <span>Activities Timeline</span>
                        </button>
                        {role !== 'EMPLOYEE' && (
                            <>
                                <button
                                    onClick={() => navigate(`${roleBase}/reports/location-insights`)}
                                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] border border-[#E5DED2] dark:border-[#384232] hover:bg-[#EEE8DD] transition-all shadow-warm-xs whitespace-nowrap cursor-pointer"
                                >
                                    <Globe size={14} className="text-[#5E7D64]" />
                                    <span>Office vs Remote</span>
                                </button>
                                <button
                                    onClick={() => navigate(`${roleBase}/reports/apps-websites`)}
                                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] border border-[#E5DED2] dark:border-[#384232] hover:bg-[#EEE8DD] transition-all shadow-warm-xs whitespace-nowrap cursor-pointer"
                                >
                                    <Monitor size={14} className="text-[#30382B] dark:text-[#D3B98D]" />
                                    <span>Apps & Websites Usage</span>
                                </button>
                            </>
                        )}
                    </div>
                );
            })()}

            {/* Project and task summary for this login */}
            <WorkSummaryCards />

            {/* Admin vs Manager/Employee View Routing */}
            {role === 'ADMIN' && adminViewMode === 'radar' ? (
                <div className="space-y-3">
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={() => setAdminViewMode('productivity')}
                            className="w-9 h-9 rounded-xl bg-[#30382B] text-[#D3B98D] border border-[#30382B] flex items-center justify-center shadow-warm-xs cursor-pointer active:scale-95"
                            title="Switch to Productivity Trends"
                        >
                            <Zap size={16} />
                        </button>
                    </div>
                    <AdminExecutiveDashboard
                        stats={stats}
                        dashboardData={dashboardData}
                        startDate={startDate}
                        endDate={endDate}
                        activeFilter={activeFilter}
                        onDateRangeChange={(start, end) => setDateRange(start, end)}
                        onExport={handleDownload}
                        onRefresh={() => fetchDashboardData(true)}
                    />
                </div>
            ) : (
                <>
                    {/* Unified Calendar, Search & Parameters Bar */}
                    <PeriodComparisonBar
                        startDate={startDate}
                        endDate={endDate}
                        onDateRangeChange={(start, end) => setDateRange(start, end)}
                        onResetAllDates={() => setDateRange(null, null)}
                        onFilterChange={(filters) => setActiveFilter(filters)}
                        searchQuery={searchQuery}
                        onSearchChange={setSearchQuery}
                        onExport={handleDownload}
                        employees={role === 'EMPLOYEE' ? [] : (contextEmployees.length ? contextEmployees : (dashboardData?.employees || []))}
                        teams={role === 'EMPLOYEE' ? [] : (contextTeams.length ? contextTeams : (dashboardData?.teams || []))}
                        role={role}
                        adminViewMode={adminViewMode}
                        onToggleAdminView={() => setAdminViewMode(prev => prev === 'radar' ? 'productivity' : 'radar')}
                    />

                    {/* 8 Comparative KPI Cards (Insightful Image 1) */}
                    <ComparativeKpiGrid
                        sec={sec}
                        stats={stats}
                        deltas={stats.comparison?.deltas}
                        liveTick={liveTick}
                        role={role}
                        isToday={isToday}
                        activeFilter={activeFilter}
                        employees={contextEmployees.length ? contextEmployees : (dashboardData?.employees || [])}
                    />

                    {/* Main Visualizations: Stacked Productivity, Activities & Timeline (Insightful Image 2) */}
                    <ProductivityStackedChart
                        intradayData={chartData}
                        productivityBreakdown={stats.productivityBreakdown}
                        onExport={handleDownload}
                    />

                    {/* TimeChamp Analytics: App Donut, Focus Heatmap, Dept Comparison, Workload Balance, Daily Strip */}
                    <TimeChampAnalyticsSection
                        insights={timeChampInsights}
                        loading={isLoading}
                        role={role}
                        onSelectTeam={(teamId) => setActiveFilter((prev) => ({
                            ...prev,
                            teamId: prev.teamId === teamId ? null : teamId
                        }))}
                    />

                    {/* TimeChamp-Style Live Employee Status Overview (Green / Yellow / Red) */}
                    {role !== 'EMPLOYEE' && (() => {
                        const baseList = contextEmployees.length ? contextEmployees : (dashboardData?.employees || []);
                        const rankingList = [
                            ...(dashboardData?.rankings?.topProductive || []),
                            ...(dashboardData?.rankings?.topUnproductive || []),
                        ];
                        const rankMap = new Map(rankingList.map(r => [String(r.id), r]));
                        const teamsMap = new Map((dashboardData?.teams || []).map(t => [String(t.id), t.name]));

                        const q = searchQuery.trim().toLowerCase();
                        const selectedEmpIds = activeFilter.employeeIds?.length
                            ? activeFilter.employeeIds.map(String)
                            : activeFilter.employeeId
                                ? String(activeFilter.employeeId).split(',').filter(Boolean)
                                : [];
                        const selectedTeamIds = activeFilter.teamIds?.length
                            ? activeFilter.teamIds.map(String)
                            : activeFilter.teamId
                                ? String(activeFilter.teamId).split(',').filter(Boolean)
                                : [];
                        const scopedStaff = baseList
                            .filter((emp) => {
                                const empRole = (emp.role || emp.user?.role || '').toUpperCase();
                                if (empRole === 'ADMIN') return false;
                                if (activeFilter.role && empRole !== activeFilter.role.toUpperCase()) return false;
                                if (selectedTeamIds.length && !selectedTeamIds.includes(String(emp.teamId || ''))) return false;
                                if (selectedEmpIds.length && !selectedEmpIds.includes(String(emp.id))) return false;
                                if (q) {
                                    const name = (emp.fullName || emp.name || '').toLowerCase();
                                    const email = (emp.email || '').toLowerCase();
                                    const app = (emp.currentApp || emp.currentActivity || '').toLowerCase();
                                    const team = (typeof emp.team === 'object' ? emp.team?.name : (emp.team || teamsMap.get(String(emp.teamId)) || '')).toLowerCase();
                                    if (!name.includes(q) && !email.includes(q) && !app.includes(q) && !team.includes(q)) {
                                        return false;
                                    }
                                }
                                return true;
                            })
                            .map((emp) => {
                                const rawStatus = (emp.status || 'OFFLINE').toUpperCase();
                                const isWorking = rawStatus === 'ACTIVE' || rawStatus === 'ONLINE';
                                const isIdleOrBreak = rawStatus === 'IDLE' || rawStatus === 'IDLE_WARNING' || rawStatus === 'BREAK';
                                const statusGroup = isWorking ? 'working' : isIdleOrBreak ? 'idle' : 'offline';
                                const statusLabel =
                                    rawStatus === 'ACTIVE' || rawStatus === 'ONLINE'
                                        ? 'Working'
                                        : rawStatus === 'BREAK'
                                        ? 'On Break'
                                        : rawStatus === 'IDLE' || rawStatus === 'IDLE_WARNING'
                                        ? 'Idle'
                                        : 'Offline';
                                return { ...emp, rawStatus, statusGroup, statusLabel };
                            });

                        const counts = {
                            all: scopedStaff.length,
                            working: scopedStaff.filter(e => e.statusGroup === 'working').length,
                            idle: scopedStaff.filter(e => e.statusGroup === 'idle').length,
                            offline: scopedStaff.filter(e => e.statusGroup === 'offline').length,
                        };

                        const visibleStaff = liveStatusFilter === 'all'
                            ? scopedStaff
                            : scopedStaff.filter(e => e.statusGroup === liveStatusFilter);
                        const totalStaffPages = Math.max(1, Math.ceil(visibleStaff.length / STAFF_PAGE_SIZE));
                        const safeStaffPage = Math.min(staffPage, totalStaffPages);
                        const pagedStaff = visibleStaff.slice(
                            (safeStaffPage - 1) * STAFF_PAGE_SIZE,
                            safeStaffPage * STAFF_PAGE_SIZE
                        );

                        return (
                            <div className="mt-6 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                                <div className="px-4 py-3 border-b border-[#D6CDBC] dark:border-[#384232] bg-[#E5DDCF]/60 dark:bg-[#1E2419] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                    <div>
                                        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#29291F] dark:text-[#F5F1E9]">
                                            Live Employee Status ({scopedStaff.length})
                                        </h3>
                                        <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                                            Real-time workforce presence, active app, and daily productivity
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {[
                                            { id: 'all', label: `All (${counts.all})`, dot: null },
                                            { id: 'working', label: `Working (${counts.working})`, dot: 'bg-emerald-500' },
                                            { id: 'idle', label: `Idle / Break (${counts.idle})`, dot: 'bg-amber-500' },
                                            { id: 'offline', label: `Offline (${counts.offline})`, dot: 'bg-rose-500' },
                                        ].map((pill) => (
                                            <button
                                                key={pill.id}
                                                type="button"
                                                onClick={() => setLiveStatusFilter(pill.id)}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                                                    liveStatusFilter === pill.id
                                                        ? 'bg-[#30382B] text-white border-[#30382B] dark:bg-[#B9955B] dark:text-[#1E2419] dark:border-[#B9955B]'
                                                        : 'bg-[#F5F1E9] dark:bg-[#252B20] text-[#5C584D] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232] hover:border-[#B9955B]'
                                                }`}
                                            >
                                                {pill.dot && <span className={`w-2 h-2 rounded-full ${pill.dot}`} />}
                                                <span>{pill.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left min-w-[740px]">
                                        <thead className="bg-[#E5DDCF]/40 dark:bg-[#1E2419]/60 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#D6CDBC] dark:border-[#384232]">
                                            <tr>
                                                <th className="px-4 py-2">Employee</th>
                                                <th className="px-4 py-2">Status</th>
                                                <th className="px-4 py-2">Current App / Activity</th>
                                                <th className="px-4 py-2">Department</th>
                                                <th className="px-4 py-2">Tracked Time</th>
                                                <th className="px-4 py-2">Productivity</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#D6CDBC]/50 dark:divide-[#384232]">
                                            {pagedStaff.length === 0 ? (
                                                <tr>
                                                    <td colSpan="6" className="px-4 py-8 text-center text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">
                                                        No employees match the selected status or filter.
                                                    </td>
                                                </tr>
                                            ) : (
                                                pagedStaff.map((emp) => {
                                                    const rData = rankMap.get(String(emp.id));
                                                    const empRole = (emp.role || 'EMPLOYEE').toUpperCase();
                                                    const teamName = typeof emp.team === 'object'
                                                        ? (emp.team?.name || 'No Team')
                                                        : (emp.team || teamsMap.get(String(emp.teamId)) || 'No Team');
                                                    const dotColor =
                                                        emp.statusGroup === 'working'
                                                            ? 'bg-emerald-500'
                                                            : emp.statusGroup === 'idle'
                                                            ? 'bg-amber-500'
                                                            : 'bg-rose-500';
                                                    const badgeStyle =
                                                        emp.statusGroup === 'working'
                                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                                            : emp.statusGroup === 'idle'
                                                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                                                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';

                                                    return (
                                                        <tr
                                                            key={emp.id}
                                                            onClick={() => navigate(`/${(role || 'admin').toLowerCase()}/employees/${emp.id}`)}
                                                            className="bg-[#F5F1E9] dark:bg-[#1E2419] hover:bg-[#EAE2D3] dark:hover:bg-[#252B20] transition-colors cursor-pointer"
                                                        >
                                                            <td className="px-4 py-2">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="relative shrink-0">
                                                                        <div className="w-6 h-6 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[10px] font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                                            {(emp.fullName || emp.name || '??').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                                                        </div>
                                                                        <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#F5F1E9] dark:border-[#1E2419] ${dotColor}`} />
                                                                    </div>
                                                                    <div className="min-w-0 leading-tight">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                                                                {emp.fullName || emp.name || 'Unknown'}
                                                                            </span>
                                                                            {empRole !== 'EMPLOYEE' && (
                                                                                <span className="px-1 py-0.2 rounded text-[8px] font-bold uppercase tracking-wider bg-[#B9955B]/15 text-[#B9955B] border border-[#B9955B]/30">
                                                                                    {empRole}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                        <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                                                            {emp.email}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-2">
                                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${badgeStyle}`}>
                                                                    <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                                                    {emp.statusLabel}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-2 text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] max-w-[200px] truncate">
                                                                {emp.currentApp || emp.currentActivity || '--'}
                                                            </td>
                                                            <td className="px-4 py-2 text-xs font-medium text-[#5C584D] dark:text-[#B8B3A7]">
                                                                {teamName}
                                                            </td>
                                                            <td className="px-4 py-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                                {rData?.hours || '0.00 hrs'}
                                                            </td>
                                                            <td className="px-4 py-2 text-xs font-bold text-[#5E7D64] dark:text-[#8BB394]">
                                                                {rData?.productivity != null ? `${rData.productivity}%` : '--'}
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                {visibleStaff.length > STAFF_PAGE_SIZE && (
                                    <div className="px-4 py-2.5 border-t border-[#D6CDBC] dark:border-[#384232] bg-[#E5DDCF]/40 dark:bg-[#1E2419]/60 flex items-center justify-between text-xs">
                                        <span className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">
                                            Sheet {safeStaffPage} of {totalStaffPages} · Showing {(safeStaffPage - 1) * STAFF_PAGE_SIZE + 1}–{Math.min(safeStaffPage * STAFF_PAGE_SIZE, visibleStaff.length)} of {visibleStaff.length}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={safeStaffPage <= 1}
                                                onClick={() => setStaffPage(p => Math.max(1, p - 1))}
                                                className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#F5F1E9] dark:bg-[#252B20] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                            >
                                                Previous
                                            </button>
                                            <button
                                                type="button"
                                                disabled={safeStaffPage >= totalStaffPages}
                                                onClick={() => setStaffPage(p => Math.min(totalStaffPages, p + 1))}
                                                className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#30382B] text-[11px] font-bold text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                            >
                                                Next Sheet
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </>
            )}
        </div>
    );
}