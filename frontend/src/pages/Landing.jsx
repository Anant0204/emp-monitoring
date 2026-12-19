import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
    Sparkles, LogIn, ArrowRight, Zap, CalendarCheck, CheckSquare,
    Wallet, BarChart3, Bell, Shield, Users, User, UserPlus,
    Activity, Lock, Monitor, FileText, Mail, Sun, Moon, Phone, MapPin
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useTheme } from '../hooks/useTheme';
import { Login } from './Login';

const NAME = 'Employee Monitoring System';
// Put your logo image at frontend/public/landing-logo.jpeg. Until then the small icon shows.
const LOGO_SRC = '/landing-logo.jpeg';

// Only what the product really does
const FEATURES = [
    { icon: Zap, title: 'Live monitoring', text: 'See who is working right now, with activity and screenshots.' },
    { icon: CalendarCheck, title: 'Time & attendance', text: 'Monthly attendance, leave requests, holidays and month lock.' },
    { icon: CheckSquare, title: 'Tasks & projects', text: 'Assign work, track task time and follow progress.' },
    { icon: Wallet, title: 'Payroll', text: 'Monthly salary, PF and ESIC rules, payslips for every employee.' },
    { icon: BarChart3, title: 'Reports & productivity', text: 'Work type, apps used and workload in simple reports.' },
    { icon: Bell, title: 'Alerts', text: 'Get notified about attendance and security events.' }
];

const ROLES = [
    { icon: Shield, title: 'Admin', text: 'Sets up the company, salaries and rules, and locks each month.' },
    { icon: Users, title: 'Manager', text: 'Follows the team, approves leave and timesheets.' },
    { icon: User, title: 'Employee', text: 'Tracks time, works on tasks, applies for leave and reads own payslip.' }
];

const STEPS = [
    { n: '01', icon: UserPlus, title: 'Add your team', text: 'Create employees and teams, set salary details.' },
    { n: '02', icon: Activity, title: 'Track the work', text: 'Time, attendance, tasks and activity are recorded.' },
    { n: '03', icon: Lock, title: 'Close the month', text: 'Lock attendance, finalize payslips and share them.' }
];

function Brand({ light = false }) {
    const [logoFailed, setLogoFailed] = useState(false);
    return (
        <div className="flex items-center gap-2.5">
            {logoFailed ? (
                <div className="h-9 w-9 rounded-xl bg-[#30382B] border border-[#B9955B]/30 text-[#D3B98D] flex items-center justify-center shadow-sm shrink-0">
                    <Sparkles size={17} />
                </div>
            ) : (
                <img src={LOGO_SRC} alt="" onError={() => setLogoFailed(true)} className="h-9 w-auto max-w-[120px] object-contain rounded-lg shrink-0" />
            )}
            <span className={`text-sm sm:text-base font-extrabold tracking-tight ${light ? 'text-[#FDFBF7]' : 'text-[#29291F] dark:text-[#F5F1E9]'}`}>
                {NAME}
            </span>
        </div>
    );
}

const SHOWCASE_PILLARS = [
    {
        id: 'monitoring',
        icon: Monitor,
        badge: 'Real-Time Visibility',
        title: 'Live Employee Monitoring',
        description: 'Real-time activity visibility, active application tracking, and automated work screenshots across teams.',
        highlights: ['Live Status', 'App & URL Logs', 'Auto Screenshots']
    },
    {
        id: 'attendance',
        icon: CalendarCheck,
        badge: 'Attendance & Leave',
        title: 'Time & Attendance Management',
        description: 'Monthly attendance sheets, leave approvals, holiday calendars, and one-click month-end locking.',
        highlights: ['Monthly Sheet', 'Leave & Holidays', 'Month Lock']
    },
    {
        id: 'payroll',
        icon: Wallet,
        badge: 'Salary & Compliance',
        title: 'Payroll Management',
        description: 'Configurable monthly salary structures, PF & ESIC compliance rules, and itemized PDF & email payslips.',
        highlights: ['Salary Structure', 'PF & ESIC Rules', 'PDF & Email Slips']
    }
];

