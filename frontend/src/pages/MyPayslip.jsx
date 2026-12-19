import { useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import salaryService from '../services/salaryService';
import { formatMoney, formatMoneyPlain } from '../utils/currency';

const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';

const monthLabel = (period) => {
    const [y, m] = String(period).split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

/** The logged-in person's own finalized payslips (read only). */
export function MyPayslip() {
    const [list, setList] = useState(null);
    const [period, setPeriod] = useState('');
    const [slip, setSlip] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        salaryService.myPayslips()
            .then(rows => { setList(rows); if (rows.length) setPeriod(rows[0].period); })
            .catch(err => { setError(errText(err)); setList([]); });
    }, []);

    useEffect(() => {
        if (!period) { setSlip(null); return; }
        setError('');
        salaryService.myPayslip(period).then(setSlip).catch(err => { setSlip(null); setError(errText(err)); });
    }, [period]);

    const particulars = slip?.details?.particulars || [];
    const earnings = particulars.filter(p => p.type === 'Earning' && p.amount > 0);
    const deductions = particulars.filter(p => p.type === 'Deduction' && p.amount > 0);
    const money = (v) => formatMoney(v, slip?.currency);
    const plain = (v) => formatMoneyPlain(v, slip?.currency);

    const downloadPdf = () => {
        const doc = new jsPDF();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.text(slip.details?.orgName || 'Payslip', 14, 18);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.text(`Payslip for ${monthLabel(slip.period)}`, 14, 25);
        doc.text(`Employee: ${slip.details?.employee?.fullName || ''}   Role: ${slip.details?.employee?.role || ''}`, 14, 31);
        doc.text(`Paid days: ${slip.payableDays} of ${slip.workingDays} working days`, 14, 37);
        autoTable(doc, {
            startY: 43,
            head: [['Earnings', 'Fixed Pay', 'Actual Pay']],
            body: earnings.map(p => [p.label, p.monthly == null ? '-' : plain(p.monthly), plain(p.amount)]).concat([['Total earnings', '', plain(slip.grossEarned)]]),
            theme: 'grid', headStyles: { fillColor: [48, 56, 43] }
        });
        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 6,
            head: [['Deductions', 'Fixed Pay', 'Actual Pay']],
            body: deductions.map(p => [p.label, p.monthly == null ? '-' : plain(p.monthly), plain(p.amount)]).concat([['Total deductions', '', plain(slip.totalDeductions)]]),
            theme: 'grid', headStyles: { fillColor: [127, 29, 29] }
        });
        doc.setFont('helvetica', 'bold');
        doc.text(`Net pay: ${plain(slip.netPay)}`, 14, doc.lastAutoTable.finalY + 12);
        doc.save(`payslip-${slip.period}.pdf`);
    };

    return (
        <div className="p-4 max-w-3xl mx-auto space-y-3 text-[#29291F] dark:text-[#F5F1E9]">
            <div>
                <h1 className="font-serif text-2xl font-bold">My Payslip</h1>
                <p className="text-xs text-[#777367] dark:text-[#B8B3A7]">Your finalized monthly payslips. A month appears here after your admin finalizes it.</p>
            </div>

            {list === null && <p className="text-xs text-slate-400">Loading...</p>}
            {list && list.length === 0 && !error && (
                <div className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] p-6 text-center text-sm text-[#777367]">
                    <FileText className="mx-auto mb-2 opacity-50" size={22} />
                    No payslip has been finalized for you yet.
                </div>
            )}
            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

            {list && list.length > 0 && (
                <div className="flex items-center gap-2">
                    <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Month</label>
                    <select value={period} onChange={(e) => setPeriod(e.target.value)}
                        className="h-9 px-3 rounded-lg border border-[#D6CDBC] dark:border-[#384232] bg-white dark:bg-[#1E2419] text-xs font-bold">
                        {list.map(r => <option key={r.period} value={r.period}>{monthLabel(r.period)}</option>)}
                    </select>
                    {slip && (
                        <button onClick={downloadPdf}
                            className="ml-auto h-9 px-3 rounded-lg bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <Download size={13} /> Download PDF
                        </button>
                    )}
                </div>
            )}

            {slip && (
                <div className="rounded-xl border border-[#D6CDBC] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] p-4 space-y-4">
                    <div className="flex flex-wrap justify-between gap-2 text-xs">
                        <div>
                            <p className="font-serif text-base font-semibold">{slip.details?.orgName}</p>
                            <p className="text-[#777367]">Payslip for {monthLabel(slip.period)}</p>
                        </div>
                        <div className="text-right text-[#777367]">
                            <p>Paid days: <strong className="text-[#29291F] dark:text-[#F5F1E9]">{slip.payableDays}</strong> of {slip.workingDays} working days</p>
                            {slip.finalizedByName && <p>Finalized by {slip.finalizedByName}</p>}
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                        {[['Earnings', earnings, 'text-emerald-700 dark:text-emerald-400'], ['Deductions', deductions, 'text-red-600 dark:text-red-400']].map(([title, rows, color]) => (
                            <div key={title}>
                                <p className={`text-[11px] font-black uppercase tracking-wider mb-1 ${color}`}>{title}</p>
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">
                                            <th className="py-1 text-left font-bold"></th>
                                            <th className="py-1 text-right font-bold">Fixed Pay</th>
                                            <th className="py-1 text-right font-bold">Actual Pay</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {rows.length === 0 && <tr><td className="py-1 text-[#777367]">None</td></tr>}
                                        {rows.map((p, i) => (
                                            <tr key={i} className="border-b border-[#D6CDBC]/50 dark:border-[#384232]/60">
                                                <td className="py-1">{p.label}</td>
                                                <td className="py-1 text-right tabular-nums text-[#777367] dark:text-[#B8B3A7]">{p.monthly == null ? '-' : money(p.monthly)}</td>
                                                <td className="py-1 text-right tabular-nums font-semibold">{money(p.amount)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#EEE8DD]/60 dark:bg-[#1E2419] p-3 text-center">
                        <div><p className="text-[10px] font-black uppercase text-slate-400">Total earnings</p><p className="text-sm font-black tabular-nums">{money(slip.grossEarned)}</p></div>
                        <div><p className="text-[10px] font-black uppercase text-slate-400">Total deductions</p><p className="text-sm font-black text-red-600 tabular-nums">{money(slip.totalDeductions)}</p></div>
                        <div><p className="text-[10px] font-black uppercase text-slate-400">Net pay</p><p className="text-sm font-black text-emerald-600 tabular-nums">{money(slip.netPay)}</p></div>
                    </div>

                    {slip.details?.employer && (slip.details.employer.pf > 0 || slip.details.employer.esic > 0) && (
                        <p className="text-[10px] text-[#777367]">
                            Paid by your employer on top of your salary (not deducted from it): PF {money(slip.details.employer.pf)}{slip.details.employer.esic > 0 ? `, ESIC ${money(slip.details.employer.esic)}` : ''}.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
