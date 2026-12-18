import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Calendar as CalendarIcon,
    Download,
    ChevronDown,
    User,
    CheckCircle2,
    MinusCircle,
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    X,
    Users2,
    Globe
} from 'lucide-react';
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

const toYMD = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const formatShiftRange12h = (shiftRange) => {
    if (!shiftRange || typeof shiftRange !== 'string') return shiftRange;
    const formatOne = (t) => {
        const trimmed = t.trim();
        if (!trimmed.includes(':')) return trimmed;
        const [hStr, mStr] = trimmed.split(':');
        const h24 = parseInt(hStr, 10);
        if (Number.isNaN(h24)) return trimmed;
        const period = h24 >= 12 ? 'PM' : 'AM';
        const h12 = h24 % 12 || 12;
        return `${String(h12).padStart(2, '0')}:${(mStr || '00').slice(0, 2).padStart(2, '0')} ${period}`;
    };
    const parts = shiftRange.split('-');
    if (parts.length !== 2) return shiftRange;
    return `${formatOne(parts[0])} - ${formatOne(parts[1])}`;
};

// ─── Fixed-position Calendar Popover ────────────────────────────────────────
// Removed in favor of ReportsCalendar

export function ScheduleAdherence() {
    const { reportData, fetchReportData, loading } = useReportsStore();
    const { selectedEmployee, selectedTeam } = useFilterStore();
    const [selectedEmployees, setSelectedEmployees] = useState(() => (selectedEmployee ? [selectedEmployee] : []));
    const [selectedTeams, setSelectedTeams] = useState(() => (selectedTeam ? [selectedTeam] : []));
    const data = reportData['adherence'] || [];

    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [selectedPreset, setSelectedPreset] = useState('Today');

    const calendarBtnRef = useRef(null);

    const closeCalendar = useCallback(() => setIsCalendarOpen(false), []);


    const getDatesFromPreset = (preset) => {
        const end = new Date();
        const start = new Date();
        switch (preset) {
            case 'Today':
                start.setHours(0, 0, 0, 0);
                end.setHours(23, 59, 59, 999);
                break;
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
            fetchReportData('adherence', { 
                startDate: toYMD(start), 
                endDate: toYMD(end),
                userId: selectedEmployees.length ? selectedEmployees.join(',') : undefined,
                teamId: selectedTeams.length ? selectedTeams.join(',') : undefined
            });
        };

        loadData();
        const interval = setInterval(loadData, 30000);
        return () => clearInterval(interval);
    }, [selectedPreset, fetchReportData, selectedEmployees, selectedTeams]);

    const handleApplyCalendar = () => {
        setIsCalendarOpen(false);
    };

    const handleCancelCalendar = () => {
        setIsCalendarOpen(false);
    };




    return (
        <div className="space-y-3.5 relative z-30">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div>
                    <h1 className="font-serif text-2xl font-normal tracking-tight text-[#29291F] dark:text-[#F5F1E9]">Schedule Adherence</h1>
                    <p className="mt-0.5 text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">View and analyze your schedule adherence data.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Date Button */}
                    <div className="relative">
                        <button
                            ref={calendarBtnRef}
                            onClick={() => setIsCalendarOpen(v => !v)}
                            className={`h-8 flex items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold shadow-sm ring-1 transition-all cursor-pointer ${isCalendarOpen ? 'bg-primary-50 text-primary-600 ring-primary-100 dark:bg-primary-900/20 dark:text-primary-400' : 'bg-[#EEE8DD] text-[#29291F] ring-[#D6CDBC] hover:bg-[#E5DDCF] dark:bg-[#252B20] dark:text-[#F5F1E9] dark:ring-[#384232]'}`}
                        >
                            <CalendarIcon size={12} className={isCalendarOpen ? 'text-primary-600' : 'text-[#B9955B]'} />
                            <span>{selectedPreset}</span>
                        </button>

                        {isCalendarOpen && (
                            <div className="absolute right-0 mt-2 z-50">
                                <ReportsCalendar 
                                    selectedPreset={selectedPreset}
                                    setSelectedPreset={setSelectedPreset}
                                    selectedDate={selectedDate}
                                    setSelectedDate={setSelectedDate}
                                    onApply={handleApplyCalendar}
                                    onCancel={handleCancelCalendar}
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
                        data={data}
                        columns={[
                            { header: 'Employee Name', key: 'employee' },
                            { header: 'Shift', key: 'shiftTime', formatter: (val) => formatShiftRange12h(val) || '-' },
                            { header: 'Online Status', key: 'isOnline', formatter: (val) => val ? 'Online' : 'Offline' },
                            { header: 'Current Application', key: 'currentApp', formatter: (val) => val || 'None' },
                            { header: 'Adherence Rating', key: 'status' },
                            { header: 'Adherence Score (%)', key: 'adherence', formatter: (val) => `${val}%` },
                        ]}
                        fileName="schedule-adherence-report"
                        buttonClassName="h-8 px-2.5 text-[11px] rounded-lg"
                        metadata={{
                            title: 'Employee Schedule Adherence Report',
                            dateRange: selectedPreset
                        }}
                    />
                </div>
            </div>

            {/* List */}
            <div className="grid gap-3">
                <div className="rounded-xl border border-[#D6CDBC] bg-[#FBF9F5] shadow-warm-xs dark:border-[#384232] dark:bg-[#252B20] overflow-hidden">
                    <div className="border-b border-[#E5DED2] px-4 py-2.5 dark:border-[#384232] bg-[#F5F1E9]/40 dark:bg-[#1E2419]/60">
                        <h3 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9]">Employee Adherence</h3>
                    </div>
                    <div className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70">
                        {data.length === 0 ? (
                            <div className="py-8 px-4 flex flex-col items-center justify-center text-center">
                                <div className="h-9 w-9 bg-[#EEE8DD] dark:bg-[#1E2419] rounded-lg flex items-center justify-center mb-2 text-[#777367]">
                                    <User size={18} />
                                </div>
                                <h4 className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">No Attendance Records</h4>
                                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] max-w-sm mt-0.5">Shift adherence scores will automatically populate from real-time employee attendance punch-ins.</p>
                            </div>
                        ) : (
                            data.map((item) => (
                            <div key={item.id || item.employee} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_160px_100px] items-center gap-3 px-4 py-2 hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/50 transition-colors">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.isOnline ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30' : 'bg-[#EEE8DD] text-[#777367] dark:bg-[#1E2419] dark:text-[#B8B3A7]'}`}>
                                        <User size={14} />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate">{item.employee}</p>
                                            {item.isOnline && (
                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-600 border border-emerald-100">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                    Online
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                            <div className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${item.status === 'No Attendance' ? 'bg-[#EEE8DD]/70 text-[#777367] border-[#D6CDBC] dark:bg-[#1E2419] dark:text-[#B8B3A7] dark:border-[#384232]' : item.adherence >= 90 ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : item.adherence >= 80 ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                {item.status}
                                            </div>
                                            {item.isOnline && item.currentApp && (
                                                <span className="text-[11px] font-semibold text-[#5E7D64] dark:text-[#8BB394]">· Working on {item.currentApp}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="hidden sm:block text-left">
                                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Shift</p>
                                    <p className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] whitespace-nowrap tabular-nums">
                                        {item.shiftTime ? formatShiftRange12h(item.shiftTime) : '—'}
                                    </p>
                                </div>
                                <div className="flex items-center justify-end gap-2.5 w-[100px]">
                                    <div className="hidden sm:block text-right">
                                        <p className="text-[9px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Score</p>
                                        <div className="flex items-center justify-end gap-1">
                                            {item.adherence >= 90 ? <CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> : item.adherence >= 80 ? <MinusCircle size={12} className="text-amber-500 shrink-0" /> : <AlertCircle size={12} className="text-rose-500 shrink-0" />}
                                            <span className={`text-sm font-bold tabular-nums ${item.adherence >= 90 ? 'text-emerald-600' : item.adherence >= 80 ? 'text-amber-600' : 'text-rose-600'}`}>{item.adherence}%</span>
                                        </div>
                                    </div>
                                    <div className="h-7 w-1.5 shrink-0 rounded-full bg-[#EEE8DD] dark:bg-[#1E2419] overflow-hidden">
                                        <div className={`h-full rounded-full transition-all duration-1000 ${item.adherence >= 90 ? 'bg-emerald-500' : item.adherence >= 80 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ height: `${item.adherence}%`, marginTop: `${100 - item.adherence}%` }} />
                                    </div>
                                </div>
                            </div>
                        ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