function ProductShowcase() {
    const [activeId, setActiveId] = useState('monitoring');
    const active = SHOWCASE_PILLARS.find(p => p.id === activeId) || SHOWCASE_PILLARS[0];

    return (
        <div className="relative mx-auto w-full rounded-2xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] p-4 sm:p-6 shadow-[0_24px_60px_-15px_rgba(48,56,43,0.16)] text-left">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-5 items-stretch">
                {/* Left: 3 Core Capability Selector Cards */}
                <div className="flex flex-col justify-between gap-2.5">
                    {SHOWCASE_PILLARS.map((item, idx) => {
                        const Icon = item.icon;
                        const isActive = item.id === activeId;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveId(item.id)}
                                className={`group w-full rounded-xl border p-3.5 sm:p-4 text-left transition-all cursor-pointer ${
                                    isActive
                                        ? 'bg-[#30382B] border-[#B9955B]/60 text-[#FDFBF7] shadow-warm-md'
                                        : 'bg-[#F5F1E9]/70 dark:bg-[#161C14] border-[#E5DED2] dark:border-[#323B2D] text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B]/50'
                                }`}
                            >
                                <div className="flex items-start gap-3">
                                    <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                        isActive
                                            ? 'bg-[#B9955B] text-[#161C14]'
                                            : 'bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D]'
                                    }`}>
                                        <Icon size={17} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className={`text-[10px] font-bold uppercase tracking-wider ${isActive ? 'text-[#D3B98D]' : 'text-[#B9955B]'}`}>
                                                0{idx + 1} · {item.badge}
                                            </span>
                                        </div>
                                        <h3 className="mt-0.5 text-sm font-bold leading-snug">{item.title}</h3>
                                        <p className={`mt-1 text-xs leading-relaxed ${isActive ? 'text-[#D5D0C5]' : 'text-[#5C584D] dark:text-[#B8B3A7]'}`}>
                                            {item.description}
                                        </p>
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Right: Layered Minimal UI Illustration */}
                <div className="relative rounded-xl border border-[#384232] bg-gradient-to-br from-[#1C2318] via-[#161C14] to-[#11160F] p-5 sm:p-6 flex flex-col justify-between overflow-hidden min-h-[300px]">
                    {/* Subtle ambient gold glow */}
                    <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#B9955B]/15 blur-3xl" />

                    {/* Top Bar */}
                    <div className="relative flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[#D3B98D]" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5F1E9]">{active.title}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {active.highlights.map((h) => (
                                <span key={h} className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[9px] font-semibold text-[#D3B98D]">
                                    {h}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* Minimal Layered Visual Illustration per Pillar */}
                    <div className="relative my-auto py-5">
                        {activeId === 'monitoring' && (
                            <div className="space-y-3 animate-fade-in">
                                {/* Layered Activity Stream Illustration */}
                                <div className="rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                                    <div className="flex items-center justify-between mb-2.5">
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                            <Activity size={12} /> Active Work Timeline
                                        </span>
                                        <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-400">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live
                                        </span>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden flex gap-1">
                                            <div className="h-full w-2/5 rounded-full bg-emerald-500/75" />
                                            <div className="h-full w-1/4 rounded-full bg-[#B9955B]/80" />
                                            <div className="h-full w-1/5 rounded-full bg-emerald-500/60" />
                                        </div>
                                        <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden flex gap-1">
                                            <div className="h-full w-1/3 rounded-full bg-emerald-500/70" />
                                            <div className="h-full w-1/6 rounded-full bg-white/15" />
                                            <div className="h-full w-2/5 rounded-full bg-[#B9955B]/75" />
                                        </div>
                                    </div>
                                </div>

                                {/* Layered Screenshot Grid Cards */}
                                <div className="grid grid-cols-3 gap-2.5">
                                    {[1, 2, 3].map((slot) => (
                                        <div key={slot} className="rounded-lg border border-white/10 bg-[#1B2218] p-2.5 space-y-2">
                                            <div className="h-10 rounded bg-white/[0.04] border border-white/5 flex items-center justify-center text-[#D3B98D]/60">
                                                <Monitor size={15} />
                                            </div>
                                            <div className="space-y-1">
                                                <div className="h-1.5 w-3/4 rounded bg-white/15" />
                                                <div className="h-1.5 w-1/2 rounded bg-white/10" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeId === 'attendance' && (
                            <div className="space-y-3 animate-fade-in">
                                {/* Layered Attendance Grid Illustration */}
                                <div className="rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                            <CalendarCheck size={12} /> Monthly Attendance Matrix
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06] text-[9px] font-bold text-[#F5F1E9]">
                                            <Lock size={10} className="text-[#D3B98D]" /> Month Lock
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-7 gap-1.5">
                                        {['P', 'P', '½', 'P', 'P', 'W', 'W', 'P', 'L', 'P', 'P', 'H', 'W', 'W'].map((code, idx) => (
                                            <div
                                                key={idx}
                                                className={`h-7 rounded-md border border-white/10 bg-[#181F15] flex items-center justify-center text-[10px] font-extrabold ${
                                                    code === 'P' ? 'text-emerald-400' :
                                                    code === '½' ? 'text-amber-400' :
                                                    code === 'L' ? 'text-violet-400' :
                                                    code === 'H' ? 'text-sky-400' :
                                                    'text-slate-500'
                                                }`}
                                            >
                                                {code}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Status Legend Pills */}
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1B2218] px-3 py-2 text-[10px] font-semibold text-[#D5D0C5]">
                                    <span className="text-emerald-400">● Present</span>
                                    <span className="text-amber-400">● Half Day</span>
                                    <span className="text-violet-400">● Leave</span>
                                    <span className="text-sky-400">● Holiday</span>
                                    <span className="text-slate-400">● Weekly Off</span>
                                </div>
                            </div>
                        )}

                        {activeId === 'payroll' && (
                            <div className="space-y-3 animate-fade-in">
                                {/* Layered Payslip Document Illustration */}
                                <div className="rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg space-y-2.5">
                                    <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                            <FileText size={12} /> Itemized Payslip Structure
                                        </span>
                                        <div className="flex items-center gap-1.5 text-[#D3B98D]">
                                            <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[9px] font-bold">PDF</span>
                                            <Mail size={12} />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 space-y-1.5">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">Earnings</p>
                                            <div className="h-1.5 w-4/5 rounded bg-emerald-400/40" />
                                            <div className="h-1.5 w-3/5 rounded bg-emerald-400/30" />
                                            <div className="h-1.5 w-2/3 rounded bg-emerald-400/25" />
                                        </div>
                                        <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 space-y-1.5">
                                            <p className="text-[9px] font-bold uppercase tracking-wider text-rose-300">Deductions</p>
                                            <div className="h-1.5 w-3/4 rounded bg-rose-400/40" />
                                            <div className="h-1.5 w-1/2 rounded bg-rose-400/30" />
                                            <div className="h-1.5 w-2/5 rounded bg-rose-400/25" />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1B2218] px-3 py-2 text-[10px] font-semibold text-[#D5D0C5]">
                                    <span>Basic · HRA · Allowances</span>
                                    <span className="text-[#D3B98D]">PF · ESIC · Prof. Tax · TDS</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Bottom Caption */}
                    <div className="relative pt-3 border-t border-white/10 flex items-center justify-between text-[10px] text-[#B8B3A7]">
                        <span>Unified Admin, Manager &amp; Employee Workflow</span>
                        <span className="font-bold text-[#D3B98D]">Select a capability ←</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// openLogin: the /login address opens this page with the login form already showing
export function Landing({ openLogin = false }) {
    const { isAuthenticated, role } = useAuthStore();
    const { theme, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [showLogin, setShowLogin] = useState(openLogin);
    const closeLogin = () => {
        setShowLogin(false);
        if (openLogin) navigate('/', { replace: true });
    };

    // A person who is already signed in goes straight to their dashboard
    if (isAuthenticated && role && !showLogin) {
        return <Navigate to={`/${role.toLowerCase()}`} replace />;
    }

    return (
        <div className="min-h-screen w-full bg-[#F5F1E9] dark:bg-[#1A1F18] text-[#29291F] dark:text-[#F5F1E9] selection:bg-[#B9955B]/25">
            {/* Navbar */}
            <header className="sticky top-0 z-20 border-b border-[#E5DED2] dark:border-[#323B2D] bg-[#F5F1E9]/90 dark:bg-[#1A1F18]/90 backdrop-blur-md">
                <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Brand />
                    <nav className="hidden md:flex items-center gap-7 text-xs font-bold uppercase tracking-wider text-[#5C584D] dark:text-[#B8B3A7]">
                        <a href="#features" className="hover:text-[#B9955B] transition-colors">Features</a>
                        <a href="#how-it-works" className="hover:text-[#B9955B] transition-colors">How it works</a>
                        <a href="#roles" className="hover:text-[#B9955B] transition-colors">Roles</a>
                    </nav>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#777367] hover:bg-[#EEE8DD] hover:text-[#29291F] dark:text-[#B8B3A7] dark:hover:bg-[#283025] transition-all active:scale-95 cursor-pointer"
                            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        >
                            {theme === 'dark' ? <Sun size={18} className="text-[#D3B98D]" /> : <Moon size={18} className="text-[#777367]" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowLogin(true)}
                            className="h-9 px-4 sm:px-5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-warm-xs transition-all active:scale-95 cursor-pointer"
                        >
                            <LogIn size={14} className="text-[#D3B98D]" />
                            Login
                        </button>
                    </div>
                </div>
            </header>

            <main>
                {/* Hero */}
                <section className="relative overflow-hidden">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(185,149,91,0.12),transparent_70%)]" />
                    <div className="relative max-w-[1380px] mx-auto px-4 sm:px-6 pt-8 sm:pt-11 pb-8 sm:pb-10 text-center animate-fade-in">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#252B20] text-[10px] font-bold tracking-[0.2em] uppercase text-[#A17D45] dark:text-[#D3B98D] shadow-warm-xs">
                            <Sparkles size={11} />
                            <span>{NAME}</span>
                        </div>

                        <h1 className="mt-3.5 font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-[1.12] max-w-3xl mx-auto text-[#29291F] dark:text-[#F5F1E9]">
                            Track Work, Manage Attendance and Run Payroll in One Place.
                        </h1>

                        <p className="mt-3 text-sm sm:text-base text-[#5C584D] dark:text-[#B8B3A7] max-w-xl mx-auto leading-relaxed">
                            One simple workspace for admins, managers and employees.
                        </p>

                        <div className="mt-5 flex items-center justify-center">
                            <a
                                href="#features"
                                className="h-10 px-5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#252B20] text-xs sm:text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] inline-flex items-center gap-2 transition-all"
                            >
                                Explore features
                                <ArrowRight size={14} className="text-[#B9955B]" />
                            </a>
                        </div>

                        <div className="mt-7 animate-slide-up">
                            <ProductShowcase />
                        </div>
                    </div>
                </section>

                {/* Features */}
                <section id="features" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
                    <div className="text-center max-w-xl mx-auto">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Platform Capabilities</p>
                        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">What you can do</h2>
                    </div>

                    <style>{`
                        @keyframes landing-marquee-rtl {
                            0% { transform: translateX(0); }
                            100% { transform: translateX(-50%); }
                        }
                        .landing-marquee-track {
                            animation: landing-marquee-rtl 28s linear infinite;
                        }
                        .landing-marquee-track:hover {
                            animation-play-state: paused;
                        }
                    `}</style>

                    <div className="relative mt-6 overflow-hidden">
                        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[#F5F1E9] dark:from-[#1A1F18] to-transparent" />
                        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#F5F1E9] dark:from-[#1A1F18] to-transparent" />

                        <div className="landing-marquee-track flex w-max gap-4 py-1">
                            {[...FEATURES, ...FEATURES].map(({ icon: Icon, title, text }, idx) => (
                                <div
                                    key={`${title}-${idx}`}
                                    className="group w-[280px] sm:w-[310px] shrink-0 rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-4.5 shadow-warm-xs hover:border-[#B9955B]/70 hover:-translate-y-0.5 hover:shadow-warm-md transition-all"
                                >
                                    <div className="h-9 w-9 rounded-xl bg-[#B9955B]/15 border border-[#B9955B]/25 text-[#A17D45] dark:text-[#D3B98D] flex items-center justify-center group-hover:bg-[#30382B] group-hover:text-[#D3B98D] transition-colors">
                                        <Icon size={17} />
                                    </div>
                                    <h3 className="mt-3 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* How it works */}
                <section id="how-it-works" className="border-y border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#161C14]">
                    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
                        <div className="text-center max-w-xl mx-auto">
                            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Simple Workflow</p>
                            <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">How it works</h2>
                        </div>

                        <div className="relative mt-7 grid gap-5 sm:grid-cols-3">
                            {/* Connector line on desktop */}
                            <div className="hidden sm:block absolute top-6 left-[18%] right-[18%] h-px bg-[#D6CDBC] dark:bg-[#384232]" />
                            {STEPS.map(({ n, icon: Icon, title, text }) => (
                                <div key={n} className="relative flex flex-col items-center text-center px-2">
                                    <div className="relative z-10 h-12 w-12 rounded-xl bg-[#30382B] border border-[#B9955B]/40 text-[#D3B98D] flex items-center justify-center shadow-warm-sm">
                                        <Icon size={18} />
                                        <span className="absolute -top-2 -right-2 h-5 min-w-[20px] px-1 rounded-full bg-[#B9955B] text-[#161C14] text-[10px] font-extrabold flex items-center justify-center">
                                            {n}
                                        </span>
                                    </div>
                                    <h3 className="mt-3 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7] max-w-[230px]">{text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Roles */}
                <section id="roles" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
                    <div className="text-center max-w-xl mx-auto">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Access &amp; Accountability</p>
                        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">Made for every role</h2>
                    </div>

                    <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        {ROLES.map(({ icon: Icon, title, text }) => (
                            <div
                                key={title}
                                className="rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-5 text-center shadow-warm-xs hover:border-[#B9955B]/70 hover:shadow-warm-md transition-all"
                            >
                                <div className="mx-auto h-10 w-10 rounded-xl bg-[#30382B] text-[#D3B98D] border border-[#B9955B]/30 flex items-center justify-center shadow-xs">
                                    <Icon size={18} />
                                </div>
                                <h3 className="mt-3 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                            </div>
                        ))}
                    </div>

                    {/* Final Login CTA */}
                    <div className="mt-8 rounded-2xl border border-[#384232] bg-[#30382B] text-[#FDFBF7] px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-warm-lg">
                        <div className="text-center sm:text-left">
                            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D3B98D]">Get Started</p>
                            <h3 className="mt-0.5 font-serif text-lg sm:text-xl font-bold">Ready to open your workspace?</h3>
                            <p className="mt-0.5 text-xs text-[#D5D0C5]">Sign in as Admin, Manager or Employee to continue.</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowLogin(true)}
                            className="h-10 px-5 rounded-xl bg-[#B9955B] hover:bg-[#C9A96E] text-[#161C14] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-md transition-all active:scale-95 shrink-0 cursor-pointer"
                        >
                            <LogIn size={15} />
                            Login to Workspace
                        </button>
                    </div>
                </section>
            </main>

            <footer className="border-t border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#161C14]">
                <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5 flex flex-col md:flex-row items-center justify-between gap-4">
                    <Brand />
                    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#5C584D] dark:text-[#B8B3A7]">
                        <a href="mailto:info@kiaantechnology.com" className="inline-flex items-center gap-1.5 hover:text-[#B9955B] transition-colors">
                            <Mail size={13} className="text-[#B9955B]" />
                            <span>info@kiaantechnology.com</span>
                        </a>
                        <a href="tel:+919752100980" className="inline-flex items-center gap-1.5 hover:text-[#B9955B] transition-colors">
                            <Phone size={13} className="text-[#B9955B]" />
                            <span>+91 97521 00980</span>
                        </a>
                        <span className="inline-flex items-center gap-1.5">
                            <MapPin size={13} className="text-[#B9955B]" />
                            <span>Indore, MP, India</span>
                        </span>
                    </div>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                        &copy; {new Date().getFullYear()} {NAME}
                    </p>
                </div>
            </footer>

            {showLogin && <Login onClose={closeLogin} />}
        </div>
    );
}

export default Landing;
