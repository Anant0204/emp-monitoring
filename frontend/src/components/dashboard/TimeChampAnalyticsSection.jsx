import React, { useState, useMemo, useEffect } from 'react';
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
    Tooltip
} from 'recharts';
import {
    Monitor,
    Flame,
    Building2,
    Scale,
    Clock,
    AlertTriangle,
    CheckCircle2,
    Loader2
} from 'lucide-react';

const DONUT_COLORS = {
    PRODUCTIVE: '#5E7D64',
    NEUTRAL: '#D3B98D',
    UNPRODUCTIVE: '#A84B4B'
};

function formatHoursShort(hours) {
    const val = Number(hours || 0);
    if (val <= 0) return '0h';
    if (val < 1) return `${Math.max(1, Math.round(val * 60))}m`;
    return `${val.toFixed(1)}h`;
}

function getHeatmapCellStyle(cell) {
    if (!cell || cell.totalHours <= 0) {
        return 'bg-[#E5DDCF]/60 dark:bg-[#1E2419] border-[#D6CDBC]/50 dark:border-[#384232]/60';
    }
    // Clocked in, but the computer sent no data
    if (cell.productivityPct === null) {
        return 'bg-[#D6CDBC] dark:bg-[#384232] border-[#B9955B]/40 text-[#29291F] dark:text-[#F5F1E9]';
    }
    if (cell.productivityPct >= 75) {
        return 'bg-[#5E7D64] border-[#4B6650] text-white';
    }
    if (cell.productivityPct >= 50) {
        return 'bg-[#5E7D64]/65 border-[#5E7D64]/70 text-[#1E2419] dark:text-white';
    }
    if (cell.productivityPct >= 25) {
        return 'bg-[#D3B98D]/85 border-[#B9955B]/70 text-[#29291F]';
    }
    return 'bg-[#A84B4B]/70 border-[#A84B4B]/80 text-white';
}

