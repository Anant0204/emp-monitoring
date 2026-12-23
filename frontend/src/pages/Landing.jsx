import { useState, useEffect, useRef } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
    Sparkles, LogIn, ArrowRight, Zap, CalendarCheck, CheckSquare,
    Wallet, BarChart3, Bell, Shield, Users, User, UserPlus,
    Activity, Lock, Monitor, FileText, Mail, Sun, Moon, Phone, MapPin,
    Kanban, TrendingUp, CheckCircle2, Layers
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useTheme } from '../hooks/useTheme';
import { Login } from './Login';

const NAME = 'Employee Monitoring System';
const LOGO_SRC = '/landing-logo.jpeg';

const SHOWCASE_PILLARS = [
    {
        id: 'monitoring',
        icon: Monitor,
        eyebrow: '01 · Real-Time Visibility',
        title: 'Live Employee Monitoring',
        description: 'Follow active work across teams with real-time status, application tracking, and periodic screenshots.',
        bullets: [
            'Employee activity',
            'Application and website usage',
            'Screenshots',
            'Real-time insights'
        ]
    },
    {
        id: 'attendance',
        icon: CalendarCheck,
        eyebrow: '02 · Workforce Presence',
        title: 'Time & Attendance',
        description: 'Track daily presence, manage leave approvals and holidays, and lock monthly attendance cleanly.',
        bullets: [
            'Monthly attendance',
            'Leave management',
            'Holidays',
            'Attendance reports'
        ]
    },
    {
        id: 'payroll',
        icon: Wallet,
        eyebrow: '03 · Salary & Compliance',
        title: 'Payroll Management',
        description: 'Configure monthly salary structures with earnings, statutory deductions, and itemized payslips.',
        bullets: [
            'Salary structure',
            'Earnings and deductions',
            'Payslip generation',
            'Payroll management'
        ]
    }
];

const CORE_FEATURES = [
    {
        icon: Zap,
        tag: 'Real-Time',
        title: 'Live Monitoring',
        text: 'See active employees, live work sessions, application usage, and automated screenshots in real time.'
    },
    {
        icon: CalendarCheck,
        tag: 'Presence',
        title: 'Time & Attendance',
        text: 'Maintain monthly attendance sheets, handle leave requests, configure holidays, and lock months.'
    },
    {
        icon: CheckSquare,
        tag: 'Execution',
        title: 'Tasks & Projects',
        text: 'Organize projects, assign tasks to team members, and track time spent against each deliverable.'
    },
    {
        icon: Kanban,
        tag: 'Boards',
        title: 'Kanban Task Management',
        text: 'Move tasks visually across workflow stages so managers and employees stay aligned on priorities.'
    },
    {
        icon: TrendingUp,
        tag: 'Efficiency',
        title: 'Employee Productivity',
        text: 'Understand active versus idle time and review daily work patterns across individuals and teams.'
    },
    {
        icon: BarChart3,
        tag: 'Insights',
        title: 'Reports & Analytics',
        text: 'Export structured attendance, workload, and productivity reports ready for operational review.'
    },
    {
        icon: Wallet,
        tag: 'Compensation',
        title: 'Payroll & Payslips',
        text: 'Define salary structures with PF and ESIC rules, approve timesheets, and generate itemized payslips.'
    },
    {
        icon: Bell,
        tag: 'Governance',
        title: 'Alerts & Notifications',
        text: 'Receive timely alerts for attendance exceptions, approval requests, and security events.'
    }
];

const WORKFLOW_STEPS = [
    { n: '01', icon: UserPlus, title: 'Add Employees and Teams', text: 'Create departments, onboard staff, and assign roles and salary structures.' },
    { n: '02', icon: Activity, title: 'Monitor Work and Attendance', text: 'Record daily clock-ins, live activity, screenshots, and leave requests.' },
    { n: '03', icon: Layers, title: 'Manage Projects and Tasks', text: 'Assign project deliverables and track task progress on Kanban boards.' },
    { n: '04', icon: BarChart3, title: 'Review Productivity and Reports', text: 'Evaluate time utilization, team workload, and attendance summaries.' },
    { n: '05', icon: Lock, title: 'Process Payroll and Payslips', text: 'Approve timesheets, lock the month, and generate PDF or email payslips.' }
];

