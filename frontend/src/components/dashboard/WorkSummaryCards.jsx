import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, AlertTriangle, ListChecks, Hourglass, CalendarClock, Timer } from 'lucide-react';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';
import { useAuthStore } from '../../store/authStore';
import { useTaskStore, formatDuration } from '../../store/taskStore';
import { toDateInput, todayString, isProjectOverdue } from '../../utils/projectStatus';

const isOpen = (task) => task.status !== 'FINALIZED';
const isTaskOverdue = (task) => isOpen(task) && !!task.dueDate && toDateInput(task.dueDate) < todayString();
const SNAPSHOT_LIMIT = 30;

function formatDayLabel(ymd) {
    if (!ymd) return '';
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function addDaysYmd(ymd, delta) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + delta);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
}

function buildDynamicCheckpoints(projects, tasks, minPoints = 10) {
    const today = todayString();
    const eventDates = new Set([today]);

    const collect = (list, fields) => {
        if (!Array.isArray(list)) return;
        list.forEach((item) => {
            fields.forEach((f) => {
                const ymd = toDateInput(item[f]);
                if (ymd && ymd <= today) eventDates.add(ymd);
            });
        });
    };

    collect(projects, ['startDate', 'createdAt', 'endDate', 'updatedAt']);
    collect(tasks, ['createdAt', 'dueDate', 'updatedAt']);

    const sortedEvents = Array.from(eventDates).sort();
    const earliest = sortedEvents[0] || addDaysYmd(today, -13);
    // Start 1 day before earliest record so initial creation transitions (0 -> N) are visible
    const startYmd = addDaysYmd(earliest, -1);
    eventDates.add(startYmd);

    // Ensure at least `minPoints` evenly-spaced chronological checkpoints up to today
    const [sy, sm, sd] = startYmd.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    const startMs = new Date(sy, sm - 1, sd).getTime();
    const endMs = new Date(ty, tm - 1, td).getTime();
    const totalDays = Math.max(minPoints - 1, Math.round((endMs - startMs) / 86400000));

    for (let i = 0; i < minPoints; i++) {
        const offset = Math.round((i / (minPoints - 1)) * totalDays);
        const ymd = addDaysYmd(startYmd, offset);
        if (ymd <= today) eventDates.add(ymd);
    }

    return Array.from(eventDates)
        .sort()
        .map((ymd) => ({ ymd, label: formatDayLabel(ymd) }));
}

function mergeWithSnapshots(reconstructed, snapshots, key) {
    if (!snapshots || snapshots.length < 2) return reconstructed;
    const firstSnapYmd = snapshots[0]?.ymd || todayString();
    const prior = reconstructed.filter((pt) => pt.ymd < firstSnapYmd);
    const snapPoints = snapshots.map((s) => ({ ymd: s.ymd, label: s.label, value: s[key] }));
    const merged = [...prior, ...snapPoints];
    return merged.length >= 7 ? merged : [...reconstructed.slice(-(7 - snapPoints.length)), ...snapPoints];
}

function buildDailySeries(days, items, predicateForDay) {
    if (!Array.isArray(items)) return days.map((d) => ({ ymd: d.ymd, label: d.label, value: 0 }));
    return days.map((d) => ({
        ymd: d.ymd,
        label: d.label,
        value: items.filter((item) => predicateForDay(item, d.ymd)).length
    }));
}

function loadKpiSnapshots(storageKey) {
    try {
        const raw = localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveKpiSnapshot(storageKey, snapshot) {
    try {
        const existing = loadKpiSnapshots(storageKey);
        const last = existing[existing.length - 1];
        const isSameValues =
            last &&
            last.active === snapshot.active &&
            last.overdueProjects === snapshot.overdueProjects &&
            last.overdueTasks === snapshot.overdueTasks &&
            last.review === snapshot.review &&
            last.ymd === snapshot.ymd;
        if (isSameValues) return existing;

        const next = [...existing, snapshot].slice(-SNAPSHOT_LIMIT);
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
    } catch {
        return [snapshot];
    }
}

function buildSparklineGeometry(data, width, height) {
    if (!data || data.length === 0) {
        return { line: `M 0 ${height - 3} L ${width} ${height - 3}`, area: '', coords: [], hasVariation: false };
    }

    const values = data.map((d) => Number(d.value) || 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padX = 2;
    const padTop = 3;
    const padBottom = 3;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = data.map((d, i) => {
        const val = Number(d.value) || 0;
        const x = data.length === 1 ? width - padX : padX + (i / (data.length - 1)) * usableW;
        let y;
        if (max === min) {
            y = max === 0 ? height - padBottom : height / 2;
        } else {
            // Scale across [min, max] to use full available height for visible up/down movement
            y = padTop + usableH - ((val - min) / (max - min)) * usableH;
        }
        return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), label: d.label, value: val };
    });

    // Crisp zigzag path with rounded joins (Power BI sparkline style)
    let line = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) {
        line += ` L ${coords[i].x} ${coords[i].y}`;
    }

    const last = coords[coords.length - 1];
    const area = `${line} L ${last.x} ${height} L ${coords[0].x} ${height} Z`;
    return { line, area, coords, hasVariation: max !== min };
}

