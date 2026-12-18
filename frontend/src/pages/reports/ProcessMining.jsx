import React, { useState, useEffect } from 'react';
import { 
    GitBranch, 
    ArrowRight, 
    Clock, 
    AlertTriangle, 
    Zap, 
    Layers, 
    Download, 
    RefreshCw, 
    CheckCircle2, 
    Activity, 
    HelpCircle, 
    Filter 
} from 'lucide-react';
import api from '../../services/apiClient';
import { useFilterStore } from '../../store/filterStore';
import { ExportDropdown } from '../../components/common/ExportDropdown';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

export default function ProcessMining() {
    const { dateRange, selectedEmployee, selectedTeam } = useFilterStore();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);
    const [exporting, setExporting] = useState(false);
    const [activeTab, setActiveTab] = useState('graph'); // 'graph' | 'bottlenecks' | 'variants' | 'apps'

    const filterParams = {
        ...(dateRange?.start ? { startDate: dateRange.start } : {}),
        ...(dateRange?.end ? { endDate: dateRange.end } : {}),
        ...(selectedEmployee ? { userId: selectedEmployee } : {}),
        ...(selectedTeam ? { teamId: selectedTeam } : {})
    };

    const fetchDiscovery = async () => {
        try {
            setLoading(true);
            const res = await api.get('/process-mining/discovery', { params: filterParams });
            if (res.data?.success) {
                setData(res.data.data);
            } else {
                toast.error(res.data?.message || 'Failed to fetch process mining data');
            }
        } catch (err) {
            console.error('Process Mining fetch error:', err);
            toast.error(err.response?.data?.message || err.message || 'Error connecting to Process Mining engine');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDiscovery();
        const interval = setInterval(fetchDiscovery, 60000);
        return () => clearInterval(interval);
    }, [dateRange?.start, dateRange?.end, selectedEmployee, selectedTeam]);

    const handleExport = async () => {
        try {
            setExporting(true);
            const res = await api.get('/process-mining/export', { params: filterParams });
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `process_mining_audit_${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast.success('Process mining report exported successfully!');
        } catch (err) {
            toast.error('Failed to export process report: ' + err.message);
        } finally {
            setExporting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[500px] space-y-4">
                <RefreshCw className="animate-spin text-primary-600" size={36} />
                <p className="text-sm font-semibold text-slate-500">Discovering automated process graphs from event logs...</p>
            </div>
        );
    }

    const summary = data?.summary || {};
    const nodes = data?.processGraph?.nodes || [];
    const edges = data?.processGraph?.edges || [];
    const bottlenecks = data?.bottlenecks || [];
    const variants = data?.variants || [];
    const applicationHandoffs = data?.applicationHandoffs || [];

    return (
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 space-y-3.5 animate-fade-in pb-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-b border-[#D6CDBC]/70 dark:border-[#384232] pb-3">
                <div>
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
                            <GitBranch size={18} />
                        </div>
                        <div>
                            <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                                Automated Process Mining
                            </h1>
                            <p className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                                Discovers real workflow transition topologies, cycle bottlenecks, and process cycle efficiency (PCE).
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={fetchDiscovery}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] rounded-lg hover:bg-[#E5DDCF] dark:hover:bg-[#1E2419] transition-all shadow-warm-xs cursor-pointer"
                    >
                        <RefreshCw size={12} className="text-[#B9955B]" /> Refresh
                    </button>
                    <ExportDropdown
                        data={[
                            {
                                metric: 'Cases Mined',
                                value: summary.totalCasesMined || 0,
                                detail: `${summary.activeWorkflows || 0} active, ${summary.completedWorkflows || 0} finalized`
                            },
                            {
                                metric: 'Cycle Efficiency (PCE)',
                                value: summary.processCycleEfficiency || '0%',
                                detail: 'Active Time / Total Lead Time'
                            },
                            {
                                metric: 'Avg Lead Time',
                                value: summary.averageLeadTime || '0.0 hours',
                                detail: 'Initiation to final delivery'
                            },
                            {
                                metric: 'Rework Rate',
                                value: summary.reworkRate || '0%',
                                detail: 'Backward QA / reject loops'
                            },
                            {
                                metric: 'Maturity Score',
                                value: `${summary.processMaturityScore || 0}/100`,
                                detail: 'Operational health index'
                            },
                            ...bottlenecks.map((b) => ({
                                metric: `Bottleneck: ${b.stage || b.transition || 'Stage'}`,
                                value: b.impactHours || b.severity || '-',
                                detail: b.rootCause || ''
                            })),
                            ...variants.map((v) => ({
                                metric: `Variant: ${v.name}`,
                                value: `${v.count} (${v.percentage}%)`,
                                detail: 'Process variant frequency'
                            }))
                        ]}
                        columns={[
                            { header: 'Metric / Item', key: 'metric' },
                            { header: 'Value', key: 'value' },
                            { header: 'Details', key: 'detail' }
                        ]}
                        fileName={`process-mining-report-${new Date().toISOString().split('T')[0]}`}
                        buttonClassName="h-8 px-2.5 text-[11px] rounded-lg bg-[#30382B] text-white border-[#30382B] hover:bg-[#3C4536]"
                        metadata={{
                            title: 'Automated Process Mining Report',
                            dateRange: dateRange?.start && dateRange?.end ? `${dateRange.start} to ${dateRange.end}` : 'All Time'
                        }}
                    />
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                <div className="p-3 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-indigo-500 shadow-warm-xs">
                    <div className="flex items-center justify-between text-[#777367] dark:text-[#B8B3A7] mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Cases Mined</span>
                        <Layers size={14} className="text-indigo-500" />
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight tabular-nums">
                        {summary.totalCasesMined || 0}
                    </div>
                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 font-medium">
                        {summary.activeWorkflows || 0} active, {summary.completedWorkflows || 0} finalized
                    </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#5E7D64] shadow-warm-xs">
                    <div className="flex items-center justify-between text-[#777367] dark:text-[#B8B3A7] mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Cycle Efficiency (PCE)</span>
                        <Zap size={14} className="text-[#5E7D64]" />
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-[#5E7D64] dark:text-[#8BB394] leading-tight tabular-nums">
                        {summary.processCycleEfficiency || '0%'}
                    </div>
                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 font-medium">
                        Active Time / Total Lead Time
                    </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#B9955B] shadow-warm-xs">
                    <div className="flex items-center justify-between text-[#777367] dark:text-[#B8B3A7] mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Avg Lead Time</span>
                        <Clock size={14} className="text-[#B9955B]" />
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight tabular-nums">
                        {summary.averageLeadTime || '0.0 hours'}
                    </div>
                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 font-medium">
                        Initiation to final delivery
                    </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#A84B4B] shadow-warm-xs">
                    <div className="flex items-center justify-between text-[#777367] dark:text-[#B8B3A7] mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Rework Rate</span>
                        <AlertTriangle size={14} className="text-[#A84B4B]" />
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-[#A84B4B] dark:text-rose-400 leading-tight tabular-nums">
                        {summary.reworkRate || '0%'}
                    </div>
                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 font-medium">
                        Backward QA / reject loops
                    </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] border-l-[#30382B] dark:border-l-[#D3B98D] shadow-warm-xs">
                    <div className="flex items-center justify-between text-[#777367] dark:text-[#B8B3A7] mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Maturity Score</span>
                        <CheckCircle2 size={14} className="text-[#B9955B]" />
                    </div>
                    <div className="text-lg sm:text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight tabular-nums">
                        {(summary.processMaturityScore ?? 0)}/100
                    </div>
                    <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-0.5 font-medium">
                        Operational health index
                    </div>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-[#D6CDBC]/70 dark:border-[#384232]">
                {[
                    { id: 'graph', label: 'Directly-Follows Graph (DFG)' },
                    { id: 'bottlenecks', label: `Bottlenecks & Inefficiencies (${bottlenecks.length})` },
                    { id: 'variants', label: `Process Variants (${variants.length})` },
                    { id: 'apps', label: 'App Handoff Topology' },
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                            'px-3 py-2 text-xs font-bold transition-all relative cursor-pointer',
                            activeTab === tab.id
                                ? 'text-[#29291F] dark:text-[#F5F1E9] border-b-2 border-[#B9955B]'
                                : 'text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                        )}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* TAB 1: Process Topology Graph */}
            {activeTab === 'graph' && (
                <div className="space-y-3.5">
                    <div className="p-4 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                            <div>
                                <h3 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                    Discovered Process Lifecycle (DFG)
                                </h3>
                                <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                                    Direct transitions between workflow stages mined from active task state changes and time logs.
                                </p>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] font-semibold">
                                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                    <span className="h-2 w-2 rounded-full bg-emerald-500" /> Optimal Flow
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                    <span className="h-2 w-2 rounded-full bg-amber-500" /> Moderate Queue
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" /> Bottleneck
                                </span>
                            </div>
                        </div>

                        {/* Interactive Graph Stages Rendering */}
                        <div className="flex flex-col lg:flex-row items-center justify-between gap-3 py-3 overflow-x-auto">
                            {nodes.length === 0 ? (
                                <div className="w-full py-6 flex flex-col items-center justify-center text-center">
                                    <div className="h-10 w-10 bg-[#EEE8DD] dark:bg-[#1E2419] rounded-xl flex items-center justify-center mb-2 text-[#777367]">
                                        <GitBranch size={20} />
                                    </div>
                                    <h4 className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">No Process Graph Discovered Yet</h4>
                                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] max-w-sm mt-0.5">Real tasks with workflow stage transitions will automatically generate the Directly-Follows Graph (DFG).</p>
                                </div>
                            ) : (
                                nodes.map((node, index) => {
                                const isStart = node.type === 'start';
                                const isEnd = node.type === 'end';
                                return (
                                    <React.Fragment key={node.id}>
                                        <div className={cn(
                                            "relative p-5 rounded-2xl border flex flex-col items-center justify-center min-w-[160px] text-center transition-all shadow-sm hover:scale-105",
                                            isStart && "bg-[#EEE8DD] dark:bg-[#252B20] border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9]",
                                            isEnd && "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800",
                                            !isStart && !isEnd && "bg-white dark:bg-slate-800 border-primary-200 dark:border-primary-900/40"
                                        )}>
                                            <span className="text-[10px] font-black uppercase tracking-wider text-[#777367] dark:text-[#A8A295]">
                                                Stage {index + 1}
                                            </span>
                                            <span className="text-sm font-black text-[#29291F] dark:text-[#F5F1E9] mt-1">
                                                {node.label}
                                            </span>
                                            <div className="mt-3 flex items-center gap-2 text-xs">
                                                <span className="px-2 py-0.5 rounded-full bg-[#E5DDCF] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] font-bold">
                                                    {node.count} tasks
                                                </span>
                                            </div>
                                            <span className="text-[11px] text-[#777367] dark:text-[#A8A295] mt-1">
                                                Avg stay: <strong className="text-[#29291F] dark:text-[#F5F1E9]">{node.avgStayHours}</strong>
                                            </span>
                                        </div>

                                        {index < nodes.length - 1 && (
                                            <div className="flex flex-col items-center text-slate-400 dark:text-slate-600 px-1">
                                                <ArrowRight size={22} className="text-primary-500" />
                                                <span className="text-[10px] font-bold text-slate-400 mt-0.5">
                                                    {edges[index]?.avgDurationHours || 'Direct'}
                                                </span>
                                            </div>
                                        )}
                                    </React.Fragment>
                                );
                            })
                            )}
                        </div>
                    </div>

                    {/* Edge Transition Details Table */}
                    <div className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] overflow-hidden shadow-warm-xs">
                        <div className="px-4 py-2.5 border-b border-[#E5DED2] dark:border-[#384232] bg-[#F5F1E9]/40 dark:bg-[#1E2419]/60 font-serif font-semibold text-sm text-[#29291F] dark:text-[#F5F1E9]">
                            Directly-Follows Transition Metrics
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-[#EEE8DD] dark:bg-[#1E2419] text-[#29291F] dark:text-[#D6CDBC] border-b border-[#D6CDBC] dark:border-[#384232] text-[10px] font-bold uppercase tracking-wider">
                                    <tr>
                                        <th className="py-2.5 px-4">From Stage</th>
                                        <th className="py-2.5 px-4">To Stage</th>
                                        <th className="py-2.5 px-4">Transitions Mined</th>
                                        <th className="py-2.5 px-4">Mean Latency</th>
                                        <th className="py-2.5 px-4">Flow Health</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#E5DED2]/70 dark:divide-[#384232]/70">
                                    {edges.map((e) => (
                                        <tr key={e.id} className="hover:bg-[#EEE8DD]/40 dark:hover:bg-[#1E2419]/50">
                                            <td className="py-2 px-4 font-bold text-[#29291F] dark:text-[#F5F1E9]">{e.source}</td>
                                            <td className="py-2 px-4 font-bold text-[#29291F] dark:text-[#F5F1E9]">{e.target}</td>
                                            <td className="py-2 px-4 font-semibold text-[#777367] dark:text-[#B8B3A7]">{e.count} occurrences</td>
                                            <td className="py-2 px-4 font-bold text-[#29291F] dark:text-[#F5F1E9]">{e.avgDurationHours}</td>
                                            <td className="py-2 px-4">
                                                <span className={cn(
                                                    "px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase",
                                                    e.isBottleneck && "bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300",
                                                    e.isRework && "bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300",
                                                    !e.isBottleneck && !e.isRework && "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                                                )}>
                                                    {e.isBottleneck ? 'Bottleneck' : e.isRework ? 'Rework Loop' : 'Optimal'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: Bottlenecks & Inefficiencies */}
            {activeTab === 'bottlenecks' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {bottlenecks.length === 0 ? (
                        <div className="col-span-full p-8 text-center text-xs font-semibold text-[#777367] bg-[#FBF9F5] dark:bg-[#252B20] rounded-xl border border-[#D6CDBC] dark:border-[#384232]">
                            No active bottlenecks detected across workflows.
                        </div>
                    ) : (
                        bottlenecks.map((btn) => (
                        <div key={btn.id} className="p-4 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs flex flex-col justify-between space-y-3">
                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <span className={cn(
                                        "px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                                        btn.severity === 'HIGH' ? "bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400" :
                                        btn.severity === 'MEDIUM' ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400" :
                                        "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                    )}>
                                        {btn.severity} SEVERITY
                                    </span>
                                    <span className="text-xs font-bold text-slate-500">
                                        Impact: {btn.impactHours}
                                    </span>
                                </div>
                                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                                    {btn.stage}
                                </h4>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                                    <strong className="text-slate-800 dark:text-slate-200">Root Cause:</strong> {btn.rootCause}
                                </p>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30">
                                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block mb-1">
                                    Automated Recommendation
                                </span>
                                <p className="text-xs text-indigo-900 dark:text-indigo-200 font-medium">
                                    {btn.recommendation}
                                </p>
                            </div>
                        </div>
                    ))
                    )}
                </div>
            )}

            {/* TAB 3: Process Variants */}
            {activeTab === 'variants' && (
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            Discovered Execution Variants
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Real paths through which tasks and employee work sessions traverse the lifecycle.
                        </p>
                    </div>

                    <div className="space-y-4">
                        {variants.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-400 font-medium">
                                No process variants recorded yet.
                            </div>
                        ) : (
                            variants.map((v, i) => (
                            <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                                        Variant {i + 1}: {v.name}
                                    </span>
                                    <div className="flex items-center gap-2 text-xs text-slate-500">
                                        <span>Traversed by {v.count} tasks</span>
                                        <span>•</span>
                                        <span>{v.percentage}% of total throughput</span>
                                    </div>
                                </div>
                                <div className="w-40 bg-slate-200 dark:bg-slate-700 rounded-full h-2.5 overflow-hidden">
                                    <div 
                                        className="bg-primary-600 h-2.5 rounded-full" 
                                        style={{ width: `${Math.max(v.percentage, 5)}%` }}
                                    />
                                </div>
                            </div>
                        ))
                        )}
                    </div>
                </div>
            )}

            {/* TAB 4: Application Handoff Topology */}
            {activeTab === 'apps' && (
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
                    <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            Application Handoff & Tool Hopping Patterns
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Mined directly from activity log time sequences showing tool context switching and multitasking friction.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {applicationHandoffs.length === 0 ? (
                            <div className="col-span-full p-8 text-center text-xs text-slate-400 font-medium bg-slate-50 dark:bg-slate-800/40 rounded-2xl">
                                No application handoffs recorded yet. Active tracking agent will map app context switches.
                            </div>
                        ) : (
                            applicationHandoffs.map((handoff, i) => (
                            <div key={i} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                <div>
                                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                                        {handoff.transition}
                                    </span>
                                    <span className="text-[11px] text-slate-500 mt-1 block">
                                        {handoff.frequency} switches observed
                                    </span>
                                </div>
                                <span className="px-2.5 py-1 rounded-xl bg-primary-100 dark:bg-violet-900/40 text-primary-700 dark:text-primary-300 font-black text-xs">
                                    {handoff.percentage}%
                                </span>
                            </div>
                        ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