const ROLES = [
    {
        icon: Shield,
        badge: 'Full Control',
        title: 'Admin',
        text: 'Manages the organization, employees, settings and payroll.'
    },
    {
        icon: Users,
        badge: 'Team Lead',
        title: 'Manager',
        text: 'Manages teams, tasks, attendance and approvals.'
    },
    {
        icon: User,
        badge: 'Workspace Member',
        title: 'Employee',
        text: 'Tracks work, updates tasks, manages attendance and views payslips.'
    }
];

function useReveal() {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.12 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return [ref, visible];
}

function RevealSection({ id, className = '', children }) {
    const [ref, visible] = useReveal();
    return (
        <section
            id={id}
            ref={ref}
            className={`transition-all duration-700 ease-out ${
                visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
            } ${className}`}
        >
            {children}
        </section>
    );
}

function Brand() {
    const [logoFailed, setLogoFailed] = useState(false);
    return (
        <div className="flex items-center gap-2.5">
            {logoFailed ? (
                <div className="h-9 w-9 rounded-xl bg-[#30382B] border border-[#B9955B]/35 text-[#D3B98D] flex items-center justify-center shadow-sm shrink-0">
                    <Sparkles size={17} />
                </div>
            ) : (
                <img
                    src={LOGO_SRC}
                    alt={NAME}
                    onError={() => setLogoFailed(true)}
                    className="h-9 w-auto max-w-[120px] object-contain rounded-lg shrink-0"
                />
            )}
            <span className="text-sm sm:text-base font-extrabold tracking-tight text-[#29291F] dark:text-[#F5F1E9]">
                {NAME}
            </span>
        </div>
    );
}

