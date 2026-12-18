import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Settings2, Search, Zap, Lightbulb, X, Loader2, Building2 } from 'lucide-react';
import { useProductivityStore } from '../../store/productivityStore';
import { AppsTable } from '../../components/productivity/AppsTable';
import { TagsDrawer } from '../../components/productivity/TagsDrawer';
import { ToggleSwitch } from '../../components/ui/ToggleSwitch';
import { cn } from '../../utils/cn';
import { useAuthStore } from '../../store/authStore';
import teamService from '../../services/teamService';

const VIEW_OPTIONS = [
    'All apps & websites',
    'Unassigned',
    'Productive',
    'Neutral',
    'Unproductive',
];

function countForView(apps, view) {
    switch (view) {
        case 'Unassigned':
            return apps.filter((a) => !a.tagId).length;
        case 'Productive':
            return apps.filter((a) => a.productivity === 'PRODUCTIVE').length;
        case 'Neutral':
            return apps.filter((a) => a.productivity === 'NEUTRAL').length;
        case 'Unproductive':
            return apps.filter((a) => a.productivity === 'UNPRODUCTIVE').length;
        default:
            return apps.length;
    }
}

// ── Mini Toast ────────────────────────────────────────────────────────────────
function Toast({ show, message, type = 'success' }) {
    if (!show) return null;
    return (
        <div className={cn(
            "fixed bottom-8 right-8 z-[300] px-6 py-4 rounded-2xl shadow-2xl font-bold text-sm animate-in slide-in-from-bottom-4 fade-in duration-300 flex items-center gap-3",
            type === 'success' ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900" : "bg-rose-600 text-white"
        )}>
            <span className={type === 'success' ? "text-emerald-400 dark:text-emerald-600" : "text-white"}>
                {type === 'success' ? '✓' : '✕'}
            </span>
            {message}
        </div>
    );
}

// ── Recommendations Modal ─────────────────────────────────────────────────────
function RecommendationsModal({ isOpen, onClose }) {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-8 animate-in zoom-in-95 duration-300" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-500"><Lightbulb size={20} /></div>
                        <h2 className="text-xl font-black text-slate-900 dark:text-white">Recommendations</h2>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"><X size={18} /></button>
                </div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-5">Recommended productivity adjustments based on your team's usage patterns:</p>
                <div className="space-y-3">
                    {[
                        { app: 'YouTube', rec: 'Mark as Distraction — high usage detected across team.', color: '#FF4D4F' },
                        { app: 'GitHub', rec: 'Mark as Focus — core development tool.', color: '#9254DE' },
                        { app: 'Reddit', rec: 'Consider blocking during work hours.', color: '#FF6B6B' },
                        { app: 'Spotify', rec: 'Tag as Neutral — background listening tool.', color: '#69C0FF' },
                    ].map((r, i) => (
                        <div key={i} className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                            <span className="text-xs font-black px-2 py-1 rounded-lg text-white shrink-0" style={{ backgroundColor: r.color }}>{r.app}</span>
                            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{r.rec}</p>
                        </div>
                    ))}
                </div>
                <button onClick={onClose} className="mt-7 w-full py-3.5 rounded-2xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-sm text-white text-xs font-black uppercase tracking-widest hover:scale-[1.02] active:scale-95 transition-all shadow-lg shadow-warm-xs dark:shadow-none">
                    Got it
                </button>
            </div>
        </div>
    );
}

