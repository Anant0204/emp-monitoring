import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Calendar as CalendarIcon,
    Download,
    Users2,
    BarChart2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    X,
    Globe,
    Monitor,
    Settings as SettingsIcon
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useReportsStore } from '../../store/reportsStore';
import { useFilterStore } from '../../store/filterStore';
import { ReportFilterDropdown } from '../../components/reports/ReportFilterDropdown';
import { ReportsCalendar } from '../../components/ReportsCalendar';
import { ExportDropdown } from '../../components/common/ExportDropdown';

const presets = [
    "Today", "Yesterday", "This Week", "Last 7 Days",
    "Previous Week", "This Month", "Previous Month",
    "Last 3 Months", "Last 6 Months"
];

// ─── Fixed-position Calendar Popover ────────────────────────────────────────
function CalendarPopover({ buttonRef, isOpen, onClose, children }) {
    const [style, setStyle] = useState({});
    const popoverRef = useRef(null);

    useEffect(() => {
        if (!isOpen || !buttonRef.current) return;
        const rect = buttonRef.current.getBoundingClientRect();
        const popoverWidth = Math.min(720, window.innerWidth * 0.95);
        let left = rect.left;
        if (left + popoverWidth > window.innerWidth - 12) left = window.innerWidth - popoverWidth - 12;
        left = Math.max(12, left);
        setStyle({ position: 'fixed', top: rect.bottom + 8, left, width: popoverWidth, maxHeight: '85vh', zIndex: 9999 });
    }, [isOpen, buttonRef]);

    useEffect(() => {
        if (!isOpen) return;
        const handler = (e) => {
            if (popoverRef.current && !popoverRef.current.contains(e.target) && !buttonRef.current?.contains(e.target)) onClose();
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [isOpen, onClose, buttonRef]);

    if (!isOpen) return null;
    return (
        <div ref={popoverRef} style={style} className="overflow-y-auto bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 animate-in fade-in slide-in-from-top-2 duration-200">
            {children}
        </div>
    );
}

export function WorkloadDistribution() {
    const navigate = useNavigate();
    const { reportsSettings, reportData, fetchReportData, loading } = useReportsStore();
    const { selectedEmployee, selectedTeam } = useFilterStore();
    const [selectedEmployees, setSelectedEmployees] = useState(() => (selectedEmployee ? [selectedEmployee] : []));
    const [selectedTeams, setSelectedTeams] = useState(() => (selectedTeam ? [selectedTeam] : []));
    const { optimalFrom, optimalTo } = reportsSettings.workloadDistribution;

    const rawData = reportData['workload'] || [];

    const [isCalendarOpen, setIsCalendarOpen] = useState(false);

    const [selectedDate, setSelectedDate] = useState(new Date());
    const [selectedPreset, setSelectedPreset] = useState("Today");

    const calendarBtnRef = useRef(null);
    const closeCalendar = useCallback(() => setIsCalendarOpen(false), []);

    const getDatesFromPreset = (preset) => {
        const end = new Date();
        const start = new Date();
        switch (preset) {
            case 'Today': start.setHours(0, 0, 0, 0); break;
            case 'Yesterday':
                start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0);
                end.setDate(end.getDate() - 1); end.setHours(23, 59, 59, 999);
                break;
            case 'This Week': start.setDate(start.getDate() - start.getDay()); break;
            case 'Last 7 Days': start.setDate(start.getDate() - 7); break;
            case 'Last 30 Days': start.setDate(start.getDate() - 30); break;
            case 'This Month': start.setDate(1); break;
            case 'Custom': 
                start.setTime(selectedDate.getTime());
                start.setHours(0, 0, 0, 0);
                end.setTime(selectedDate.getTime());
                end.setHours(23, 59, 59, 999);
                break;
            default: start.setDate(start.getDate() - 7);
        }
        return { start, end };
    };

    useEffect(() => {
        const loadData = () => {
            const { start, end } = getDatesFromPreset(selectedPreset);
            fetchReportData('workload', { 
                startDate: start, 
                endDate: end,
                userId: selectedEmployees.length ? selectedEmployees.join(',') : undefined,
                teamId: selectedTeams.length ? selectedTeams.join(',') : undefined
            });
        };

        loadData();
        const interval = setInterval(loadData, 30000);
        return () => clearInterval(interval);
    }, [selectedPreset, fetchReportData, selectedEmployees, selectedTeams]);

    const activeData = React.useMemo(() => {
        return rawData;
    }, [rawData]);

    useEffect(() => {
        // No manual filter outside click needed
    }, []);

    const handleApply = () => {
        setIsCalendarOpen(false);
    };

    const handleCancel = () => {
        setIsCalendarOpen(false);
    };


    return (
        <div className="space-y-3.5 relative z-30">
            <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="font-serif text-2xl font-normal tracking-tight text-[#29291F] dark:text-[#F5F1E9]">Workload Distribution</h1>
                    <p className="mt-0.5 text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">View and analyze your workload distribution data.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Calendar Button */}
                    <div className="relative">
                        <button
                            ref={calendarBtnRef}
                            onClick={() => setIsCalendarOpen(v => !v)}
                            className={`h-8 flex items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold border transition-all cursor-pointer ${isCalendarOpen ? 'bg-[#30382B] text-white border-[#30382B] dark:bg-[#B9955B]' : 'bg-[#EEE8DD] dark:bg-[#252B20] border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419]'}`}
                        >
                            <CalendarIcon size={12} className={isCalendarOpen ? 'text-[#D3B98D] dark:text-white' : 'text-[#B9955B]'} />
                            <span>{selectedPreset}</span>
                        </button>

                        {isCalendarOpen && (
                            <div className="absolute right-0 mt-2 z-50">
                                <ReportsCalendar 
                                    selectedPreset={selectedPreset}
                                    setSelectedPreset={setSelectedPreset}
                                    selectedDate={selectedDate}
                                    setSelectedDate={setSelectedDate}
                                    onApply={handleApply}
                                    onCancel={handleCancel}
                                />
                            </div>
                        )}
                    </div>

                    {/* Add Filter */}
                    <ReportFilterDropdown
                        selectedEmployees={selectedEmployees}
                        selectedTeams={selectedTeams}
                        onChangeEmployees={setSelectedEmployees}
                        onChangeTeams={setSelectedTeams}
                    />

                    <ExportDropdown
                        data={activeData}
                        columns={[
                            { header: 'Department / Team', key: 'team' },
                            { header: 'Utilized Hours', key: 'hours', formatter: (val) => `${val}h` },
                            { header: 'Total Capacity', key: 'capacity', formatter: (val) => `${val}h` },
                            { header: 'Utilization Rate', key: 'utilization', formatter: (_, row) => `${Math.round(((row.hours || 0) / (row.capacity || 1)) * 100)}%` },
                            { header: 'Status', key: 'status', formatter: (_, row) => {
                                const pct = Math.round(((row.hours || 0) / (row.capacity || 1)) * 100);
                                return pct >= optimalFrom && pct <= optimalTo ? 'Optimal' : pct > optimalTo ? 'Overloaded' : 'Underloaded';
                            }},
                            { header: 'Efficiency', key: 'efficiency', formatter: (_, row) => `${Math.min(Math.round(((row.hours || 0) / (row.capacity || 1)) * 100), 100)}%` }
                        ]}
                        fileName="workload-distribution"
                        buttonClassName="h-8 px-2.5 text-[11px] rounded-lg"
                        metadata={{
                            title: 'Workload Distribution Report',
                            dateRange: selectedPreset,
                            filters: `Optimal Range: ${optimalFrom}% - ${optimalTo}%`
                        }}
                    />
                </div>
            </div>

            {/* Content */}
            {activeData.length > 0 ? (
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {activeData.map((item) => {
                        const pct = Math.round((item.hours / item.capacity) * 100);
                        const borderAccent = pct >= optimalFrom && pct <= optimalTo
                            ? 'border-l-[#5E7D64]'
                            : pct > optimalTo
                                ? 'border-l-[#A84B4B]'
                                : 'border-l-[#B9955B]';
                        return (
                            <div key={item.team} className={`rounded-xl border border-[#D6CDBC] border-l-[3px] ${borderAccent} bg-[#FBF9F5] p-3 shadow-warm-xs dark:border-[#384232] dark:bg-[#252B20]`}>
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEE8DD] text-[#30382B] dark:bg-[#1E2419] dark:text-[#D3B98D] shrink-0">
                                            <Users2 size={14} />
                                        </div>
                                        <h3 className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{item.team}</h3>
                                    </div>
                                    <div className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider shrink-0 ${pct >= optimalFrom && pct <= optimalTo
                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                                            : pct > optimalTo
                                                ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                        }`}>
                                        {pct >= optimalFrom && pct <= optimalTo
                                            ? 'Optimal'
                                            : pct > optimalTo
                                                ? 'Overloaded'
                                                : 'Underloaded'}
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex items-end justify-between">
                                        <div>
                                            <p className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider">Utilized Hours</p>
                                            <p className="text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight tabular-nums">{item.hours}<span className="text-xs font-semibold text-[#777367]"> / {item.capacity}h</span></p>
                                        </div>
                                        <p className="text-xs font-bold text-[#5E7D64] dark:text-[#8BB394] tabular-nums">{pct}% Used</p>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEE8DD] dark:bg-[#1E2419]">
                                        <div
                                            className={`h-full rounded-full transition-all duration-700 ${pct >= optimalFrom && pct <= optimalTo
                                                    ? 'bg-[#5E7D64]'
                                                    : pct > optimalTo
                                                        ? 'bg-[#A84B4B]'
                                                        : 'bg-[#B9955B]'
                                                }`}
                                            style={{ width: `${Math.min(pct, 100)}%` }}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between pt-0.5">
                                        <div className="flex items-center gap-1.5">
                                            <BarChart2 size={11} className="text-[#777367]" />
                                            <span className="text-[10px] font-medium text-[#777367] dark:text-[#B8B3A7]">Efficiency: {Math.min(pct, 100)}%</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center py-10 px-6 rounded-xl border border-dashed border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20]">
                    <div className="h-11 w-11 bg-[#EEE8DD] dark:bg-[#1E2419] rounded-xl flex items-center justify-center mb-3">
                        <Monitor size={22} className="text-[#777367]" />
                    </div>
                    <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] mb-1">No data for the selected period</h3>
                    <p className="text-xs text-[#777367] dark:text-[#B8B3A7] text-center max-w-sm">Try choosing a different time period in the calendar.</p>
                </div>
            )}
        </div>
    );
}
