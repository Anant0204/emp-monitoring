import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Clock, PieChart as PieChartIcon } from 'lucide-react';

const STATUS_META = [
  {
    key: 'active',
    label: 'Active Time',
    color: '#22C55E', // Green
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  {
    key: 'idle',
    label: 'Idle Time',
    color: '#F59E0B', // Amber
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  },
  {
    key: 'break',
    label: 'Break Time',
    color: '#3B82F6', // Blue
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
  },
  {
    key: 'manual',
    label: 'Manual Time',
    color: '#A855F7', // Purple
    dotClass: 'bg-purple-500',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60',
  },
  {
    key: 'scheduled',
    label: 'Scheduled Time',
    color: '#6366F1', // Indigo (shown only when actual valid data exists)
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/60',
    optional: true,
  },
];

function formatDurationMinutes(totalMinutes) {
  const safeMins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item || item.isEmpty) return null;

  return (
    <div className="bg-[#FAF8F5] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl px-3.5 py-2.5 shadow-warm-lg text-xs">
      <div className="flex items-center gap-2 font-bold text-[#29291F] dark:text-[#F5F1E9]">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
        <span>{item.label}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-4 text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
        <span>{formatDurationMinutes(item.minutes)}</span>
        <span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">{item.percentage}%</span>
      </div>
    </div>
  );
}

/**
 * Isolated multi-color donut chart summarizing real tracked activity durations
 * across the currently filtered employees without double-counting categories.
 */
export function ActivityTimeDonutChart({ employees = [], loading = false, selectedDate = '' }) {
  const { segments, totalMinutes, hasData } = useMemo(() => {
    const totals = {
      active: 0,
      idle: 0,
      break: 0,
      manual: 0,
      scheduled: 0,
    };

    (employees || []).forEach((emp) => {
      (emp.segments || []).forEach((seg) => {
        const mins = typeof seg.durationMinutes === 'number' && seg.durationMinutes > 0
          ? seg.durationMinutes
          : 0;
        if (mins <= 0) return;

        if (seg.type === 'ACTIVE') {
          totals.active += mins;
        } else if (seg.type === 'IDLE') {
          totals.idle += mins;
        } else if (seg.type === 'BREAK' || seg.type === 'BREAK_OVERAGE') {
          totals.break += mins;
        } else if (seg.type === 'MANUAL') {
          totals.manual += mins;
        }
      });

      // Only include Scheduled Time if actual valid non-hardcoded shift duration is provided by API
      if (typeof emp.scheduledMinutes === 'number' && emp.scheduledMinutes > 0) {
        totals.scheduled += emp.scheduledMinutes;
      }
    });

    const visibleMeta = STATUS_META.filter((m) => !m.optional || totals[m.key] > 0);
    const sum = visibleMeta.reduce((acc, m) => acc + totals[m.key], 0);

    const computed = visibleMeta.map((m) => {
      const mins = totals[m.key];
      const pct = sum > 0 ? Number(((mins / sum) * 100).toFixed(1)) : 0;
      return {
        ...m,
        minutes: mins,
        durationFormatted: formatDurationMinutes(mins),
        percentage: pct,
      };
    });

    return {
      segments: computed,
      totalMinutes: sum,
      hasData: sum > 0,
    };
  }, [employees]);

  const chartData = useMemo(() => {
    if (!hasData) {
      return [{ key: 'empty', label: 'No Data', minutes: 1, color: '#D6CDBC', isEmpty: true }];
    }
    return segments.filter((s) => s.minutes > 0);
  }, [hasData, segments]);

  return (
    <section
      aria-label="Activity Time Breakdown"
      className="bg-[#EEE8DD] dark:bg-[#252B20] rounded-2xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#D6CDBC]/80 dark:border-[#384232]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center">
            <PieChartIcon size={16} className="text-[#B9955B]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold font-serif text-[#29291F] dark:text-[#F5F1E9] leading-tight">
              Tracked Activity Distribution
            </h2>
            <p className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">
              {employees.length} {employees.length === 1 ? 'employee' : 'employees'}
              {selectedDate ? ` · ${selectedDate}` : ''}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] self-start sm:self-auto">
          <Clock size={13} className="text-[#B9955B]" />
          <span>Total: {formatDurationMinutes(totalMinutes)}</span>
        </div>
      </div>

      {/* Main Content: Single Multi-Color Donut Ring + Legend */}
      {loading && employees.length === 0 ? (
        <div className="py-10 flex items-center justify-center text-xs font-semibold text-[#777367] dark:text-[#B8B3A7]">
          Loading activity breakdown...
        </div>
      ) : (
        <div className="pt-5 flex flex-col lg:flex-row items-center gap-6 lg:gap-10">
          {/* Single Large Segmented Donut Chart */}
          <div className="relative w-[220px] h-[220px] sm:w-[240px] sm:h-[240px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="minutes"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="64%"
                  outerRadius="90%"
                  paddingAngle={hasData ? 2 : 0}
                  stroke="none"
                  isAnimationActive={true}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={entry.color}
                      className={entry.isEmpty ? 'opacity-40' : 'transition-opacity hover:opacity-90 outline-none'}
                    />
                  ))}
                </Pie>
                {hasData && <Tooltip content={<CustomTooltip />} />}
              </PieChart>
            </ResponsiveContainer>

            {/* Center Total Tracked Duration */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">
                Total Tracked
              </span>
              <span className="text-2xl sm:text-[26px] font-bold font-serif text-[#29291F] dark:text-[#F5F1E9] tabular-nums tracking-tight mt-0.5">
                {formatDurationMinutes(totalMinutes)}
              </span>
              {!hasData && (
                <span className="text-[10px] font-medium text-[#777367] dark:text-[#9E988A] mt-0.5">
                  No activity data
                </span>
              )}
            </div>
          </div>

          {/* Legend Beside / Below the Circle */}
          <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
            {segments.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between p-3.5 rounded-xl bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#D6CDBC]/80 dark:border-[#384232] transition-colors hover:border-[#B9955B]/70"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${item.dotClass}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">
                      {item.label}
                    </p>
                    <p className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7] tabular-nums">
                      {item.durationFormatted}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tabular-nums border shrink-0 ${item.badgeClass}`}
                >
                  {item.percentage}%
                </span>
              </div>
            ))}

            {!hasData && (
              <div className="sm:col-span-2 text-center py-2 text-xs font-medium text-[#777367] dark:text-[#9E988A]">
                No tracked activity recorded for the selected date or filters.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default ActivityTimeDonutChart;
