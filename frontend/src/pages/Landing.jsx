import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
    Sparkles, LogIn, ArrowRight, Zap, CalendarCheck, CheckSquare,
    Wallet, BarChart3, Bell, Shield, Users, User
} from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { Login } from './Login';

const NAME = 'Employee Monitoring System';
// Put your logo image at frontend/public/landing-logo.png (same file name). Until then the small icon shows.
const LOGO_SRC = '/landing-logo.png';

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
    { n: '1', title: 'Add your team', text: 'Create employees and teams, set salary details.' },
    { n: '2', title: 'Track the work', text: 'Time, attendance, tasks and activity are recorded.' },
    { n: '3', title: 'Close the month', text: 'Lock attendance, finalize payslips and share them.' }
];

function Brand() {
    const [logoFailed, setLogoFailed] = useState(false);
    return (
        <div className="flex items-center gap-2.5">
            {logoFailed ? (
                <div className="h-9 w-9 rounded-xl bg-[#30382B] text-[#D3B98D] flex items-center justify-center shadow-sm">
                    <Sparkles size={18} />
                </div>
            ) : (
                <img src={LOGO_SRC} alt="" onError={() => setLogoFailed(true)} className="h-9 w-auto max-w-[120px] object-contain" />
            )}
            <p className="text-sm sm:text-base font-extrabold tracking-tight text-[#29291F] dark:text-[#F5F1E9]">{NAME}</p>
        </div>
    );
}

// openLogin: the /login address opens this page with the login form already showing
export function Landing({ openLogin = false }) {
    const { isAuthenticated, role } = useAuthStore();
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
        <div className="min-h-screen w-full bg-[#F5F1E9] dark:bg-[#1A1F18] text-[#29291F] dark:text-[#F5F1E9]">
            {/* Navbar */}
            <header className="sticky top-0 z-20 border-b border-[#E5DED2] dark:border-[#323B2D] bg-[#F5F1E9]/90 dark:bg-[#1A1F18]/90 backdrop-blur">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Brand />
                    <button type="button" onClick={() => setShowLogin(true)}
                        className="h-10 px-5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-sm font-bold inline-flex items-center gap-2 transition"
                    >
                        <LogIn size={15} className="text-[#D3B98D]" />
                        Login
                    </button>
                </div>
            </header>

            <main>
                {/* Hero */}
                <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-14 sm:pb-20 text-center">
                    <p className="text-[10px] sm:text-xs font-bold tracking-[0.25em] uppercase text-[#B9955B]">{NAME}</p>
                    <h1 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight max-w-3xl mx-auto">
                        Track work, manage attendance and run payroll in one place
                    </h1>
                    <p className="mt-4 text-sm sm:text-base text-[#777367] dark:text-[#B8B3A7] max-w-xl mx-auto">
                        One simple workspace for admins, managers and employees.
                    </p>
                    <div className="mt-8">
                        <button type="button" onClick={() => setShowLogin(true)}
                            className="h-12 px-7 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-sm font-bold inline-flex items-center gap-2 shadow-sm transition"
                        >
                            Login to your workspace
                            <ArrowRight size={16} className="text-[#D3B98D]" />
                        </button>
                    </div>
                </section>

                {/* Features */}
                <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 sm:pb-20">
                    <h2 className="text-center text-xl sm:text-2xl font-extrabold tracking-tight">What you can do</h2>
                    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {FEATURES.map(({ icon: Icon, title, text }) => (
                            <div key={title} className="rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-5">
                                <div className="h-9 w-9 rounded-xl bg-[#B9955B]/15 text-[#A17D45] dark:text-[#D3B98D] flex items-center justify-center">
                                    <Icon size={18} />
                                </div>
                                <h3 className="mt-3 text-sm font-bold">{title}</h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#777367] dark:text-[#B8B3A7]">{text}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* How it works */}
                <section className="border-y border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#161C14]">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
                        <h2 className="text-center text-xl sm:text-2xl font-extrabold tracking-tight">How it works</h2>
                        <div className="mt-8 grid gap-6 sm:grid-cols-3">
                            {STEPS.map(({ n, title, text }) => (
                                <div key={n} className="text-center">
                                    <div className="mx-auto h-9 w-9 rounded-full bg-[#30382B] text-[#D3B98D] text-sm font-bold flex items-center justify-center">{n}</div>
                                    <h3 className="mt-3 text-sm font-bold">{title}</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-[#777367] dark:text-[#B8B3A7]">{text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Roles */}
                <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
                    <h2 className="text-center text-xl sm:text-2xl font-extrabold tracking-tight">Made for every role</h2>
                    <div className="mt-8 grid gap-4 sm:grid-cols-3">
                        {ROLES.map(({ icon: Icon, title, text }) => (
                            <div key={title} className="rounded-2xl border border-[#E5DED2] dark:border-[#323B2D] bg-[#FDFBF7] dark:bg-[#252B20] p-5 text-center">
                                <div className="mx-auto h-10 w-10 rounded-xl bg-[#30382B] text-[#D3B98D] flex items-center justify-center">
                                    <Icon size={18} />
                                </div>
                                <h3 className="mt-3 text-sm font-bold">{title}</h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#777367] dark:text-[#B8B3A7]">{text}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-12 text-center">
                        <button type="button" onClick={() => setShowLogin(true)}
                            className="h-11 px-6 rounded-xl border border-[#B9955B] text-[#8A6A33] dark:text-[#D3B98D] hover:bg-[#B9955B]/10 text-sm font-bold inline-flex items-center gap-2 transition"
                        >
                            <LogIn size={15} />
                            Login
                        </button>
                    </div>
                </section>
            </main>

            <footer className="border-t border-[#E5DED2] dark:border-[#323B2D]">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-center text-[11px] text-[#777367] dark:text-[#B8B3A7]">
                    &copy; {new Date().getFullYear()} {NAME}
                </div>
            </footer>

            {showLogin && <Login onClose={closeLogin} />}
        </div>
    );
}

export default Landing;
