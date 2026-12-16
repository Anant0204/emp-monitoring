import React, { useState, useEffect } from 'react';
import {
    ChevronLeft,
    Save,
    RotateCcw,
    Info,
    CheckCircle2,
    LayoutDashboard,
    Building,
    PieChart
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useReportsStore } from '../../../store/reportsStore';
import { useAuthStore } from '../../../store/authStore';
import { cn } from '../../../utils/cn';

export function WorkloadDistributionSettings() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const { reportsSettings, updateWorkloadSettings, resetWorkloadSettings } = useReportsStore();

    const rolePath = role ? `/${role.toLowerCase()}` : '/admin';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };

    const [fromVal, setFromVal] = useState(reportsSettings.workloadDistribution.optimalFrom);
    const [toVal, setToVal] = useState(reportsSettings.workloadDistribution.optimalTo);
    const [showToast, setShowToast] = useState(false);

    // Sync local state with store when it changes (e.g., on reset)
    useEffect(() => {
        setFromVal(reportsSettings.workloadDistribution.optimalFrom);
        setToVal(reportsSettings.workloadDistribution.optimalTo);
    }, [reportsSettings.workloadDistribution.optimalFrom, reportsSettings.workloadDistribution.optimalTo]);

    const handleSave = () => {
        updateWorkloadSettings({
            optimalFrom: parseInt(fromVal),
            optimalTo: parseInt(toVal)
        });
        setShowToast(true);
        setTimeout(() => {
            setShowToast(false);
            navigate(`${rolePath}/reports/workload-distribution`);
        }, 2000);
    };

    const handleReset = () => {
        resetWorkloadSettings();
    };

    const handleFromChange = (e) => {
        const val = Math.min(parseInt(e.target.value) || 0, toVal - 1);
        setFromVal(Math.max(0, val));
    };

    const handleToChange = (e) => {
        const val = Math.max(parseInt(e.target.value) || 0, fromVal + 1);
        setToVal(Math.min(100, val));
    };

    const tabs = [
        { id: 'workload-distribution', label: 'Workload Distribution', icon: PieChart, path: `${rolePath}/settings/reports/workload-distribution` }
    ];

    const currentTab = 'workload-distribution';

    return (
        <div className="max-w-4xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <button
                        onClick={handleBack}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-all active:scale-95 shadow-sm cursor-pointer"
                    >
                        <ChevronLeft size={16} />
                    </button>
                    <div>
                        <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">
                            <span className="hover:text-slate-600 transition-colors cursor-pointer" onClick={() => navigate(`${rolePath}/settings`)}>Settings</span>
                            <span>/</span>
                            <span className="text-primary-600">Reports</span>
                        </nav>
                        <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">Configuration</h1>
                    </div>
                </div>
            </div>

            {/* Enterprise Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/50 rounded-xl w-fit border border-slate-200 dark:border-slate-800">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => navigate(tab.path)}
                        className={cn(
                            "flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-bold text-[11px] uppercase tracking-wider transition-all cursor-pointer",
                            currentTab === tab.id
                                ? "bg-white dark:bg-slate-800 text-primary-600 shadow-sm ring-1 ring-slate-200 dark:ring-slate-700"
                                : "text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        )}
                    >
                        <tab.icon size={13} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Main Content */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden relative">
                <div className="p-5 md:p-6 relative z-10">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-primary-50 dark:bg-primary-500/10 flex items-center justify-center text-primary-600 dark:text-primary-400">
                                <LayoutDashboard size={18} />
                            </div>
                            <div>
                                <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight">Optimal Range</h3>
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Define employee productivity thresholds</p>
                            </div>
                        </div>
                        <div className="group relative">
                            <Info size={16} className="text-slate-300 hover:text-primary-500 transition-colors cursor-help" />
                            <div className="absolute right-0 bottom-full mb-2 w-60 p-3 bg-slate-900 text-white text-[10px] font-semibold leading-relaxed rounded-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all shadow-xl border border-slate-800 z-50">
                                Employees within this range follow an "Optimal" workload. Below is "Underloaded", above is "Overloaded".
                            </div>
                        </div>
                    </div>

                    {/* Dual Slider Logic (Simulation with dual range inputs) */}
                    <div className="mb-6">
                        <div className="relative h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full mb-5">
                            {/* Active range indicator */}
                            <div
                                className="absolute h-full bg-primary-500 rounded-full transition-all duration-300"
                                style={{
                                    left: `${fromVal}%`,
                                    right: `${100 - toVal}%`
                                }}
                            />

                            {/* Range Inputs Wrapper */}
                            <div className="absolute inset-0 pointer-events-none">
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={fromVal}
                                    onChange={handleFromChange}
                                    className="absolute inset-0 w-full h-2 appearance-none bg-transparent pointer-events-auto cursor-pointer custom-range-thumb z-20"
                                />
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={toVal}
                                    onChange={handleToChange}
                                    className="absolute inset-0 w-full h-2 appearance-none bg-transparent pointer-events-auto cursor-pointer custom-range-thumb z-20"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 ml-0.5">From %</label>
                                <div className="relative group">
                                    <input
                                        type="number"
                                        min="0"
                                        max={toVal - 1}
                                        value={fromVal}
                                        onChange={handleFromChange}
                                        className="w-full h-11 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 font-bold text-base text-slate-900 dark:text-white focus:border-primary-500 outline-none transition-all"
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">%</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 ml-0.5">To %</label>
                                <div className="relative group">
                                    <input
                                        type="number"
                                        min={fromVal + 1}
                                        max="100"
                                        value={toVal}
                                        onChange={handleToChange}
                                        className="w-full h-11 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 font-bold text-base text-slate-900 dark:text-white focus:border-primary-500 outline-none transition-all"
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">%</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <button
                            onClick={handleSave}
                            className="h-9 flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-primary-700 transition-all shadow-sm active:scale-95 cursor-pointer"
                        >
                            <Save size={14} />
                            Save Changes
                        </button>
                        <button
                            onClick={handleReset}
                            className="h-9 w-full sm:w-auto px-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                        >
                            <RotateCcw size={14} />
                            Reset
                        </button>
                    </div>
                </div>

                {/* Learn More Footer */}
                <div className="bg-slate-50 dark:bg-slate-800/50 px-5 py-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Enterprise Reporting v2.4</p>
                    <button className="text-[10px] font-bold text-primary-600 hover:text-primary-700 uppercase tracking-wider transition-colors cursor-pointer">Learn about capacity planning →</button>
                </div>
            </div>

            {/* Success Toast */}
            {showToast && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[100] animate-in fade-in slide-in-from-bottom-5 duration-300">
                    <div className="bg-emerald-500 text-white px-8 py-4 rounded-full shadow-2xl flex items-center gap-3 font-black text-sm uppercase tracking-widest">
                        <CheckCircle2 size={20} />
                        Settings Updated Successfully
                    </div>
                </div>
            )}

            {/* Injected Styles for Slider */}
            <style dangerouslySetInnerHTML={{
                __html: `
                .custom-range-thumb::-webkit-slider-thumb {
                    appearance: none;
                    width: 24px;
                    height: 24px;
                    background: white;
                    border: 4px solid #3b82f6;
                    border-radius: 50%;
                    cursor: pointer;
                    box-shadow: 0 4px 10px rgba(59,130,246,0.3);
                    transition: all 0.2s;
                }
                .custom-range-thumb::-webkit-slider-thumb:hover {
                    transform: scale(1.1);
                    box-shadow: 0 6px 15px rgba(59,130,246,0.4);
                }
            `}} />
        </div>
    );
}
