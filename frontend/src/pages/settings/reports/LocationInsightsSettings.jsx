import React, { useState, useEffect, useRef } from 'react';
import {
    ChevronLeft,
    Plus,
    Upload,
    LocateFixed,
    Trash2,
    MapPin,
    Building2,
    Home,
    Share2,
    CheckCircle2,
    Search,
    ChevronDown,
    LayoutDashboard,
    PieChart,
    Building
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLocationStore } from '../../../store/locationStore';
import { useAuthStore } from '../../../store/authStore';
import { AddLocationModal } from '../../../components/modals/AddLocationModal';
import { cn } from '../../../utils/cn';

export function LocationInsightsSettings() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const routerLocation = useLocation();
    const { locationSettings, updateThreshold, importLocations, addLocation, deleteLocation, toggleAutoDetection } = useLocationStore();

    const rolePath = role ? `/${role.toLowerCase()}` : '/admin';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [showToast, setShowToast] = useState(false);
    const [toastMsg, setToastMsg] = useState('');

    const dropdownRef = useRef(null);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const triggerToast = (msg) => {
        setToastMsg(msg);
        setShowToast(true);
        setTimeout(() => setShowToast(false), 3000);
    };

    const handleAutoDetect = () => {
        if ("geolocation" in navigator) {
            triggerToast('Detecting location...');
            navigator.geolocation.getCurrentPosition((position) => {
                const newLoc = {
                    name: `Detected Office (${new Date().toLocaleDateString()})`,
                    type: 'Office',
                    address: 'Auto-detected Coordinate',
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                    attendanceThreshold: 4
                };
                addLocation(newLoc);
                triggerToast('New Location Auto-created');
            }, (error) => {
                triggerToast('Location access denied or unavailable. Please configure manually.');
            });
        }
    };

    const tabs = [
        { id: 'location-insights', label: 'Location Insights', icon: Building, path: `${rolePath}/settings/reports/location-insights` },
        { id: 'workload-distribution', label: 'Workload Distribution', icon: PieChart, path: `${rolePath}/settings/reports/workload-distribution` }
    ];

    const currentTab = routerLocation.pathname.includes('workload-distribution') ? 'workload-distribution' : 'location-insights';

    return (
        <div className="max-w-5xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-14">
            {/* Header / Breadcrumb */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <button
                        onClick={handleBack}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-all shadow-sm cursor-pointer"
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

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setIsAddModalOpen(true)}
                        className="h-8 px-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-lg font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 hover:opacity-90 active:scale-95 transition-all shadow-sm cursor-pointer"
                    >
                        <Plus size={13} />
                        Add Location
                    </button>

                    <button
                        onClick={handleAutoDetect}
                        className="h-8 px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 rounded-lg font-bold text-[11px] uppercase tracking-wider flex items-center gap-1.5 hover:border-primary-500 hover:text-primary-600 transition-all active:scale-95 cursor-pointer"
                    >
                        <LocateFixed size={13} />
                        Auto-detection
                    </button>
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

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Left: Configuration Form & List */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden relative">
                        <div className="p-5 relative z-10">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">Active Office Locations</h3>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50 dark:bg-slate-800 px-3 py-1 rounded-full">
                                    {locationSettings.locations.length} Total
                                </div>
                            </div>

                            <div className="space-y-3">
                                {locationSettings.locations.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-xl">
                                        <div className="h-11 w-11 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-2.5">
                                            <MapPin size={20} className="text-slate-300" />
                                        </div>
                                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">No locations configured yet</p>
                                    </div>
                                ) : (
                                    locationSettings.locations.map((loc) => (
                                        <div key={loc.id} className="group flex items-center justify-between p-3.5 bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-primary-500/30 transition-all">
                                            <div className="flex items-center gap-3.5">
                                                <div className="h-9 w-9 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center text-primary-600 shadow-sm">
                                                    {loc.type === 'Office' ? <Building2 size={16} /> : loc.type === 'Remote' ? <Home size={16} /> : <Share2 size={16} />}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight">{loc.name}</p>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-[10px] font-bold text-primary-500 uppercase">{loc.type}</span>
                                                        <span className="h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                                                        <span className="text-[10px] font-semibold text-slate-400 truncate max-w-[200px]">{loc.address}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="text-right">
                                                    <p className="text-xs font-black text-slate-900 dark:text-white">{loc.attendanceThreshold}h</p>
                                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Threshold</p>
                                                </div>
                                                <button
                                                    onClick={() => deleteLocation(loc.id)}
                                                    className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-300 hover:text-red-500 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 opacity-0 group-hover:opacity-100 transition-all active:scale-95 cursor-pointer"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right: Global Settings & Info */}
                <div className="space-y-4">
                    <div className="bg-slate-900 rounded-2xl p-5 text-white relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary-500/20 blur-2xl -mr-10 -mt-10 rounded-full" />

                        <h3 className="text-xs font-black uppercase tracking-widest text-primary-400 mb-4 flex items-center gap-2">
                            <LayoutDashboard size={14} />
                            Universal Settings
                        </h3>

                        <div className="space-y-4">
                            {/* Threshold Control */}
                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block ml-0.5">Default Attendance Threshold</label>
                                <div className="flex items-center gap-3">
                                    <div className="flex-1 relative">
                                        <input
                                            type="number"
                                            value={locationSettings.attendanceThreshold}
                                            onChange={(e) => updateThreshold(parseFloat(e.target.value) || 0)}
                                            className="w-full h-10 bg-white/5 border border-white/15 rounded-xl px-4 text-sm font-bold text-white focus:border-primary-500 outline-none transition-all"
                                        />
                                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 text-xs font-bold">HRS</span>
                                    </div>
                                </div>
                            </div>

                            {/* Auto Detection Toggle */}
                            <div className="flex items-center justify-between p-3.5 bg-white/5 rounded-xl border border-white/10">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-tight">Geo-Detection</p>
                                    <p className="text-[10px] font-medium text-slate-400 mt-0.5">Automatic office binding</p>
                                </div>
                                <button
                                    onClick={toggleAutoDetection}
                                    className={cn(
                                        "w-10 h-5 rounded-full relative transition-all duration-300 cursor-pointer",
                                        locationSettings.autoDetectionEnabled ? "bg-primary-500 shadow-[0_0_12px_rgba(59,130,246,0.4)]" : "bg-white/20"
                                    )}
                                >
                                    <div className={cn(
                                        "absolute top-0.5 h-4 w-4 bg-white rounded-full transition-all duration-300 shadow-sm",
                                        locationSettings.autoDetectionEnabled ? "left-5" : "left-0.5"
                                    )} />
                                </button>
                            </div>

                            {/* Help Box */}
                            <div className="p-3.5 bg-primary-500/10 rounded-xl border border-primary-500/20">
                                <p className="text-[10px] font-medium text-primary-200 leading-relaxed">
                                    Enterprise locations allow you to filter reports by physical work zones. Thresholds determine compliance metrics in the Location Insights dashboard.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Success Toast */}
            {showToast && (
                <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[100] animate-in fade-in slide-in-from-bottom-5 duration-300">
                    <div className="bg-emerald-500 text-white px-8 py-4 rounded-full shadow-2xl flex items-center gap-3 font-black text-sm uppercase tracking-widest">
                        <CheckCircle2 size={20} />
                        {toastMsg}
                    </div>
                </div>
            )}

            <AddLocationModal
                isOpen={isAddModalOpen}
                onClose={() => {
                    setIsAddModalOpen(false);
                    triggerToast('New Location Added Successfully');
                }}
            />
        </div>
    );
}