function SparklineChart({ data, color, idSuffix, hasData }) {
    const width = 96;
    const height = 30;
    const [drawn, setDrawn] = useState(false);
    const [hoveredIdx, setHoveredIdx] = useState(null);

    useEffect(() => {
        const raf = requestAnimationFrame(() => setDrawn(true));
        return () => cancelAnimationFrame(raf);
    }, []);

    const { line, area, coords, hasVariation } = useMemo(
        () => buildSparklineGeometry(data, width, height),
        [data]
    );

    const gradId = `wsc-grad-${idSuffix}`;
    const last = coords[coords.length - 1];
    const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;

    return (
        <div
            className="relative w-24 sm:w-28 h-8 shrink-0"
            onClick={(e) => e.stopPropagation()}
            onMouseLeave={() => setHoveredIdx(null)}
        >
            {activePoint && (
                <div className="pointer-events-none absolute -top-7 right-0 z-20 px-2 py-0.5 rounded-md bg-[#252B20] text-[#F5F1E9] text-[10px] font-semibold shadow-md border border-[#384232] whitespace-nowrap">
                    {activePoint.label}: <span className="font-bold">{activePoint.value}</span>
                    {!hasVariation && <span className="text-[#B8B3A7] ml-1">(no change)</span>}
                </div>
            )}
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-full overflow-visible"
                aria-hidden="true"
                onMouseMove={(e) => {
                    if (!coords.length) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX = ((e.clientX - rect.left) / rect.width) * width;
                    let closest = 0;
                    let bestDist = Infinity;
                    coords.forEach((pt, idx) => {
                        const dist = Math.abs(pt.x - relX);
                        if (dist < bestDist) {
                            bestDist = dist;
                            closest = idx;
                        }
                    });
                    setHoveredIdx(closest);
                }}
            >
                <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity={hasData && hasVariation ? 0.18 : hasData ? 0.1 : 0.03} />
                        <stop offset="100%" stopColor={color} stopOpacity="0" />
                    </linearGradient>
                </defs>

                {area && (
                    <path
                        d={area}
                        fill={`url(#${gradId})`}
                        style={{
                            opacity: drawn ? 1 : 0,
                            transition: 'opacity 500ms ease-out, d 450ms ease-out'
                        }}
                    />
                )}

                <path
                    d={line}
                    fill="none"
                    stroke={color}
                    strokeWidth="1.65"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength="100"
                    style={{
                        strokeDasharray: 100,
                        strokeDashoffset: drawn ? 0 : 100,
                        transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1), d 450ms ease-out'
                    }}
                />

                {activePoint && (
                    <circle
                        cx={activePoint.x}
                        cy={activePoint.y}
                        r="2.6"
                        fill={color}
                        stroke="#FBF9F5"
                        strokeWidth="1.2"
                    />
                )}

                {!activePoint && last && hasData && (
                    <circle
                        cx={last.x}
                        cy={last.y}
                        r="2.1"
                        fill={color}
                        style={{
                            opacity: drawn ? 1 : 0,
                            transition: 'opacity 400ms ease-out 450ms'
                        }}
                    />
                )}
            </svg>
        </div>
    );
}

