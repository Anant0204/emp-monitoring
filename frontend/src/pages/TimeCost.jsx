import React, { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import timeCostService from '../services/timeCostService';
import { formatMoney } from '../utils/currency';
import { toast } from '../utils/toastManager';
import { cn } from '../utils/cn';

const inputCls = 'h-9 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const btnCls = 'h-9 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer';
const thCls = 'px-3.5 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] whitespace-nowrap';
const tdCls = 'px-3.5 py-2.5 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] whitespace-nowrap tabular-nums';

const hours = (h) => `${Number(h || 0).toFixed(2)} h`;
const monthRange = (offset) => {
    const now = new Date();
    const first = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
    const last = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset + 1, 0));
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const end = offset === 0 ? today : last;
    return { from: first.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
};
const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';

function Bar({ value }) {
    if (value === null || value === undefined) return <span className="text-[#9E988A]">-</span>;
    const over = value > 100;
    return (
        <div className="flex items-center gap-2 min-w-[110px]">
            <div className="flex-1 h-1.5 rounded-full bg-[#E5DED2] dark:bg-[#384232] overflow-hidden">
                <div className={cn('h-full rounded-full', over ? 'bg-[#B04A4A]' : 'bg-[#B9955B]')} style={{ width: `${Math.min(100, value)}%` }} />
            </div>
            <span className={cn('text-[11px] w-12 text-right', over && 'text-[#B04A4A] font-bold')}>{value}%</span>
        </div>
    );
}

const Profit = ({ value }) => (
    <span className={cn(value < 0 ? 'text-[#B04A4A]' : 'text-[#4F7A4F]', 'font-bold')}>{formatMoney(value)}</span>
);

function Card({ label, value, tone }) {
    return (
        <div className="rounded-2xl border border-[#E5DED2] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">{label}</p>
            <p className={cn('text-xl font-black mt-1 tabular-nums text-[#29291F] dark:text-[#F5F1E9]', tone)}>{value}</p>
        </div>
    );
}

