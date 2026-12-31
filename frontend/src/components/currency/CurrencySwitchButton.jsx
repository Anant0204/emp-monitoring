import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, X, Search, Loader2, AlertTriangle } from 'lucide-react';
import { clsx } from 'clsx';
import currencyService from '../../services/currencyService';
import { useCurrencyStore } from '../../store/currencyStore';
import { formatMoney } from '../../utils/currency';
import { toast } from '../../utils/toastManager';

const message = (err) => err?.userMessage || err?.response?.data?.message || err?.message || 'Something went wrong';

// Navbar button for the admin to change the organization's currency.
// Render it for admins only; the server rejects everyone else.
export function CurrencySwitchButton() {
    const currency = useCurrencyStore((s) => s.currency);
    const setCurrency = useCurrencyStore((s) => s.setCurrency);

    const [open, setOpen] = useState(false);
    const [settings, setSettings] = useState(null);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [selected, setSelected] = useState(null);
    const [preview, setPreview] = useState(null);
    const [previewing, setPreviewing] = useState(false);
    const [previewError, setPreviewError] = useState('');
    const [understood, setUnderstood] = useState(false);
    const [switching, setSwitching] = useState(false);

    // Read fresh on every open: the list comes from the exchange rate service
    useEffect(() => {
        if (!open) return undefined;
        setSettings(null);
        setError('');
        setQuery('');
        setSelected(null);
        setPreview(null);
        setPreviewError('');
        setUnderstood(false);
        currencyService.getSettings().then(setSettings).catch((err) => setError(message(err)));

        const closeOnEscape = (event) => { if (event.key === 'Escape' && !switching) setOpen(false); };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const choose = async (code) => {
        setSelected(code);
        setPreview(null);
        setPreviewError('');
        setUnderstood(false);
        setPreviewing(true);
        try {
            setPreview(await currencyService.preview(code));
        } catch (err) {
            setPreviewError(message(err));
        } finally {
            setPreviewing(false);
        }
    };

    const confirm = async () => {
        if (!preview || !understood || switching) return;
        setSwitching(true);
        setPreviewError('');
        try {
            const result = await currencyService.switchTo({ to: preview.to, expectedRate: preview.rate });
            toast.success(`Currency changed from ${result.from} to ${result.to}. All amounts were converted.`);
            setOpen(false);
            setCurrency(result.to); // the pages reload with the new currency
        } catch (err) {
            setPreviewError(message(err));
        } finally {
            setSwitching(false);
        }
    };

    const choices = useMemo(() => {
        const list = settings?.supported || [];
        const q = query.trim().toLowerCase();
        return q ? list.filter((c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) : list;
    }, [settings, query]);

    const current = settings?.currency || currency;

    return (
        <>
            <button
                onClick={() => setOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[#D6CDBC] bg-[#FBF9F5] px-2.5 text-xs font-bold text-[#29291F] transition-all hover:border-[#B9955B] active:scale-95 dark:border-[#384232] dark:bg-[#1E2419] dark:text-[#F5F1E9] cursor-pointer"
                title="Change the organization currency"
            >
                <Banknote size={15} className="text-[#B9955B]" />
                <span>{currency}</span>
            </button>

            {open && createPortal(
                <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/40" onClick={() => !switching && setOpen(false)} />
                    <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-[#E5DED2] bg-[#FBF9F5] shadow-2xl dark:border-[#384232] dark:bg-[#1A1F18]">
                        <div className="flex items-center justify-between border-b border-[#E5DED2] px-5 py-4 dark:border-[#384232]">
                            <div>
                                <h3 className="font-serif text-lg font-bold text-[#29291F] dark:text-[#F5F1E9]">Organization currency</h3>
                                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">Now: <span className="font-bold">{current}</span>. Every amount in the app uses it.</p>
                            </div>
                            <button onClick={() => !switching && setOpen(false)} className="text-[#777367] hover:text-[#29291F] cursor-pointer"><X size={18} /></button>
                        </div>

                        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                            {error && <p className="text-xs font-semibold text-[#B04A4A]">{error}</p>}
                            {!settings && !error && <p className="text-xs text-[#777367]"><Loader2 size={14} className="mr-2 inline animate-spin" />Loading...</p>}

                            {settings && settings.rateApiConfigured === false && (
                                <p className="rounded-xl border border-[#EBC9C9] bg-[#FBEDED] p-3 text-xs font-semibold text-[#B04A4A] dark:border-[#5A3030] dark:bg-[#2B1D1D]">
                                    The exchange rate service is not set up on the server, so the currency cannot be changed yet.
                                </p>
                            )}

                            {settings && (
                                <>
                                    <div className="relative">
                                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" />
                                        <input
                                            value={query}
                                            onChange={(e) => setQuery(e.target.value)}
                                            placeholder="Search currency (USD, Euro...)"
                                            className="w-full rounded-xl border border-[#E5DED2] bg-[#F5F1E9] py-2.5 pl-9 pr-3 text-xs font-semibold text-[#29291F] outline-none focus:border-[#B9955B] dark:border-[#384232] dark:bg-[#1E2419] dark:text-[#F5F1E9]"
                                        />
                                    </div>
                                    {settings.supportedFromService === false && settings.rateApiConfigured && (
                                        <p className="text-[11px] text-[#C98A3C]">The rate service did not answer, so only a short default list is shown.</p>
                                    )}
                                    <div className="max-h-48 overflow-y-auto rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                                        {choices.length === 0 && <p className="p-3 text-xs text-[#777367]">No currency found.</p>}
                                        {choices.map((c) => (
                                            <button
                                                key={c.code}
                                                disabled={c.code === current || switching}
                                                onClick={() => choose(c.code)}
                                                className={clsx(
                                                    'flex w-full items-center justify-between border-b border-[#E5DED2]/60 px-3 py-2 text-left text-xs last:border-0 dark:border-[#384232]/60',
                                                    c.code === current ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-[#EEE8DD] dark:hover:bg-[#283025]',
                                                    selected === c.code && 'bg-[#EEE8DD] dark:bg-[#283025]'
                                                )}
                                            >
                                                <span><span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">{c.code}</span> <span className="text-[#777367] dark:text-[#B8B3A7]">{c.name}</span></span>
                                                <span className="font-semibold text-[#777367]">{c.code === current ? 'Current' : c.symbol}</span>
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}

                            {previewing && <p className="text-xs text-[#777367]"><Loader2 size={14} className="mr-2 inline animate-spin" />Getting today's rate...</p>}
                            {previewError && <p className="text-xs font-semibold text-[#B04A4A]">{previewError}</p>}

                            {preview && (
                                <div className="space-y-3 rounded-xl border border-[#E5DED2] bg-[#F5F1E9] p-4 text-xs dark:border-[#384232] dark:bg-[#1E2419]">
                                    <div className="font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        1 {preview.from} = {preview.rate} {preview.to}
                                        <div className="mt-0.5 font-normal text-[#777367] dark:text-[#B8B3A7]">
                                            Example: {formatMoney(preview.example.from, preview.from)} becomes {formatMoney(preview.example.to, preview.to)}
                                        </div>
                                    </div>
                                    <div className="text-[#777367] dark:text-[#B8B3A7]">
                                        Will be converted: employee hourly and daily rates, project bill rates (per hour) and budgets, invoices ({preview.counts.invoices}),
                                        and timesheet pay ({preview.counts.timesheets} timesheets). Projects: {preview.counts.projects}, employees: {preview.counts.employees}.
                                    </div>
                                    <div className="flex gap-2 rounded-lg bg-[#FAF0E1] p-3 text-[#8C6A2F] dark:bg-[#2C2415] dark:text-[#E5B56D]">
                                        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                                        <span>
                                            This changes every saved amount once, at today's rate. It cannot be undone; going back is another conversion and
                                            small rounding differences can appear. Take a database backup first.
                                        </span>
                                    </div>
                                    <label className="flex cursor-pointer items-start gap-2 font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="mt-0.5" />
                                        I understand and want to change the currency to {preview.to}.
                                    </label>
                                </div>
                            )}

                            {settings?.history?.length > 0 && (
                                <div>
                                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Recent changes</div>
                                    {settings.history.map((h) => (
                                        <div key={h.id} className="flex justify-between border-b border-[#E5DED2]/60 py-1.5 text-[11px] text-[#777367] last:border-0 dark:border-[#384232]/60 dark:text-[#B8B3A7]">
                                            <span>{h.from} to {h.to} at {h.rate}</span>
                                            <span>{h.changedByName || 'Admin'} · {new Date(h.createdAt).toLocaleDateString()}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 border-t border-[#E5DED2] px-5 py-3 dark:border-[#384232]">
                            <button onClick={() => !switching && setOpen(false)} className="h-9 rounded-xl border border-[#D6CDBC] px-4 text-xs font-semibold text-[#777367] cursor-pointer dark:border-[#384232]">Close</button>
                            <button
                                onClick={confirm}
                                disabled={!preview || !understood || switching}
                                className="flex h-9 items-center gap-1.5 rounded-xl bg-[#30382B] px-4 text-xs font-semibold text-[#FDFBF7] cursor-pointer hover:bg-[#3C4536] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {switching && <Loader2 size={13} className="animate-spin" />}
                                {preview ? `Change to ${preview.to}` : 'Change currency'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
