import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    User, Mail, Users, MapPin, Banknote,
    Calendar, Clock, Shield, ArrowLeft,
    TrendingUp, Monitor, Globe, X
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useEmployeeStore } from '../store/employeeStore';
import employeeService from '../services/employeeService';
import activityService from '../services/activityService';
import agentService from '../services/agentService';
import api from '../services/apiClient';
import { formatFriendlyDuration } from '../store/taskStore';
import { formatMoney } from '../utils/currency';
import EmployeeSalaryCard from '../components/salary/EmployeeSalaryCard';

export function EmployeeProfile({ employeeId: propEmployeeId, isModal = false, onClose } = {}) {
    const { id: routeId } = useParams();
    const id = propEmployeeId || routeId;
    const navigate = useNavigate();
    const { employees } = useEmployeeStore();
    const [employee, setEmployee] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [activityTrend, setActivityTrend] = useState([]);
    const [topApps, setTopApps] = useState([]);
    const [windowBreakdown, setWindowBreakdown] = useState([]);
    const [currentWindow, setCurrentWindow] = useState(null);
    const [activityRange, setActivityRange] = useState('7d');
    const [stats, setStats] = useState({
        totalHours: '00:00',
        productivity: '0%',
        activity: '0%'
    });

    useEffect(() => {
        if (!id) return;
        setIsLoading(true);
        const fetchDetail = async () => {
            try {
                const response = await employeeService.getEmployeeById(id);
                setEmployee(response.data);
            } catch (error) {
                console.error("Failed to fetch employee details:", error);
                const found = employees.find(e => e.id === id);
                if (found) setEmployee(found);
            } finally {
                setIsLoading(false);
            }
        };

        const fetchStats = async () => {
            try {
                const res = await activityService.getEmployeeSummary(id);
                if (res.success && res.data && Array.isArray(res.data)) {
                    const summaries = res.data;
                    
                    // Aggregate stats across all days
                    let totalWorkHrs = 0;
                    let totalActiveHrs = 0;
                    let totalProductiveHrs = 0;

                    summaries.forEach(day => {
                        totalWorkHrs += day.workHours || 0;
                        totalActiveHrs += day.activeHours || 0;
                        totalProductiveHrs += day.productiveHours || 0;
                    });

                    const productivityPct = totalActiveHrs > 0 ? Math.round((totalProductiveHrs / totalActiveHrs) * 100) : 0;
                    const utilizationPct = totalWorkHrs > 0 ? Math.round((totalActiveHrs / totalWorkHrs) * 100) : 0;

                    const formatHrs = (h) => {
                        if (!h || isNaN(h)) return '00:00';
                        const whole = Math.floor(h);
                        const mins = Math.round((h % 1) * 60);
                        return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
                    };

                    setStats({
                        totalHours: formatHrs(totalActiveHrs), // Showing active hours as "Total Hours"
                        productivity: `${productivityPct}%`,
                        activity: `${utilizationPct}%`
                    });

                    // Generate 7-day activity trend from real database summaries
                    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                    const summaryByDate = {};
                    summaries.forEach(s => { summaryByDate[s.date] = s; });

                    const latestDateStr = summaries.length > 0 ? summaries[0].date : new Date().toISOString().split('T')[0];
                    const refDate = new Date(latestDateStr);

                    const trendDays = [];
                    for (let i = 6; i >= 0; i--) {
                        const d = new Date(refDate);
                        d.setDate(refDate.getDate() - i);
                        const dStr = d.toISOString().split('T')[0];
                        const daySummary = summaryByDate[dStr];
                        trendDays.push({
                            name: dayNames[d.getDay()],
                            date: dStr,
                            active: daySummary ? Number((daySummary.activeHours || 0).toFixed(1)) : 0,
                            idle: daySummary ? Number((daySummary.idleHours || 0).toFixed(1)) : 0
                        });
                    }
                    setActivityTrend(trendDays);
                } else {
                    // Default values if no data
                    setStats({
                        totalHours: '00:00',
                        productivity: '0%',
                        activity: '0%'
                    });
                    setActivityTrend([]);
                }
            } catch (err) {
                console.error("Failed to fetch stats:", err);
                setStats({
                    totalHours: '00:00',
                    productivity: '0%',
                    activity: '0%'
                });
                setActivityTrend([]);
            }

            // Fetch real top applications & websites from MySQL database
            try {
                const appsRes = await api.get('/reports', {
                    params: { type: 'apps-websites', userId: id }
                });
                const appsList = appsRes.data?.data?.apps || appsRes.data?.apps || [];
                const formattedApps = appsList.slice(0, 5).map(app => ({
                    name: app.name,
                    duration: app.timeFormatted || `${Math.floor((app.duration || 0) / 3600)}h ${Math.floor(((app.duration || 0) % 3600) / 60)}m`,
                    percentage: Math.round(app.usagePercent || 0),
                    type: app.productivity === 'PRODUCTIVE' ? 'Productive' : app.productivity === 'UNPRODUCTIVE' ? 'Unproductive' : 'Neutral'
                }));
                setTopApps(formattedApps);
            } catch (err) {
                console.error("Failed to fetch top apps:", err);
                setTopApps([]);
            }
        };

        fetchDetail();
        fetchStats();
    }, [id, employees]);

    // Fetch detailed app & window breakdown for Today or Last 7 Days
    useEffect(() => {
        const fetchWindowUsage = async () => {
            try {
                const summaryRes = await agentService.getActivitySummary(id, activityRange);
                const payload = summaryRes?.data || summaryRes;
                if (payload) {
                    setCurrentWindow(payload.currentWindow || null);
                    setWindowBreakdown(Array.isArray(payload.windowBreakdown) ? payload.windowBreakdown : []);
                    if (Array.isArray(payload.appBreakdown) && payload.appBreakdown.length > 0) {
                        setTopApps(payload.appBreakdown.slice(0, 6).map(item => ({
                            name: item.app,
                            duration: formatFriendlyDuration(item.durationSeconds),
                            percentage: item.percentage || 0,
                            type: item.productivity === 'PRODUCTIVE' ? 'Productive' : item.productivity === 'UNPRODUCTIVE' ? 'Unproductive' : 'Neutral'
                        })));
                    }
                }
            } catch (err) {
                console.error("Failed to fetch window usage breakdown:", err);
                setWindowBreakdown([]);
            }
        };

        if (id) fetchWindowUsage();
    }, [id, activityRange]);

    if (isModal && !id) return null;

    if (isLoading) {
        const loader = (
            <div className="flex items-center justify-center min-h-[240px]">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#B9955B]"></div>
            </div>
        );
        if (!isModal) return loader;
        return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                <div className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md" onClick={onClose} />
                <div className="relative w-full max-w-3xl bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] p-6 z-10">
                    {loader}
                </div>
            </div>
        );
    }

    if (!employee) {
        if (isModal) return null;
        return (
            <div className="p-8 text-center text-[#777367] dark:text-[#B8B3A7]">
                Employee not found.
                <button onClick={() => navigate(-1)} className="block mx-auto mt-4 text-[#B9955B] hover:underline font-semibold text-xs cursor-pointer">
                    Go Back
                </button>
            </div>
        );
    }

    const employeeInitials = (employee.name || employee.fullName || 'E')
        .split(' ')
        .map(n => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

    const isCustomAvatar = employee.avatar && !employee.avatar.includes('ui-avatars.com');

    const content = (
        <div className={isModal ? "p-4 space-y-3 text-[#29291F] dark:text-[#F5F1E9] overflow-y-auto scrollbar-thin flex-1" : "p-4 max-w-6xl mx-auto space-y-3 text-[#29291F] dark:text-[#F5F1E9]"}>
            {/* Header (Page mode only) */}
            {!isModal && (
                <div className="flex items-center justify-between mb-1">
                    <button
                        onClick={() => navigate(-1)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#777367] dark:text-[#B8B3A7] hover:text-[#30382B] dark:hover:text-[#D3B98D] transition-colors cursor-pointer"
                    >
                        <ArrowLeft className="w-3.5 h-3.5 text-[#B9955B]" />
                        Back to Employees
                    </button>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                        (employee.status || '').toLowerCase() === 'active'
                            ? 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/20'
                            : (employee.status || '').toLowerCase() === 'invited'
                            ? 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#B9955B] dark:text-[#D3B98D] border-[#D6CDBC] dark:border-[#384232]'
                            : 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232]'
                    }`}>
                        {employee.status || 'OFFLINE'}
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {/* Profile Card */}
                <div className="lg:col-span-1 bg-[#F5F1E9]/60 dark:bg-[#1E2419] rounded-xl p-3.5 shadow-warm-xs border border-[#D6CDBC] dark:border-[#384232] space-y-3">
                    <div className="flex flex-col items-center text-center">
                        {isCustomAvatar ? (
                            <img
                                src={employee.avatar}
                                alt={employee.name || employee.fullName}
                                className="w-14 h-14 rounded-full object-cover border-2 border-[#D6CDBC] dark:border-[#384232] shadow-sm mb-2"
                            />
                        ) : (
                            <div className="w-14 h-14 rounded-full bg-[#EEE8DD] dark:bg-[#252B20] border-2 border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-lg font-serif font-bold text-[#30382B] dark:text-[#D3B98D] shadow-inner mb-2">
                                {employeeInitials}
                            </div>
                        )}
                        <h2 className="font-serif text-lg font-semibold text-[#29291F] dark:text-[#F5F1E9] tracking-tight leading-tight">
                            {employee.name || employee.fullName}
                        </h2>
                        <p className="text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider mt-0.5">
                            {employee.role}{employee.speciality ? ` · ${employee.speciality}` : ''}
                        </p>
                    </div>

                    <div className="space-y-2 border-t border-[#D6CDBC]/60 dark:border-[#384232] pt-3">
                        <div className="flex items-center text-xs font-medium text-[#29291F] dark:text-[#E2E8DE]">
                            <Mail className="w-3.5 h-3.5 mr-2.5 text-[#B9955B] dark:text-[#D3B98D] shrink-0" />
                            <span className="truncate">{employee.email}</span>
                        </div>
                        <div className="flex items-center text-xs font-medium text-[#29291F] dark:text-[#E2E8DE]">
                            <Users className="w-3.5 h-3.5 mr-2.5 text-[#B9955B] dark:text-[#D3B98D] shrink-0" />
                            <span>{typeof employee.team === 'object' ? (employee.team?.name || 'Unassigned') : (employee.team || 'Unassigned')}</span>
                        </div>
                        <div className="flex items-center text-xs font-medium text-[#29291F] dark:text-[#E2E8DE]">
                            <MapPin className="w-3.5 h-3.5 mr-2.5 text-[#B9955B] dark:text-[#D3B98D] shrink-0" />
                            <span>{employee.location || 'Remote'}</span>
                        </div>
                        {employee.dailyRate !== undefined && <div className="flex items-center text-xs font-medium text-[#29291F] dark:text-[#E2E8DE]">
                            <Banknote className="w-3.5 h-3.5 mr-2.5 text-[#B9955B] dark:text-[#D3B98D] shrink-0" />
                            <span>{employee.dailyRate > 0 ? `${formatMoney(employee.dailyRate)} / day (old rate)` : `${formatMoney(employee.hourlyRate || 0)} / hour`}</span>
                        </div>}
                    </div>
                </div>

                {/* Activity & Stats */}
                <div className="lg:col-span-2 space-y-3">
                    <div className="grid grid-cols-3 gap-2.5">
                        {[
                            { label: 'Total Hours', value: stats.totalHours, icon: Clock, iconColor: 'text-[#B9955B] dark:text-[#D3B98D]', bg: 'bg-[#EEE8DD] dark:bg-[#1E2419]', accent: 'border-l-[#B9955B]' },
                            { label: 'Productivity', value: stats.productivity, icon: TrendingUp, iconColor: 'text-emerald-700 dark:text-emerald-400', bg: 'bg-emerald-100/60 dark:bg-emerald-500/10', accent: 'border-l-[#5E7D64]' },
                            { label: 'Activity', value: stats.activity, icon: Shield, iconColor: 'text-[#30382B] dark:text-[#D3B98D]', bg: 'bg-[#EEE8DD] dark:bg-[#1E2419]', accent: 'border-l-[#30382B] dark:border-l-[#D3B98D]' }
                        ].map((stat, i) => (
                            <div key={i} className={`bg-[#F5F1E9]/60 dark:bg-[#1E2419] p-3 rounded-xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] ${stat.accent} shadow-warm-xs flex items-center gap-2.5`}>
                                <div className={`p-1.5 rounded-lg ${stat.bg} border border-[#D6CDBC]/50 dark:border-[#384232]/50 shrink-0`}>
                                    <stat.icon className={`w-3.5 h-3.5 ${stat.iconColor}`} />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-serif text-lg sm:text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-none tabular-nums">{stat.value}</p>
                                    <p className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider mt-1">{stat.label}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="bg-[#F5F1E9]/60 dark:bg-[#1E2419] rounded-xl p-3.5 shadow-warm-xs border border-[#D6CDBC] dark:border-[#384232]">
                        <div className="flex items-center justify-between mb-2.5">
                            <h3 className="font-serif text-sm font-semibold text-[#29291F] dark:text-[#F5F1E9] border-l-2 border-[#B9955B] pl-2.5">
                                Employee Activity Summary
                            </h3>
                            <div className="flex items-center text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                                <Calendar className="w-3 h-3 mr-1 text-[#B9955B]" />
                                Last 7 Days
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <div className="h-36">
                                <p className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider mb-1.5">
                                    Activity Trend (Hours)
                                </p>
                                {activityTrend.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={activityTrend}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(214, 205, 188, 0.25)" />
                                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#777367' }} />
                                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#777367' }} />
                                            <Tooltip contentStyle={{ backgroundColor: '#252B20', borderColor: '#384232', color: '#F5F1E9', borderRadius: '10px', fontSize: '11px' }} />
                                            <Bar dataKey="active" name="Active" fill="#B9955B" radius={[3, 3, 0, 0]} />
                                            <Bar dataKey="idle" name="Idle" fill="#777367" radius={[3, 3, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-[11px] text-[#777367] dark:text-[#B8B3A7] font-semibold">
                                        No activity logs recorded yet.
                                    </div>
                                )}
                            </div>
                            <div className="space-y-2">
                                <p className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider">
                                    Top Applications & Websites
                                </p>
                                {topApps.length > 0 ? (
                                    <div className="space-y-2">
                                        {topApps.slice(0, 4).map((app, index) => (
                                            <div key={index} className="space-y-1">
                                                <div className="flex justify-between text-[11px]">
                                                    <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9] truncate">{app.name}</span>
                                                    <span className="text-[#777367] dark:text-[#B8B3A7] font-medium shrink-0">{app.duration} ({app.percentage}%)</span>
                                                </div>
                                                <div className="w-full bg-[#EEE8DD] dark:bg-[#252B20] h-1.5 rounded-full overflow-hidden border border-[#D6CDBC]/40 dark:border-[#384232]/40">
                                                    <div 
                                                        className={`h-full rounded-full transition-all duration-500 ${
                                                            app.type === 'Productive' ? 'bg-emerald-600 dark:bg-emerald-500' : app.type === 'Unproductive' ? 'bg-[#A84B4B]' : 'bg-[#B9955B]'
                                                        }`}
                                                        style={{ width: `${Math.min(app.percentage, 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="h-28 flex items-center justify-center text-[11px] text-[#777367] dark:text-[#B8B3A7] font-semibold text-center">
                                        No tracked application usage for this employee.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Monthly salary (admin only; the card hides itself for others) */}
                    <EmployeeSalaryCard employeeId={employee.id || id} role={employee.role} />

                    {/* Detailed Window & Tab Activity Breakdown */}
                    <div className="bg-[#F5F1E9]/60 dark:bg-[#1E2419] rounded-xl p-3.5 shadow-warm-xs border border-[#D6CDBC] dark:border-[#384232]">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                            <div className="min-w-0">
                                <h3 className="font-serif text-sm font-semibold text-[#29291F] dark:text-[#F5F1E9] border-l-2 border-[#B9955B] pl-2.5">
                                    Window &amp; Application Activity Breakdown
                                </h3>
                                {currentWindow?.windowTitle && (
                                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 pl-3 truncate max-w-md" title={`${currentWindow.appName}: ${currentWindow.windowTitle}`}>
                                        Last Active: <span className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">{currentWindow.appName}</span> — {currentWindow.windowTitle}
                                    </p>
                                )}
                            </div>
                            <div className="inline-flex items-center bg-[#EEE8DD] dark:bg-[#252B20] p-0.5 rounded-lg border border-[#D6CDBC]/60 dark:border-[#384232] self-start sm:self-auto shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setActivityRange('today')}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                        activityRange === 'today'
                                            ? 'bg-[#30382B] text-[#FDFBF7] dark:bg-[#C9A96E] dark:text-[#161C14]'
                                            : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'
                                    }`}
                                >
                                    Today
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActivityRange('7d')}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                                        activityRange === '7d'
                                            ? 'bg-[#30382B] text-[#FDFBF7] dark:bg-[#C9A96E] dark:text-[#161C14]'
                                            : 'text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F]'
                                    }`}
                                >
                                    Last 7 Days
                                </button>
                            </div>
                        </div>

                        {windowBreakdown.length > 0 ? (
                            <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                                {windowBreakdown.map((win, idx) => (
                                    <div key={`${win.app}-${win.windowTitle}-${idx}`} className="p-2 rounded-lg bg-[#EEE8DD]/40 dark:bg-[#252B20]/60 border border-[#D6CDBC]/50 dark:border-[#384232]/60 space-y-1">
                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#30382B] dark:bg-[#C9A96E]/20 text-[#FDFBF7] dark:text-[#D3B98D] text-[9px] font-bold uppercase tracking-wider">
                                                    {win.app}
                                                </span>
                                                <span className="font-medium text-[#29291F] dark:text-[#F5F1E9] truncate" title={win.windowTitle}>
                                                    {win.windowTitle}
                                                </span>
                                            </div>
                                            <span className="shrink-0 font-mono font-bold text-[#777367] dark:text-[#B8B3A7]">
                                                {formatFriendlyDuration(win.durationSeconds)} ({win.percentage}%)
                                            </span>
                                        </div>
                                        <div className="w-full bg-[#EEE8DD] dark:bg-[#252B20] h-1 rounded-full overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-[#B9955B] transition-all duration-500"
                                                style={{ width: `${Math.min(win.percentage, 100)}%` }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-4 text-center text-[11px] text-[#777367] dark:text-[#B8B3A7] font-semibold">
                                No detailed window activity recorded for this period yet.
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );

    if (!isModal) return content;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md transition-opacity duration-300" onClick={onClose} />
            <div className="relative w-full max-w-3xl bg-[#FBF9F5] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] rounded-xl shadow-warm-xl overflow-hidden border border-[#D6CDBC] dark:border-[#384232] animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh] z-10">
                <div className="px-4 py-2.5 border-b border-[#D6CDBC] dark:border-[#384232] flex items-center justify-between bg-[#F5F1E9]/70 dark:bg-[#1E2419]/80">
                    <div className="flex items-center gap-2.5">
                        <span className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9]">Employee Profile</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                            (employee.status || '').toLowerCase() === 'active'
                                ? 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/20'
                                : 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232]'
                        }`}>
                            {employee.status || 'OFFLINE'}
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] rounded-lg text-[#8C8270] hover:text-[#29291F] dark:hover:text-white transition-all cursor-pointer"
                    >
                        <X size={16} />
                    </button>
                </div>
                {content}
            </div>
        </div>
    );
}
