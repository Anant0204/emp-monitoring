import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, Plus, X, Send, CheckCircle2, Printer, Ban, Trash2, Loader2, Clock3, Pencil } from 'lucide-react';
import payrollService from '../../services/payrollService';
import projectService from '../../services/projectService';
import { formatMoney, currencySymbol } from '../../utils/currency';
import { toast } from '../../utils/toastManager';

const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';
const statusOf = (inv) => inv.displayStatus || inv.status;
const dayText = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

const STATUS = {
    DRAFT: { label: 'Draft', cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20' },
    SENT: { label: 'Sent', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20' },
    PENDING: { label: 'Sent', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20' },
    OVERDUE: { label: 'Overdue', cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20' },
    PAID: { label: 'Paid', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' },
    CANCELLED: { label: 'Cancelled', cls: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20 line-through' },
};
const FILTERS = [['ALL', 'All'], ['DRAFT', 'Draft'], ['SENT', 'Sent'], ['OVERDUE', 'Overdue'], ['PAID', 'Paid'], ['CANCELLED', 'Cancelled']];
const METHODS = [['BANK_TRANSFER', 'Bank transfer'], ['UPI', 'UPI'], ['CASH', 'Cash'], ['CHEQUE', 'Cheque'], ['CARD', 'Card'], ['OTHER', 'Other']];

const input = 'w-full h-10 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9]';
const label = 'text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1 block';
const btnMain = 'px-4 py-2.5 bg-[#C9A96E] hover:bg-[#d8b87d] text-[#161C14] rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2';
const btnSoft = 'px-3.5 py-2 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] font-bold text-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5';

const StatusChip = ({ inv }) => {
    const s = STATUS[statusOf(inv)] || STATUS.DRAFT;
    return <span className={`px-2 py-0.5 rounded-full border text-[9px] font-bold uppercase tracking-wider ${s.cls}`}>{s.label}</span>;
};

const Modal = ({ title, onClose, wide, children }) => createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 bg-black/70 backdrop-blur-md" onClick={onClose}>
        <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto bg-[#FBF9F5] dark:bg-[#1E2419] rounded-2xl p-5 md:p-7 shadow-2xl border border-[#E5DED2] dark:border-[#384232] text-left`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-[#E5DED2] dark:border-[#384232]">
                <h3 className="text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">{title}</h3>
                <button onClick={onClose} className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] text-[#777367]"><X size={18} /></button>
            </div>
            {children}
        </div>
    </div>,
    document.body
);

const monthStart = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const plusDays = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------- Create from approved time ---------- */
const CreateFromTimeModal = ({ onClose, onDone }) => {
    const [projects, setProjects] = useState([]);
    const [form, setForm] = useState({ projectId: '', periodStart: monthStart(), periodEnd: today(), rate: '', taxPercent: '', discount: '', clientName: '', clientEmail: '', dueDate: plusDays(30), notes: '' });
    const [removed, setRemoved] = useState([]);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const ticket = useRef(0);
    const set = (patch) => setForm((f) => ({ ...f, ...patch }));

    useEffect(() => {
        projectService.getProjects().then((res) => setProjects(res.data || [])).catch(() => setProjects([]));
    }, []);

    const request = useMemo(() => ({
        projectId: form.projectId,
        periodStart: form.periodStart,
        periodEnd: form.periodEnd,
        rate: form.rate === '' ? undefined : Number(form.rate),
        taxPercent: Number(form.taxPercent) || 0,
        discount: Number(form.discount) || 0,
        removeKeys: removed,
    }), [form.projectId, form.periodStart, form.periodEnd, form.rate, form.taxPercent, form.discount, removed]);

    // Reload the preview a moment after the admin stops typing
    useEffect(() => {
        if (!form.projectId || !form.periodStart || !form.periodEnd) { setPreview(null); return undefined; }
        const mine = ++ticket.current;
        setLoading(true);
        const timer = setTimeout(async () => {
            try {
                const res = await payrollService.previewInvoice(request);
                if (mine !== ticket.current) return;
                setPreview(res.data);
                setError('');
            } catch (err) {
                if (mine !== ticket.current) return;
                setPreview(null);
                setError(errText(err));
            } finally {
                if (mine === ticket.current) setLoading(false);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [request, form.projectId, form.periodStart, form.periodEnd]);

    const pickProject = (projectId) => {
        const p = projects.find((x) => x.id === projectId);
        setRemoved([]);
        set({ projectId, clientName: (p && p.clientName) || '' });
    };

    const keptCount = preview ? preview.items.filter((i) => !i.removed).length : 0;
    const toggle = (key) => setRemoved((r) => (r.includes(key) ? r.filter((x) => x !== key) : [...r, key]));

    const save = async () => {
        setSaving(true);
        try {
            await payrollService.createInvoiceFromTime({
                ...request,
                clientName: form.clientName,
                clientEmail: form.clientEmail,
                dueDate: form.dueDate,
                notes: form.notes,
            });
            toast.success('Invoice created as a draft');
            onDone();
        } catch (err) {
            toast.error(errText(err));
        } finally {
            setSaving(false);
        }
    };

    const money = (v) => formatMoney(v, preview?.currency);

    return (
        <Modal title="Create invoice from approved time" onClose={onClose} wide>
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                        <label className={label}>Project</label>
                        <select className={input} value={form.projectId} onChange={(e) => pickProject(e.target.value)}>
                            <option value="">Choose a project</option>
                            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                    </div>
                    <div><label className={label}>From</label><input type="date" className={input} value={form.periodStart} onChange={(e) => set({ periodStart: e.target.value })} /></div>
                    <div><label className={label}>To</label><input type="date" className={input} value={form.periodEnd} onChange={(e) => set({ periodEnd: e.target.value })} /></div>
                </div>

                {!form.projectId && <p className="text-xs text-[#777367]">Choose a project and a period. Only <b>approved</b> and <b>billable</b> project time is billed (Time &amp; Attendance, Project Time).</p>}
                {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
                {loading && <p className="text-xs text-[#777367] flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading approved time...</p>}

                {preview && (
                    <>
                        <div className="rounded-xl border border-[#E5DED2] dark:border-[#384232] overflow-hidden">
                            <table className="w-full text-xs">
                                <thead className="bg-[#EEE8DD]/60 dark:bg-[#252B20] text-[#777367] uppercase text-[10px] tracking-wider">
                                    <tr><th className="text-left p-2.5">Phase</th><th className="text-left p-2.5">Employee</th><th className="text-right p-2.5">Hours</th><th className="text-right p-2.5">Rate</th><th className="text-right p-2.5">Amount</th><th className="p-2.5 w-16" /></tr>
                                </thead>
                                <tbody>
                                    {preview.items.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-[#777367]">No approved, billable and unbilled time in this period.</td></tr>}
                                    {preview.items.map((item) => (
                                        <tr key={item.key} className={`border-t border-[#E5DED2] dark:border-[#384232] ${item.removed ? 'opacity-40 line-through' : ''}`}>
                                            <td className="p-2.5">{item.phaseName || '-'}</td>
                                            <td className="p-2.5 font-semibold">{item.employeeName}</td>
                                            <td className="p-2.5 text-right tabular-nums">{item.hours.toFixed(2)}</td>
                                            <td className="p-2.5 text-right tabular-nums">{money(item.rate)}</td>
                                            <td className="p-2.5 text-right tabular-nums font-bold">{money(item.amount)}</td>
                                            <td className="p-2.5 text-right no-underline"><button className="text-[10px] font-bold text-[#B9955B] hover:underline" onClick={() => toggle(item.key)}>{item.removed ? 'Add' : 'Remove'}</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {(preview.notApprovedHours > 0 || preview.nonBillableHours > 0 || preview.alreadyInvoicedHours > 0) && (
                            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                                {preview.notApprovedHours > 0 && <p><Clock3 size={12} className="inline mr-1" />{preview.notApprovedHours.toFixed(2)} h are not billed: not approved yet.</p>}
                                {preview.nonBillableHours > 0 && <p>{preview.nonBillableHours.toFixed(2)} h are non-billable.</p>}
                                {preview.alreadyInvoicedHours > 0 && <p>{preview.alreadyInvoicedHours.toFixed(2)} h are already on another invoice.</p>}
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div><label className={label}>Rate / hour ({currencySymbol(preview.currency)}) - project: {money(preview.project.billableRate)}</label><input type="number" min="0" className={input} placeholder={String(preview.project.billableRate)} value={form.rate} onChange={(e) => set({ rate: e.target.value })} /></div>
                            <div><label className={label}>Tax %</label><input type="number" min="0" max="100" className={input} placeholder="0" value={form.taxPercent} onChange={(e) => set({ taxPercent: e.target.value })} /></div>
                            <div><label className={label}>Discount ({currencySymbol(preview.currency)})</label><input type="number" min="0" className={input} placeholder="0" value={form.discount} onChange={(e) => set({ discount: e.target.value })} /></div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div><label className={label}>Client name</label><input className={input} value={form.clientName} onChange={(e) => set({ clientName: e.target.value })} /></div>
                            <div><label className={label}>Client email (needed to send)</label><input type="email" className={input} placeholder="client@example.com" value={form.clientEmail} onChange={(e) => set({ clientEmail: e.target.value })} /></div>
                            <div><label className={label}>Due date</label><input type="date" className={input} value={form.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></div>
                        </div>
                        <div><label className={label}>Notes</label><textarea className={`${input} h-16 py-2 resize-none`} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                            <div className="text-xs space-y-0.5 tabular-nums">
                                <p className="text-[#777367]">Subtotal {money(preview.totals.subtotal)}{preview.totals.discount > 0 && ` - discount ${money(preview.totals.discount)}`}{preview.totals.taxAmount > 0 && ` + tax ${money(preview.totals.taxAmount)}`}</p>
                                <p className="text-base font-black text-[#29291F] dark:text-[#F5F1E9]">Total {money(preview.totals.amount)}</p>
                            </div>
                            <button className={btnMain} disabled={saving || keptCount === 0 || !form.clientName.trim()} onClick={save}>
                                {saving && <Loader2 size={14} className="animate-spin" />} Create draft invoice
                            </button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

/* ---------- One invoice ---------- */
const DetailModal = ({ invoiceId, invoices, onClose, onChanged }) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    const [busy, setBusy] = useState('');
    const [paying, setPaying] = useState(false);
    const [editing, setEditing] = useState(false);
    const [pay, setPay] = useState({ paidAt: today(), paymentMethod: 'BANK_TRANSFER', paymentRef: '' });
    const [edit, setEdit] = useState({});

    if (!inv) return null;
    const status = statusOf(inv);
    const money = (v) => formatMoney(v, inv.currency);
    const hasItems = (inv.items || []).length > 0;

    const run = async (key, action, okText) => {
        setBusy(key);
        try {
            const res = await action();
            toast.success(okText(res));
            await onChanged();
            return true;
        } catch (err) {
            toast.error(errText(err));
            return false;
        } finally {
            setBusy('');
        }
    };

    const send = () => {
        if (!inv.clientEmail) { toast.error("Add the client's email first (Edit)"); return; }
        if (!window.confirm(`Email invoice ${inv.invoiceNumber} to ${inv.clientEmail}?`)) return;
        run('send', () => payrollService.sendInvoice(inv.id), (res) => (res.data?.emailSimulated ? 'Marked as sent (email is not configured, so nothing was really mailed)' : 'Invoice emailed to the client'));
    };
    const markPaid = async () => { if (await run('paid', () => payrollService.markInvoicePaid(inv.id, pay), () => 'Invoice marked as paid')) setPaying(false); };
    const cancel = () => { if (window.confirm(`Cancel invoice ${inv.invoiceNumber}? Its time can be billed again.`)) run('cancel', () => payrollService.cancelInvoice(inv.id), () => 'Invoice cancelled'); };
    const remove = async () => {
        if (!window.confirm(`Delete draft ${inv.invoiceNumber}? Its time can be billed again.`)) return;
        if (await run('delete', () => payrollService.deleteInvoice(inv.id), () => 'Draft deleted')) onClose();
    };
    const saveEdit = async () => { if (await run('edit', () => payrollService.updateInvoice(inv.id, edit), () => 'Invoice updated')) setEditing(false); };
    const startEdit = () => {
        setEdit({ clientName: inv.clientName, clientEmail: inv.clientEmail || '', dueDate: dayText(inv.dueDate), notes: inv.notes || '', taxPercent: inv.taxPercent || 0, discount: inv.discount || 0, amount: inv.amount });
        setEditing(true);
    };
    const print = async () => {
        const w = window.open('', '_blank');
        if (!w) { toast.error('Allow pop-ups to print the invoice'); return; }
        try {
            const res = await payrollService.getInvoiceHtml(inv.id);
            w.document.write(res.data.html);
            w.document.close();
            w.focus();
            setTimeout(() => w.print(), 300);
        } catch (err) {
            w.close();
            toast.error(errText(err));
        }
    };

    return (
        <Modal title={`Invoice ${inv.invoiceNumber}`} onClose={onClose} wide>
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p className="font-bold text-base text-[#29291F] dark:text-[#F5F1E9]">{inv.clientName}</p>
                        <p className="text-[11px] text-[#777367]">{inv.clientEmail || 'No client email'} • Issued {dayText(inv.issueDate)} • Due {dayText(inv.dueDate)}</p>
                        {inv.periodStart && <p className="text-[11px] text-[#777367]">Time period {dayText(inv.periodStart)} to {dayText(inv.periodEnd)}</p>}
                    </div>
                    <StatusChip inv={inv} />
                </div>

                {hasItems ? (
                    <div className="rounded-xl border border-[#E5DED2] dark:border-[#384232] overflow-hidden">
                        <table className="w-full text-xs">
                            <thead className="bg-[#EEE8DD]/60 dark:bg-[#252B20] text-[#777367] uppercase text-[10px] tracking-wider"><tr><th className="text-left p-2.5">Description</th><th className="text-right p-2.5">Hours</th><th className="text-right p-2.5">Rate</th><th className="text-right p-2.5">Amount</th></tr></thead>
                            <tbody>
                                {inv.items.map((it) => (
                                    <tr key={it.id} className="border-t border-[#E5DED2] dark:border-[#384232]"><td className="p-2.5">{it.description}</td><td className="p-2.5 text-right tabular-nums">{Number(it.hours).toFixed(2)}</td><td className="p-2.5 text-right tabular-nums">{money(it.rate)}</td><td className="p-2.5 text-right tabular-nums font-bold">{money(it.amount)}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="text-xs text-[#777367]">Manual invoice (no time lines). {inv.notes}</p>}

                <div className="text-right text-xs tabular-nums space-y-0.5">
                    {hasItems && <p className="text-[#777367]">Subtotal {money(inv.subtotal)}{inv.discount > 0 && ` - discount ${money(inv.discount)}`}{inv.taxAmount > 0 && ` + tax ${inv.taxPercent}% ${money(inv.taxAmount)}`}</p>}
                    <p className="text-lg font-black text-[#29291F] dark:text-[#F5F1E9]">Total {money(inv.amount)}</p>
                    {inv.sentAt && <p className="text-[#777367]">Sent on {dayText(inv.sentAt)}</p>}
                    {inv.paidAt && <p className="text-emerald-600 font-semibold">Paid on {dayText(inv.paidAt)}{inv.paymentMethod && ` by ${inv.paymentMethod.replace('_', ' ').toLowerCase()}`}{inv.paymentRef && ` (ref ${inv.paymentRef})`}</p>}
                </div>

                {editing && (
                    <div className="rounded-xl border border-[#E5DED2] dark:border-[#384232] p-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div><label className={label}>Client name</label><input className={input} value={edit.clientName} onChange={(e) => setEdit({ ...edit, clientName: e.target.value })} /></div>
                            <div><label className={label}>Client email</label><input type="email" className={input} value={edit.clientEmail} onChange={(e) => setEdit({ ...edit, clientEmail: e.target.value })} /></div>
                            <div><label className={label}>Due date</label><input type="date" className={input} value={edit.dueDate} onChange={(e) => setEdit({ ...edit, dueDate: e.target.value })} /></div>
                        </div>
                        {hasItems ? (
                            <div className="grid grid-cols-2 gap-3">
                                <div><label className={label}>Tax %</label><input type="number" min="0" max="100" className={input} value={edit.taxPercent} onChange={(e) => setEdit({ ...edit, taxPercent: e.target.value })} /></div>
                                <div><label className={label}>Discount</label><input type="number" min="0" className={input} value={edit.discount} onChange={(e) => setEdit({ ...edit, discount: e.target.value })} /></div>
                            </div>
                        ) : (
                            <div><label className={label}>Amount</label><input type="number" min="0" className={input} value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></div>
                        )}
                        <div><label className={label}>Notes</label><textarea className={`${input} h-16 py-2 resize-none`} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
                        <div className="flex gap-2 justify-end">
                            <button className={btnSoft} onClick={() => setEditing(false)}>Close</button>
                            <button className={btnMain} disabled={busy === 'edit'} onClick={saveEdit}>{busy === 'edit' && <Loader2 size={14} className="animate-spin" />} Save changes</button>
                        </div>
                    </div>
                )}

                {paying && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div><label className={label}>Paid on</label><input type="date" max={today()} className={input} value={pay.paidAt} onChange={(e) => setPay({ ...pay, paidAt: e.target.value })} /></div>
                            <div><label className={label}>Method</label><select className={input} value={pay.paymentMethod} onChange={(e) => setPay({ ...pay, paymentMethod: e.target.value })}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                            <div><label className={label}>Reference no. (optional)</label><input className={input} placeholder="UTR / cheque no." value={pay.paymentRef} onChange={(e) => setPay({ ...pay, paymentRef: e.target.value })} /></div>
                        </div>
                        <div className="flex gap-2 justify-end">
                            <button className={btnSoft} onClick={() => setPaying(false)}>Close</button>
                            <button className={btnMain} disabled={busy === 'paid'} onClick={markPaid}>{busy === 'paid' && <Loader2 size={14} className="animate-spin" />} Confirm payment</button>
                        </div>
                    </div>
                )}

                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E5DED2] dark:border-[#384232]">
                    {['DRAFT', 'SENT', 'PENDING', 'OVERDUE'].includes(status) && <button className={btnMain} disabled={!!busy} onClick={send}>{busy === 'send' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {inv.sentAt ? 'Send again' : 'Send to client'}</button>}
                    {!['PAID', 'CANCELLED'].includes(status) && <button className={btnSoft} disabled={!!busy} onClick={() => { setPaying(true); setEditing(false); }}><CheckCircle2 size={14} /> Mark paid</button>}
                    {inv.status === 'DRAFT' && <button className={btnSoft} disabled={!!busy} onClick={() => { startEdit(); setPaying(false); }}><Pencil size={14} /> Edit</button>}
                    <button className={btnSoft} disabled={!!busy} onClick={print}><Printer size={14} /> Print / PDF</button>
                    {!['PAID', 'CANCELLED'].includes(status) && inv.status !== 'DRAFT' && <button className={`${btnSoft} text-rose-600`} disabled={!!busy} onClick={cancel}><Ban size={14} /> Cancel invoice</button>}
                    {inv.status === 'DRAFT' && <button className={`${btnSoft} text-rose-600`} disabled={!!busy} onClick={remove}><Trash2 size={14} /> Delete draft</button>}
                </div>
            </div>
        </Modal>
    );
};

/* ---------- The Invoices tab ---------- */
export function InvoicesTab({ invoices, onReload, onManual }) {
    const [filter, setFilter] = useState('ALL');
    const [creating, setCreating] = useState(false);
    const [openId, setOpenId] = useState(null);

    const shown = useMemo(() => invoices.filter((i) => {
        const s = statusOf(i);
        if (filter === 'ALL') return true;
        if (filter === 'SENT') return s === 'SENT' || s === 'PENDING';
        return s === filter;
    }), [invoices, filter]);

    return (
        <div className="rounded-[2rem] border border-slate-200 bg-white p-4 md:p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <h3 className="text-base md:text-lg font-bold">Invoices</h3>
                <div className="flex gap-2">
                    <button className={btnMain} onClick={() => setCreating(true)}><Plus size={14} /> Create from approved time</button>
                    <button className={btnSoft} onClick={onManual}>Manual invoice</button>
                </div>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-4">
                {FILTERS.map(([key, text]) => (
                    <button key={key} onClick={() => setFilter(key)} className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-all ${filter === key ? 'bg-[#C9A96E] border-[#C9A96E] text-[#161C14]' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-[#C9A96E]'}`}>{text}</button>
                ))}
            </div>

            <div className="space-y-3">
                {shown.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">{invoices.length === 0 ? 'No invoices yet. Create one from approved time.' : 'No invoices in this filter.'}</p>}
                {shown.map((inv) => (
                    <button key={inv.id} onClick={() => setOpenId(inv.id)} className="w-full text-left flex items-center justify-between p-3 md:p-4 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-[#C9A96E] transition-all bg-slate-50/50 dark:bg-slate-800/30">
                        <div className="flex items-center gap-3 truncate">
                            <div className="h-10 w-10 shrink-0 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400"><FileText size={20} /></div>
                            <div className="truncate">
                                <h4 className="font-bold text-sm md:text-base text-slate-900 dark:text-white truncate">{inv.clientName}</h4>
                                <p className="text-[10px] md:text-xs text-slate-500 font-medium">#{inv.invoiceNumber} • {dayText(inv.issueDate)}{inv.periodStart ? ` • ${dayText(inv.periodStart)} to ${dayText(inv.periodEnd)}` : ''}</p>
                            </div>
                        </div>
                        <div className="text-right shrink-0 ml-4 space-y-1">
                            <p className="font-black text-sm md:text-base text-slate-900 dark:text-white tabular-nums">{formatMoney(inv.amount || 0, inv.currency)}</p>
                            <StatusChip inv={inv} />
                        </div>
                    </button>
                ))}
            </div>

            {creating && <CreateFromTimeModal onClose={() => setCreating(false)} onDone={async () => { setCreating(false); await onReload(); }} />}
            {openId && <DetailModal invoiceId={openId} invoices={invoices} onClose={() => setOpenId(null)} onChanged={onReload} />}
        </div>
    );
}

export default InvoicesTab;