function ShowcaseVisual({ activeId }) {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => setTick((t) => (t + 1) % 6), 1400);
        return () => clearInterval(timer);
    }, []);

    return (
        <>
            <style>{`
                @keyframes live-scan {
                    0% { transform: translateY(-100%); opacity: 0; }
                    20% { opacity: 0.7; }
                    80% { opacity: 0.7; }
                    100% { transform: translateY(220%); opacity: 0; }
                }
                @keyframes live-shimmer {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(220%); }
                }
                .animate-live-scan {
                    animation: live-scan 2.8s ease-in-out infinite;
                }
                .animate-live-shimmer {
                    animation: live-shimmer 2.4s linear infinite;
                }
                .animate-hero-shimmer {
                    animation: live-shimmer 5s ease-in-out infinite;
                }
            `}</style>

            {activeId === 'monitoring' && (
                <div className="space-y-3 animate-fade-in">
                    <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                        <div className="flex items-center justify-between mb-2">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                <Activity size={12} className="animate-pulse" /> Employee Activity &amp; App Usage
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-bold text-emerald-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                                LIVE
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-[#D5D0C5] mb-2.5">
                            <span>Active: <strong className="text-emerald-400">18</strong></span>
                            <span>Idle: <strong className="text-amber-400">2</strong></span>
                            <span>Productivity: <strong className="text-[#D3B98D]">91%</strong></span>
                        </div>
                        <div className="space-y-2">
                            <div>
                                <div className="flex justify-between text-[9px] text-[#B8B3A7] mb-1">
                                    <span>VS Code · Development</span>
                                    <span className="text-emerald-400 font-bold">4h 20m</span>
                                </div>
                                <div className="relative h-2 w-full rounded-full bg-white/5 overflow-hidden flex gap-1">
                                    <div className="h-full rounded-full bg-emerald-500/80 transition-all duration-700" style={{ width: tick % 2 === 0 ? '54%' : '60%' }} />
                                    <div className="h-full w-1/5 rounded-full bg-[#B9955B]/85" />
                                    <div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-live-shimmer" />
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between text-[9px] text-[#B8B3A7] mb-1">
                                    <span>Figma &amp; Browser · Design / Docs</span>
                                    <span className="text-[#D3B98D] font-bold">2h 45m</span>
                                </div>
                                <div className="relative h-2 w-full rounded-full bg-white/5 overflow-hidden flex gap-1">
                                    <div className="h-full rounded-full bg-emerald-500/70 transition-all duration-700" style={{ width: tick % 2 === 0 ? '36%' : '42%' }} />
                                    <div className="h-full rounded-full bg-[#B9955B]/75 transition-all duration-700" style={{ width: tick % 2 === 0 ? '34%' : '28%' }} />
                                    <div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-live-shimmer" style={{ animationDelay: '0.8s' }} />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                        {[
                            { role: 'Frontend', app: 'VS Code', status: 'Active' },
                            { role: 'UI Design', app: 'Figma', status: 'Active' },
                            { role: 'QA Test', app: 'Postman', status: 'Idle 2m' }
                        ].map((scr, slot) => {
                            const isFocused = tick % 3 === slot;
                            return (
                                <div
                                    key={scr.role}
                                    className={`relative overflow-hidden rounded-lg border p-2.5 space-y-1.5 transition-all duration-500 ${
                                        isFocused
                                            ? 'border-[#B9955B]/70 bg-[#232B1F] shadow-[0_0_20px_rgba(185,149,91,0.2)] -translate-y-0.5'
                                            : 'border-white/10 bg-[#1B2218]'
                                    }`}
                                >
                                    <div className="relative h-12 rounded bg-[#11160F] border border-white/10 p-1.5 flex flex-col justify-between overflow-hidden">
                                        <div className="pointer-events-none absolute inset-x-0 h-5 bg-gradient-to-b from-transparent via-[#D3B98D]/20 to-transparent animate-live-scan" style={{ animationDelay: `${slot * 0.7}s` }} />
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1 text-[8px] font-bold text-emerald-400">
                                                <span className={`h-1.5 w-1.5 rounded-full ${isFocused ? 'bg-emerald-400 animate-ping' : 'bg-emerald-500/70'}`} />
                                                REC
                                            </span>
                                            <Monitor size={10} className={isFocused ? 'text-[#D3B98D]' : 'text-white/40'} />
                                        </div>
                                        <div className="text-[9px] font-bold text-[#F5F1E9] truncate">{scr.app}</div>
                                    </div>
                                    <div className="flex items-center justify-between text-[9px]">
                                        <span className="font-semibold text-[#D5D0C5] truncate">{scr.role}</span>
                                        <span className={scr.status === 'Active' ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>{scr.status}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {activeId === 'attendance' && (
                <div className="space-y-3 animate-fade-in">
                    <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                        <div className="flex items-center justify-between mb-2">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                <CalendarCheck size={12} /> Monthly Attendance Sheet
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06] text-[9px] font-bold text-[#F5F1E9]">
                                <Lock size={10} className="text-[#D3B98D] animate-pulse" /> Month Lock
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-[#D5D0C5] mb-2.5">
                            <span>Present: <strong className="text-emerald-400">22</strong></span>
                            <span>Half Day: <strong className="text-amber-400">1</strong></span>
                            <span>Leave: <strong className="text-violet-400">2</strong></span>
                            <span>Holiday: <strong className="text-sky-400">1</strong></span>
                        </div>
                        <div className="space-y-1.5">
                            {[
                                { label: 'Team A', pct: '96%', codes: ['P', 'P', '½', 'P', 'P', 'W', 'W'] },
                                { label: 'Team B', pct: '92%', codes: ['P', 'L', 'P', 'P', 'H', 'W', 'W'] }
                            ].map((row, rIdx) => (
                                <div key={row.label} className="grid grid-cols-[54px_repeat(7,1fr)_36px] items-center gap-1">
                                    <span className="text-[9px] font-bold text-[#D5D0C5]">{row.label}</span>
                                    {row.codes.map((code, idx) => {
                                        const wave = (tick * 2) % 7 === idx && rIdx === tick % 2;
                                        return (
                                            <div
                                                key={idx}
                                                className={`h-6 rounded border flex items-center justify-center text-[9px] font-extrabold transition-all duration-500 ${
                                                    wave ? 'border-[#D3B98D]/60 bg-[#2B3526] scale-105' : 'border-white/10 bg-[#181F15]'
                                                } ${
                                                    code === 'P' ? 'text-emerald-400' :
                                                    code === '½' ? 'text-amber-400' :
                                                    code === 'L' ? 'text-violet-400' :
                                                    code === 'H' ? 'text-sky-400' :
                                                    'text-slate-500'
                                                }`}
                                            >
                                                {code}
                                            </div>
                                        );
                                    })}
                                    <span className="text-right text-[9px] font-extrabold text-[#D3B98D] tabular-nums">{row.pct}</span>
                                </div>
                            ))}
                        </div>
                    </div>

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
                    <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg space-y-2.5">
                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                <FileText size={12} /> Itemized Payslip Structure
                            </span>
                            <div className="flex items-center gap-1.5 text-[#D3B98D]">
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold transition-colors duration-500 ${tick % 2 === 0 ? 'bg-[#B9955B] text-[#161C14]' : 'bg-white/[0.06]'}`}>PDF</span>
                                <Mail size={12} className={tick % 2 === 1 ? 'text-emerald-400 scale-110 transition-transform' : 'transition-transform'} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-[10px]">
                            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 space-y-1">
                                <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-300 mb-1">Earnings</p>
                                <div className="flex justify-between text-[#D5D0C5]"><span>Basic Salary</span><strong className="text-emerald-300 tabular-nums">₹50,000</strong></div>
                                <div className="flex justify-between text-[#D5D0C5]"><span>HRA</span><strong className="text-emerald-300 tabular-nums">₹20,000</strong></div>
                                <div className="flex justify-between text-[#D5D0C5]"><span>Allowances</span><strong className="text-emerald-300 tabular-nums">₹10,000</strong></div>
                            </div>
                            <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5 space-y-1">
                                <p className="text-[9px] font-bold uppercase tracking-wider text-rose-300 mb-1">Deductions</p>
                                <div className="flex justify-between text-[#D5D0C5]"><span>PF (12%)</span><strong className="text-rose-300 tabular-nums">₹1,800</strong></div>
                                <div className="flex justify-between text-[#D5D0C5]"><span>Prof. Tax</span><strong className="text-rose-300 tabular-nums">₹200</strong></div>
                                <div className="flex justify-between text-[#D5D0C5]"><span>TDS</span><strong className="text-rose-300 tabular-nums">₹5,000</strong></div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B9955B]/30 bg-[#1B2218] px-3 py-2 text-[10px] font-semibold text-[#D5D0C5]">
                        <span>Gross: <strong className="text-[#F5F1E9]">₹80,000</strong> · Deductions: <strong className="text-rose-300">₹7,000</strong></span>
                        <span className="text-emerald-400 font-extrabold">Net Pay: ₹73,000</span>
                    </div>
                </div>
            )}
        </>
    );
}

// openLogin: the /login address opens this page with the login form already showing
export function Landing({ openLogin = false }) {
    const { isAuthenticated, role } = useAuthStore();
    const { theme, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [showLogin, setShowLogin] = useState(openLogin);
    const [activePillar, setActivePillar] = useState('monitoring');
    const [activeStep, setActiveStep] = useState(null);
    const [heroTick, setHeroTick] = useState(0);

    useEffect(() => {
        const timer = setInterval(() => setHeroTick((t) => (t + 1) % 12), 2800);
        return () => clearInterval(timer);
    }, []);

    const closeLogin = () => {
        setShowLogin(false);
        if (openLogin) navigate('/', { replace: true });
    };

    if (isAuthenticated && role && !showLogin) {
        return <Navigate to={`/${role.toLowerCase()}`} replace />;
    }

    const currentPillar = SHOWCASE_PILLARS.find(p => p.id === activePillar) || SHOWCASE_PILLARS[0];

    return (
        <div className="min-h-screen w-full bg-[#F5F1E9] dark:bg-[#1A1F18] text-[#29291F] dark:text-[#F5F1E9] selection:bg-[#B9955B]/25">
            {/* Navbar */}
            <header className="sticky top-0 z-30 border-b border-[#E5DED2] dark:border-[#323B2D] bg-[#F5F1E9]/90 dark:bg-[#1A1F18]/90 backdrop-blur-md">
                <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                    <Brand />
                    <nav className="hidden md:flex items-center gap-7 text-xs font-bold uppercase tracking-wider text-[#5C584D] dark:text-[#B8B3A7]">
                        <a href="#showcase" className="hover:text-[#B9955B] transition-colors">Showcase</a>
                        <a href="#features" className="hover:text-[#B9955B] transition-colors">Features</a>
                        <a href="#workflow" className="hover:text-[#B9955B] transition-colors">How it works</a>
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
                {/* Hero Section */}
                <section className="relative overflow-hidden border-b border-[#E5DED2] dark:border-[#323B2D]">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(185,149,91,0.14),transparent_70%)]" />
                    <div className="relative max-w-[1380px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
                        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-10 items-center">
                            {/* Left: Headline & CTAs */}
                            <div className="text-center lg:text-left animate-fade-in">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#252B20] text-[10px] font-bold tracking-[0.2em] uppercase text-[#A17D45] dark:text-[#D3B98D] shadow-warm-xs">
                                    <Sparkles size={11} />
                                    <span>{NAME}</span>
                                </div>

                                <h1 className="mt-4 font-serif text-3xl sm:text-4xl lg:text-[2.95rem] font-bold tracking-tight leading-[1.12] text-[#29291F] dark:text-[#F5F1E9]">
                                    Monitor Your Workforce. Manage Every Workday. Simplify Payroll.
                                </h1>

                                <p className="mt-4 text-sm sm:text-base text-[#5C584D] dark:text-[#B8B3A7] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                                    One intelligent workspace for employee monitoring, attendance, task management, productivity and payroll.
                                </p>

                                <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setShowLogin(true)}
                                        className="h-11 px-6 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-sm font-bold inline-flex items-center gap-2 shadow-warm-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                                    >
                                        Login to Workspace
                                        <ArrowRight size={16} className="text-[#D3B98D]" />
                                    </button>
                                    <a
                                        href="#features"
                                        className="h-11 px-5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#252B20] text-sm font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] inline-flex items-center gap-2 transition-all"
                                    >
                                        Explore Features
                                    </a>
                                </div>
                            </div>

                            {/* Right: Live Enterprise Command Center Preview */}
                            <div className="relative animate-slide-up">
                                <div className="relative overflow-hidden rounded-2xl border border-[#384232] bg-gradient-to-br from-[#1E251A] via-[#161C14] to-[#10140E] p-4 sm:p-5 text-[#F5F1E9] shadow-[0_28px_70px_-15px_rgba(22,28,20,0.45)] space-y-3">
                                    <div className="pointer-events-none absolute -top-20 -right-20 h-48 w-48 rounded-full bg-[#B9955B]/15 blur-3xl" />

                                    {/* Top Window Chrome + Live Timer */}
                                    <div className="relative flex items-center justify-between pb-2.5 border-b border-white/10">
                                        <div className="flex items-center gap-2">
                                            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                                Live Workspace Stream
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-mono font-bold text-emerald-400 tabular-nums">
                                                06:24:{String(10 + heroTick * 4).padStart(2, '0')}
                                            </span>
                                            <span className="text-[9px] font-semibold text-[#B8B3A7] hidden sm:inline">Admin · Manager · Employee</span>
                                        </div>
                                    </div>

                                    {/* Animated Live Productivity Equalizer + Active App Ticker */}
                                    <div className="relative rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 space-y-2.5 overflow-hidden">
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                                <Activity size={12} className="animate-pulse" /> Real-Time Workforce Pulse
                                            </span>
                                            <span className="text-[10px] font-bold text-emerald-400">
                                                {['VS Code · Active', 'Figma · Designing', 'Postman · Testing', 'Payroll · Syncing'][heroTick % 4]}
                                            </span>
                                        </div>

                                        {/* Animated Live Wave Bars */}
                                        <div className="grid grid-cols-12 items-end gap-1.5 h-12 pt-1">
                                            {[48, 72, 60, 88, 65, 92, 74, 84, 56, 90, 70, 82].map((baseH, idx) => {
                                                const activeBar = (heroTick + idx) % 4 === 0;
                                                const h = activeBar ? Math.min(100, baseH + 14) : baseH;
                                                return (
                                                    <div
                                                        key={idx}
                                                        className={`rounded-t transition-all duration-1000 ease-in-out ${
                                                            activeBar ? 'bg-[#D3B98D]' : idx % 3 === 0 ? 'bg-emerald-500/80' : 'bg-emerald-500/45'
                                                        }`}
                                                        style={{ height: `${h}%` }}
                                                    />
                                                );
                                            })}
                                        </div>

                                        <div className="relative h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                                            <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-emerald-500 to-[#B9955B]" />
                                            <div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-hero-shimmer" />
                                        </div>
                                    </div>

                                    {/* Bottom 3 Layered Live Cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <div className="rounded-xl border border-white/10 bg-[#1B2218] p-3 space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-[#D3B98D]">Attendance</span>
                                                <Lock size={10} className="text-[#B9955B] animate-pulse" />
                                            </div>
                                            <div className="flex items-center gap-1">
                                                {['P', 'P', '½', 'L', 'W'].map((c, idx) => (
                                                    <span
                                                        key={idx}
                                                        className={`flex-1 h-5 rounded text-[9px] font-extrabold flex items-center justify-center transition-all duration-500 ${
                                                            heroTick % 5 === idx
                                                                ? 'bg-[#B9955B] text-[#161C14] scale-105'
                                                                : 'bg-white/[0.05] text-[#D5D0C5]'
                                                        }`}
                                                    >
                                                        {c}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-white/10 bg-[#1B2218] p-3 space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-[#D3B98D]">Kanban Tasks</span>
                                                <Kanban size={10} className="text-emerald-400" />
                                            </div>
                                            <div className="flex items-center gap-1.5 text-[9px] font-bold">
                                                <span className={`px-1.5 py-0.5 rounded transition-colors ${heroTick % 3 === 0 ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/5 text-[#B8B3A7]'}`}>To Do</span>
                                                <span className={`px-1.5 py-0.5 rounded transition-colors ${heroTick % 3 === 1 ? 'bg-[#B9955B]/30 text-[#D3B98D]' : 'bg-white/5 text-[#B8B3A7]'}`}>Doing</span>
                                                <span className={`px-1.5 py-0.5 rounded transition-colors ${heroTick % 3 === 2 ? 'bg-emerald-500/25 text-emerald-300' : 'bg-white/5 text-[#B8B3A7]'}`}>Done</span>
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-[#B9955B]/35 bg-[#232B1F] p-3 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-[#D3B98D]">Payroll</span>
                                                <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold transition-colors ${heroTick % 2 === 0 ? 'bg-[#B9955B] text-[#161C14]' : 'bg-white/10 text-[#D3B98D]'}`}>PDF</span>
                                            </div>
                                            <p className="text-xs font-extrabold text-[#F5F1E9] tabular-nums">PF · ESIC · TDS</p>
                                            <p className="text-[9px] text-emerald-400 font-semibold">Ready for month-end</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Interactive Product Showcase */}
                <RevealSection id="showcase" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
                    <div className="text-center max-w-2xl mx-auto">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Product Showcase</p>
                        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">
                            Three core pillars built to work together
                        </h2>
                    </div>

                    <div className="mt-5 rounded-2xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] p-3.5 sm:p-4 shadow-[0_20px_50px_-15px_rgba(48,56,43,0.14)]">
                        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-4 items-stretch">
                            {/* Left: Selector Tabs */}
                            <div className="flex flex-col justify-between gap-2">
                                {SHOWCASE_PILLARS.map((item) => {
                                    const Icon = item.icon;
                                    const isActive = item.id === activePillar;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => setActivePillar(item.id)}
                                            className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                                                isActive
                                                    ? 'bg-[#30382B] border-[#B9955B]/60 text-[#FDFBF7] shadow-warm-sm'
                                                    : 'bg-[#F5F1E9]/70 dark:bg-[#161C14] border-[#E5DED2] dark:border-[#323B2D] text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B]/50'
                                            }`}
                                        >
                                            <div className="flex items-start gap-2.5">
                                                <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                                    isActive
                                                        ? 'bg-[#B9955B] text-[#161C14]'
                                                        : 'bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D]'
                                                }`}>
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <h3 className="text-xs sm:text-[13px] font-bold leading-tight">{item.title}</h3>
                                                        <span className={`text-[9px] font-bold uppercase tracking-wider shrink-0 ${isActive ? 'text-[#D3B98D]' : 'text-[#B9955B]'}`}>
                                                            {item.eyebrow.split(' · ')[0]}
                                                        </span>
                                                    </div>
                                                    <p className={`mt-0.5 text-[11px] leading-snug ${isActive ? 'text-[#D5D0C5]' : 'text-[#5C584D] dark:text-[#B8B3A7]'}`}>
                                                        {item.description}
                                                    </p>
                                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                                        {item.bullets.map((b) => (
                                                            <span
                                                                key={b}
                                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold ${
                                                                    isActive
                                                                        ? 'bg-white/10 text-[#FDFBF7]'
                                                                        : 'bg-[#EDE6D8] dark:bg-[#252B20] text-[#5C584D] dark:text-[#B8B3A7]'
                                                                }`}
                                                            >
                                                                <CheckCircle2 size={9} className={isActive ? 'text-[#D3B98D]' : 'text-[#B9955B]'} />
                                                                {b}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Right: Visual Panel */}
                            <div className="relative rounded-xl border border-[#384232] bg-gradient-to-br from-[#1C2318] via-[#161C14] to-[#11160F] p-4 sm:p-5 flex flex-col justify-between overflow-hidden">
                                <div className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#B9955B]/15 blur-3xl" />

                                <div className="relative flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-[#D3B98D]" />
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5F1E9]">{currentPillar.title}</span>
                                    </div>
                                    <span className="text-[10px] font-semibold text-[#D3B98D]">{currentPillar.eyebrow}</span>
                                </div>

                                <div className="relative my-auto py-5">
                                    <ShowcaseVisual activeId={activePillar} />
                                </div>

                                <div className="relative pt-3 border-t border-white/10 flex items-center justify-between text-[10px] text-[#B8B3A7]">
                                    <span>Built for Admin, Manager &amp; Employee roles</span>
                                    <button
                                        type="button"
                                        onClick={() => setShowLogin(true)}
                                        className="font-bold text-[#D3B98D] hover:underline cursor-pointer"
                                    >
                                        Open Workspace →
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </RevealSection>

                {/* Core Features (8 Modules) */}
                <RevealSection id="features" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 sm:py-12">
                    <div className="text-center max-w-2xl mx-auto">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Core Modules</p>
                        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">
                            Everything your workforce operations need
                        </h2>
                    </div>

                    <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {CORE_FEATURES.map(({ icon: Icon, tag, title, text }) => (
                            <div
                                key={title}
                                className="group rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-5 shadow-warm-xs hover:border-[#B9955B]/70 hover:-translate-y-0.5 hover:shadow-warm-md transition-all flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between">
                                        <div className="h-10 w-10 rounded-xl bg-[#B9955B]/15 border border-[#B9955B]/25 text-[#A17D45] dark:text-[#D3B98D] flex items-center justify-center group-hover:bg-[#30382B] group-hover:text-[#D3B98D] transition-colors">
                                            <Icon size={18} />
                                        </div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#EDE6D8] dark:bg-[#1A1F18] text-[#5C584D] dark:text-[#B8B3A7]">
                                            {tag}
                                        </span>
                                    </div>
                                    <h3 className="mt-3.5 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                    <p className="mt-1.5 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </RevealSection>

                {/* How It Works (5 Steps) */}
                <RevealSection id="workflow" className="border-y border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#161C14]">
                    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
                        <div className="text-center max-w-xl mx-auto">
                            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">How It Works</p>
                            <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">
                                Five steps from onboarding to payroll
                            </h2>
                        </div>

                        <div className="relative mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
                            <div className="hidden lg:block absolute top-6 left-[10%] right-[10%] h-px bg-[#D6CDBC] dark:bg-[#384232]" />
                            {WORKFLOW_STEPS.map(({ n, icon: Icon, title, text }) => {
                                const isOpen = activeStep === n;
                                return (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setActiveStep(isOpen ? null : n)}
                                        className={`group relative flex flex-col items-center text-center px-2 py-2 rounded-2xl transition-all duration-300 cursor-pointer ${
                                            isOpen
                                                ? 'bg-[#F5F1E9] dark:bg-[#252B20] -translate-y-1.5 shadow-warm-md ring-1 ring-[#B9955B]/60'
                                                : 'hover:-translate-y-1'
                                        }`}
                                    >
                                        <div className={`relative z-10 h-12 w-12 rounded-xl border flex items-center justify-center shadow-warm-sm transition-transform duration-300 ${
                                            isOpen
                                                ? 'bg-[#B9955B] border-[#30382B] text-[#161C14] scale-110'
                                                : 'bg-[#30382B] border-[#B9955B]/40 text-[#D3B98D] group-hover:scale-105'
                                        }`}>
                                            <Icon size={18} />
                                            <span className={`absolute -top-2 -right-2 h-5 min-w-[20px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center transition-colors ${
                                                isOpen ? 'bg-[#30382B] text-[#D3B98D]' : 'bg-[#B9955B] text-[#161C14]'
                                            }`}>
                                                {n}
                                            </span>
                                        </div>
                                        <h3 className="mt-3.5 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                        <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                                        {isOpen && (
                                            <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#30382B] text-[#D3B98D] text-[10px] font-bold animate-in fade-in zoom-in-95 duration-200">
                                                Step {n} Active
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </RevealSection>

                {/* User Roles */}
                <RevealSection id="roles" className="max-w-[1380px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
                    <div className="text-center max-w-xl mx-auto">
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#B9955B]">Role-Based Access</p>
                        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold tracking-tight">Built for every role in your team</h2>
                    </div>

                    <div className="mt-7 grid gap-4 sm:grid-cols-3">
                        {ROLES.map(({ icon: Icon, badge, title, text }) => (
                            <div
                                key={title}
                                className="rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-6 shadow-warm-xs hover:border-[#B9955B]/70 hover:shadow-warm-md transition-all"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="h-11 w-11 rounded-xl bg-[#30382B] text-[#D3B98D] border border-[#B9955B]/30 flex items-center justify-center shadow-xs">
                                        <Icon size={19} />
                                    </div>
                                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D]">
                                        {badge}
                                    </span>
                                </div>
                                <h3 className="mt-4 text-base font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                            </div>
                        ))}
                    </div>

                    {/* Final Login CTA */}
                    <div className="mt-9 rounded-2xl border border-[#384232] bg-[#30382B] text-[#FDFBF7] px-6 py-7 sm:px-10 sm:py-8 flex flex-col sm:flex-row items-center justify-between gap-5 shadow-warm-lg">
                        <div className="text-center sm:text-left">
                            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D3B98D]">Workspace Access</p>
                            <h3 className="mt-1 font-serif text-xl sm:text-2xl font-bold">Ready to log in to your workspace?</h3>
                            <p className="mt-1 text-xs sm:text-sm text-[#D5D0C5]">Sign in as Admin, Manager or Employee to manage daily work and payroll.</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowLogin(true)}
                            className="h-11 px-6 rounded-xl bg-[#B9955B] hover:bg-[#C9A96E] text-[#161C14] text-sm font-extrabold inline-flex items-center gap-2 shadow-md transition-all active:scale-95 shrink-0 cursor-pointer"
                        >
                            <LogIn size={16} />
                            Login to Workspace
                        </button>
                    </div>
                </RevealSection>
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
