import React, { useState, useEffect } from 'react';
import { Monitor } from 'lucide-react';
import { TagBadge } from './TagBadge';
import { cn } from '../../utils/cn';

function EmptyState() {
    return (
        <div className="flex flex-col items-center justify-center py-10">
            <div className="h-14 w-14 mb-3 text-slate-300 dark:text-slate-600">
                <svg viewBox="0 0 96 72" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="4" y="4" width="88" height="56" rx="6" stroke="currentColor" strokeWidth="3" fill="none"/>
                    <path d="M36 68h24M48 60v8" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                    <circle cx="32" cy="28" r="5" stroke="currentColor" strokeWidth="2.5" fill="none"/>
                    <circle cx="64" cy="28" r="5" stroke="currentColor" strokeWidth="2.5" fill="none"/>
                    <path d="M38 42 Q48 35 58 42" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
                </svg>
            </div>
            <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] mb-1">No Results Found</h3>
            <p className="text-xs font-medium text-[#777367]">
                We can't find any item matching your <span className="text-[#B9955B] font-bold">search</span>.
            </p>
        </div>
    );
}

export function AppsTable({ apps, tags, onSelectAll, onSelectApp, onChangeTag, thresholdEnabled, thresholdHours }) {
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 25;
    const totalPages = Math.max(1, Math.ceil(apps.length / pageSize));

    useEffect(() => {
        setCurrentPage(1);
    }, [apps.length]);

    const safePage = Math.min(currentPage, totalPages);
    const paginatedApps = apps.slice((safePage - 1) * pageSize, safePage * pageSize);

    const allSelected = apps.length > 0 && apps.every((a) => a.selected);
    const someSelected = apps.some((a) => a.selected);

    const getTag = (tagId) => tags.find((t) => t.id === tagId) ?? null;

    if (apps.length === 0) return <EmptyState />;

    return (
        <div>
        <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead>
                    <tr className="border-b border-[#E5DED2] dark:border-[#384232]">
                        <th className="px-4 py-2.5 w-10 bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            <input
                                type="checkbox"
                                checked={allSelected}
                                ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                                onChange={(e) => onSelectAll(e.target.checked)}
                                className="w-3.5 h-3.5 rounded accent-[#B9955B] cursor-pointer"
                            />
                        </th>
                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            App / Website
                        </th>
                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            <span className="flex items-center gap-1">
                                Total Usage [h]
                                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M6 9l6 6 6-6"/></svg>
                            </span>
                        </th>
                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            Category
                        </th>
                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            Productivity
                        </th>
                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#B9955B] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60">
                            Label
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70">
                    {paginatedApps.map((app) => {
                        const tag = getTag(app.tagId);
                        const isLow = thresholdEnabled && app.totalUsage < thresholdHours;
                        return (
                            <tr
                                key={app.id || app.appName}
                                className={cn(
                                    'group hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/50 transition-all duration-150',
                                    app.selected && 'bg-[#EEE8DD]/70 dark:bg-[#1E2419]/70'
                                )}
                            >
                                <td className="px-4 py-2">
                                    <input
                                        type="checkbox"
                                        checked={app.selected}
                                        onChange={() => onSelectApp(app.id || app.appName)}
                                        className="w-3.5 h-3.5 rounded accent-[#B9955B] cursor-pointer"
                                    />
                                </td>
                                <td className="px-4 py-2">
                                    <div className="flex items-center gap-2.5">
                                        <div className="h-7 w-7 rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] flex items-center justify-center text-[#777367] shrink-0">
                                            <Monitor size={13} />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{app.appName || app.name}</p>
                                                {app.isTeamSpecific ? (
                                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/40">
                                                        Dept Override
                                                    </span>
                                                ) : (
                                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-[#777367] bg-[#EEE8DD] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232]">
                                                        Global
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[10px] font-medium text-[#777367]">{app.domain}</p>
                                        </div>
                                        {isLow && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/30">
                                                Low usage
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 py-2">
                                    <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">
                                        {app.totalUsage.toFixed(1)} h
                                    </span>
                                </td>
                                <td className="px-4 py-2">
                                    <span className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">{app.category}</span>
                                </td>
                                <td className="px-4 py-2">
                                    <span className={cn(
                                        'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full',
                                        app.productivity === 'PRODUCTIVE' && 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30',
                                        app.productivity === 'UNPRODUCTIVE' && 'bg-rose-50 text-rose-600 dark:bg-rose-900/30',
                                        app.productivity !== 'PRODUCTIVE' && app.productivity !== 'UNPRODUCTIVE' && 'bg-[#EEE8DD] text-[#777367] dark:bg-[#1E2419]'
                                    )}>
                                        {app.productivity === 'PRODUCTIVE' ? 'Productive' : app.productivity === 'UNPRODUCTIVE' ? 'Unproductive' : 'Neutral'}
                                    </span>
                                </td>
                                <td className="px-4 py-2">
                                    <TagBadge
                                        tag={tag}
                                        onClick={() => onChangeTag(app.id || app.appName)}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
        {apps.length > pageSize && (
            <div className="px-4 py-2.5 border-t border-[#E5DED2] dark:border-[#384232] flex items-center justify-between text-xs">
                <span className="text-[11px] font-medium text-[#777367]">
                    Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, apps.length)} of {apps.length}
                </span>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                        Prev
                    </button>
                    <span className="text-[11px] font-bold px-1.5">{safePage} / {totalPages}</span>
                    <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2.5 py-1 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                    >
                        Next
                    </button>
                </div>
            </div>
        )}
        </div>
    );
}