/** Admin only: approved project time, what it bills, what it costs. */
export function TimeCost({ embedded = false }) {
    const [range, setRange] = useState({ from: '', to: '' }); // empty = this month so far (the server decides)
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [exporting, setExporting] = useState(false);

    const load = useCallback(async (r) => {
        setLoading(true);
        try {
            const res = await timeCostService.summary({ from: r.from || undefined, to: r.to || undefined });
            setData(res);
            setRange({ from: res.from, to: res.to });
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load({ from: '', to: '' }); }, [load]);

    const choose = (next) => { setRange(next); setSelected(null); setDetail(null); load(next); };

    const open = async (projectId) => {
        if (selected === projectId) { setSelected(null); setDetail(null); return; }
        setSelected(projectId);
        setDetail(null);
        setDetailLoading(true);
        try {
            setDetail(await timeCostService.project({ projectId, from: data.from, to: data.to }));
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setDetailLoading(false);
        }
    };

    const download = async (projectId) => {
        setExporting(true);
        try {
            const res = await timeCostService.exportCsv({ from: data.from, to: data.to, projectId: projectId || undefined });
            const url = URL.createObjectURL(res.data);
            const a = document.createElement('a');
            const match = /filename="([^"]+)"/.exec(res.headers?.['content-disposition'] || '');
            a.href = url;
            a.download = match ? match[1] : `time-cost-${data.from}-${data.to}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setExporting(false);
        }
    };

    const t = data?.totals;

    return (
        <div className="space-y-5 pb-16">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    {embedded
                        ? <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">Time & Cost</h3>
                        : <h1 className="font-serif text-3xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Time & Cost</h1>}
                    <p className={embedded ? 'text-xs text-slate-400 font-semibold tracking-tight' : 'text-xs font-medium text-[#777367] dark:text-[#B8B3A7] mt-1'}>Approved project time, what it bills and what it costs. Only approved time is counted.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button className={btnCls} onClick={() => choose(monthRange(0))}>This month</button>
                    <button className={btnCls} onClick={() => choose(monthRange(-1))}>Last month</button>
                    <input type="date" className={inputCls} value={range.from} max={range.to || undefined} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-label="From" />
                    <span className="text-xs text-[#777367]">to</span>
                    <input type="date" className={inputCls} value={range.to} min={range.from || undefined} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-label="To" />
                    <button className={btnCls} onClick={() => range.from && range.to && choose(range)}>Show</button>
                    <button className={cn(btnCls, 'inline-flex items-center gap-1.5')} onClick={() => download(null)} disabled={!data || exporting}>
                        {exporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} Export
                    </button>
                </div>
            </div>

            {loading && !data && <p className="text-xs text-[#777367]">Loading...</p>}

            {data && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        <Card label="Tracked hours" value={hours(t.trackedHours)} />
                        <Card label="Billable value" value={formatMoney(t.billableValue)} />
                        <Card label="Labour cost" value={formatMoney(t.labourCost)} />
                        <Card label="Gross profit" value={formatMoney(t.grossProfit)} tone={t.grossProfit < 0 ? 'text-[#B04A4A]' : 'text-[#4F7A4F]'} />
                    </div>
                    {data.waitingApprovalHours > 0 && (
                        <p className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                            {hours(data.waitingApprovalHours)} of project time in these dates is still waiting for approval and is not counted here.
                        </p>
                    )}
                    {data.draftHours > 0 && (
                        <p className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                            {hours(data.draftHours)} of project time in these dates is still a draft (not submitted yet), so it is not counted here. Submit it from Projects, Project Time.
                        </p>
                    )}
                    {data.peopleWithoutRate.length > 0 && (
                        <p className="text-[11px] font-semibold text-[#B04A4A]">
                            No hourly rate or salary is set for {data.peopleWithoutRate.join(', ')}: their labour cost counts as 0.
                        </p>
                    )}

                    <div className="rounded-2xl border border-[#E5DED2] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-[#EEE8DD]/70 dark:bg-[#1E2419] border-b border-[#E5DED2] dark:border-[#384232]">
                                <tr>
                                    <th className={thCls}>Project</th>
                                    <th className={thCls}>Tracked</th>
                                    <th className={thCls}>Billable</th>
                                    <th className={thCls}>Billable value</th>
                                    <th className={thCls}>Labour cost</th>
                                    <th className={thCls}>Gross profit</th>
                                    <th className={thCls}>Hours used</th>
                                    <th className={thCls}>Budget used</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]">
                                {data.projects.length === 0 && (
                                    <tr><td colSpan={8} className="px-4 py-10 text-center text-xs text-[#777367]">No approved project time in these dates.</td></tr>
                                )}
                                {data.projects.map((p) => (
                                    <React.Fragment key={p.projectId}>
                                        <tr onClick={() => open(p.projectId)} className={cn('cursor-pointer hover:bg-[#F5F1E9]/70 dark:hover:bg-[#1E2419]', selected === p.projectId && 'bg-[#F5F1E9] dark:bg-[#1E2419]')}>
                                            <td className={cn(tdCls, 'font-bold')}>{p.name}</td>
                                            <td className={tdCls}>{hours(p.trackedHours)}</td>
                                            <td className={tdCls}>{hours(p.billableHours)}</td>
                                            <td className={tdCls}>{formatMoney(p.billableValue)}</td>
                                            <td className={tdCls}>{formatMoney(p.labourCost)}</td>
                                            <td className={tdCls}><Profit value={p.grossProfit} /></td>
                                            <td className={tdCls}><Bar value={p.hoursUsedPct} /></td>
                                            <td className={tdCls}><Bar value={p.budgetUsedPct} /></td>
                                        </tr>
                                        {selected === p.projectId && (
                                            <tr>
                                                <td colSpan={8} className="px-4 py-4 bg-[#FDFBF7] dark:bg-[#1A2016]">
                                                    {detailLoading && <p className="text-xs text-[#777367]">Loading...</p>}
                                                    {detail && (
                                                        <div className="space-y-4">
                                                            <div className="flex items-center justify-between">
                                                                <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                                    {detail.project.name} · Bill rate {formatMoney(detail.project.billRate)} per hour · Cost budget {formatMoney(detail.project.costBudget)}
                                                                </p>
                                                                <button className={cn(btnCls, 'inline-flex items-center gap-1.5')} onClick={() => download(detail.project.id)} disabled={exporting}>
                                                                    <Download size={13} /> Export project
                                                                </button>
                                                            </div>
                                                            <div className="grid lg:grid-cols-2 gap-4">
                                                                <div className="overflow-x-auto rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                                                                    <table className="w-full text-left">
                                                                        <thead className="bg-[#EEE8DD]/70 dark:bg-[#1E2419]">
                                                                            <tr>
                                                                                <th className={thCls}>Phase</th>
                                                                                <th className={thCls}>Planned</th>
                                                                                <th className={thCls}>Tracked</th>
                                                                                <th className={thCls}>Cost</th>
                                                                                <th className={thCls}>Phase used</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]">
                                                                            {detail.phases.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-center text-xs text-[#777367]">No phases.</td></tr>}
                                                                            {detail.phases.map((ph) => (
                                                                                <tr key={ph.phaseId || 'none'}>
                                                                                    <td className={tdCls}>{ph.name}</td>
                                                                                    <td className={tdCls}>{ph.plannedHours ? hours(ph.plannedHours) : '-'}</td>
                                                                                    <td className={tdCls}>{hours(ph.trackedHours)}</td>
                                                                                    <td className={tdCls}>{formatMoney(ph.labourCost)}</td>
                                                                                    <td className={tdCls}><Bar value={ph.usedPct} /></td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                                <div className="overflow-x-auto rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                                                                    <table className="w-full text-left">
                                                                        <thead className="bg-[#EEE8DD]/70 dark:bg-[#1E2419]">
                                                                            <tr>
                                                                                <th className={thCls}>Person</th>
                                                                                <th className={thCls}>Tracked</th>
                                                                                <th className={thCls}>Billable value</th>
                                                                                <th className={thCls}>Cost</th>
                                                                                <th className={thCls}>Profit</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]">
                                                                            {detail.people.map((pe) => (
                                                                                <tr key={pe.employeeId}>
                                                                                    <td className={tdCls}>{pe.name}</td>
                                                                                    <td className={tdCls}>{hours(pe.trackedHours)}</td>
                                                                                    <td className={tdCls}>{formatMoney(pe.billableValue)}</td>
                                                                                    <td className={tdCls}>{formatMoney(pe.labourCost)}</td>
                                                                                    <td className={tdCls}><Profit value={pe.grossProfit} /></td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                        Hours used = all approved hours of the project / planned hours of its phases. Budget used = all labour cost / the project cost budget. Both look at all approved time up to the end date.
                    </p>
                </>
            )}
        </div>
    );
}