export function WorkSummaryCards() {
    const navigate = useNavigate();
    const { role, user, hasAccess } = useAuthStore();
    const activeTask = useTaskStore((state) => state.activeTask);
    const seconds = useTaskStore((state) => state.seconds);
    const [data, setData] = useState({ projects: null, tasks: null });
    const currentRole = role?.toUpperCase() || 'EMPLOYEE';

    // The server already limits both lists to what this login may see
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const [projects, tasks] = await Promise.allSettled([projectService.getProjects(), taskService.getTasks()]);
            if (cancelled) return;
            setData(prev => ({
                projects: projects.status === 'fulfilled' ? projects.value.data || [] : prev.projects,
                tasks: tasks.status === 'fulfilled' ? tasks.value.data || [] : prev.tasks
            }));
        };
        load();
        const interval = setInterval(load, 60000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [role, user?.id]);

    const { projects, tasks } = data;
    const days = useMemo(() => buildDynamicCheckpoints(projects, tasks, 10), [projects, tasks]);
    const count = (list, test) => (list ? list.filter(test).length : '—');
    const mine = (p) => !!user?.employeeId && p.managerId === user.employeeId;
    const storageKey = `wsc_kpi_snapshots_${currentRole}_${user?.id || 'anon'}`;

    const [snapshots, setSnapshots] = useState(() => loadKpiSnapshots(storageKey));

    useEffect(() => {
        if (!Array.isArray(projects) || !Array.isArray(tasks)) return;
        const activeCount = currentRole === 'MANAGER'
            ? projects.filter((p) => mine(p) && p.status !== 'COMPLETED').length
            : projects.filter((p) => p.status === 'ACTIVE').length;
        const overdueProjectsCount = currentRole === 'MANAGER'
            ? projects.filter((p) => mine(p) && isProjectOverdue(p)).length
            : projects.filter(isProjectOverdue).length;
        const overdueTasksCount = tasks.filter(isTaskOverdue).length;
        const reviewCount = tasks.filter((t) => t.status === 'QUALITY_ASSURANCE').length;

        const nextSnapshots = saveKpiSnapshot(storageKey, {
            ymd: todayString(),
            label: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            active: activeCount,
            overdueProjects: overdueProjectsCount,
            overdueTasks: overdueTasksCount,
            review: reviewCount
        });
        setSnapshots(nextSnapshots);
    }, [projects, tasks, currentRole, storageKey]);

    const activeProjectsSeries = useMemo(() => {
        const reconstructed = buildDailySeries(days, projects, (p, ymd) => {
            if (currentRole === 'MANAGER' && !mine(p)) return false;
            const created = toDateInput(p.startDate || p.createdAt);
            if (created && created > ymd) return false;
            if (p.status === 'ACTIVE') return true;
            if (p.status === 'COMPLETED') {
                const completedDay = toDateInput(p.updatedAt);
                return !!completedDay && completedDay > ymd;
            }
            return false;
        });
        return mergeWithSnapshots(reconstructed, snapshots, 'active');
    }, [snapshots, days, projects, currentRole]);

    const overdueProjectsSeries = useMemo(() => {
        const reconstructed = buildDailySeries(days, projects, (p, ymd) => {
            if (currentRole === 'MANAGER' && !mine(p)) return false;
            if (!p.endDate) return false;
            const due = toDateInput(p.endDate);
            if (!due || due >= ymd) return false;
            if (p.status !== 'COMPLETED') return true;
            const completedDay = toDateInput(p.updatedAt);
            return !!completedDay && completedDay > ymd;
        });
        return mergeWithSnapshots(reconstructed, snapshots, 'overdueProjects');
    }, [snapshots, days, projects, currentRole]);

    const overdueTasksSeries = useMemo(() => {
        const reconstructed = buildDailySeries(days, tasks, (t, ymd) => {
            if (!t.dueDate) return false;
            const due = toDateInput(t.dueDate);
            if (!due || due >= ymd) return false;
            if (isOpen(t)) return true;
            const closedDay = toDateInput(t.updatedAt);
            return !!closedDay && closedDay > ymd;
        });
        return mergeWithSnapshots(reconstructed, snapshots, 'overdueTasks');
    }, [snapshots, days, tasks]);

    const reviewTasksSeries = useMemo(() => {
        const reconstructed = buildDailySeries(days, tasks, (t, ymd) => {
            if (t.status !== 'QUALITY_ASSURANCE') return false;
            const updated = toDateInput(t.updatedAt || t.createdAt);
            return !updated || updated <= ymd;
        });
        return mergeWithSnapshots(reconstructed, snapshots, 'review');
    }, [snapshots, days, tasks]);

    const openTasksSeries = buildDailySeries(days, tasks, (t, ymd) => {
        const created = toDateInput(t.createdAt);
        if (created && created > ymd) return false;
        if (isOpen(t)) return true;
        const closedDay = toDateInput(t.updatedAt);
        return !!closedDay && closedDay > ymd;
    });

    const dueTodaySeries = buildDailySeries(days, tasks, (t, ymd) => {
        if (!isOpen(t) || !t.dueDate) return false;
        return toDateInput(t.dueDate) === ymd;
    });

    const projectsCard = (title, test, series, extra = {}) => ({
        module: 'projects',
        title,
        value: count(projects, test),
        series,
        icon: Briefcase,
        ...extra
    });

    const tasksCard = (title, test, series, extra = {}) => ({
        module: 'tasks',
        title,
        value: count(tasks, test),
        series,
        icon: ListChecks,
        ...extra
    });

    const overdue = { icon: AlertTriangle, alert: true };
    const review = tasksCard('Waiting for Review', t => t.status === 'QUALITY_ASSURANCE', reviewTasksSeries, { icon: Hourglass });

    const cardsByRole = {
        ADMIN: [
            projectsCard('Active Projects', p => p.status === 'ACTIVE', activeProjectsSeries),
            projectsCard('Overdue Projects', isProjectOverdue, overdueProjectsSeries, overdue),
            tasksCard('Overdue Tasks', isTaskOverdue, overdueTasksSeries, overdue),
            review
        ],
        MANAGER: [
            projectsCard('My Projects', p => mine(p) && p.status !== 'COMPLETED', activeProjectsSeries),
            projectsCard('My Overdue Projects', p => mine(p) && isProjectOverdue(p), overdueProjectsSeries, overdue),
            tasksCard('Overdue Tasks', isTaskOverdue, overdueTasksSeries, overdue),
            review
        ],
        EMPLOYEE: [
            tasksCard('My Open Tasks', isOpen, openTasksSeries),
            tasksCard('Due Today', t => isOpen(t) && toDateInput(t.dueDate) === todayString(), dueTodaySeries, { icon: CalendarClock }),
            tasksCard('My Overdue Tasks', isTaskOverdue, overdueTasksSeries, overdue),
            {
                module: 'tasks',
                title: 'Running Timer',
                value: activeTask ? formatDuration(seconds) : 'Not running',
                series: days.map((d, i) => ({ label: d.label, value: activeTask ? (i === days.length - 1 ? Math.max(1, Math.round(seconds / 60)) : 0) : 0 })),
                note: activeTask?.title,
                icon: Timer
            }
        ]
    };

    const cards = (cardsByRole[currentRole] || []).filter(card => hasAccess(card.module));
    if (cards.length === 0) return null;

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
            {cards.map(({ module, title, value, note, series, icon: Icon, alert }, idx) => {
                const isAlertActive = Boolean(alert && typeof value === 'number' && value > 0);
                const isPositiveActive = !alert && (typeof value === 'number' ? value > 0 : Boolean(activeTask && title === 'Running Timer'));
                const strokeColor = isAlertActive ? '#A84B4B' : isPositiveActive ? '#5E7D64' : '#B9955B';
                const accentBorder = isAlertActive
                    ? 'border-l-[3px] border-l-[#A84B4B]'
                    : isPositiveActive
                        ? 'border-l-[3px] border-l-[#5E7D64]'
                        : 'border-l-[3px] border-l-[#B9955B]/60';

                return (
                    <button
                        key={title}
                        type="button"
                        onClick={() => navigate(`/${currentRole.toLowerCase()}/${module}`)}
                        className={`text-left rounded-xl p-2.5 sm:p-3 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] ${accentBorder} shadow-warm-xs hover:border-[#B9955B] transition-all cursor-pointer min-w-0`}
                    >
                        <span className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] truncate">{title}</span>
                            <Icon size={13} className={isAlertActive ? 'text-[#A84B4B] shrink-0' : 'text-[#B9955B] shrink-0'} />
                        </span>
                        <div className="flex items-end justify-between gap-2 mt-1">
                            <div className="min-w-0">
                                <span className={`block text-lg sm:text-xl font-bold leading-tight ${isAlertActive ? 'text-[#A84B4B]' : 'text-[#29291F] dark:text-[#F5F1E9]'}`}>
                                    {value}
                                </span>
                                {note && <span className="block text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">{note}</span>}
                            </div>
                            <SparklineChart
                                data={series}
                                color={strokeColor}
                                idSuffix={idx}
                                hasData={isAlertActive || isPositiveActive}
                            />
                        </div>
                    </button>
                );
            })}
        </div>
    );
}

export default WorkSummaryCards;
