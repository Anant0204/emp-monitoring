import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Sparkles } from 'lucide-react';
import aiService from '../../services/aiService';
import { AiSummaryCard } from '../../components/ai/AiSummaryCard';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

const DATA_OPTIONS = [
    { key: 'allowProductivity', label: 'Productivity and time', hint: 'Work, active, idle and productive time' },
    { key: 'allowAttendance', label: 'Attendance', hint: 'Clock-in, clock-out and breaks' },
    { key: 'allowAppUsage', label: 'Apps and websites', hint: 'Which apps and sites were used' },
    { key: 'allowProjectsTasks', label: 'Projects and tasks', hint: 'Status, deadlines and task hours' },
    { key: 'allowPayroll', label: 'Payroll', hint: 'Salary and billing data (sensitive)' },
    { key: 'allowLocation', label: 'Location', hint: 'Employee location data (sensitive)' }
];

const Switch = ({ checked, onChange, label, disabled }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 rounded-full shrink-0 transition-colors cursor-pointer', checked ? 'bg-primary-600' : 'bg-slate-300 dark:bg-slate-700')}
    >
        <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
);

const card = 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5';

export function AiControl() {
    const navigate = useNavigate();
    const [form, setForm] = useState(null);
    const [usage, setUsage] = useState(null);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        Promise.all([aiService.getSettings(), aiService.getUsage()])
            .then(([settings, stats]) => { setForm(settings); setUsage(stats); })
            .catch((err) => setError(err.userMessage || 'Could not load AI settings'));
    }, []);

    const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    // Switches save at once; only the typed limit needs the Save button
    const toggle = async (key, value) => {
        set(key, value);
        setSaving(true);
        try {
            await aiService.updateSettings({ [key]: value });
            toast.success('Saved');
        } catch {
            // The API client already shows the error; put the switch back
            set(key, !value);
        } finally {
            setSaving(false);
        }
    };

    const save = async () => {
        const limit = Number(form.dailyQuestionLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
            toast.warning('Daily question limit must be between 1 and 1000');
            return;
        }
        setSaving(true);
        try {
            const { apiKeyConfigured, ...changes } = form;
            setForm(await aiService.updateSettings({ ...changes, dailyQuestionLimit: limit }));
            setUsage(await aiService.getUsage());
            toast.success('AI settings saved');
        } catch {
            // The API client already shows the error
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="w-full max-w-3xl space-y-5 animate-fade-in pb-16">
            <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-5">
                <button type="button" onClick={() => navigate('/admin/settings')} aria-label="Back to settings" className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                    <ChevronLeft size={18} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">AI Control</h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-1">Only admins can see this page and use the AI assistant.</p>
                </div>
            </div>

            {error && <div className={cn(card, 'text-sm font-semibold text-rose-600')}>{error}</div>}
            {!error && !form && <div className={cn(card, 'text-sm text-slate-500')}>Loading...</div>}

            {form && (
                <>
                    {!form.apiKeyConfigured && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 text-xs font-medium text-amber-800 dark:text-amber-300">
                            No API key is set on the server. Add OPENAI_API_KEY to the backend environment before using the assistant.
                        </div>
                    )}

                    <div className={cn(card, 'space-y-5')}>
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <Sparkles size={20} className="text-primary-600" />
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">AI assistant</p>
                                    <p className="text-xs text-slate-500">{form.enabled ? 'Turned on' : 'Turned off'}</p>
                                </div>
                            </div>
                            <Switch checked={form.enabled} onChange={(value) => toggle('enabled', value)} label="AI assistant" disabled={saving} />
                        </div>

                        <label className="block">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Daily question limit (1 to 1000)</span>
                            <input
                                type="number"
                                min="1"
                                max="1000"
                                value={form.dailyQuestionLimit}
                                onChange={(e) => set('dailyQuestionLimit', e.target.value)}
                                className="mt-1.5 w-40 h-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm text-slate-900 dark:text-white outline-none focus:border-primary-500"
                            />
                        </label>
                    </div>

                    <div className={card}>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Data the assistant may read</h2>
                        <p className="text-xs text-slate-500 mt-1">
                            Covers all employees of your company. Employee names and teams are always included.
                            Allowed data is sent to OpenAI to write the answer. Screenshots, videos and passwords are never sent.
                        </p>
                        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                            {DATA_OPTIONS.map(({ key, label, hint }) => (
                                <div key={key} className="flex items-center justify-between gap-4 py-3">
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</p>
                                        <p className="text-xs text-slate-500">{hint}</p>
                                    </div>
                                    <Switch checked={form[key]} onChange={(value) => toggle(key, value)} label={label} disabled={saving} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <button type="button" onClick={save} disabled={saving} className="h-10 px-5 rounded-xl bg-primary-600 text-white text-sm font-bold disabled:opacity-60 cursor-pointer">
                        {saving ? 'Saving...' : 'Save daily limit'}
                    </button>

                    <AiSummaryCard />

                    {usage && (
                        <div className={card}>
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Usage</h2>
                                <span className="text-xs font-semibold text-slate-500">Today: {usage.usedToday} / {usage.dailyQuestionLimit}</span>
                            </div>
                            {usage.recent.length === 0 ? (
                                <p className="text-xs text-slate-500 mt-3">No questions asked yet.</p>
                            ) : (
                                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                                    {usage.recent.map((item) => (
                                        <li key={item.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                                            <span className="text-slate-700 dark:text-slate-300 break-words min-w-0">{item.question}</span>
                                            <span className="text-slate-400 shrink-0">{new Date(item.createdAt).toLocaleString()}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