// ── Tag Change Popover ────────────────────────────────────────────────────────
function TagChangePopover({ app, tags, onSelect, onClose }) {
    return (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 p-4 w-64 animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Assign Label to <strong className="text-slate-700 dark:text-slate-200">{app?.appName || app?.name}</strong></p>
                <div className="space-y-1.5">
                    <button onClick={() => { onSelect(app.id || app.appName, null); onClose(); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-500 dark:text-slate-400 transition-all">
                        <span className="h-3 w-3 rounded-full bg-slate-200 dark:bg-slate-700" /> Unassigned
                    </button>
                    {tags.map((t) => (
                        <button key={t.id} onClick={() => { onSelect(app.id || app.appName, t.id); onClose(); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-bold transition-all"
                            style={{ color: t.color }}
                        >
                            <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
                            {t.name}
                            {app?.tagId === t.id && <span className="ml-auto text-primary-600 text-xs">✓</span>}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export function ProductivityApps() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const rolePath = user?.role === 'ADMIN' ? '/admin' : '/manager';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };

    const {
        apps, filters, tags, loading, error,
        fetchProductivityData, updateFilter, toggleThreshold, toggleSelectApp, toggleSelectAll, setAppTag, bulkSetTag, autoLabel,
        setDepartmentFilter,
    } = useProductivityStore();

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [recommendOpen, setRecommendOpen] = useState(false);
    const [activeSubTab, setActiveSubTab] = useState('apps');
    const [tagChangeFor, setTagChangeFor] = useState(null); // id or appName
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });
    const [teams, setTeams] = useState([]);
    const [teamsLoading, setTeamsLoading] = useState(false);

    useEffect(() => {
        fetchProductivityData();
        // Fetch teams for the department selector
        const loadTeams = async () => {
            setTeamsLoading(true);
            try {
                const res = await teamService.getTeams();
                setTeams(res.data || []);
            } catch (e) {
                console.error('Failed to load teams:', e);
            } finally {
                setTeamsLoading(false);
            }
        };
        loadTeams();
    }, []);

    const showToast = (msg, type = 'success') => {
        setToast({ show: true, message: msg, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 3000);
    };

    const handleAutoLabel = async () => {
        const result = await autoLabel();
        showToast(`Auto-labeling done — ${result?.updated ?? 0} app(s) labeled.`);
    };

    const selectedCount = apps.filter((a) => a.selected).length;

    // ── FILTER LOGIC ────────────────────────────────────────────────────────
    const filteredApps = useMemo(() => {
        let result = [...apps];
        // Search
        if (filters.search.trim()) {
            result = result.filter((a) => (a.appName || a.name || '').toLowerCase().includes(filters.search.toLowerCase()));
        }
        // View filter
        switch (filters.view) {
            case 'Unassigned':
                result = result.filter((a) => !a.tagId);
                break;
            case 'Productive':
                result = result.filter((a) => a.productivity === 'PRODUCTIVE');
                break;
            case 'Neutral':
                result = result.filter((a) => a.productivity === 'NEUTRAL');
                break;
            case 'Unproductive':
                result = result.filter((a) => a.productivity === 'UNPRODUCTIVE');
                break;
            default:
                break;
        }
        return result;
    }, [apps, filters]);

    const tagChangeApp = tagChangeFor ? apps.find((a) => (a.id || a.appName) === tagChangeFor) : null;

    if (loading && apps.length === 0) {
        return (
            <div className="flex h-[400px] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
            </div>
        );
    }

    return (
        <div className="max-w-[1300px] mx-auto px-4 sm:px-6 pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative">
            <button
                onClick={handleBack}
                aria-label="Back"
                className="mt-2 mb-2 sm:mb-0 sm:mt-0 sm:absolute sm:left-4 sm:top-3 h-8 w-8 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs group cursor-pointer z-10"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform text-[#B9955B]" />
            </button>
            {/* Header */}
            <div className="pt-3 pb-3 sm:pl-12">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                        <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#777367] mb-0.5">
                            <span className="hover:text-[#29291F] cursor-pointer transition-colors dark:hover:text-[#F5F1E9]" onClick={() => navigate(`${rolePath}/settings`)}>Settings</span>
                            <span>/</span>
                            <span className="text-[#B9955B]">Productivity</span>
                        </nav>
                        <div className="flex items-center gap-2.5">
                            <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Productivity</h1>
                            {filters.thresholdEnabled && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wider">Threshold Active</span>
                            )}
                            {filters.selectedTeamId && (
                                <span className="px-2 py-0.5 rounded-md bg-[#EEE8DD] dark:bg-[#252B20] text-[#29291F] dark:text-[#F5F1E9] text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 border border-[#D6CDBC] dark:border-[#384232]">
                                    <Building2 size={10} />
                                    Dept Rules
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Top right ghost buttons */}
                    <div className="flex items-center gap-2">
                        <button onClick={handleAutoLabel} className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer">
                            <Zap size={12} className="text-[#B9955B]" /> Auto-Labeling
                        </button>
                        <button onClick={() => setRecommendOpen(true)} className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs cursor-pointer">
                            <Lightbulb size={12} className="text-[#B9955B]" /> Recommendations
                        </button>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-6 border-b border-[#D6CDBC]/70 dark:border-[#384232] mb-3.5">
                {[
                    { id: 'apps', name: 'Apps & Websites' },
                    { id: 'labels', name: 'Productivity Labels' }
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveSubTab(tab.id)}
                        className={cn(
                            "relative py-2 text-xs font-bold transition-all cursor-pointer",
                            activeSubTab === tab.id ? "text-[#29291F] dark:text-[#F5F1E9]" : "text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]"
                        )}
                    >
                        {tab.name}
                        {activeSubTab === tab.id && (
                            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#B9955B] rounded-full" />
                        )}
                    </button>
                ))}
            </div>

            {/* Dynamic Content */}
            {activeSubTab === 'apps' ? (
                <>
                    {/* Filters toolbar */}
                    <div className="flex items-center gap-2 mb-3.5 flex-wrap">
                        {/* Department Selector */}
                        <div className="relative">
                            <select
                                value={filters.selectedTeamId || ''}
                                onChange={(e) => setDepartmentFilter(e.target.value || null)}
                                className="h-8 pl-8 pr-7 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none appearance-none cursor-pointer transition-all min-w-[165px]"
                            >
                                <option value="">All Departments (Global)</option>
                                {teams.map((t) => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                            <Building2 className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#B9955B] pointer-events-none" size={13} />
                            <svg className="absolute right-2 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9" /></svg>
                        </div>

                        <div className="relative">
                            <select
                                value={filters.view}
                                onChange={(e) => updateFilter('view', e.target.value)}
                                className="h-8 pl-3 pr-7 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none appearance-none cursor-pointer transition-all min-w-[175px]"
                            >
                                {VIEW_OPTIONS.map((o) => (
                                    <option key={o} value={o}>
                                        {o} ({countForView(apps, o)})
                                    </option>
                                ))}
                            </select>
                            <svg className="absolute right-2 top-1/2 -translate-y-1/2 text-[#777367] pointer-events-none" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9" /></svg>
                        </div>

                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#777367]" size={13} />
                            <input
                                type="text"
                                placeholder="Search apps and websites"
                                value={filters.search}
                                onChange={(e) => updateFilter('search', e.target.value)}
                                className="h-8 w-48 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-lg pl-8 pr-2.5 text-[11px] font-medium text-[#29291F] dark:text-[#F5F1E9] placeholder:text-[#777367] focus:border-[#B9955B] outline-none transition-all shadow-warm-xs"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#252B20] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all whitespace-nowrap shadow-warm-xs cursor-pointer"
                        >
                            <Settings2 size={12} className="text-[#B9955B]" /> Tags Settings
                        </button>

                        {/* Threshold toggle */}
                        <div className="flex items-center gap-2 px-2.5 h-8 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] shadow-warm-xs">
                            <ToggleSwitch
                                checked={filters.thresholdEnabled}
                                onChange={toggleThreshold}
                                size="sm"
                            />
                            <span className="text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">Threshold</span>
                        </div>

                        {/* Threshold slider (visible when enabled) */}
                        {filters.thresholdEnabled && (
                            <div className="flex items-center gap-2 px-3 h-8 rounded-lg border border-[#B9955B]/50 bg-[#EEE8DD] dark:bg-[#252B20] animate-in fade-in slide-in-from-left-2 duration-200">
                                <span className="text-[10px] font-bold text-[#29291F] dark:text-[#F5F1E9] whitespace-nowrap">{filters.thresholdHours}h</span>
                                <input
                                    type="range" min={0} max={8} step={0.5}
                                    value={filters.thresholdHours}
                                    onChange={(e) => updateFilter('thresholdHours', Number(e.target.value))}
                                    className="w-20 accent-[#B9955B]"
                                />
                                <span className="text-[10px] font-bold text-[#777367]">8h</span>
                            </div>
                        )}

                        {selectedCount > 0 && (
                            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#B9955B]/50 bg-[#EEE8DD] dark:bg-[#252B20]">
                                <span className="text-[10px] font-bold text-[#29291F] dark:text-[#F5F1E9]">{selectedCount} selected →</span>
                                {tags.map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => bulkSetTag(t.id).then(() => showToast(`Label "${t.name}" applied to ${selectedCount} app(s)`))}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-md text-white cursor-pointer"
                                        style={{ backgroundColor: t.color }}
                                    >
                                        {t.name}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Table card */}
                    <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs overflow-hidden">
                        {apps.length === 0 ? (
                            <div className="py-10 text-center">
                                <p className="text-xs text-[#777367] font-semibold">No app usage data found for this period.</p>
                            </div>
                        ) : (
                            <AppsTable
                                apps={filteredApps}
                                tags={tags}
                                onSelectAll={toggleSelectAll}
                                onSelectApp={toggleSelectApp}
                                onChangeTag={(id) => setTagChangeFor(id)}
                                thresholdEnabled={filters.thresholdEnabled}
                                thresholdHours={filters.thresholdHours}
                            />
                        )}
                    </div>
                </>
            ) : (
                <div className="bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs p-4 sm:p-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <div className="max-w-2xl">
                        <h2 className="font-serif text-lg font-semibold text-[#29291F] dark:text-[#F5F1E9] mb-1">Productivity Labeling System</h2>
                        <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7] mb-4 leading-relaxed">
                            Define how apps and websites are categorized across your organization. These labels directly affect the Productivity Score and efficiency metrics for all employees.
                        </p>

                        <div className="grid gap-2.5">
                            {[
                                { name: 'Productive', desc: 'Core business tools and work-related sites.', color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20', accent: 'border-l-[#5E7D64]', tagNames: ['Focus', 'Learning'] },
                                { name: 'Neutral', desc: 'Tools that are neither strictly work nor distraction.', color: 'text-[#777367] bg-[#EEE8DD] dark:bg-[#1E2419]', accent: 'border-l-[#B9955B]', tagNames: ['Collaborative'] },
                                { name: 'Unproductive', desc: 'Social media, entertainment, and non-work sites.', color: 'text-rose-600 bg-rose-50 dark:bg-rose-900/20', accent: 'border-l-[#A84B4B]', tagNames: ['Distraction'] }
                            ].map(label => (
                                <div key={label.name} className={cn("p-3.5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] bg-[#F5F1E9]/50 dark:bg-[#1E2419]/50 hover:border-[#B9955B]/60 transition-all shadow-warm-xs", label.accent)}>
                                    <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0", label.color)}>
                                                {label.name[0]}
                                            </div>
                                            <div className="min-w-0">
                                                <h4 className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{label.name}</h4>
                                                <p className="text-[10px] font-medium text-[#777367] dark:text-[#B8B3A7]">{label.desc}</p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => { setActiveSubTab('apps'); updateFilter('view', label.name === 'Productive' ? 'Productive' : label.name === 'Unproductive' ? 'Unproductive' : label.name === 'Neutral' ? 'Neutral' : 'All apps & websites'); }}
                                            className="text-[10px] font-bold uppercase text-[#B9955B] hover:underline shrink-0 cursor-pointer"
                                        >
                                            View apps
                                        </button>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {label.tagNames.map((tn) => {
                                            const t = tags.find((x) => x.name === tn);
                                            if (!t) return null;
                                            return (
                                                <span key={t.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-white" style={{ backgroundColor: t.color }}>
                                                    {t.name}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-4 p-3.5 rounded-xl bg-[#EEE8DD]/70 dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232]">
                            <h5 className="text-[10px] font-bold text-[#29291F] dark:text-[#F5F1E9] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                <Zap size={12} className="text-[#B9955B]" /> Efficiency Impact
                            </h5>
                            <p className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7] leading-relaxed">
                                Unproductive activities detected for more than 15 minutes trigger an "Inefficiency Alert" in the real-time stream.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Tags Drawer */}
            <TagsDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />

            {/* Recommendations */}
            <RecommendationsModal isOpen={recommendOpen} onClose={() => setRecommendOpen(false)} />

            {/* Tag Change Popover */}
            {tagChangeFor && (
                <TagChangePopover
                    app={tagChangeApp}
                    tags={tags}
                    onSelect={setAppTag}
                    onClose={() => setTagChangeFor(null)}
                />
            )}

            <Toast show={toast.show} message={toast.message} type={toast.type} />
        </div>
    );
}
