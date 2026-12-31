import { currencySymbol } from '../utils/currency';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    Monitor,
    User,
    UserPlus,
    Users,
    Info,
    Download,
    ChevronRight,
    Apple,
    Laptop,
    Copy,
    Check,
    Plus,
    Trash2,
    Lock,
    Key,
    Building2,
    MapPin,
    Shield,
    Eye,
    EyeOff,
    Banknote
} from 'lucide-react';
import { useEmployeeStore } from '../store/employeeStore';
import { useTeamStore } from '../store/teamStore';
import { useAuthStore } from '../store/authStore';
import { ClockTimePicker, addMinutes24 } from './attendance/ClockTimePicker';
import { useOrganizationStore } from '../store/organizationStore';
import { logAction } from '../utils/logAction';
import { useToast } from '../context/ToastContext';
import { QuickAddDepartment } from './QuickAddDepartment';
import API_BASE_URL from '../config/api';
import salaryService from '../services/salaryService';
import SalaryStructureEditor, { emptyStructure, toPayload, hasSalary, estimate } from './salary/SalaryStructureEditor';
import { ratesFromMonthly } from '../utils/payRates';

const TIME_SLOTS = Array.from({ length: 96 }, (_, i) => {
    const totalMins = i * 15;
    const h24 = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const label = `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
    return { value, label };
});

const format24To12Label = (val) => {
    if (!val || !val.includes(':')) return '';
    const [hStr, mStr] = val.split(':');
    const h24 = parseInt(hStr, 10);
    if (isNaN(h24)) return val;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${(mStr || '00').slice(0, 2).padStart(2, '0')} ${period}`;
};

function CompactTimeDropdown({ value, onChange, placeholder }) {
    const [open, setOpen] = useState(false);
    const ref = React.useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [open]);

    const displayLabel = value ? format24To12Label(value) : placeholder;

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 outline-none focus:border-primary-500 cursor-pointer"
            >
                <span className={value ? '' : 'text-slate-400 font-semibold'}>{displayLabel}</span>
                <ChevronRight size={14} className={`text-slate-400 transition-transform ${open ? '-rotate-90' : 'rotate-90'}`} />
            </button>
            {open && (
                <div className="absolute left-0 bottom-full mb-1.5 w-full max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl py-1 z-50">
                    <button
                        type="button"
                        onClick={() => { onChange(''); setOpen(false); }}
                        className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer"
                    >
                        {placeholder}
                    </button>
                    {TIME_SLOTS.map((slot) => (
                        <button
                            type="button"
                            key={slot.value}
                            onClick={() => { onChange(slot.value); setOpen(false); }}
                            className={`w-full text-left px-3 py-1.5 text-xs font-bold flex items-center justify-between cursor-pointer ${
                                value === slot.value
                                    ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400'
                                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                            }`}
                        >
                            <span>{slot.label}</span>
                            {value === slot.value && <Check size={12} />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function AddEmployeeModal({ isOpen, onClose, initialTab = 'single' }) {
    const { inviteEmployee, fetchEmployees } = useEmployeeStore();
    const { fetchTeams, teams } = useTeamStore();
    const { user, role } = useAuthStore();
    const { fetchOrganization, organization, offices, fetchOffices } = useOrganizationStore();
    const { toast } = useToast();

    // Mode: 'single' | 'batch' | 'agent'
    const [activeTab, setActiveTab] = useState(initialTab || 'single');
    const [showPassword, setShowPassword] = useState(false);
    const [copied, setCopied] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [invitedSuccess, setInvitedSuccess] = useState(null);
    const [showQuickAddTeam, setShowQuickAddTeam] = useState(false);
    const [showBatchQuickAddTeam, setShowBatchQuickAddTeam] = useState(false);

    // Monthly salary (admin only): filled here when the person is created
    const [salaryForm, setSalaryForm] = useState(emptyStructure());
    const [salaryRules, setSalaryRules] = useState(null);
    const [showSalary, setShowSalary] = useState(true);
    const isAdmin = String(role || user?.role || '').toUpperCase() === 'ADMIN';
    const autoHourly = ratesFromMonthly(estimate(salaryForm, salaryRules).gross, { month: String(salaryForm.effectiveFrom || '').slice(0, 7) || undefined, workDays: organization?.workDays, fullDayMinutes: salaryRules?.fullDayMinutes }).perHour;
    useEffect(() => {
        if (isAdmin && showSalary && !salaryRules) salaryService.getRules().then(setSalaryRules).catch(() => {});
    }, [isAdmin, showSalary, salaryRules]);

    // Single Employee Form
    const [singleForm, setSingleForm] = useState({
        fullName: '',
        email: '',
        teamId: '',
        location: 'Remote',
        workZoneId: '',
        computerType: 'PERSONAL',
        role: 'EMPLOYEE',
        speciality: '',
        gender: '',
        password: '',
        hourlyRate: '',
        status: 'INVITED',
        shiftStartTime: '',
        shiftEndTime: ''
    });

    // Batch Employees Form
    const [personalEmployees, setPersonalEmployees] = useState([
        { id: 1, email: '', name: '', team: '', location: 'Office' },
        { id: 2, email: '', name: '', team: '', location: 'Office' },
    ]);

    // Fetch teams and organization info whenever modal opens
    useEffect(() => {
        if (isOpen) {
            setActiveTab(initialTab || 'single');
            setInvitedSuccess(null);
            setShowQuickAddTeam(false);
            setShowBatchQuickAddTeam(false);
            fetchTeams();
            fetchOrganization();
            fetchOffices();
        }
    }, [isOpen, initialTab]);

    // Set default team once teams load
    useEffect(() => {
        if (teams && teams.length > 0) {
            if (!singleForm.teamId) {
                setSingleForm(prev => ({ ...prev, teamId: teams[0].id }));
            }
            setPersonalEmployees(prev => prev.map(emp => ({
                ...emp,
                team: emp.team || teams[0].id
            })));
        }
    }, [teams]);

    if (!isOpen) return null;

    const effectiveRole = (role || user?.role || '').toUpperCase();
    const canCreateTeam = effectiveRole === 'ADMIN' || effectiveRole === 'MANAGER';
    const resolvedOrgId = user?.organizationId || user?.employee?.organizationId || organization?.id;

    const handleDepartmentCreated = (createdTeam) => {
        if (createdTeam?.id) {
            setSingleForm((prev) => ({ ...prev, teamId: createdTeam.id }));
            setPersonalEmployees((prev) =>
                prev.map((emp) => ({ ...emp, team: emp.team || createdTeam.id }))
            );
        }
        setShowQuickAddTeam(false);
        setShowBatchQuickAddTeam(false);
    };

    const generatePassword = () => {
        const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%";
        let retVal = "";
        for (let i = 0; i < 10; i++) {
            retVal += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        setSingleForm(prev => ({ ...prev, password: retVal }));
    };

    const downloadAgentUrl = `${API_BASE_URL}/agent/download`;

    const handleCopy = () => {
        navigator.clipboard.writeText(downloadAgentUrl);
        setCopied(true);
        toast.success("Live direct download link copied to clipboard!");
        setTimeout(() => setCopied(false), 2000);
    };

    const handleDownloadWindows = () => {
        const link = document.createElement('a');
        link.href = downloadAgentUrl;
        link.setAttribute('download', 'EMS-Tracker-latest.exe');
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        link.remove();
    };

    const addAnotherEmployee = () => {
        setPersonalEmployees(prev => [
            ...prev,
            { id: Date.now(), email: '', name: '', team: teams[0]?.id || '', location: 'Remote' }
        ]);
    };

    const removeEmployee = (id) => {
        if (personalEmployees.length > 1) {
            setPersonalEmployees(prev => prev.filter(emp => emp.id !== id));
        }
    };

    // ── Handle Single Employee Direct Submit ────────────────────────────────
    const handleSingleSubmit = async (e) => {
        e.preventDefault();
        if (!singleForm.fullName.trim() || !singleForm.email.trim()) {
            toast.error("Please enter both Full Name and Email.");
            return;
        }

        setSubmitting(true);
        try {
            const hasPassword = singleForm.password && singleForm.password.trim().length >= 6;
            const chosenStatus = hasPassword ? (singleForm.status || 'ACTIVE') : 'INVITED';
            const payload = {
                fullName: singleForm.fullName.trim(),
                email: singleForm.email.trim().toLowerCase(),
                teamId: singleForm.teamId || teams[0]?.id || null,
                workMode: singleForm.location || 'Remote',
                location: singleForm.location || 'Remote',
                workZoneId: (singleForm.location === 'Office' || singleForm.location === 'Branch')
                    ? (singleForm.workZoneId || null)
                    : null,
                computerType: singleForm.computerType || 'PERSONAL',
                speciality: singleForm.speciality ? singleForm.speciality.trim() : null,
                gender: singleForm.gender || null,
                role: singleForm.role || 'EMPLOYEE',
                status: chosenStatus,
                organizationId: resolvedOrgId
            };

            // Pay is per hour: the hourly rate is saved only when there is no monthly salary (the salary decides it otherwise)
            if (!(isAdmin && showSalary && hasSalary(salaryForm)) && singleForm.hourlyRate !== '' && !isNaN(Number(singleForm.hourlyRate))) {
                payload.hourlyRate = Number(singleForm.hourlyRate);
                payload.dailyRate = 0;
            }

            if (hasPassword) {
                payload.password = singleForm.password.trim();
            }

            if (singleForm.shiftStartTime && singleForm.shiftEndTime) {
                payload.shiftStartTime = singleForm.shiftStartTime;
                payload.shiftEndTime = singleForm.shiftEndTime;
            }

            const res = await inviteEmployee(payload);
            toast.success(`Employee "${singleForm.fullName}" added to database successfully!`);

            // The person exists now: save the monthly salary (the employee is already created if this fails)
            if (isAdmin && showSalary && hasSalary(salaryForm) && res?.data?.id) {
                try {
                    await salaryService.saveStructure(res.data.id, toPayload(salaryForm));
                    toast.success('Salary details saved');
                } catch (salaryErr) {
                    toast.error(`Employee was added, but salary was not saved: ${salaryErr.response?.data?.message || salaryErr.message}. Add it from the employee's profile.`);
                }
            }
            setSalaryForm(emptyStructure());
            setShowSalary(true);
            logAction(user?.name || 'Admin', user?.role || 'Admin', 'Create', 'Employee', `Created employee: "${singleForm.fullName}"`);

            await fetchEmployees();

            if (res?.setupLink) {
                setInvitedSuccess({
                    fullName: singleForm.fullName.trim(),
                    email: singleForm.email.trim().toLowerCase(),
                    setupLink: res.setupLink,
                    emailSent: Boolean(res.emailSent),
                    emailSimulated: Boolean(res.emailSimulated),
                    emailError: res.emailError || null,
                    status: chosenStatus
                });
            } else {
                setSingleForm({
                    fullName: '',
                    email: '',
                    teamId: teams[0]?.id || '',
                    location: 'Office',
                    computerType: 'PERSONAL',
                    role: 'EMPLOYEE',
                    password: '',
                    hourlyRate: '',
                    status: 'INVITED'
                });
                onClose();
            }
        } catch (err) {
            console.error('[AddEmployeeModal] Submit failed:', err);
            const msg = err.response?.data?.message || err.message || "Failed to add employee";
            toast.error(msg);
        } finally {
            setSubmitting(false);
        }
    };

    // ── Handle Batch Invite Submit ──────────────────────────────────────────
    const handleBatchSubmit = async () => {
        const validEmployees = personalEmployees.filter(emp => emp.email?.trim() && emp.name?.trim());
        if (validEmployees.length === 0) {
            toast.error("Please fill in at least one employee with Name and Email.");
            return;
        }

        setSubmitting(true);
        let successCount = 0;
        let lastError = null;

        for (const emp of validEmployees) {
            try {
                const selectedTeamId = emp.team || teams[0]?.id || null;
                await inviteEmployee({
                    fullName: emp.name.trim(),
                    email: emp.email.trim().toLowerCase(),
                    teamId: selectedTeamId,
                    location: emp.location || 'Remote',
                    computerType: 'PERSONAL',
                    status: 'INVITED',
                    organizationId: resolvedOrgId
                });
                successCount++;
            } catch (err) {
                console.error('Batch item failed:', err);
                lastError = err.response?.data?.message || err.message;
            }
        }

        setSubmitting(false);
        if (successCount > 0) {
            toast.success(`Successfully added ${successCount} employee(s) to database!`);
            await fetchEmployees();
            onClose();
        } else if (lastError) {
            toast.error(lastError);
        }
    };

    const labelCls = 'text-[11px] font-bold uppercase tracking-wider text-[#3A372E] dark:text-[#D5D0C5] px-0.5 block';
    const inputCls = 'w-full h-9 px-3 rounded-lg border border-[#C8BFB0] dark:border-[#444F3C] bg-white dark:bg-[#141912] text-xs font-semibold text-[#1F1F17] dark:text-[#F5F1E9] placeholder:text-[#8E897C] outline-none focus:border-[#B9955B] focus:ring-2 focus:ring-[#B9955B]/20 transition-all';
    const cardCls = 'bg-[#FDFBF7] dark:bg-[#1E2419] border border-[#D6CDBC] dark:border-[#384232] rounded-xl p-3.5 space-y-3';

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/55 backdrop-blur-sm overflow-hidden p-2 sm:p-4">
            <div className="absolute inset-0 transition-opacity" onClick={onClose}></div>
            <div className="relative w-full max-w-3xl bg-[#F8F5EF] dark:bg-[#161C14] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-[#D6CDBC] dark:border-[#384232] animate-in fade-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[#D6CDBC] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#B9955B] shrink-0">
                            <UserPlus size={18} />
                        </div>
                        <div>
                            <h2 className="font-serif text-base font-bold text-[#29291F] dark:text-[#F5F1E9]">Add New Employee</h2>
                            <p className="text-[11px] text-[#5C584D] dark:text-[#B8B3A7] font-medium">Create a new team member and link tracking settings</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] flex items-center justify-center text-[#5C584D] hover:text-[#29291F] dark:hover:text-[#F5F1E9] transition-colors cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Tab Navigation */}
                {!invitedSuccess && (
                    <div className="flex items-center gap-1 sm:gap-2 px-3 sm:px-6 pt-2.5 border-b border-[#D6CDBC] dark:border-[#384232] bg-[#EDE6D8] dark:bg-[#22291E] overflow-x-auto scrollbar-none shrink-0">
                        {[
                            { id: 'single', label: 'Manual Add Employee', icon: UserPlus },
                            { id: 'batch', label: 'Batch Invite', icon: Users },
                            { id: 'agent', label: 'Agent Installer', icon: Monitor }
                        ].map(tab => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-t-xl text-xs font-bold transition-all border-b-2 -mb-px whitespace-nowrap cursor-pointer ${isActive
                                        ? 'border-[#B9955B] text-[#29291F] dark:text-[#F5F1E9] bg-[#F8F5EF] dark:bg-[#161C14]'
                                        : 'border-transparent text-[#5C584D] dark:text-[#B8B3A7] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                                        }`}
                                >
                                    <Icon size={14} className={isActive ? 'text-[#B9955B]' : ''} />
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Body Content */}
                <div className="overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
                    {invitedSuccess ? (
                        <div className="space-y-5 py-2 animate-in fade-in zoom-in-95 duration-200">
                            <div className="flex flex-col items-center text-center p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                                <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mb-3 shadow-lg shadow-emerald-500/20">
                                    <Check size={24} />
                                </div>
                                <h3 className="text-base font-black text-slate-900 dark:text-white">
                                    Employee Added &amp; Saved
                                </h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    <strong>{invitedSuccess.fullName}</strong> ({invitedSuccess.email}) has been added to your database with status{' '}
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                        {invitedSuccess.status || 'INVITED'} (Pending)
                                    </span>.
                                </p>
                            </div>

                            <div className="space-y-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                                    <span>Agent Setup &amp; Invitation Link</span>
                                    <span className="text-emerald-600 font-bold">Valid for 7 days</span>
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        readOnly
                                        value={invitedSuccess.setupLink}
                                        className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono font-medium text-slate-800 dark:text-slate-100 select-all"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard.writeText(invitedSuccess.setupLink);
                                            toast.success("Invitation link copied to clipboard!");
                                        }}
                                        className="h-10 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer"
                                    >
                                        <Copy size={14} />
                                        <span>Copy Link</span>
                                    </button>
                                </div>
                            </div>

                            {invitedSuccess.emailSent ? (
                                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 text-[11px] text-emerald-800 dark:text-emerald-300">
                                    <p className="font-bold flex items-center gap-1.5">
                                        <Check size={14} /> Invitation Email Sent
                                    </p>
                                    <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">
                                        An invitation email with setup instructions has been sent to {invitedSuccess.email}.
                                    </p>
                                </div>
                            ) : invitedSuccess.emailSimulated ? (
                                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                                    <p className="font-bold flex items-center gap-1.5">
                                        <Info size={14} /> Live SMTP Not Configured (Simulation Mode)
                                    </p>
                                    <p className="text-[10px] text-amber-700/90 dark:text-amber-400/90 leading-relaxed">
                                        The backend is currently running with placeholder SMTP credentials in <code className="font-mono bg-amber-100 dark:bg-amber-900/40 px-1 rounded">.env</code>. The email invite was simulated in the server console. You can copy the setup link above and send it directly to the employee or configure your Gmail App Password in <code className="font-mono bg-amber-100 dark:bg-amber-900/40 px-1 rounded">.env</code>.
                                    </p>
                                </div>
                            ) : (
                                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 text-[11px] text-rose-800 dark:text-rose-300 space-y-1">
                                    <p className="font-bold flex items-center gap-1.5">
                                        <Info size={14} /> Email Delivery Failed
                                    </p>
                                    <p className="text-[10px] text-rose-700/90 dark:text-rose-400/90 leading-relaxed">
                                        {invitedSuccess.emailError || 'SMTP server rejected the email.'} You can copy the setup link above and share it manually, or verify your SMTP settings in <code className="font-mono bg-rose-100 dark:bg-rose-900/40 px-1 rounded">backend/.env</code>.
                                    </p>
                                </div>
                            )}

                            <div className="flex justify-end pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setInvitedSuccess(null);
                                        setSingleForm({
                                            fullName: '',
                                            email: '',
                                            teamId: teams[0]?.id || '',
                                            location: 'Office',
                                            computerType: 'PERSONAL',
                                            role: 'EMPLOYEE',
                                            speciality: '',
                                            gender: '',
                                            password: '',
                                            hourlyRate: '',
                                            status: 'INVITED'
                                        });
                                        onClose();
                                    }}
                                    className="w-full sm:w-auto px-8 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-black uppercase tracking-wider hover:opacity-90 transition-all cursor-pointer"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* ── 1. Single Employee Form (Direct Add) ─────────────────── */}
                            {activeTab === 'single' && (
                                <form onSubmit={handleSingleSubmit} className="space-y-3.5">
                                    {/* Section 1: Basic Information */}
                                    <div className={cardCls}>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B9955B] border-b border-[#E5DED2] dark:border-[#384232] pb-1.5">
                                            Basic Information
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Full Name <span className="text-rose-600">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    placeholder="e.g. Rahul Sharma"
                                                    value={singleForm.fullName}
                                                    onChange={(e) => setSingleForm({ ...singleForm, fullName: e.target.value })}
                                                    className={inputCls}
                                                />
                                            </div>

                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Email Address <span className="text-rose-600">*</span>
                                                </label>
                                                <input
                                                    type="email"
                                                    required
                                                    placeholder="rahul@company.com"
                                                    value={singleForm.email}
                                                    onChange={(e) => setSingleForm({ ...singleForm, email: e.target.value })}
                                                    className={inputCls}
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Speciality / Skillset
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. React Developer, UI/UX Designer, QA Engineer"
                                                    value={singleForm.speciality}
                                                    onChange={(e) => setSingleForm({ ...singleForm, speciality: e.target.value })}
                                                    className={inputCls}
                                                />
                                            </div>

                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Gender
                                                </label>
                                                <select
                                                    value={singleForm.gender}
                                                    onChange={(e) => setSingleForm({ ...singleForm, gender: e.target.value })}
                                                    className={inputCls}
                                                >
                                                    <option value="">Select gender</option>
                                                    <option value="FEMALE">Female</option>
                                                    <option value="MALE">Male</option>
                                                    <option value="OTHER">Other</option>
                                                </select>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between gap-1 px-0.5">
                                                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#3A372E] dark:text-[#D5D0C5]">
                                                        Department / Team
                                                    </label>
                                                    {canCreateTeam && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowQuickAddTeam((v) => !v)}
                                                            className="text-[10px] font-bold text-[#B9955B] hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer"
                                                        >
                                                            <Plus size={11} />
                                                            <span>Add New</span>
                                                        </button>
                                                    )}
                                                </div>
                                                <select
                                                    value={singleForm.teamId}
                                                    onChange={(e) => setSingleForm({ ...singleForm, teamId: e.target.value })}
                                                    className={`${inputCls} cursor-pointer`}
                                                >
                                                    {teams.map(t => (
                                                        <option key={t.id} value={t.id}>{t.name}</option>
                                                    ))}
                                                    {teams.length === 0 && <option value="">General Team</option>}
                                                </select>
                                            </div>

                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Role
                                                </label>
                                                <select
                                                    value={singleForm.role}
                                                    onChange={(e) => setSingleForm({ ...singleForm, role: e.target.value })}
                                                    className={`${inputCls} cursor-pointer`}
                                                >
                                                    <option value="EMPLOYEE">Employee</option>
                                                    <option value="MANAGER">Manager</option>
                                                </select>
                                            </div>

                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Status
                                                </label>
                                                <select
                                                    value={singleForm.status}
                                                    onChange={(e) => setSingleForm({ ...singleForm, status: e.target.value })}
                                                    className={`${inputCls} cursor-pointer`}
                                                >
                                                    <option value="ACTIVE">Active</option>
                                                    <option value="INVITED">Pending / Invited</option>
                                                </select>
                                            </div>
                                        </div>

                                        {showQuickAddTeam && (
                                            <QuickAddDepartment
                                                onCreated={handleDepartmentCreated}
                                                onCancel={() => setShowQuickAddTeam(false)}
                                            />
                                        )}
                                    </div>

                                    {/* Section 2: Work & Access */}
                                    <div className={cardCls}>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B9955B] border-b border-[#E5DED2] dark:border-[#384232] pb-1.5">
                                            Work, Rate &amp; Login Access
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Work Location
                                                </label>
                                                <select
                                                    value={singleForm.location}
                                                    onChange={(e) => {
                                                        const nextMode = e.target.value;
                                                        setSingleForm({
                                                            ...singleForm,
                                                            location: nextMode,
                                                            workZoneId: nextMode === 'Remote' ? '' : (singleForm.workZoneId || offices?.[0]?.id || ''),
                                                        });
                                                    }}
                                                    className={`${inputCls} cursor-pointer`}
                                                >
                                                    <option value="Remote">Remote</option>
                                                    <option value="Office">Office</option>
                                                    <option value="Branch">Branch</option>
                                                </select>
                                            </div>

                                            {(singleForm.location === 'Office' || singleForm.location === 'Branch') && (
                                                <div className="space-y-1">
                                                    <label className={labelCls}>
                                                        Assigned Office / Branch
                                                    </label>
                                                    <select
                                                        value={singleForm.workZoneId}
                                                        onChange={(e) => setSingleForm({ ...singleForm, workZoneId: e.target.value })}
                                                        className={`${inputCls} cursor-pointer`}
                                                    >
                                                        <option value="">Select Office / Branch</option>
                                                        {(offices || []).map((o) => (
                                                            <option key={o.id} value={o.id}>
                                                                {o.name} ({Math.round(o.radius || 100)}m)
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Computer Type
                                                </label>
                                                <select
                                                    value={singleForm.computerType}
                                                    onChange={(e) => setSingleForm({ ...singleForm, computerType: e.target.value })}
                                                    className={`${inputCls} cursor-pointer`}
                                                >
                                                    <option value="PERSONAL">Personal Computer</option>
                                                    <option value="COMPANY">Company Computer</option>
                                                </select>
                                            </div>

                                            {isAdmin && <div className="space-y-1">
                                                <label className={labelCls}>
                                                    Hourly Rate ({currencySymbol()}/hour)
                                                </label>
                                                {showSalary && hasSalary(salaryForm) && singleForm.role !== 'ADMIN' ? (
                                                    <div className="h-9 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#252B20] flex items-center text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                        {currencySymbol()}{autoHourly.toFixed(2)} / hour <span className="ml-2 font-medium text-[#777367]">(auto, from the monthly salary)</span>
                                                    </div>
                                                ) : (<>
                                                <div className="relative">
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        value={singleForm.hourlyRate}
                                                        onChange={(e) => setSingleForm({ ...singleForm, hourlyRate: e.target.value })}
                                                        className={`${inputCls} pl-8`}
                                                    />
                                                    <Banknote size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#777367]" />
                                                </div>
                                                <p className="text-[10px] text-[#777367]">Enter the monthly salary below and this fills in by itself. Without a salary, enter the hourly rate here.</p>
                                                </>)}
                                            </div>}
                                        </div>

                                        <div className="space-y-1">
                                            <div className="flex items-center justify-between px-0.5">
                                                <label className="text-[11px] font-bold uppercase tracking-wider text-[#3A372E] dark:text-[#D5D0C5] flex items-center gap-1">
                                                    <Key size={11} className="text-[#B9955B]" /> Login Password (Optional)
                                                </label>
                                                <button
                                                    type="button"
                                                    onClick={generatePassword}
                                                    className="text-[11px] font-bold text-[#B9955B] hover:underline cursor-pointer"
                                                >
                                                    Generate Password
                                                </button>
                                            </div>
                                            <div className="relative">
                                                <input
                                                    type={showPassword ? 'text' : 'password'}
                                                    placeholder="Min 6 characters (or leave empty to send setup email)"
                                                    value={singleForm.password}
                                                    onChange={(e) => setSingleForm({ ...singleForm, password: e.target.value })}
                                                    className={`${inputCls} pr-10 font-mono`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C584D] hover:text-[#29291F] dark:hover:text-[#F5F1E9] cursor-pointer"
                                                >
                                                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Section 3: Monthly salary (admin only) */}
                                    {isAdmin && singleForm.role !== 'ADMIN' && (
                                        <div className={cardCls}>
                                            <button type="button" onClick={() => setShowSalary(v => !v)}
                                                className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] hover:text-[#B9955B] cursor-pointer">
                                                <span className="flex items-center gap-2"><Banknote size={14} className="text-[#B9955B]" /> Monthly Salary (enter monthly amounts)</span>
                                                <span className="text-[#B9955B] text-xs">{showSalary ? '− Hide' : '+ Add Salary'}</span>
                                            </button>
                                            {showSalary && <div className="pt-2 border-t border-[#E5DED2] dark:border-[#384232]"><SalaryStructureEditor value={salaryForm} onChange={setSalaryForm} rules={salaryRules} /></div>}
                                        </div>
                                    )}

                                    {/* Section 4: Shift Schedule (Optional) */}
                                    <div className={cardCls}>
                                        <label className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#B9955B] border-b border-[#E5DED2] dark:border-[#384232] pb-1.5 block">
                                            Assign Shift Schedule (Optional)
                                        </label>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <span className="text-[11px] font-bold text-[#3A372E] dark:text-[#D5D0C5] block mb-1">Start Time</span>
                                                <ClockTimePicker
                                                    label="Start Time"
                                                    value={singleForm.shiftStartTime || ''}
                                                    placeholder="Select Start Time"
                                                    defaultTime="09:00"
                                                    allowClear
                                                    onChange={(val) => setSingleForm((prev) => ({
                                                        ...prev,
                                                        shiftStartTime: val,
                                                        shiftEndTime: val ? addMinutes24(val, 480) : '',
                                                    }))}
                                                />
                                            </div>
                                            <div>
                                                <span className="text-[11px] font-bold text-[#3A372E] dark:text-[#D5D0C5] block mb-1">End Time</span>
                                                <ClockTimePicker
                                                    label="End Time"
                                                    value={singleForm.shiftEndTime || ''}
                                                    placeholder="Select End Time"
                                                    defaultTime={singleForm.shiftStartTime ? addMinutes24(singleForm.shiftStartTime, 480) : '17:00'}
                                                    allowClear
                                                    onChange={(val) => setSingleForm((prev) => ({
                                                        ...prev,
                                                        shiftEndTime: val,
                                                    }))}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-end gap-2.5 pt-2">
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="h-9 px-4 rounded-lg border border-[#C8BFB0] dark:border-[#444F3C] bg-white dark:bg-[#1E2419] text-xs font-bold text-[#3A372E] dark:text-[#D5D0C5] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] transition-all cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="h-9 px-5 rounded-lg bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold uppercase tracking-wider shadow-warm-xs active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                                        >
                                            <UserPlus size={14} className="text-[#D3B98D]" />
                                            <span>{submitting ? 'Saving to DB...' : 'Save & Add Employee'}</span>
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* ── 2. Batch Invite ──────────────────────────────────────── */}
                            {activeTab === 'batch' && (
                                <div className="space-y-4">
                                    <p className="text-xs text-slate-500 font-medium">
                                        Add multiple employees simultaneously. They will be added to the database and sent setup instructions.
                                    </p>

                                    <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                                        {personalEmployees.map((emp, idx) => (
                                            <div key={emp.id} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-700/50">
                                                <div className="col-span-4">
                                                    <input
                                                        type="text"
                                                        placeholder="Full Name"
                                                        value={emp.name}
                                                        onChange={(e) => {
                                                            const updated = [...personalEmployees];
                                                            updated[idx].name = e.target.value;
                                                            setPersonalEmployees(updated);
                                                        }}
                                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
                                                    />
                                                </div>
                                                <div className="col-span-4">
                                                    <input
                                                        type="email"
                                                        placeholder="email@company.com"
                                                        value={emp.email}
                                                        onChange={(e) => {
                                                            const updated = [...personalEmployees];
                                                            updated[idx].email = e.target.value;
                                                            setPersonalEmployees(updated);
                                                        }}
                                                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
                                                    />
                                                </div>
                                                <div className="col-span-3">
                                                    <select
                                                        value={emp.team}
                                                        onChange={(e) => {
                                                            const updated = [...personalEmployees];
                                                            updated[idx].team = e.target.value;
                                                            setPersonalEmployees(updated);
                                                        }}
                                                        className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
                                                    >
                                                        {teams.map(t => (
                                                            <option key={t.id} value={t.id}>{t.name}</option>
                                                        ))}
                                                        {teams.length === 0 && <option value="">General Team</option>}
                                                    </select>
                                                </div>
                                                <div className="col-span-1 flex items-center justify-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => removeEmployee(emp.id)}
                                                        className="text-slate-400 hover:text-rose-500 transition-colors"
                                                    >
                                                        <X size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <button
                                            type="button"
                                            onClick={addAnotherEmployee}
                                            className="flex items-center gap-1.5 text-xs font-black text-primary-600 hover:underline cursor-pointer"
                                        >
                                            <Plus size={14} /> Add Another Row
                                        </button>
                                        {canCreateTeam && (
                                            <button
                                                type="button"
                                                onClick={() => setShowBatchQuickAddTeam((v) => !v)}
                                                className="flex items-center gap-1 text-xs font-black text-primary-600 hover:underline cursor-pointer"
                                            >
                                                <Plus size={14} /> Add New Department
                                            </button>
                                        )}
                                    </div>

                                    {showBatchQuickAddTeam && (
                                        <QuickAddDepartment
                                            onCreated={handleDepartmentCreated}
                                            onCancel={() => setShowBatchQuickAddTeam(false)}
                                        />
                                    )}

                                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleBatchSubmit}
                                            disabled={submitting}
                                            className="px-6 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary-500/20 active:scale-95 transition-all disabled:opacity-50"
                                        >
                                            {submitting ? 'Saving to DB...' : 'Save & Invite All'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* ── 3. Agent Download (Company Computers) ───────────────── */}
                            {activeTab === 'agent' && (
                                <div className="space-y-4">
                                    <p className="text-xs text-slate-500 font-medium">
                                        For company-owned desktops/laptops, install the agent software directly or share the installer URL.
                                    </p>

                                    <div
                                        onClick={handleDownloadWindows}
                                        className="flex items-center justify-between p-4 border-2 border-primary-100 dark:border-primary-900/40 bg-primary-50/30 dark:bg-primary-900/10 rounded-2xl cursor-pointer hover:border-primary-400 transition-all group"
                                    >
                                        <div className="flex items-center gap-3.5">
                                            <div className="w-10 h-10 rounded-xl bg-primary-600 text-white flex items-center justify-center shadow-md">
                                                <Monitor size={20} />
                                            </div>
                                            <div>
                                                <h4 className="text-xs font-black text-slate-900 dark:text-white">Windows Desktop Agent (.exe)</h4>
                                                <p className="text-[10px] text-slate-400 font-semibold">Native agent with auto-start, tray, and stealth support</p>
                                            </div>
                                        </div>
                                        <Download size={18} className="text-primary-600 group-hover:translate-y-0.5 transition-transform" />
                                    </div>

                                    <div className="space-y-1.5 pt-2">
                                        <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-1">
                                            Direct Installer Download URL (.exe)
                                        </label>
                                        <div className="flex gap-2">
                                            <div className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                                                {downloadAgentUrl}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleCopy}
                                                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors"
                                            >
                                                {copied ? <Check size={14} /> : <Copy size={14} />}
                                                <span>{copied ? 'Copied' : 'Copy'}</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}

export default AddEmployeeModal;
