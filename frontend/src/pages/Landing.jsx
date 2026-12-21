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
    if (activeId === 'monitoring') {
        return (
            <div className="space-y-3 animate-fade-in">
                <div className="rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                    <div className="flex items-center justify-between mb-2.5">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                            <Activity size={12} /> Employee Activity &amp; App Usage
                        </span>
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Real-time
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

                <div className="grid grid-cols-3 gap-2.5">
                    {[1, 2, 3].map((slot) => (
                        <div key={slot} className="rounded-lg border border-white/10 bg-[#1B2218] p-2.5 space-y-2">
                            <div className="h-12 rounded bg-white/[0.04] border border-white/5 flex items-center justify-center text-[#D3B98D]/65">
                                <Monitor size={16} />
                            </div>
                            <div className="space-y-1">
                                <div className="h-1.5 w-3/4 rounded bg-white/15" />
                                <div className="h-1.5 w-1/2 rounded bg-white/10" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (activeId === 'attendance') {
        return (
            <div className="space-y-3 animate-fade-in">
                <div className="rounded-xl border border-white/10 bg-[#232B1F]/90 p-3.5 shadow-lg">
                    <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                            <CalendarCheck size={12} /> Monthly Attendance Sheet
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

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1B2218] px-3 py-2 text-[10px] font-semibold text-[#D5D0C5]">
                    <span className="text-emerald-400">● Present</span>
                    <span className="text-amber-400">● Half Day</span>
                    <span className="text-violet-400">● Leave</span>
                    <span className="text-sky-400">● Holiday</span>
                    <span className="text-slate-400">● Weekly Off</span>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-3 animate-fade-in">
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
    );
}

// openLogin: the /login address opens this page with the login form already showing
export function Landing({ openLogin = false }) {
    const { isAuthenticated, role } = useAuthStore();
    const { theme, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [showLogin, setShowLogin] = useState(openLogin);
    const [activePillar, setActivePillar] = useState('monitoring');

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

                            {/* Right: Layered Module Composition */}
                            <div className="relative animate-slide-up">
                                <div className="rounded-2xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] p-4 sm:p-5 shadow-[0_24px_60px_-15px_rgba(48,56,43,0.18)] space-y-3">
                                    {/* Top Mini Header */}
                                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E5DED2] dark:border-[#323B2D]">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#B9955B]">
                                            Unified Workspace Modules
                                        </span>
                                        <span className="text-[10px] font-semibold text-[#5C584D] dark:text-[#B8B3A7]">
                                            Admin · Manager · Employee
                                        </span>
                                    </div>

                                    {/* Layered 3-Card Stack */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="rounded-xl border border-[#384232] bg-[#161C14] p-3.5 text-[#F5F1E9] space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D3B98D]">
                                                    <Monitor size={12} /> Live Monitoring
                                                </span>
                                                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                                            </div>
                                            <p className="text-xs font-semibold text-[#D5D0C5]">
                                                Activity, apps &amp; screenshots
                                            </p>
                                            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex gap-1">
                                                <div className="h-full w-3/5 rounded-full bg-emerald-500/75" />
                                                <div className="h-full w-1/4 rounded-full bg-[#B9955B]/80" />
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#F5F1E9] dark:bg-[#252B20] p-3.5 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#A17D45] dark:text-[#D3B98D]">
                                                    <CalendarCheck size={12} /> Attendance
                                                </span>
                                                <Lock size={11} className="text-[#777367]" />
                                            </div>
                                            <p className="text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                                Monthly sheet &amp; leave
                                            </p>
                                            <div className="grid grid-cols-5 gap-1">
                                                {['P', 'P', '½', 'L', 'W'].map((c, idx) => (
                                                    <span key={idx} className="h-5 rounded bg-[#FDFBF7] dark:bg-[#161C14] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[9px] font-extrabold text-[#29291F] dark:text-[#F5F1E9]">
                                                        {c}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="rounded-xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#F5F1E9]/70 dark:bg-[#161C14] p-3.5 flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <div className="h-8 w-8 rounded-lg bg-[#30382B] text-[#D3B98D] flex items-center justify-center">
                                                <Wallet size={15} />
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">Payroll &amp; Itemized Payslips</p>
                                                <p className="text-[10px] text-[#5C584D] dark:text-[#B8B3A7]">Earnings · PF · ESIC · TDS · PDF &amp; Email</p>
                                            </div>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-md bg-[#30382B] text-[#D3B98D] text-[10px] font-bold uppercase tracking-wider">
                                            Kanban &amp; Reports
                                        </span>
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
                            {WORKFLOW_STEPS.map(({ n, icon: Icon, title, text }) => (
                                <div key={n} className="relative flex flex-col items-center text-center px-2">
                                    <div className="relative z-10 h-12 w-12 rounded-xl bg-[#30382B] border border-[#B9955B]/40 text-[#D3B98D] flex items-center justify-center shadow-warm-sm">
                                        <Icon size={18} />
                                        <span className="absolute -top-2 -right-2 h-5 min-w-[20px] px-1 rounded-full bg-[#B9955B] text-[#161C14] text-[10px] font-extrabold flex items-center justify-center">
                                            {n}
                                        </span>
                                    </div>
                                    <h3 className="mt-3.5 text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">{title}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-[#5C584D] dark:text-[#B8B3A7]">{text}</p>
                                </div>
                            ))}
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
