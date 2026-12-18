import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    Briefcase,
    Monitor,
    MonitorOff,
    Clock,
    TrendingUp,
    Activity,
    Zap,
    Coffee,
    MoreHorizontal,
    BarChart3,
    LayoutGrid
} from 'lucide-react';
import {
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    LabelList
} from 'recharts';
import { useAuthStore } from '../../store/authStore';
import { useSessionTimer } from '../../hooks/useLiveTime';
import { formatSecondsToHMS } from '../../utils/timeFormat';
import { subscribeStaffStatus } from '../../utils/staffSync';
import useSocket from '../../hooks/useSocket';

const formatSecondsToHoursMins = (secs) => {
    if (secs === null || secs === undefined || isNaN(secs) || secs < 0) return '00:00 h';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} h`;
};

const formatToHMHour = (val) => {
    if (!val && val !== 0) return '00:00 h';
    if (typeof val === 'number') {
        return formatSecondsToHoursMins(val);
    }
    if (typeof val === 'string') {
        if (/^\d+:\d{2}\s*h$/.test(val)) return val;
        const match = val.match(/^(\d+)h\s*(\d+)m/);
        if (match) {
            return `${String(match[1]).padStart(2, '0')}:${String(match[2]).padStart(2, '0')} h`;
        }
    }
    return val;
};

const FormattedDisplayValue = ({ value }) => {
    if (typeof value !== 'string') {
        return <span>{value}</span>;
    }

    // Pattern 1: "00h 00m 00s"
    const matchHMS = value.match(/^(\d{1,3})h\s*(\d{2})m\s*(\d{2})s$/);
    if (matchHMS) {
        return (
            <div className="flex items-baseline font-mono font-bold tracking-tight text-[#29291F] dark:text-[#F5F1E9] tabular-nums leading-none flex-nowrap whitespace-nowrap">
                <span className="text-base sm:text-lg">{matchHMS[1]}</span>
                <span className="text-[10px] font-semibold text-[#B9955B] ml-0.5 mr-1">h</span>
                <span className="text-base sm:text-lg">{matchHMS[2]}</span>
                <span className="text-[10px] font-semibold text-[#B9955B] ml-0.5 mr-1">m</span>
                <span className="text-base sm:text-lg text-[#29291F] dark:text-[#F5F1E9]">{matchHMS[3]}</span>
                <span className="text-[10px] font-semibold text-[#B9955B] ml-0.5">s</span>
            </div>
        );
    }

    // Pattern 2: "00:00 h"
    const matchHM = value.match(/^(\d{1,3}):(\d{2})\s*h$/);
    if (matchHM) {
        return (
            <div className="flex items-baseline font-sans font-bold tracking-tight text-[#29291F] dark:text-[#F5F1E9] tabular-nums leading-none flex-nowrap whitespace-nowrap">
                <span className="text-base sm:text-lg">{matchHM[1]}:{matchHM[2]}</span>
                <span className="text-[10px] font-semibold text-[#777367] dark:text-[#9E988A] ml-1">h</span>
            </div>
        );
    }

    // Pattern 3: percentage like "75%" or other string
    return (
        <span className="font-sans font-bold text-base sm:text-lg text-[#29291F] dark:text-[#F5F1E9] tracking-tight tabular-nums leading-none flex-nowrap whitespace-nowrap">
            {value}
        </span>
    );
};

const resolveDeltaMeta = (delta, inverse = false) => {
    const activeDelta = delta?.percent !== undefined
        ? delta
        : { percent: 0, percentFormatted: '0%', diffHoursFormatted: '', direction: 'up' };

    const isUp = activeDelta.direction === 'up' || (activeDelta.percentFormatted || '').includes('▲') || (activeDelta.percentFormatted || '').startsWith('+');
    const isPositive = inverse ? !isUp : isUp;
    const isZero = activeDelta.percent === 0 && (!activeDelta.percentFormatted || activeDelta.percentFormatted === '0%' || activeDelta.percentFormatted === '+0%');

    let deltaBadgeClass = 'bg-[#E2DBD0]/80 dark:bg-[#30382B] text-[#777367] dark:text-[#B8B3A7]';
    if (!isZero) {
        deltaBadgeClass = isPositive
            ? 'bg-[#5E7D64]/15 dark:bg-[#5E7D64]/25 text-[#5E7D64] dark:text-[#A4C2A8]'
            : 'bg-[#A84B4B]/15 dark:bg-[#A84B4B]/25 text-[#A84B4B] dark:text-[#E8A5A5]';
    }

    return { activeDelta, isUp, deltaBadgeClass };
};

const DeltaBadge = ({ delta, inverse = false }) => {
    const { activeDelta, isUp, deltaBadgeClass } = resolveDeltaMeta(delta, inverse);
    return (
        <span className={`inline-flex items-center gap-0.5 font-bold px-1.5 py-0.5 rounded text-[10px] tabular-nums shrink-0 ${deltaBadgeClass}`}>
            <span className="text-[9px]">{isUp ? '▲' : '▼'}</span>
            <span>{activeDelta.percentFormatted || `${activeDelta.percent}%`}</span>
        </span>
    );
};

const KpiCard = ({
    title,
    displayValue,
    delta,
    inverse = false,
    liveTick = false,
    icon: Icon
}) => {
    const { activeDelta, isUp, deltaBadgeClass } = resolveDeltaMeta(delta, inverse);

    return (
        <div className="group bg-[#EEE8DD] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] p-2.5 sm:p-3 shadow-warm-xs hover:border-[#B9955B]/60 dark:hover:border-[#B9955B]/50 transition-all duration-200 flex flex-col justify-between">
            {/* Top row: Title & Mini Icon */}
            <div className="flex items-center justify-between gap-1.5 mb-1">
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider truncate" title={title}>
                        {title}
                    </span>
                    {liveTick && (
                        <span className="relative flex h-2 w-2 shrink-0" title="Live ticking stopwatch">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                    )}
                </div>
                <div className="h-5 w-5 sm:h-6 sm:w-6 rounded-lg bg-[#EEE8DD]/80 dark:bg-[#30382B] flex items-center justify-center text-[#B9955B] group-hover:bg-[#B9955B]/15 group-hover:text-[#A17D45] transition-colors shrink-0">
                    <Icon size={12} strokeWidth={2} />
                </div>
            </div>

            {/* Metric Value */}
            <div className="my-1 min-h-[22px] flex items-center">
                <FormattedDisplayValue value={displayValue} />
            </div>

            {/* Bottom row: Delta Pill & Diff */}
            <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-[#D6CDBC]/70 dark:border-[#384232]/70 text-[10px] mt-0.5">
                <span className={`inline-flex items-center gap-0.5 font-bold px-1.5 py-0.5 rounded ${deltaBadgeClass}`}>
                    <span className="text-[9px]">{isUp ? '▲' : '▼'}</span>
                    <span>{activeDelta.percentFormatted || `${activeDelta.percent}%`}</span>
                </span>
                {activeDelta.diffHoursFormatted ? (
                    <span className="text-[#777367] dark:text-[#B8B3A7] font-medium tabular-nums text-[10px] sm:text-[11px] truncate">
                        {activeDelta.diffHoursFormatted}
                    </span>
                ) : (
                    <span className="text-[#9E988A] dark:text-[#777367] text-[10px] font-medium">
                        vs prev
                    </span>
                )}
            </div>
        </div>
    );
};

// Helper: Determine accurate live operational status for any employee
const resolveStaffLiveStatus = (emp, liveMatch) => {
    const liveStatus = (liveMatch?.status || liveMatch?.accountStatus || '').toLowerCase();
    const empStatus = (emp?.status || emp?.accountStatus || '').toLowerCase();

    // 1. Explicit offline: if clocked out or marked offline, employee is OFFLINE
    const isExplicitOffline = liveStatus === 'offline' ||
                              liveMatch?.isClockedIn === false ||
                              (liveMatch?.isOnline === false && !liveMatch?.isOnBreak && !liveMatch?.isIdle) ||
                              empStatus === 'offline' ||
                              emp?.isClockedIn === false;

    if (isExplicitOffline) {
        return { isActive: false, isIdle: false, isOnBreak: false, isOffline: true };
    }

    // 2. Break
    const isBreak = liveStatus === 'break' || liveMatch?.isOnBreak === true || empStatus === 'break' || emp?.isOnBreak === true;
    if (isBreak) {
        return { isActive: false, isIdle: false, isOnBreak: true, isOffline: false };
    }

    // 3. Idle / AFK (>= 10 minutes or explicit idle)
    const isIdle = liveStatus === 'idle' || liveStatus === 'afk' || liveMatch?.isIdle === true || (liveMatch?.idleTime || 0) >= 600 || empStatus === 'idle' || empStatus === 'afk';
    if (isIdle) {
        return { isActive: false, isIdle: true, isOnBreak: false, isOffline: false };
    }

    // 4. Working / Active
    const isWorking = liveStatus === 'online' || liveStatus === 'active' || liveMatch?.isOnline === true || empStatus === 'online' || emp?.isOnline === true;
    if (isWorking) {
        return { isActive: true, isIdle: false, isOnBreak: false, isOffline: false };
    }

    return { isActive: false, isIdle: false, isOnBreak: false, isOffline: true };
};

export function ComparativeKpiGrid({
    sec,
    stats,
    deltas,
    role,
    isToday = true,
    activeFilter = {},
    employees = []
}) {
    const d = deltas || {};
    const { isClockedIn, isOnBreak, isIdlePaused } = useAuthStore();
    const sessionSeconds = useSessionTimer();
    const isSessionUser = role?.toUpperCase() === 'EMPLOYEE';
    const { socket } = useSocket();

    // Real-time socket and cross-tab staff live status map
    const [liveStaffMap, setLiveStaffMap] = useState({});

    // 1. Cross-tab sync via BroadcastChannel & window events
    useEffect(() => {
        const unsubscribe = subscribeStaffStatus((data) => {
            if (data?.employeeId) {
                setLiveStaffMap(prev => ({
                    ...prev,
                    [String(data.employeeId)]: data
                }));
            }
        });
        return unsubscribe;
    }, []);

    // 2. Real-Time Socket.IO listeners for instantaneous status updates across all clients/browsers
    useEffect(() => {
        if (!socket) return;

        const handleStatus = ({ employeeId, status }) => {
            if (!employeeId) return;
            const raw = (status || '').toLowerCase();
            const isOnline = raw === 'online' || raw === 'active';
            const isBreak = raw === 'break';
            const isIdle = raw === 'idle' || raw === 'afk';
            setLiveStaffMap(prev => ({
                ...prev,
                [String(employeeId)]: {
                    employeeId: String(employeeId),
                    status: isOnline ? 'online' : (isBreak ? 'break' : (isIdle ? 'idle' : 'offline')),
                    isOnline,
                    isOnBreak: isBreak,
                    isIdle
                }
            }));
        };

        const handleAttendance = (data) => {
            if (!data?.employeeId) return;
            const type = String(data.type || '').toLowerCase();
            if (type === 'break-end' || type === 'clock-in') {
                setLiveStaffMap(prev => ({
                    ...prev,
                    [String(data.employeeId)]: {
                        employeeId: String(data.employeeId),
                        status: 'online',
                        isOnline: true,
                        isOnBreak: false,
                        isIdle: false
                    }
                }));
            } else if (type === 'break-start') {
                setLiveStaffMap(prev => ({
                    ...prev,
                    [String(data.employeeId)]: {
                        employeeId: String(data.employeeId),
                        status: 'break',
                        isOnline: false,
                        isOnBreak: true,
                        isIdle: false
                    }
                }));
            } else if (type === 'clock-out') {
                setLiveStaffMap(prev => ({
                    ...prev,
                    [String(data.employeeId)]: {
                        employeeId: String(data.employeeId),
                        status: 'offline',
                        isOnline: false,
                        isOnBreak: false,
                        isIdle: false
                    }
                }));
            }
        };

        const handleResumed = (data) => {
            if (!data?.employeeId) return;
            setLiveStaffMap(prev => ({
                ...prev,
                [String(data.employeeId)]: {
                    employeeId: String(data.employeeId),
                    status: 'online',
                    isOnline: true,
                    isOnBreak: false,
                    isIdle: false
                }
            }));
        };

        socket.on('employee:status', handleStatus);
        socket.on('attendance:update', handleAttendance);
        socket.on('employee:idle_resumed', handleResumed);

        return () => {
            socket.off('employee:status', handleStatus);
            socket.off('attendance:update', handleAttendance);
            socket.off('employee:idle_resumed', handleResumed);
        };
    }, [socket]);

    const filteredEmployeeId = activeFilter?.employeeId ? String(activeFilter.employeeId) : null;
    const filteredTeamId = activeFilter?.teamId ? String(activeFilter.teamId) : null;
    const filteredRole = activeFilter?.role ? String(activeFilter.role).toUpperCase() : null;

    // Calculate live staff status counts and active multipliers
    const staffCounts = useMemo(() => {
        if (isSessionUser) {
            if (!isClockedIn) {
                return { activeCount: 0, idleCount: 0, breakCount: 0, isCurrentIdle: false, isCurrentActive: false, isCurrentBreak: false };
            }
            if (isOnBreak) {
                return { activeCount: 0, idleCount: 0, breakCount: 1, isCurrentIdle: false, isCurrentActive: false, isCurrentBreak: true };
            }
            if (isIdlePaused) {
                return { activeCount: 0, idleCount: 1, breakCount: 0, isCurrentIdle: true, isCurrentActive: false, isCurrentBreak: false };
            }
            return { activeCount: 1, idleCount: 0, breakCount: 0, isCurrentIdle: false, isCurrentActive: true, isCurrentBreak: false };
        }

        const empIdList = filteredEmployeeId ? filteredEmployeeId.split(',').filter(Boolean) : [];
        const teamIdList = filteredTeamId ? filteredTeamId.split(',').filter(Boolean) : [];

        let activeCount = 0;
        let idleCount = 0;
        let breakCount = 0;

        employees.forEach(e => {
            // Ignore admin accounts from monitored employee count
            const r = (e.role || e.user?.role || '').toUpperCase();
            const nm = (e.fullName || e.name || '').toLowerCase();
            const em = (e.email || '').toLowerCase();
            if (r === 'ADMIN' || nm.includes('admin demo') || em.startsWith('admin@')) return;

            if (filteredRole && r !== filteredRole) return;
            if (teamIdList.length && !teamIdList.includes(String(e.teamId || ''))) return;
            if (empIdList.length) {
                const matchesEmp = empIdList.includes(String(e.id)) ||
                    empIdList.includes(String(e.userId)) ||
                    empIdList.includes(String(e.employeeId));
                if (!matchesEmp) return;
            }

            const id = String(e.id || e.employeeId || e.userId);
            const live = liveStaffMap[id] || (e.email ? Object.values(liveStaffMap).find(lm => lm.email && lm.email.toLowerCase() === e.email.toLowerCase()) : null);
            const resolved = resolveStaffLiveStatus(e, live);
            if (resolved.isActive) activeCount++;
            else if (resolved.isIdle) idleCount++;
            else if (resolved.isOnBreak) breakCount++;
        });

        return {
            activeCount,
            idleCount,
            breakCount,
            isCurrentIdle: idleCount > 0 && activeCount === 0,
            isCurrentActive: activeCount > 0,
            isCurrentBreak: breakCount > 0 && activeCount === 0 && idleCount === 0
        };
    }, [isSessionUser, isClockedIn, isOnBreak, isIdlePaused, filteredEmployeeId, filteredTeamId, filteredRole, liveStaffMap, employees]);

    // Live ticking stopwatch: increments every 1 second by exact active, idle, and break staff counts
    const [elapsedActive, setElapsedActive] = useState(0);
    const [elapsedIdle, setElapsedIdle] = useState(0);
    const [elapsedBreak, setElapsedBreak] = useState(0);

    const baseSignature = `${filteredEmployeeId || 'all'}_${filteredTeamId || 'all'}_${filteredRole || 'all'}_${sec?.workTime || 0}_${sec?.activeTime || 0}_${sec?.idleTime || 0}_${sec?.breakTime || 0}_${sec?.unproductiveTime || 0}`;

    useEffect(() => {
        setElapsedActive(0);
        setElapsedIdle(0);
        setElapsedBreak(0);
    }, [baseSignature]);

    useEffect(() => {
        if (!isToday) return undefined;

        // If everyone is offline, DO NOT TICK!
        if (staffCounts.activeCount === 0 && staffCounts.idleCount === 0 && staffCounts.breakCount === 0) {
            return undefined;
        }

        const interval = setInterval(() => {
            if (staffCounts.activeCount > 0) setElapsedActive(prev => prev + staffCounts.activeCount);
            if (staffCounts.idleCount > 0) setElapsedIdle(prev => prev + staffCounts.idleCount);
            if (staffCounts.breakCount > 0) setElapsedBreak(prev => prev + staffCounts.breakCount);
        }, 1000);

        return () => clearInterval(interval);
    }, [isToday, staffCounts.activeCount, staffCounts.idleCount, staffCounts.breakCount]);

    // Raw base seconds from backend
    const baseWork = Number(sec?.workTime) || 0;
    const baseActive = Number(sec?.activeTime) || 0;
    const baseIdle = Number(sec?.idleTime) || 0;
    const baseBreak = Number(sec?.breakTime) || 0;
    const baseProductive = Number(sec?.productiveTime) || 0;
    const baseUnproductive = Number(sec?.unproductiveTime) || Number(sec?.idleTime) || 0;
    const baseNeutral = Number(sec?.neutralTime) || 0;
    const baseManual = Number(sec?.manualTime) || 0;

    // Unified real-time calculation for Admin, Manager, and Employee:
    // - Active: ticks Work, Active, Productive
    // - Idle: ticks Work, Idle, Unproductive
    // - Break: ONLY ticks Work (overall) and Break; all other clocks stay frozen
    // - Clock Out: all counts = 0 -> all clocks stop
    const curWork = isToday ? baseWork + elapsedActive + elapsedIdle + elapsedBreak : baseWork;
    const curActive = isToday ? baseActive + elapsedActive : baseActive;
    const curIdle = isToday ? baseIdle + elapsedIdle : baseIdle;
    const curBreak = isToday ? baseBreak + elapsedBreak : baseBreak;
    const curProductive = isToday ? baseProductive + elapsedActive : baseProductive;
    const curUnproductive = isToday ? baseUnproductive + elapsedIdle : baseUnproductive;
    const curNeutral = baseNeutral;
    const curManual = baseManual;

    // Display values: When viewing Today, format in detailed HMS (e.g. 03h 52m 14s)
    const effectiveWorkTime = isToday ? formatSecondsToHMS(curWork) : formatToHMHour(stats?.summary?.workTime || baseWork);
    const effectiveActiveTime = isToday ? formatSecondsToHMS(curActive) : formatToHMHour(stats?.summary?.activeTime || baseActive);
    const effectiveIdleTime = isToday ? formatSecondsToHMS(curIdle) : formatToHMHour(stats?.summary?.idleTime || baseIdle);
    const effectiveBreakTime = isToday ? formatSecondsToHMS(curBreak) : formatToHMHour(stats?.summary?.breakTime || baseBreak);
    const effectiveManualTime = isToday ? formatSecondsToHMS(curManual) : formatToHMHour(stats?.summary?.manualTime || baseManual);
    const effectiveProductiveTime = isToday ? formatSecondsToHMS(curProductive) : formatToHMHour(stats?.summary?.productiveTime || baseProductive);
    const effectiveUnproductiveTime = isToday ? formatSecondsToHMS(curUnproductive) : formatToHMHour(stats?.summary?.unproductiveTime || baseUnproductive);
    const effectiveNeutralTime = isToday ? formatSecondsToHMS(curNeutral) : formatToHMHour(stats?.summary?.neutralTime || baseNeutral);

    const effectiveProductivity = useMemo(() => {
        if (curWork > 0) {
            const pct = Math.min(100, Math.round((curProductive / curWork) * 100));
            return `${pct}%`;
        }
        if (stats?.summary?.utilization !== undefined) return `${stats.summary.utilization}%`;
        if (stats?.summary?.productivity !== undefined) return `${stats.summary.productivity}%`;
        return '0%';
    }, [curProductive, curWork, stats?.summary]);

    // Live tick pulsing dot: ONLY on when actual staff members are active or idle!
    // When all employees are on break or offline: ALL TICK INDICATORS ARE OFF (false)!
    const [viewMode, setViewMode] = useState(() => {
        try {
            return localStorage.getItem('kpi_view_mode') || 'graphs';
        } catch {
            return 'graphs';
        }
    });

    const hasRealData = curWork > 0 || curProductive > 0 || curActive > 0;
    const [animateCharts, setAnimateCharts] = useState(true);
    const [chartAnimKey, setChartAnimKey] = useState(0);
    useEffect(() => {
        if (viewMode !== 'graphs') return undefined;
        setAnimateCharts(true);
        setChartAnimKey((k) => k + 1);
        if (!hasRealData) return undefined;
        const timer = setTimeout(() => setAnimateCharts(false), 1200);
        return () => clearTimeout(timer);
    }, [viewMode, hasRealData]);

    const handleToggleView = (nextMode) => {
        setViewMode(nextMode);
        try {
            localStorage.setItem('kpi_view_mode', nextMode);
        } catch {
            // Safe ignore
        }
    };

    const tickWork = isToday && (staffCounts.activeCount > 0 || staffCounts.idleCount > 0 || staffCounts.breakCount > 0);
    const tickActive = isToday && staffCounts.activeCount > 0;
    const tickIdle = isToday && staffCounts.idleCount > 0;
    const tickBreak = isToday && staffCounts.breakCount > 0;
    const tickProductive = isToday && staffCounts.activeCount > 0;
    const tickUnproductive = isToday && staffCounts.idleCount > 0;

    const utilizationNumeric = useMemo(() => {
        const parsed = parseInt(String(effectiveProductivity).replace('%', ''), 10);
        return Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(100, parsed));
    }, [effectiveProductivity]);

    const workSplitData = useMemo(() => {
        const items = [
            { name: 'Active', seconds: curActive, formatted: effectiveActiveTime, color: '#5E7D64' },
            { name: 'Idle', seconds: curIdle, formatted: effectiveIdleTime, color: '#C98A3C' },
            { name: 'Manual', seconds: curManual, formatted: effectiveManualTime, color: '#B9955B' }
        ].filter((d) => d.seconds > 0);
        return items.length > 0 ? items : [{ name: 'No Activity', seconds: 1, formatted: '00:00', color: '#D6CDBC', isPlaceholder: true }];
    }, [curActive, curIdle, curManual, effectiveActiveTime, effectiveIdleTime, effectiveManualTime]);

    const productivitySplitData = useMemo(() => {
        const items = [
            { name: 'Productive', seconds: curProductive, formatted: effectiveProductiveTime, color: '#5E7D64' },
            { name: 'Neutral', seconds: curNeutral, formatted: effectiveNeutralTime, color: '#D3B98D' },
            { name: 'Unproductive', seconds: curUnproductive, formatted: effectiveUnproductiveTime, color: '#A84B4B' }
        ].filter((d) => d.seconds > 0);
        return items.length > 0 ? items : [{ name: 'No Data', seconds: 1, formatted: '00:00', color: '#D6CDBC', isPlaceholder: true }];
    }, [curProductive, curNeutral, curUnproductive, effectiveProductiveTime, effectiveNeutralTime, effectiveUnproductiveTime]);

    const gaugeData = useMemo(() => {
        const fillColor = utilizationNumeric >= 75 ? '#5E7D64' : utilizationNumeric >= 40 ? '#B9955B' : utilizationNumeric > 0 ? '#A84B4B' : '#D6CDBC';
        return [
            { name: 'Utilization', value: utilizationNumeric, color: fillColor },
            { name: 'Remaining', value: Math.max(0, 100 - utilizationNumeric), color: '#E2DBD0' }
        ];
    }, [utilizationNumeric]);

    const metricsBarData = useMemo(() => [
        { name: 'Work Time', minutes: Number((curWork / 60).toFixed(1)), formatted: effectiveWorkTime, color: '#30382B', delta: d.workTime?.percentFormatted || '0%' },
        { name: 'Active Time', minutes: Number((curActive / 60).toFixed(1)), formatted: effectiveActiveTime, color: '#5E7D64', delta: d.activeTime?.percentFormatted || '0%' },
        { name: 'Idle Time', minutes: Number((curIdle / 60).toFixed(1)), formatted: effectiveIdleTime, color: '#C98A3C', delta: d.idleTime?.percentFormatted || '0%' },
        { name: 'Manual Time', minutes: Number((curManual / 60).toFixed(1)), formatted: effectiveManualTime, color: '#B9955B', delta: d.manualTime?.percentFormatted || '0%' },
        { name: 'Productive', minutes: Number((curProductive / 60).toFixed(1)), formatted: effectiveProductiveTime, color: '#4B7F52', delta: d.productiveTime?.percentFormatted || '0%' },
        { name: 'Unproductive', minutes: Number((curUnproductive / 60).toFixed(1)), formatted: effectiveUnproductiveTime, color: '#A84B4B', delta: d.unproductiveTime?.percentFormatted || '0%' },
        { name: 'Neutral', minutes: Number((curNeutral / 60).toFixed(1)), formatted: effectiveNeutralTime, color: '#D3B98D', delta: d.neutralTime?.percentFormatted || '0%' },
    ], [
        curWork, curActive, curIdle, curManual, curProductive, curUnproductive, curNeutral,
        effectiveWorkTime, effectiveActiveTime, effectiveIdleTime, effectiveManualTime,
        effectiveProductiveTime, effectiveUnproductiveTime, effectiveNeutralTime, d
    ]);

    const metricLabel = role?.toUpperCase() === 'ADMIN' ? 'Utilization' : 'Productivity';

    return (
        <div className="mb-6 sm:mb-8 space-y-3">
            {/* Compact Header Bar + View Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#777367] dark:text-[#B8B3A7]">
                        Time &amp; Productivity Summary
                    </span>
                    {tickWork && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            <span className="relative flex h-1.5 w-1.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                            </span>
                            Live
                        </span>
                    )}
                </div>

                <div className="inline-flex items-center p-0.5 bg-[#EEE8DD] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232]">
                    <button
                        type="button"
                        onClick={() => handleToggleView('graphs')}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                            viewMode === 'graphs'
                                ? 'bg-[#30382B] text-white dark:bg-[#B9955B] dark:text-[#1E2419] shadow-xs'
                                : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F] dark:hover:text-white'
                        }`}
                    >
                        <BarChart3 size={12} />
                        <span>Graphs</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => handleToggleView('cards')}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                            viewMode === 'cards'
                                ? 'bg-[#30382B] text-white dark:bg-[#B9955B] dark:text-[#1E2419] shadow-xs'
                                : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F] dark:hover:text-white'
                        }`}
                    >
                        <LayoutGrid size={12} />
                        <span>Cards</span>
                    </button>
                </div>
            </div>

            {viewMode === 'cards' ? (
                <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                    <KpiCard
                        title="Work Time"
                        displayValue={effectiveWorkTime}
                        delta={d.workTime}
                        liveTick={tickWork}
                        icon={Briefcase}
                    />
                    <KpiCard
                        title="Active Time"
                        displayValue={effectiveActiveTime}
                        delta={d.activeTime}
                        liveTick={tickActive}
                        icon={Monitor}
                    />
                    <KpiCard
                        title="Idle Time"
                        displayValue={effectiveIdleTime}
                        delta={d.idleTime}
                        inverse={true}
                        liveTick={tickIdle}
                        icon={MonitorOff}
                    />
                    <KpiCard
                        title="Manual Time"
                        displayValue={effectiveManualTime}
                        delta={d.manualTime}
                        icon={Clock}
                    />
                    <KpiCard
                        title="Productive Time"
                        displayValue={effectiveProductiveTime}
                        delta={d.productiveTime}
                        liveTick={tickProductive}
                        icon={TrendingUp}
                    />
                    <KpiCard
                        title="Unproductive Time"
                        displayValue={effectiveUnproductiveTime}
                        delta={d.unproductiveTime}
                        inverse={true}
                        liveTick={tickUnproductive}
                        icon={Zap}
                    />
                    <KpiCard
                        title="Break Time"
                        displayValue={effectiveBreakTime}
                        delta={d.breakTime}
                        liveTick={tickBreak}
                        icon={Coffee}
                    />
                    <KpiCard
                        title={metricLabel}
                        displayValue={effectiveProductivity}
                        delta={d.utilization || d.productivity}
                        icon={role?.toUpperCase() === 'ADMIN' ? Activity : TrendingUp}
                    />
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* 1. Work Activity Split Donut */}
                    <div className="lg:col-span-4 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-4 sm:p-5 shadow-warm-xs flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <Briefcase size={14} className="text-[#B9955B] shrink-0" />
                                <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                    Work Time Split
                                </h3>
                            </div>
                            <DeltaBadge delta={d.workTime} />
                        </div>

                        <div className="relative h-40 w-full my-2">
                            <div key={`work-sweep-${chartAnimKey}`} className="w-full h-full pie-clockwise-reveal">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={workSplitData}
                                            dataKey="seconds"
                                            nameKey="name"
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius={48}
                                            outerRadius={66}
                                            paddingAngle={workSplitData.length > 1 ? 2 : 0}
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {workSplitData.map((entry) => (
                                                <Cell key={entry.name} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            formatter={(_, name, item) => [item?.payload?.isPlaceholder ? '00h 00m 00s' : item?.payload?.formatted, name]}
                                            contentStyle={{ backgroundColor: '#252B20', borderColor: '#384232', borderRadius: '10px', fontSize: '11px', color: '#F5F1E9' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                                    Work Time
                                </span>
                                <span className="text-sm font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                    {effectiveWorkTime}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[10px]">
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#5E7D64]">
                                    <span className="w-2 h-2 rounded-full bg-[#5E7D64]" /> Active
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveActiveTime}</div>
                            </div>
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#C98A3C]">
                                    <span className="w-2 h-2 rounded-full bg-[#C98A3C]" /> Idle
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveIdleTime}</div>
                            </div>
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#B9955B]">
                                    <span className="w-2 h-2 rounded-full bg-[#B9955B]" /> Manual
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveManualTime}</div>
                            </div>
                        </div>
                    </div>

                    {/* 2. Productivity Classification Donut */}
                    <div className="lg:col-span-4 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-4 sm:p-5 shadow-warm-xs flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <TrendingUp size={14} className="text-[#5E7D64] shrink-0" />
                                <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                    Productivity Breakdown
                                </h3>
                            </div>
                            <DeltaBadge delta={d.productiveTime} />
                        </div>

                        <div className="relative h-40 w-full my-2">
                            <div key={`prod-sweep-${chartAnimKey}`} className="w-full h-full pie-clockwise-reveal">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={productivitySplitData}
                                            dataKey="seconds"
                                            nameKey="name"
                                            cx="50%"
                                            cy="50%"
                                            startAngle={90}
                                            endAngle={-270}
                                            innerRadius={48}
                                            outerRadius={66}
                                            paddingAngle={productivitySplitData.length > 1 ? 2 : 0}
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {productivitySplitData.map((entry) => (
                                                <Cell key={entry.name} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            formatter={(_, name, item) => [item?.payload?.isPlaceholder ? '00h 00m 00s' : item?.payload?.formatted, name]}
                                            contentStyle={{ backgroundColor: '#252B20', borderColor: '#384232', borderRadius: '10px', fontSize: '11px', color: '#F5F1E9' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                                    Productive
                                </span>
                                <span className="text-sm font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                    {effectiveProductiveTime}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[10px]">
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#5E7D64]">
                                    <span className="w-2 h-2 rounded-full bg-[#5E7D64]" /> Prod
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveProductiveTime}</div>
                            </div>
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#A17D45]">
                                    <span className="w-2 h-2 rounded-full bg-[#D3B98D]" /> Neutral
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveNeutralTime}</div>
                            </div>
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2 py-1.5">
                                <span className="flex items-center gap-1 font-bold text-[#A84B4B]">
                                    <span className="w-2 h-2 rounded-full bg-[#A84B4B]" /> Unprod
                                </span>
                                <div className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9] mt-0.5 truncate">{effectiveUnproductiveTime}</div>
                            </div>
                        </div>
                    </div>

                    {/* 3. Utilization / Productivity Semi-Donut Gauge */}
                    <div className="lg:col-span-4 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-4 sm:p-5 shadow-warm-xs flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <Activity size={14} className="text-[#B9955B] shrink-0" />
                                <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                    {metricLabel} Score
                                </h3>
                            </div>
                            <DeltaBadge delta={d.utilization || d.productivity} />
                        </div>

                        <div className="relative h-40 w-full my-2">
                            <div key={`gauge-sweep-${chartAnimKey}`} className="w-full h-full gauge-clockwise-reveal">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={gaugeData}
                                            dataKey="value"
                                            startAngle={180}
                                            endAngle={0}
                                            cx="50%"
                                            cy="72%"
                                            innerRadius={56}
                                            outerRadius={76}
                                            stroke="none"
                                            isAnimationActive={false}
                                        >
                                            {gaugeData.map((entry) => (
                                                <Cell key={entry.name} fill={entry.color} />
                                            ))}
                                        </Pie>
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            <div className="absolute inset-x-0 bottom-5 flex flex-col items-center justify-center pointer-events-none">
                                <span className="text-3xl font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums leading-none">
                                    {effectiveProductivity}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] mt-1">
                                    {utilizationNumeric >= 75
                                        ? 'Optimal Output'
                                        : utilizationNumeric >= 40
                                        ? 'Moderate Output'
                                        : utilizationNumeric > 0
                                        ? 'Needs Focus'
                                        : 'No Productive Time'}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[10px]">
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                                <span className="font-bold text-[#777367] dark:text-[#B8B3A7]">Active</span>
                                <span className="font-mono font-bold text-[#5E7D64]">{effectiveActiveTime}</span>
                            </div>
                            <div className="bg-[#F5F1E9]/80 dark:bg-[#1E2419]/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                                <span className="font-bold text-[#777367] dark:text-[#B8B3A7]">Total</span>
                                <span className="font-mono font-bold text-[#29291F] dark:text-[#F5F1E9]">{effectiveWorkTime}</span>
                            </div>
                        </div>
                    </div>

                    {/* 4. All 7 Time Metrics Horizontal Comparison Bar Chart */}
                    <div className="lg:col-span-12 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-4 sm:p-5 shadow-warm-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                            <div>
                                <h3 className="font-serif text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                                    <BarChart3 size={15} className="text-[#5E7D64]" />
                                    <span>Time Distribution Comparison</span>
                                </h3>
                                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                                    Visual comparison of Work, Active, Idle, Manual, Productive, Unproductive &amp; Neutral time
                                </p>
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                                Values in Exact Duration
                            </span>
                        </div>

                        <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={metricsBarData} layout="vertical" margin={{ top: 4, right: 86, left: 10, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(185, 149, 91, 0.16)" />
                                    <XAxis
                                        type="number"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fill: '#777367' }}
                                        unit="m"
                                    />
                                    <YAxis
                                        type="category"
                                        dataKey="name"
                                        width={92}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 11, fill: '#777367', fontWeight: 700 }}
                                    />
                                    <Tooltip
                                        cursor={{ fill: 'rgba(185, 149, 91, 0.08)' }}
                                        content={({ active, payload }) => {
                                            if (!active || !payload?.length) return null;
                                            const row = payload[0]?.payload;
                                            return (
                                                <div className="bg-[#252B20] text-[#F5F1E9] p-2.5 rounded-xl border border-[#384232] shadow-xl text-xs space-y-0.5">
                                                    <div className="font-bold text-[#D3B98D]">{row.name}</div>
                                                    <div className="font-mono font-bold">{row.formatted}</div>
                                                    <div className="text-[10px] text-[#B8B3A7]">Change: {row.delta} vs prev</div>
                                                </div>
                                            );
                                        }}
                                    />
                                    <Bar dataKey="minutes" barSize={16} radius={[0, 6, 6, 0]} isAnimationActive={animateCharts} animationDuration={800} animationEasing="ease-out">
                                        {metricsBarData.map((entry) => (
                                            <Cell key={entry.name} fill={entry.color} />
                                        ))}
                                        <LabelList
                                            dataKey="formatted"
                                            position="right"
                                            style={{ fontSize: 11, fontWeight: 700, fill: '#777367', fontFamily: 'monospace' }}
                                        />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