function AppBreakdownDonutCard({ appBreakdown }) {
    const [appTab, setAppTab] = useState('all'); // 'all' | 'productive' | 'unproductive'
    const [animateDonut, setAnimateDonut] = useState(true);
    const summary = appBreakdown?.summary || {};
    const totalSec = summary.totalSec || 0;
    const totalHours = Number((totalSec / 3600).toFixed(1));

    useEffect(() => {
        if (totalSec <= 0) return undefined;
        const timer = setTimeout(() => setAnimateDonut(false), 1100);
        return () => clearTimeout(timer);
    }, [totalSec > 0]);

    const donutData = useMemo(() => {
        if (totalSec <= 0) return [];
        return [
            { key: 'PRODUCTIVE', name: 'Productive', value: Number((summary.productiveSec / 3600).toFixed(2)), pct: summary.productivePct },
            { key: 'NEUTRAL', name: 'Neutral', value: Number((summary.neutralSec / 3600).toFixed(2)), pct: summary.neutralPct },
            { key: 'UNPRODUCTIVE', name: 'Unproductive', value: Number((summary.unproductiveSec / 3600).toFixed(2)), pct: summary.unproductivePct }
        ].filter((d) => d.value > 0);
    }, [summary, totalSec]);

    const visibleApps = useMemo(() => {
        if (appTab === 'productive') return appBreakdown?.topProductiveApps || [];
        if (appTab === 'unproductive') return appBreakdown?.topUnproductiveApps || [];
        return (appBreakdown?.topApps || []).slice(0, 5);
    }, [appBreakdown, appTab]);

    return (
        <div className="lg:col-span-5 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-5 shadow-warm-xs flex flex-col justify-between space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <div>
                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                        <Monitor size={16} className="text-[#5E7D64]" />
                        <span>App &amp; Website Productivity</span>
                    </h3>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        App time only: time in tracked apps &amp; websites, not total work time
                    </p>
                </div>
                <div className="flex items-center p-0.5 bg-[#E2DBD0] dark:bg-[#1A2016] rounded-lg border border-[#D6CDBC]/80 dark:border-[#384232]">
                    {[
                        { id: 'all', label: 'All' },
                        { id: 'productive', label: 'Prod' },
                        { id: 'unproductive', label: 'Unprod' }
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setAppTab(t.id)}
                            className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                appTab === t.id
                                    ? 'bg-[#30382B] text-white dark:bg-[#B9955B] dark:text-[#1E2419]'
                                    : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            {totalSec <= 0 ? (
                <div className="py-14 text-center text-xs text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 rounded-xl border border-[#D6CDBC]/50 dark:border-[#384232]">
                    No app or website activity recorded for this period.
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    {/* Donut Chart */}
                    <div className="sm:col-span-5 relative h-44 flex items-center justify-center">
                        <div className="w-full h-full pie-clockwise-reveal">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={donutData}
                                        dataKey="value"
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        startAngle={90}
                                        endAngle={-270}
                                        innerRadius={48}
                                        outerRadius={68}
                                        paddingAngle={2}
                                        stroke="none"
                                        isAnimationActive={false}
                                    >
                                        {donutData.map((entry) => (
                                            <Cell key={entry.key} fill={DONUT_COLORS[entry.key]} />
                                        ))}
                                    </Pie>
                                    <Tooltip
                                        formatter={(val, name) => [`${val}h`, name]}
                                        contentStyle={{
                                            backgroundColor: '#252B20',
                                            borderColor: '#384232',
                                            borderRadius: '10px',
                                            fontSize: '11px',
                                            color: '#F5F1E9'
                                        }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                {totalHours}h
                            </span>
                            <span className="text-[10px] font-bold text-[#5E7D64]">
                                {summary.productivePct || 0}% Prod
                            </span>
                        </div>
                    </div>

                    {/* Top Apps List */}
                    <div className="sm:col-span-7 space-y-2.5">
                        {visibleApps.length === 0 ? (
                            <p className="text-xs text-[#777367] dark:text-[#B8B3A7] text-center py-6">
                                No apps in this category.
                            </p>
                        ) : (
                            visibleApps.map((app) => {
                                const barColor =
                                    app.productivity === 'PRODUCTIVE'
                                        ? 'bg-[#5E7D64]'
                                        : app.productivity === 'UNPRODUCTIVE'
                                        ? 'bg-[#A84B4B]'
                                        : 'bg-[#D3B98D]';
                                return (
                                    <div key={`${app.name}-${app.productivity}`} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate max-w-[160px]" title={app.domain || app.name}>
                                                {app.name}
                                            </span>
                                            <span className="text-[11px] font-bold text-[#777367] dark:text-[#B8B3A7] tabular-nums shrink-0">
                                                {formatHoursShort(app.hours)} · {app.pct}%
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full rounded-full bg-[#E2DBD0] dark:bg-[#1A2016] overflow-hidden">
                                            <div
                                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                                style={{ width: `${Math.max(4, app.pct)}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#5E7D64]" /> Productive ({summary.productivePct || 0}%)
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D3B98D]" /> Neutral ({summary.neutralPct || 0}%)
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#A84B4B]" /> Unproductive ({summary.unproductivePct || 0}%)
                </span>
            </div>
        </div>
    );
}

function FocusHeatmapCard({ hourlyHeatmap }) {
    const [hoveredCell, setHoveredCell] = useState(null);
    const hours = hourlyHeatmap?.hours || [];
    const rows = hourlyHeatmap?.rows || [];
    const windowLabel = hourlyHeatmap?.windowLabel || '7-Day Rolling Window';

    return (
        <div className="lg:col-span-7 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-5 shadow-warm-xs flex flex-col justify-between space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <div>
                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                        <Flame size={16} className="text-[#B9955B]" />
                        <span>Hourly Focus &amp; Productivity Heatmap</span>
                    </h3>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        Peak focus hours vs idle dips across {windowLabel.toLowerCase()}
                    </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                    {windowLabel}
                </span>
            </div>

            {rows.length === 0 ? (
                <div className="py-14 text-center text-xs text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 rounded-xl border border-[#D6CDBC]/50 dark:border-[#384232]">
                    No hourly activity data available yet.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <div className="min-w-[500px] space-y-1.5">
                        {/* Hour headers */}
                        <div className="grid items-center gap-1" style={{ gridTemplateColumns: `76px repeat(${hours.length}, minmax(0, 1fr))` }}>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                                Day
                            </span>
                            {hours.map((h) => (
                                <span key={h} className="text-[10px] font-bold text-center text-[#777367] dark:text-[#B8B3A7] tabular-nums">
                                    {String(h).padStart(2, '0')}
                                </span>
                            ))}
                        </div>

                        {/* Day rows */}
                        {rows.map((row) => (
                            <div
                                key={row.date}
                                className="grid items-center gap-1"
                                style={{ gridTemplateColumns: `76px repeat(${hours.length}, minmax(0, 1fr))` }}
                            >
                                <span className="text-[11px] font-semibold text-[#29291F] dark:text-[#E8E2D5] truncate pr-1">
                                    {row.dayLabel}
                                </span>
                                {row.cells.map((cell) => (
                                    <button
                                        key={`${row.date}-${cell.hour}`}
                                        type="button"
                                        onMouseEnter={() => setHoveredCell({ ...cell, dayLabel: row.dayLabel, date: row.date })}
                                        onFocus={() => setHoveredCell({ ...cell, dayLabel: row.dayLabel, date: row.date })}
                                        onClick={() => setHoveredCell({ ...cell, dayLabel: row.dayLabel, date: row.date })}
                                        title={`${row.date} ${cell.hourLabel} — ${cell.totalHours}h logged (${cell.productivityPct === null ? 'no computer data' : `${cell.productivityPct}% productive`})`}
                                        className={`h-6 rounded-md border text-[9px] font-bold transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ${getHeatmapCellStyle(cell)}`}
                                    >
                                        {cell.totalHours > 0 ? `${cell.productivityPct ?? '-'}` : ''}
                                    </button>
                                ))}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Interactive readout + Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[11px]">
                <div className="text-[#29291F] dark:text-[#E8E2D5] font-medium">
                    {hoveredCell ? (
                        <span>
                            <strong>{hoveredCell.dayLabel} · {hoveredCell.hourLabel}:</strong>{' '}
                            {hoveredCell.totalHours}h total ({hoveredCell.productiveHours}h prod, {hoveredCell.idleHours}h idle ·{' '}
                            <span className="font-bold text-[#5E7D64]">{hoveredCell.productivityPct === null ? 'no computer data' : `${hoveredCell.productivityPct}%`}</span>)
                        </span>
                    ) : (
                        <span className="text-[#777367] dark:text-[#B8B3A7]">
                            Hover or tap any hour block to inspect focus metrics
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-2 text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7]">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#E5DDCF] dark:bg-[#1E2419] border border-[#D6CDBC]" />0h</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#A84B4B]/70" />&lt;25%</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#D3B98D]/85" />25-49%</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#5E7D64]/65" />50-74%</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#5E7D64]" />75%+</span>
                </div>
            </div>
        </div>
    );
}

function DepartmentComparisonCard({ departmentComparison = [], onSelectTeam }) {
    const [animateBars, setAnimateBars] = useState(true);
    useEffect(() => {
        if (departmentComparison.length === 0) return undefined;
        const timer = setTimeout(() => setAnimateBars(false), 1100);
        return () => clearTimeout(timer);
    }, [departmentComparison.length > 0]);

    return (
        <div className="lg:col-span-6 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-5 shadow-warm-xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <div>
                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                        <Building2 size={16} className="text-[#5E7D64]" />
                        <span>Department / Team Comparison</span>
                    </h3>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        Productive vs neutral vs unproductive hours across teams
                    </p>
                </div>
                <span className="text-[11px] font-bold text-[#B9955B]">
                    {departmentComparison.length} Teams
                </span>
            </div>

            {departmentComparison.length === 0 ? (
                <div className="py-14 text-center text-xs text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 rounded-xl border border-[#D6CDBC]/50 dark:border-[#384232]">
                    No department activity recorded for this range.
                </div>
            ) : (
                <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={departmentComparison.slice(0, 7)} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(185, 149, 91, 0.15)" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 10, fill: '#777367', fontWeight: 600 }}
                                interval={0}
                                tickFormatter={(v) => (v && v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                            />
                            <YAxis
                                axisLine={false}
                                tickLine={false}
                                unit="h"
                                tick={{ fontSize: 10, fill: '#777367' }}
                            />
                            <Tooltip
                                cursor={{ fill: 'rgba(185, 149, 91, 0.08)' }}
                                content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const d = payload[0]?.payload;
                                    return (
                                        <div className="bg-[#252B20] text-[#F5F1E9] p-3 rounded-xl border border-[#384232] shadow-xl text-xs space-y-1">
                                            <div className="font-bold text-[#D3B98D]">
                                                {d.name} ({d.memberCount} staff)
                                            </div>
                                            <div className="text-[#A4C2A8]">Productive: <strong>{d.productiveHours}h</strong></div>
                                            <div className="text-[#D5CDBC]">Neutral: <strong>{d.neutralHours}h</strong></div>
                                            <div className="text-[#E8A5A5]">Unproductive: <strong>{d.unproductiveHours}h</strong></div>
                                            {d.manualHours > 0 && <div>Manual: <strong>{d.manualHours}h</strong></div>}
                                            <div className="pt-1 border-t border-[#384232] font-bold">
                                                Total: {d.totalHours}h · {d.productivityPct === null ? 'No computer data' : `${d.productivityPct}% Productive`}
                                            </div>
                                        </div>
                                    );
                                }}
                            />
                            <Bar
                                dataKey="productiveHours"
                                name="Productive"
                                stackId="dept"
                                fill="#5E7D64"
                                maxBarSize={30}
                                isAnimationActive={animateBars}
                                animationDuration={800}
                                animationEasing="ease-out"
                                className={onSelectTeam ? 'cursor-pointer' : ''}
                                onClick={(entry) => {
                                    if (onSelectTeam && entry?.id && entry.id !== 'unassigned') {
                                        onSelectTeam(entry.id);
                                    }
                                }}
                            />
                            <Bar dataKey="neutralHours" name="Neutral" stackId="dept" fill="#D3B98D" maxBarSize={30} isAnimationActive={animateBars} animationDuration={800} animationEasing="ease-out" />
                            <Bar dataKey="unproductiveHours" name="Unproductive" stackId="dept" fill="#A84B4B" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={animateBars} animationDuration={800} animationEasing="ease-out" />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
}

function WorkloadBalanceCard({ workloadBalance, fullWidth = false }) {
    const counts = workloadBalance?.counts || { overworked: 0, optimal: 0, underutilized: 0, noActivity: 0 };
    const employees = workloadBalance?.employees || [];

    const badges = [
        { label: 'Overworked (>110%)', count: counts.overworked, cls: 'bg-[#FAF3F2] dark:bg-[#2E1E1E] text-[#A84B4B] border-[#E8C5C5] dark:border-[#5C2B2B]' },
        { label: 'Optimal (75–110%)', count: counts.optimal, cls: 'bg-[#EAEFEA] dark:bg-[#1E2B20] text-[#5E7D64] border-[#C5D7C7] dark:border-[#325238]' },
        { label: 'Low (<75%)', count: counts.underutilized, cls: 'bg-[#FAF0E1] dark:bg-[#2A2418] text-[#C98A3C] border-[#E8D4B8] dark:border-[#5C4A28]' },
        { label: 'No Logs', count: counts.noActivity, cls: 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#777367] border-[#D6CDBC] dark:border-[#384232]' }
    ];

    return (
        <div className={`${fullWidth ? 'lg:col-span-12' : 'lg:col-span-6'} bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-5 shadow-warm-xs flex flex-col justify-between space-y-4`}>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <div>
                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                        <Scale size={16} className="text-[#B9955B]" />
                        <span>Workload &amp; Burnout Balance</span>
                    </h3>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        Actual logged hours compared against assigned shift targets
                    </p>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                    {workloadBalance?.rangeDays || 1}d Window
                </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {badges.map((b) => (
                    <div key={b.label} className={`p-2.5 rounded-xl border ${b.cls}`}>
                        <div className="text-lg font-bold tabular-nums leading-tight">{b.count}</div>
                        <div className="text-[10px] font-semibold mt-0.5 truncate">{b.label}</div>
                    </div>
                ))}
            </div>

            <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1">
                {employees.length === 0 ? (
                    <p className="text-xs text-[#777367] dark:text-[#B8B3A7] text-center py-6">
                        No shift utilization data for this period.
                    </p>
                ) : (
                    employees.map((emp) => {
                        const pctClamped = Math.min(100, emp.utilizationPct);
                        const barColor =
                            emp.category === 'overworked'
                                ? 'bg-[#A84B4B]'
                                : emp.category === 'optimal'
                                ? 'bg-[#5E7D64]'
                                : emp.category === 'underutilized'
                                ? 'bg-[#C98A3C]'
                                : 'bg-[#D6CDBC]';
                        return (
                            <div key={emp.id} className="space-y-1">
                                <div className="flex items-center justify-between text-xs gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        {emp.category === 'overworked' ? (
                                            <AlertTriangle size={12} className="text-[#A84B4B] shrink-0" />
                                        ) : emp.category === 'optimal' ? (
                                            <CheckCircle2 size={12} className="text-[#5E7D64] shrink-0" />
                                        ) : null}
                                        <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">{emp.name}</span>
                                        <span className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate hidden sm:inline">
                                            ({emp.team})
                                        </span>
                                    </div>
                                    <span className="text-[11px] font-bold text-[#29291F] dark:text-[#E8E2D5] tabular-nums shrink-0">
                                        {emp.loggedHours}h / {emp.targetHours}h ({emp.utilizationPct}%)
                                    </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[#E2DBD0] dark:bg-[#1A2016] overflow-hidden">
                                    <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${Math.max(3, pctClamped)}%` }} />
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}

function DailyActivityTimelineCard({ shiftTimeline }) {
    const [selectedSlot, setSelectedSlot] = useState(null);
    const hours = shiftTimeline?.hours || [];
    const rows = shiftTimeline?.rows || [];

    return (
        <div className="bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-5 shadow-warm-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                <div>
                    <h3 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                        <Clock size={16} className="text-[#5E7D64]" />
                        <span>Daily Shift &amp; Activity Timeline Strip</span>
                    </h3>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                        Hour-by-hour active, idle, and break execution for {shiftTimeline?.date || 'Today'}
                    </p>
                </div>

                <div className="flex items-center gap-3 text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7]">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#5E7D64]" />Active</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#D3B98D]" />Idle</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#C98A3C]" />Break</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#E5DDCF] dark:bg-[#1E2419] border border-[#D6CDBC]" />Offline</span>
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 rounded-xl border border-[#D6CDBC]/50 dark:border-[#384232]">
                    No shift or activity timeline recorded for {shiftTimeline?.date || 'this date'}.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <div className="min-w-[680px] space-y-2">
                        <div className="grid items-center gap-1" style={{ gridTemplateColumns: `190px repeat(${hours.length}, minmax(0, 1fr)) 54px` }}>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                                Employee · Clock In/Out
                            </span>
                            {hours.map((h) => (
                                <span key={h} className="text-[10px] font-bold text-center text-[#777367] dark:text-[#B8B3A7] tabular-nums">
                                    {String(h).padStart(2, '0')}h
                                </span>
                            ))}
                            <span className="text-[10px] font-bold uppercase tracking-wider text-right text-[#777367] dark:text-[#B8B3A7]">
                                Total
                            </span>
                        </div>

                        {rows.map((emp) => (
                            <div
                                key={emp.id}
                                className="grid items-center gap-1 py-1 border-t border-[#D6CDBC]/40 dark:border-[#384232]/50"
                                style={{ gridTemplateColumns: `190px repeat(${hours.length}, minmax(0, 1fr)) 54px` }}
                            >
                                <div className="pr-2 min-w-0">
                                    <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                                        {emp.name}
                                    </div>
                                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">
                                        {emp.clockIn ? `${emp.clockIn} – ${emp.clockOut}` : emp.team}
                                    </div>
                                </div>

                                {emp.slots.map((slot) => {
                                    const bg =
                                        slot.status === 'active'
                                            ? 'bg-[#5E7D64]'
                                            : slot.status === 'idle'
                                            ? 'bg-[#D3B98D]'
                                            : slot.status === 'break'
                                            ? 'bg-[#C98A3C]'
                                            : 'bg-[#E5DDCF]/60 dark:bg-[#1E2419]';
                                    return (
                                        <button
                                            key={`${emp.id}-${slot.hour}`}
                                            type="button"
                                            onMouseEnter={() => setSelectedSlot({ empName: emp.name, ...slot })}
                                            onClick={() => setSelectedSlot({ empName: emp.name, ...slot })}
                                            title={`${emp.name} (${slot.hourLabel}): ${slot.activeMins}m active, ${slot.idleMins}m idle, ${slot.breakMins}m break`}
                                            className={`h-5 rounded ${bg} hover:opacity-85 transition-opacity cursor-pointer`}
                                        />
                                    );
                                })}

                                <span className="text-xs font-bold text-right text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                    {emp.totalHours}h
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {selectedSlot && (
                <div className="pt-2 border-t border-[#D6CDBC]/70 dark:border-[#384232] text-[11px] text-[#29291F] dark:text-[#E8E2D5]">
                    <strong>{selectedSlot.empName} · {selectedSlot.hourLabel}:</strong>{' '}
                    {selectedSlot.activeMins}m Active · {selectedSlot.idleMins}m Idle · {selectedSlot.breakMins}m Break
                </div>
            )}
        </div>
    );
}

export function TimeChampAnalyticsSection({ insights, loading, role, onSelectTeam }) {
    const isEmployee = (role || '').toUpperCase() === 'EMPLOYEE';

    if (loading && !insights) {
        return (
            <div className="mt-6 bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] p-10 flex items-center justify-center gap-2 text-xs font-semibold text-[#777367] dark:text-[#B8B3A7]">
                <Loader2 size={16} className="animate-spin text-[#B9955B]" />
                <span>Loading real-time productivity charts...</span>
            </div>
        );
    }

    if (!insights) return null;

    return (
        <div className="mt-6 space-y-6">
            {/* Row A: App & Website Productivity Donut + Hourly Focus Heatmap */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <AppBreakdownDonutCard appBreakdown={insights.appBreakdown} />
                <FocusHeatmapCard hourlyHeatmap={insights.hourlyHeatmap} />
            </div>

            {/* Row B: Department Comparison (Admin/Manager) + Burnout & Workload Balance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {!isEmployee && (
                    <DepartmentComparisonCard
                        departmentComparison={insights.departmentComparison}
                        onSelectTeam={onSelectTeam}
                    />
                )}
                <WorkloadBalanceCard
                    workloadBalance={insights.workloadBalance}
                    fullWidth={isEmployee}
                />
            </div>

            {/* Row C: Daily Employee Activity Timeline Strip */}
            <DailyActivityTimelineCard shiftTimeline={insights.shiftTimeline} />
        </div>
    );
}
