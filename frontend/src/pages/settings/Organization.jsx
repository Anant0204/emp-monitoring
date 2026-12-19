import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { ChevronLeft, Building2, X, AlertTriangle, Upload, MapPin, Plus, Trash2, Edit3, Compass } from 'lucide-react';
import {
    useOrganizationStore,
    INDUSTRY_OPTIONS,
    COMPANY_FUNCTION_OPTIONS,
    ORG_SIZE_OPTIONS,
    TIMEZONE_OPTIONS,
} from '../../store/organizationStore';
import { InfoBanner } from '../../components/ui/InfoBanner';
import { cn } from '../../utils/cn';
import { BASE_URL } from '../../config/api';
import { toast } from '../../utils/toastManager';

const resolveLogoSrc = (url) => {
    if (!url) return '';
    if (url.startsWith('http') || url.startsWith('data:')) return url;
    return `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};


// ── Timezone Change Confirm Modal ───────────────────────────────────────────
function TimezoneConfirmModal({ isOpen, oldTz, newTz, onConfirm, onCancel }) {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-200">
            <div
                className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 p-8 animate-in zoom-in-95 duration-300"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between mb-6">
                    <div className="h-12 w-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                        <AlertTriangle size={22} />
                    </div>
                    <button onClick={onCancel} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                        <X size={18} />
                    </button>
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">Update Time Zone?</h2>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Changing from <strong className="text-slate-700 dark:text-slate-200">{oldTz}</strong> to{' '}
                    <strong className="text-slate-700 dark:text-slate-200">{newTz}</strong>.
                </p>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-8">
                    This may affect employee reports and take time to apply across all employees.
                </p>
                <div className="flex gap-3">
                    <button
                        onClick={onCancel}
                        className="flex-1 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className="flex-1 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black uppercase tracking-widest transition-all hover:scale-[1.02] active:scale-95"
                    >
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    );
}

// ── Styled label ─────────────────────────────────────────────────────────────
function FieldLabel({ children, optional = false }) {
    return (
        <label className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-widest flex items-center gap-2">
            {children}
            {optional && <span className="text-slate-300 dark:text-slate-600 normal-case font-semibold tracking-normal">(optional)</span>}
        </label>
    );
}

// ── Styled select ─────────────────────────────────────────────────────────────
function StyledSelect({ value, onChange, options, placeholder, error }) {
    return (
        <div className="relative">
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className={cn(
                    'w-full h-12 px-4 pr-10 rounded-xl border-2 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white outline-none transition-all appearance-none',
                    !value ? 'text-slate-400' : '',
                    error
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 dark:border-slate-700 focus:border-primary-500'
                )}
            >
                <option value="" disabled>{placeholder}</option>
                {options.map((o) => (
                    <option key={o} value={o}>{o}</option>
                ))}
            </select>
            <svg className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <polyline points="6 9 12 15 18 9" />
            </svg>
        </div>
    );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function Organization() {
    const navigate = useNavigate();
    const { role } = useAuthStore();
    const rolePath = role ? `/${role.toLowerCase()}` : '/admin';
    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate(`${rolePath}/settings`);
        }
    };
    const {
        organization,
        originalOrganization,
        offices,
        updateField,
        saveOrganization,
        fetchOrganization,
        uploadLogo,
        deleteLogo,
        createOffice,
        updateOffice,
        deleteOffice,
        resetChanges,
        hasChanges,
        isLoading,
        isUploadingLogo,
    } = useOrganizationStore();

    const isAdmin = role?.toUpperCase() === 'ADMIN';
    const fileInputRef = useRef(null);
    const [errors, setErrors] = useState({});
    const [tzConfirm, setTzConfirm] = useState({ open: false, pendingTz: '' });

    // Office Premises state
    const emptyOfficeForm = { name: '', type: 'Office', address: '', latitude: '', longitude: '', radius: '100' };
    const [officeForm, setOfficeForm] = useState(emptyOfficeForm);
    const [editingOfficeId, setEditingOfficeId] = useState(null);
    const [showOfficeForm, setShowOfficeForm] = useState(false);
    const [officeErrors, setOfficeErrors] = useState({});
    const [officeSaving, setOfficeSaving] = useState(false);
    const [locatingGps, setLocatingGps] = useState(false);

    useEffect(() => {
        fetchOrganization();
    }, []);

    if (isLoading && !organization) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-600 border-t-transparent"></div>
            </div>
        );
    }

    if (!organization) return null;

    const isDirty = hasChanges();


    const validate = () => {
        const errs = {};
        if (!organization.legalName?.trim()) errs.legalName = 'Company Name is required.';
        else if (organization.legalName.trim().length < 2) errs.legalName = 'Company Name must be at least 2 characters.';
        if (organization.companyEmail?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(organization.companyEmail.trim())) {
            errs.companyEmail = 'Please enter a valid company email address.';
        }
        if (!organization.timeZone) errs.timeZone = 'Time Zone is required.';
        return errs;
    };

    const handleLogoSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
        if (!allowed.includes(file.type)) {
            toast.error('Invalid file type. Please upload a PNG, JPG, or WEBP image.');
            e.target.value = '';
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            toast.error('Logo size must be 2MB or less.');
            e.target.value = '';
            return;
        }
        try {
            await uploadLogo(file);
        } catch {
            // handled by store/apiClient
        } finally {
            e.target.value = '';
        }
    };

    const handleUseCurrentGps = () => {
        if (!navigator.geolocation) {
            toast.error('Geolocation is not supported by your browser.');
            return;
        }
        setLocatingGps(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setOfficeForm((prev) => ({
                    ...prev,
                    latitude: Number(pos.coords.latitude).toFixed(6),
                    longitude: Number(pos.coords.longitude).toFixed(6),
                }));
                setOfficeErrors((prev) => ({ ...prev, latitude: undefined, longitude: undefined }));
                setLocatingGps(false);
                toast.success('Current GPS coordinates populated.');
            },
            (err) => {
                setLocatingGps(false);
                toast.error(err?.message || 'Unable to fetch current GPS location.');
            },
            { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
        );
    };

    const validateOffice = () => {
        const errs = {};
        if (!officeForm.name.trim() || officeForm.name.trim().length < 2) {
            errs.name = 'Office/Branch name must be at least 2 characters.';
        }
        const lat = Number(officeForm.latitude);
        const lng = Number(officeForm.longitude);
        const rad = Number(officeForm.radius);
        if (officeForm.latitude === '' || Number.isNaN(lat) || lat < -90 || lat > 90) {
            errs.latitude = 'Latitude must be between -90 and 90.';
        }
        if (officeForm.longitude === '' || Number.isNaN(lng) || lng < -180 || lng > 180) {
            errs.longitude = 'Longitude must be between -180 and 180.';
        }
        if (officeForm.radius === '' || Number.isNaN(rad) || rad < 10 || rad > 50000) {
            errs.radius = 'Radius must be between 10 and 50,000 meters.';
        }
        return errs;
    };

    const handleSaveOffice = async () => {
        const errs = validateOffice();
        if (Object.keys(errs).length) {
            setOfficeErrors(errs);
            return;
        }
        setOfficeSaving(true);
        try {
            const payload = {
                name: officeForm.name.trim(),
                type: officeForm.type,
                address: officeForm.address.trim() || null,
                latitude: Number(officeForm.latitude),
                longitude: Number(officeForm.longitude),
                radius: Number(officeForm.radius),
            };
            if (editingOfficeId) {
                await updateOffice(editingOfficeId, payload);
            } else {
                await createOffice(payload);
            }
            setOfficeForm(emptyOfficeForm);
            setEditingOfficeId(null);
            setShowOfficeForm(false);
            setOfficeErrors({});
        } catch {
            // handled by apiClient
        } finally {
            setOfficeSaving(false);
        }
    };

    const handleEditOffice = (office) => {
        setEditingOfficeId(office.id);
        setOfficeForm({
            name: office.name || '',
            type: office.type === 'Branch' ? 'Branch' : 'Office',
            address: office.address || '',
            latitude: String(office.latitude ?? ''),
            longitude: String(office.longitude ?? ''),
            radius: String(office.radius ?? 100),
        });
        setOfficeErrors({});
        setShowOfficeForm(true);
    };

    const handleTzChange = (newTz) => {
        if (originalOrganization.timeZone && newTz !== originalOrganization.timeZone) {
            setTzConfirm({ open: true, pendingTz: newTz });
        } else {
            updateField('timeZone', newTz);
        }
    };

    const handleTzConfirm = () => {
        updateField('timeZone', tzConfirm.pendingTz);
        setTzConfirm({ open: false, pendingTz: '' });
    };

    const handleTzCancel = () => {
        setTzConfirm({ open: false, pendingTz: '' });
    };

    const handleSave = async () => {
        const errs = validate();
        if (Object.keys(errs).length) { setErrors(errs); return; }
        try {
            await saveOrganization();
            setErrors({});
        } catch (error) {
            // Error is handled by apiClient global toast
        }
    };

    const handleReset = () => {
        resetChanges();
        setErrors({});
    };

    return (
        <div className="relative pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <button
                onClick={handleBack}
                aria-label="Back"
                className="mb-2 sm:mb-0 sm:absolute sm:left-0 sm:top-2 h-8 w-8 rounded-lg bg-[#EEE8DD] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] transition-all shadow-warm-xs group cursor-pointer z-10"
            >
                <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform text-[#B9955B]" />
            </button>
            <div className="max-w-[680px] mx-auto px-4 sm:px-6">
            {/* Header */}
            <div className="pt-2 pb-4">
                <div>
                    <nav className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#777367] mb-0.5">
                        <span className="hover:text-[#29291F] dark:hover:text-[#F5F1E9] cursor-pointer transition-colors" onClick={() => navigate(`${rolePath}/settings`)}>
                            Settings
                        </span>
                        <span>/</span>
                        <span className="text-[#B9955B]">Organization</span>
                    </nav>
                    <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">
                        Organization
                    </h1>
                </div>
            </div>

            {/* Form */}
            <div className="space-y-3.5">
                {/* Company Logo */}
                <div className="space-y-2 p-3.5 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] shadow-warm-xs">
                    <FieldLabel optional>Company Logo</FieldLabel>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <div className="h-12 w-12 rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#EEE8DD] dark:bg-[#1E2419] flex items-center justify-center overflow-hidden shrink-0">
                            {organization.logoUrl ? (
                                <img
                                    src={resolveLogoSrc(organization.logoUrl)}
                                    alt={organization.legalName || 'Company Logo'}
                                    className="h-full w-full object-contain p-1"
                                />
                            ) : (
                                <Building2 size={20} className="text-[#777367]" />
                            )}
                        </div>
                        <div className="flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleLogoSelect}
                                    className="hidden"
                                />
                                {isAdmin && (
                                    <button
                                        type="button"
                                        disabled={isUploadingLogo}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-[11px] font-semibold transition-all disabled:opacity-50 cursor-pointer"
                                    >
                                        <Upload size={12} />
                                        {isUploadingLogo ? 'Uploading...' : organization.logoUrl ? 'Replace Logo' : 'Upload Logo'}
                                    </button>
                                )}
                                {isAdmin && organization.logoUrl && (
                                    <button
                                        type="button"
                                        disabled={isUploadingLogo}
                                        onClick={() => deleteLogo()}
                                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-[11px] font-semibold transition-all disabled:opacity-50 cursor-pointer"
                                    >
                                        <Trash2 size={12} />
                                        Delete Logo
                                    </button>
                                )}
                            </div>
                            <p className="text-[10px] text-[#777367]">
                                PNG, JPG, or WEBP up to 2MB. Displayed across workspace navigation.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Legal / Company Name */}
                <div className="space-y-2">
                    <FieldLabel>Company Name</FieldLabel>
                    <input
                        type="text"
                        disabled={!isAdmin}
                        placeholder="Enter your company's name"
                        value={organization.legalName}
                        onChange={(e) => {
                            updateField('legalName', e.target.value);
                            setErrors((er) => ({ ...er, legalName: undefined }));
                        }}
                        className={cn(
                            'w-full h-12 px-4 rounded-xl border-2 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white outline-none transition-all',
                            errors.legalName
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-200 dark:border-slate-800 focus:border-primary-500'
                        )}
                    />
                    {errors.legalName && (
                        <p className="text-xs font-bold text-rose-500">{errors.legalName}</p>
                    )}
                </div>

                {/* Company Email */}
                <div className="space-y-2">
                    <FieldLabel optional>Company Email</FieldLabel>
                    <input
                        type="email"
                        disabled={!isAdmin}
                        placeholder="contact@company.com"
                        value={organization.companyEmail || ''}
                        onChange={(e) => {
                            updateField('companyEmail', e.target.value);
                            setErrors((er) => ({ ...er, companyEmail: undefined }));
                        }}
                        className={cn(
                            'w-full h-12 px-4 rounded-xl border-2 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white outline-none transition-all',
                            errors.companyEmail
                                ? 'border-rose-400 focus:border-rose-500'
                                : 'border-slate-200 dark:border-slate-800 focus:border-primary-500'
                        )}
                    />
                    {errors.companyEmail && (
                        <p className="text-xs font-bold text-rose-500">{errors.companyEmail}</p>
                    )}
                </div>

                {/* Company Function */}
                <div className="space-y-2">
                    <FieldLabel optional>Company Function</FieldLabel>
                    <StyledSelect
                        value={organization.companyFunction || ''}
                        onChange={(v) => updateField('companyFunction', v)}
                        options={COMPANY_FUNCTION_OPTIONS}
                        placeholder="Select company business function"
                    />
                </div>

                {/* Workspace */}
                <div className="space-y-2">
                    <FieldLabel>Workspace</FieldLabel>
                    <div className="relative">
                        <input
                            readOnly
                            value={organization.workspaceId}
                            className="w-full h-12 px-4 rounded-xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-sm font-mono text-slate-500 dark:text-slate-400 cursor-not-allowed select-all"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-300 dark:text-slate-600">Read-only</span>
                        </div>
                    </div>
                </div>

                {/* Industry */}
                <div className="space-y-2">
                    <FieldLabel optional>Industry</FieldLabel>
                    <StyledSelect
                        value={organization.industry}
                        onChange={(v) => updateField('industry', v)}
                        options={INDUSTRY_OPTIONS}
                        placeholder="Choose industry from the list"
                    />
                </div>

                {/* Organization Size */}
                <div className="space-y-2">
                    <FieldLabel optional>Organization Size</FieldLabel>
                    <StyledSelect
                        value={organization.organizationSize}
                        onChange={(v) => updateField('organizationSize', v)}
                        options={ORG_SIZE_OPTIONS}
                        placeholder="Choose organization size from the list"
                    />
                </div>

                {/* Time Zone */}
                <div className="space-y-2">
                    <FieldLabel>Time Zone</FieldLabel>
                    <StyledSelect
                        value={organization.timeZone}
                        onChange={handleTzChange}
                        options={TIMEZONE_OPTIONS}
                        placeholder="Select time zone"
                        error={!!errors.timeZone}
                    />
                    {errors.timeZone && (
                        <p className="text-xs font-bold text-rose-500">{errors.timeZone}</p>
                    )}
                </div>

                {/* Work Hours */}
                <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <FieldLabel>Standard Work Hours</FieldLabel>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Shift Start</p>
                            <input
                                type="time"
                                value={organization.workHours?.start || '09:00'}
                                onChange={(e) => updateField('workHours', { ...organization.workHours, start: e.target.value })}
                                className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-primary-500 transition-all"
                            />
                        </div>
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">Shift End</p>
                            <input
                                type="time"
                                value={organization.workHours?.end || '18:00'}
                                onChange={(e) => updateField('workHours', { ...organization.workHours, end: e.target.value })}
                                className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white outline-none focus:border-primary-500 transition-all"
                            />
                        </div>
                    </div>
                </div>

                {/* Workdays */}
                <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <FieldLabel>Workdays</FieldLabel>
                    <p className="text-[11px] text-slate-400 -mt-2">
                        Attendance and pay follow these days. Other days of the week are weekly offs. Only an admin can change them.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => {
                            const isActive = organization.workDays?.includes(day);
                            return (
                                <button
                                    key={day}
                                    disabled={!isAdmin}
                                    title={isAdmin ? undefined : 'Only an admin can change the working days'}
                                    onClick={() => {
                                        const current = organization.workDays || [];
                                        const next = isActive ? current.filter(d => d !== day) : [...current, day];
                                        updateField('workDays', next);
                                    }}
                                    className={cn(
                                        "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border-2",
                                        !isAdmin && "cursor-not-allowed opacity-70",
                                        isActive
                                            ? "bg-[#30382B] dark:bg-[#B9955B] border-primary-600 text-white shadow-md shadow-warm-xs dark:shadow-none"
                                            : "bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-400 hover:border-slate-200 dark:hover:border-slate-700"
                                    )}
                                >
                                    {day.slice(0, 3)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Info Banner */}
                <InfoBanner variant="info">
                    Updating the organization's time zone may take time to apply across all employees.{' '}
                    <button className="font-black hover:underline text-blue-700 dark:text-blue-400">Learn more</button>
                </InfoBanner>

                {/* Save Button Row */}
                <div className="flex items-center gap-2.5 pt-1">
                    <button
                        onClick={handleSave}
                        disabled={!isDirty}
                        className={cn(
                            'h-8 px-4 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                            isDirty
                                ? 'bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] dark:hover:bg-[#A17D45] text-white shadow-warm-xs'
                                : 'bg-[#EEE8DD] dark:bg-[#1E2419] text-[#777367] cursor-not-allowed'
                        )}
                    >
                        Save changes
                    </button>
                    {isDirty && (
                        <button
                            onClick={handleReset}
                            className="h-8 px-3.5 rounded-lg border border-[#D6CDBC] dark:border-[#384232] text-xs font-semibold text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#1E2419] transition-all cursor-pointer"
                        >
                            Discard
                        </button>
                    )}
                </div>
            </div>

            {/* Office & Branch Premises (GPS Locations) */}
            <div className="mt-6 pt-5 border-t border-[#D6CDBC] dark:border-[#384232] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                        <h2 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2">
                            <MapPin size={16} className="text-[#B9955B]" />
                            Office & Branch Premises (GPS)
                        </h2>
                        <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] mt-0.5">
                            Configure office coordinates and geofence radius. Assigned Office/Branch employees are compared against these coordinates on Clock In.
                        </p>
                    </div>
                    {isAdmin && !showOfficeForm && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingOfficeId(null);
                                setOfficeForm(emptyOfficeForm);
                                setOfficeErrors({});
                                setShowOfficeForm(true);
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-xs font-semibold transition-all cursor-pointer"
                        >
                            <Plus size={13} />
                            Add Office / Branch
                        </button>
                    )}
                </div>

                {/* Add / Edit Office Form */}
                {showOfficeForm && isAdmin && (
                    <div className="p-5 rounded-2xl border-2 border-[#B9955B]/40 bg-white dark:bg-slate-900 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-900 dark:text-white">
                                {editingOfficeId ? 'Edit Office / Branch' : 'Add New Office / Branch'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowOfficeForm(false);
                                    setEditingOfficeId(null);
                                    setOfficeErrors({});
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Office / Branch Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. HQ Indore"
                                    value={officeForm.name}
                                    onChange={(e) => {
                                        setOfficeForm({ ...officeForm, name: e.target.value });
                                        setOfficeErrors({ ...officeErrors, name: undefined });
                                    }}
                                    className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                                />
                                {officeErrors.name && <p className="text-xs font-bold text-rose-500">{officeErrors.name}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Premises Type</label>
                                <select
                                    value={officeForm.type}
                                    onChange={(e) => setOfficeForm({ ...officeForm, type: e.target.value })}
                                    className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                                >
                                    <option value="Office">Office</option>
                                    <option value="Branch">Branch</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Address (Optional)</label>
                            <input
                                type="text"
                                placeholder="Street, City, State"
                                value={officeForm.address}
                                onChange={(e) => setOfficeForm({ ...officeForm, address: e.target.value })}
                                className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Latitude (-90 to 90)</label>
                                <input
                                    type="number"
                                    step="any"
                                    placeholder="22.719568"
                                    value={officeForm.latitude}
                                    onChange={(e) => {
                                        setOfficeForm({ ...officeForm, latitude: e.target.value });
                                        setOfficeErrors({ ...officeErrors, latitude: undefined });
                                    }}
                                    className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                                />
                                {officeErrors.latitude && <p className="text-xs font-bold text-rose-500">{officeErrors.latitude}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Longitude (-180 to 180)</label>
                                <input
                                    type="number"
                                    step="any"
                                    placeholder="75.857727"
                                    value={officeForm.longitude}
                                    onChange={(e) => {
                                        setOfficeForm({ ...officeForm, longitude: e.target.value });
                                        setOfficeErrors({ ...officeErrors, longitude: undefined });
                                    }}
                                    className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                                />
                                {officeErrors.longitude && <p className="text-xs font-bold text-rose-500">{officeErrors.longitude}</p>}
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Geofence Radius (m)</label>
                                <input
                                    type="number"
                                    min="10"
                                    max="50000"
                                    value={officeForm.radius}
                                    onChange={(e) => {
                                        setOfficeForm({ ...officeForm, radius: e.target.value });
                                        setOfficeErrors({ ...officeErrors, radius: undefined });
                                    }}
                                    className="w-full h-11 px-3.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#B9955B]"
                                />
                                {officeErrors.radius && <p className="text-xs font-bold text-rose-500">{officeErrors.radius}</p>}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={handleUseCurrentGps}
                                disabled={locatingGps}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <Compass size={14} className="text-[#5E7D64]" />
                                {locatingGps ? 'Fetching GPS...' : 'Use Current GPS Location'}
                            </button>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowOfficeForm(false);
                                        setEditingOfficeId(null);
                                        setOfficeErrors({});
                                    }}
                                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={officeSaving}
                                    onClick={handleSaveOffice}
                                    className="px-5 py-2 rounded-xl bg-[#30382B] hover:bg-[#3C4536] dark:bg-[#B9955B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                                >
                                    {officeSaving ? 'Saving...' : editingOfficeId ? 'Update Office' : 'Save Office'}
                                </button>
                            </div>
                        </div>

                        {officeForm.latitude !== '' &&
                            officeForm.longitude !== '' &&
                            !Number.isNaN(Number(officeForm.latitude)) &&
                            !Number.isNaN(Number(officeForm.longitude)) &&
                            Math.abs(Number(officeForm.latitude)) <= 90 &&
                            Math.abs(Number(officeForm.longitude)) <= 180 && (
                                <iframe
                                    title="Office Location Preview"
                                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${Number(officeForm.longitude) - 0.005}%2C${Number(officeForm.latitude) - 0.005}%2C${Number(officeForm.longitude) + 0.005}%2C${Number(officeForm.latitude) + 0.005}&layer=mapnik&marker=${Number(officeForm.latitude)}%2C${Number(officeForm.longitude)}`}
                                    className="w-full h-44 rounded-xl border border-slate-200 dark:border-slate-700"
                                    loading="lazy"
                                />
                            )}
                    </div>
                )}

                {/* Saved Offices List */}
                <div className="space-y-3">
                    {(!offices || offices.length === 0) ? (
                        <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                            No office or branch premises configured yet.
                        </div>
                    ) : (
                        offices.map((office) => (
                            <div
                                key={office.id}
                                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-black text-slate-900 dark:text-white">{office.name}</span>
                                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#EEE8DD] dark:bg-slate-800 text-[#777367] dark:text-slate-300">
                                            {office.type || 'Office'}
                                        </span>
                                        {office._count?.employees !== undefined && (
                                            <span className="text-[10px] font-semibold text-slate-400">
                                                {office._count.employees} assigned
                                            </span>
                                        )}
                                    </div>
                                    {office.address && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400">{office.address}</p>
                                    )}
                                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                        {Number(office.latitude).toFixed(6)}, {Number(office.longitude).toFixed(6)} • Radius: {Math.round(office.radius || 100)}m
                                    </p>
                                </div>
                                {isAdmin && (
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => handleEditOffice(office)}
                                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                            title="Edit Office"
                                        >
                                            <Edit3 size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => deleteOffice(office.id)}
                                            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                            title="Delete Office"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Timezone Confirm Modal */}
            <TimezoneConfirmModal
                isOpen={tzConfirm.open}
                oldTz={originalOrganization.timeZone}
                newTz={tzConfirm.pendingTz}
                onConfirm={handleTzConfirm}
                onCancel={handleTzCancel}
            />
            </div>
        </div>
    );
}
