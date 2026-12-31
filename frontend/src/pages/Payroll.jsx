import {
    Banknote,
    FileText,
    Globe,
    UserCheck,
    Download,
    Clock,
    CheckCircle2,
    Timer,
    TrendingUp,
    CreditCard,
    Plus,
    MoreHorizontal,
    X,
    Receipt,
    Building2,
    Search,
    ChevronLeft,
    ChevronRight,
    Send,
    ChevronDown,
    MessageCircle,
    ShieldCheck,
    Link2,
    Loader2,
    Zap
} from 'lucide-react';
import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import usePayrollStore from '../store/payrollStore';
import { formatMoney, formatMoneyPlain, currencySymbol } from '../utils/currency';
import { FilterDropdown } from '../components/FilterDropdown';
import { InvoicesTab } from '../components/invoices/InvoicesTab';
import { GlobalCalendar } from '../components/GlobalCalendar';
import { useFilterStore } from '../store/filterStore';
import { useRealTime } from '../hooks/RealTimeContext';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    BarChart,
    Bar,
    Cell
} from 'recharts';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

import api from '../services/apiClient';
import payrollService from '../services/payrollService';
import salaryService from '../services/salaryService';
import { useAuthStore } from '../store/authStore';
import { toast } from '../utils/toastManager';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const cn = (...inputs) => twMerge(clsx(inputs));

// Money still to come in: sent invoices that are not paid yet (a draft or a cancelled one is not owed)
const isOutstanding = (invoice) => ['SENT', 'PENDING', 'OVERDUE'].includes(invoice.displayStatus || invoice.status);

const StatCard = ({ title, value, subValue, icon: Icon, color, accentClass = "border-l-[#5E7D64]", trend }) => (
    <div className={cn("rounded-xl border border-[#D6CDBC] dark:border-[#384232] border-l-[3px] bg-[#FBF9F5] dark:bg-[#252B20] p-2.5 shadow-warm-xs transition-all hover:border-[#B9955B]/60 hover:shadow-warm-md group flex flex-col justify-between", accentClass)}>
        <div className="flex items-center justify-between mb-1">
            <div className={cn("h-6 w-6 rounded-md flex items-center justify-center transition-transform group-hover:scale-105 shadow-xs text-white", color)}>
                <Icon size={12} />
            </div>
            {trend !== undefined && (
                <div className={cn(
                    "flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider",
                    trend >= 0 
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20" 
                        : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20"
                )}>
                    {trend >= 0 ? '+' : ''}{trend}%
                </div>
            )}
        </div>
        <div>
            <h3 className="text-[9px] font-bold text-[#777367] dark:text-[#B8B3A7] uppercase tracking-wider mb-0.5">{title}</h3>
            <p className="text-base sm:text-lg font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight tracking-tight tabular-nums">{value}</p>
            <p className="text-[9px] font-medium text-[#777367] dark:text-[#9E988A] truncate mt-0.5">{subValue}</p>
        </div>
    </div>
);

export function Payroll() {
    const { employees, addNotification, socket } = useRealTime();
    const { 
        summary, 
        records: payrollTimesheets, 
        invoices: storeInvoices, 
        fetchSummary, 
        fetchRecords, 
        fetchInvoices,
        createInvoice,
        loading 
    } = usePayrollStore();

    const { dateRange, selectedEmployee, selectedTeam } = useFilterStore();

    // Real dynamic monthly trend from backend database summary
    const earningsData = useMemo(() => {
        if (summary?.monthlyTrends && summary.monthlyTrends.length > 0) {
            return summary.monthlyTrends;
        }
        return [
            { month: 'Current', earnings: summary?.totalPayroll || 0, hours: summary?.totalHours || 0 }
        ];
    }, [summary?.monthlyTrends, summary?.totalPayroll, summary?.totalHours]);

    const [selectedPayslip, setSelectedPayslip] = useState(null);

    // Finalizing a month (admin): one finished calendar month in the date filter, saved as a frozen payslip
    const { role: authRole, user: authUser } = useAuthStore();
    const isAdmin = String(authRole || authUser?.role || '').toUpperCase() === 'ADMIN';
    const slipMonth = useMemo(() => {
        const { start, end } = dateRange || {};
        if (!start || !end) return null;
        const month = String(start).slice(0, 7);
        const [y, m] = month.split('-').map(Number);
        const last = `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
        return String(start).slice(0, 10) === `${month}-01` && String(end).slice(0, 10) === last ? month : null;
    }, [dateRange]);
    const monthOver = !!slipMonth && slipMonth < new Date().toISOString().slice(0, 7);
    const [slips, setSlips] = useState({});
    const [busySlip, setBusySlip] = useState(null);
    const loadSlips = () => {
        if (!slipMonth) { setSlips({}); return Promise.resolve(); }
        return salaryService.listPayslips(slipMonth)
            .then(list => setSlips(Object.fromEntries(list.map(s => [s.employeeId, s]))))
            .catch(() => setSlips({}));
    };
    useEffect(() => { loadSlips(); }, [slipMonth]); // eslint-disable-line react-hooks/exhaustive-deps
    const errText = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';

    const finalizeSlip = async (row) => {
        if (!window.confirm(`Finalize ${row.employee}'s payslip for ${slipMonth}? It is saved and frozen until you reopen it, and the employee sees it in My Payslip.`)) return false;
        setBusySlip(row.id);
        try {
            await salaryService.finalize(row.id, slipMonth);
            toast.success(`Payslip finalized for ${row.employee}. It is now in their My Payslip.`);
            await loadSlips();
            return true;
        } catch (err) {
            toast.error(errText(err));
            return false;
        } finally { setBusySlip(null); }
    };
    // Finalize the whole month for everyone paid monthly; people who cannot be finalized are listed with the reason
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkResult, setBulkResult] = useState(null);
    const finalizeAllSlips = async () => {
        if (!window.confirm(`Finalize the payslips of everyone paid monthly for ${slipMonth}? Each one is saved and frozen. People whose attendance is not locked are skipped.`)) return;
        setBulkBusy(true);
        setBulkResult(null);
        try {
            const result = await salaryService.finalizeAll(slipMonth);
            setBulkResult(result);
            if (result.finalized.length) toast.success(`${result.finalized.length} payslip(s) finalized`);
            else toast.error('No payslip was finalized');
            await loadSlips();
        } catch (err) {
            toast.error(errText(err));
        } finally { setBulkBusy(false); }
    };
    const reopenSlip = async (row) => {
        const reason = window.prompt(`Reopen ${row.employee}'s payslip for ${slipMonth}? Enter a reason (optional), or Cancel to keep it.`, '');
        if (reason === null) return;
        setBusySlip(row.id);
        try {
            await salaryService.reopen(row.id, slipMonth, reason.trim() || undefined);
            toast.success(`Payslip reopened for ${row.employee}`);
            await loadSlips();
        } catch (err) {
            toast.error(errText(err));
        } finally { setBusySlip(null); }
    };
    // A finalized payslip opens as it was saved, not as it would be calculated today
    const openSlip = async (row) => {
        if (!slips[row.id]) { setSelectedPayslip(row); return; }
        try {
            const saved = await salaryService.getPayslip(row.id, slipMonth);
            setSelectedPayslip({
                ...row,
                particulars: saved.details?.particulars || row.particulars,
                grossPay: saved.grossEarned, deductions: saved.totalDeductions, netPay: saved.netPay,
                payableDays: saved.payableDays, workingDays: saved.workingDays,
                status: 'Finalized', finalized: true
            });
        } catch (err) {
            toast.error(errText(err));
            setSelectedPayslip(row);
        }
    };
    const [isSendingSlip, setIsSendingSlip] = useState(false);
    // A link from Monthly Attendance can open a tab and a month: /payroll?tab=payslips&month=2026-01
    const [searchParams] = useSearchParams();
    const linkTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(['overview', 'payslips', 'invoices'].includes(linkTab) ? linkTab : 'overview'); // overview, payslips, invoices
    useEffect(() => {
        const m = searchParams.get('month');
        if (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) {
            const [y, mo] = m.split('-').map(Number);
            const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
            useFilterStore.getState().setDateRange(`${m}-01`, `${m}-${String(last).padStart(2, '0')}`);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    // The payroll page starts on this week (Monday to Sunday), not on one day: a weekly timesheet is counted by the week it starts in.
    // The filter of the other pages is put back when the payroll page is left.
    useEffect(() => {
        const filters = useFilterStore.getState();
        if (searchParams.get('month') || filters.quickFilter !== 'today') return undefined;
        filters.setQuickFilter('this_week');
        return () => {
            const now = useFilterStore.getState();
            if (now.quickFilter === 'this_week') now.setQuickFilter('today');
        };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const [searchQuery, setSearchQuery] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 25;

    useEffect(() => {
        const loadPayroll = () => {
            const params = {
                startDate: dateRange.start,
                endDate: dateRange.end,
                userId: selectedEmployee,
                teamId: selectedTeam
            };
            fetchSummary(params);
            fetchRecords(params);
        };

        loadPayroll();
        const interval = setInterval(loadPayroll, 30000);
        return () => clearInterval(interval);
    }, [fetchSummary, fetchRecords, dateRange, selectedEmployee, selectedTeam]);

    useEffect(() => {
        // Client invoices are for the admin only
        if (isAdmin) fetchInvoices();
    }, [fetchInvoices, isAdmin]);

    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    const [newInvoice, setNewInvoice] = useState({
        clientName: '',
        clientEmail: '',
        amount: '',
        dueDate: new Date(new Date().setDate(new Date().getDate() + 30)).toISOString().split('T')[0],
        notes: ''
    });

    const handleCreateInvoice = async () => {
        if (!newInvoice.clientName || !newInvoice.amount) {
            addNotification("Client name and amount are required", "alert");
            return;
        }

        const res = await createInvoice({
            ...newInvoice,
            amount: parseFloat(newInvoice.amount)
        });
        if (res.success) {
            setIsInvoiceModalOpen(false);
            setNewInvoice({
                clientName: '',
                clientEmail: '',
                amount: '',
                dueDate: new Date(new Date().setDate(new Date().getDate() + 30)).toISOString().split('T')[0],
                notes: ''
            });
            addNotification("Invoice created successfully", "success");
        } else {
            addNotification(res.error || "Failed to create invoice", "alert");
        }
    };

    const filteredPayroll = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return payrollTimesheets;
        return payrollTimesheets.filter(row =>
            (row.employee || '').toLowerCase().includes(q)
        );
    }, [payrollTimesheets, searchQuery]);

    const totalPages = Math.ceil(filteredPayroll.length / itemsPerPage);
    const paginatedPayroll = filteredPayroll.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    // --- Financial Actions ---
    const [isRunningPayroll, setIsRunningPayroll] = useState(false);

    const handleRunPayroll = () => {
        setIsRunningPayroll(true);
        addNotification("Initializing payroll batch processing...", "info");

        setTimeout(() => {
            setIsRunningPayroll(false);
            addNotification(`Successfully processed payroll for ${employees.length} employees.`, "success");
        }, 2000);
    };

    const handleDownloadReports = () => {
        const doc = new jsPDF();
        const dateStr = new Date().toISOString().split('T')[0];

        doc.setFontSize(16);
        doc.text('Payroll Consolidated Report', 14, 18);
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text(`Generated on: ${dateStr}`, 14, 25);

        const headers = [['Employee', 'Role', 'Period', 'Days Worked', 'Daily Rate', 'Gross Pay', 'Status']];
        const rows = payrollTimesheets.map(p => [
            p.employee,
            p.role,
            p.period || 'Current',
            `${p.payableDays ?? 0}`,
            formatMoneyPlain(p.dailyRate || 0),
            formatMoneyPlain(p.grossPay || 0),
            p.status
        ]);

        autoTable(doc, {
            head: headers,
            body: rows,
            startY: 32,
            styles: { fontSize: 9 },
            headStyles: { fillColor: [48, 56, 43] }
        });

        doc.save(`payroll_consolidated_report_${dateStr}.pdf`);
        addNotification("Payroll report downloaded as PDF.", "success");
    };

    const getPayslipParticulars = (payslip) => {
        if (Array.isArray(payslip?.particulars) && payslip.particulars.length > 0) {
            return payslip.particulars;
        }
        return [
            { label: 'Basic Salary', type: 'Earning', amount: payslip?.grossPay || 0 },
            { label: 'House Rent Allowance (HRA)', type: 'Earning', amount: 0 },
            { label: 'Conveyance Allowance', type: 'Earning', amount: 0 },
            { label: 'Medical Allowance', type: 'Earning', amount: 0 },
            { label: 'Special Allowance', type: 'Earning', amount: 0 },
            ...(payslip?.overtimePay > 0 ? [{ label: `Overtime (${payslip.overtimeHours || 0}h)`, type: 'Earning', amount: payslip.overtimePay }] : []),
            { label: 'Provident Fund (PF)', type: 'Deduction', amount: 0 },
            { label: 'Professional Tax', type: 'Deduction', amount: 0 },
            { label: 'Income Tax (TDS)', type: 'Deduction', amount: payslip?.deductions || 0 },
            { label: 'Employee ESIC', type: 'Deduction', amount: 0 },
            { label: 'Other Deduction', type: 'Deduction', amount: 0 }
        ];
    };

    // Sum of the fixed (full-month) amounts of one kind, or '-' when the slip has none (daily-rate people)
    const fixedTotal = (payslip, type) => {
        const rows = getPayslipParticulars(payslip).filter(p => p.type === type && p.monthly != null);
        return rows.length ? formatMoneyPlain(rows.reduce((t, p) => t + (Number(p.monthly) || 0), 0)) : '-';
    };

    const handleDownloadIndividualPayslip = (payslip) => {
        const doc = new jsPDF();
        const pageW = doc.internal.pageSize.getWidth();
        const orgTitle = payslip.orgName || (payslip.team ? `${payslip.team} • Payroll` : 'Employee Monitoring Payroll');
        const empCode = String(payslip.id || '—').slice(0, 8).toUpperCase();
        const particulars = getPayslipParticulars(payslip);

        // Top Header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text(orgTitle, 14, 18);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text('Official Salary Statement', 14, 24);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(15, 23, 42);
        doc.text('Payslip', pageW - 14, 18, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(`For ${payslip.period || 'Current Month'}`, pageW - 14, 24, { align: 'right' });
        doc.text(`Status: ${payslip.status || 'Ready'}`, pageW - 14, 29, { align: 'right' });

        doc.setDrawColor(203, 213, 225);
        doc.line(14, 33, pageW - 14, 33);

        // Employee Details Table
        autoTable(doc, {
            startY: 37,
            head: [[{ content: 'Employee Details', colSpan: 4, styles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 9 } }]],
            body: [
                ['Employee Name', `: ${payslip.employee || '—'}`, 'Pay Period', `: ${payslip.period || 'Current Month'}`],
                ['Employee ID', `: ${empCode}`, 'Rate', `: ${formatMoneyPlain(payslip.dailyRate || 0)}/day, ${formatMoneyPlain(payslip.hourlyRate || 0)}/hour`],
                ['Designation', `: ${payslip.role || 'Employee'}`, 'Paid Days', `: ${payslip.payableDays ?? 0} (${payslip.totalHours || 0}h)`],
                ['Department', `: ${payslip.team || 'General'}`, 'Full / Part-day / Leave', `: ${payslip.fullDays ?? 0} / ${payslip.halfDays ?? 0} / ${payslip.leaveDays ?? 0}`]
            ],
            theme: 'plain',
            styles: { fontSize: 8.5, cellPadding: 2, textColor: [30, 41, 59] },
            columnStyles: {
                0: { cellWidth: 30, textColor: [100, 116, 139] },
                1: { cellWidth: 60, fontStyle: 'bold' },
                2: { cellWidth: 32, textColor: [100, 116, 139] },
                3: { cellWidth: 60, fontStyle: 'bold' }
            },
            tableLineColor: [203, 213, 225],
            tableLineWidth: 0.2
        });

        // Particulars Table
        const partRows = particulars.map((p, idx) => [
            String(idx + 1),
            p.label,
            p.monthly == null ? '-' : formatMoneyPlain(p.monthly || 0),
            formatMoneyPlain(p.amount || 0)
        ]);

        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 6,
            head: [['#', 'Particulars', 'Fixed Pay', 'Actual Pay']],
            body: [
                ...partRows,
                [{ content: 'Total Earnings', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } }, { content: fixedTotal(payslip, 'Earning'), styles: { halign: 'right', fillColor: [255, 255, 255] } }, { content: formatMoneyPlain(payslip.grossPay || 0), styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] } }],
                [{ content: 'Total Deductions', colSpan: 2, styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } }, { content: fixedTotal(payslip, 'Deduction'), styles: { halign: 'right', fillColor: [255, 255, 255] } }, { content: formatMoneyPlain(payslip.deductions || 0), styles: { fontStyle: 'bold', halign: 'right', fillColor: [255, 255, 255] } }],
                [{ content: 'Net Pay (Payable Amount)', colSpan: 3, styles: { fontStyle: 'bold', fontSize: 10, fillColor: [239, 246, 255], textColor: [15, 23, 42] } }, { content: formatMoneyPlain(payslip.netPay ?? payslip.grossPay ?? 0), styles: { fontStyle: 'bold', fontSize: 10, halign: 'right', fillColor: [239, 246, 255], textColor: [15, 23, 42] } }]
            ],
            theme: 'grid',
            headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
            styles: { fontSize: 8.5, cellPadding: 2.5, lineColor: [226, 232, 240], lineWidth: 0.2 },
            columnStyles: {
                0: { cellWidth: 12, halign: 'left' },
                1: { cellWidth: 92 },
                2: { cellWidth: 38, halign: 'right' },
                3: { cellWidth: 40, halign: 'right' }
            },
            didParseCell: (data) => {
                if (data.section === 'body' && data.column.index === 2 && data.row.index < partRows.length) {
                    if (data.cell.raw === 'Earning') {
                        data.cell.styles.textColor = [22, 101, 52];
                        data.cell.styles.fontStyle = 'bold';
                    } else if (data.cell.raw === 'Deduction') {
                        data.cell.styles.textColor = [185, 28, 28];
                        data.cell.styles.fontStyle = 'bold';
                    }
                }
            }
        });

        // Summary Footer
        autoTable(doc, {
            startY: doc.lastAutoTable.finalY + 6,
            head: [['Attendance Summary', '', 'Pay Summary', '']],
            body: [
                ['Hours Tracked', `: ${payslip.totalHours || 0}h`, 'Total Earnings', `: ${formatMoneyPlain(payslip.grossPay || 0)}`],
                ['Full / Part-day / Leave', `: ${payslip.fullDays ?? 0} / ${payslip.halfDays ?? 0} / ${payslip.leaveDays ?? 0}`, 'Total Deductions', `: ${formatMoneyPlain(payslip.deductions || 0)}`],
                ['Paid Days', `: ${payslip.payableDays ?? 0}`, 'Net Pay', `: ${formatMoneyPlain(payslip.netPay ?? payslip.grossPay ?? 0)}`]
            ],
            theme: 'plain',
            headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
            styles: { fontSize: 8.5, cellPadding: 2, textColor: [30, 41, 59] },
            tableLineColor: [203, 213, 225],
            tableLineWidth: 0.2
        });

        const finalY = doc.lastAutoTable.finalY + 10;
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text('Note: This is a system-generated payslip and does not require a signature.', 14, finalY);

        doc.save(`payslip_${payslip.employee.replace(/\s+/g, '_')}.pdf`);
        addNotification(`Payslip for ${payslip.employee} downloaded as PDF.`, "success");
    };

    // Calculate Stats
    const stats = useMemo(() => {
        if (summary) {
            return {
                totalPayroll: formatMoney(summary.totalPayroll),
                avgHourly: formatMoney(summary.avgHourlyRate || 0),
                outstanding: formatMoney(storeInvoices.filter(isOutstanding).reduce((acc, i) => acc + (Number(i.amount) || 0), 0)),
                profit: formatMoney(summary.totalPayroll * 0.6)
            };
        }

        const totalGross = payrollTimesheets.reduce((acc, p) => acc + (parseFloat(p.grossPayValue || p.grossPay) || 0), 0);
        const avgRate = payrollTimesheets.length > 0 ? payrollTimesheets.reduce((acc, p) => acc + (parseFloat(p.hourlyRate) || 0), 0) / payrollTimesheets.length : 0;
        const totalOutstanding = storeInvoices.filter(isOutstanding).reduce((acc, i) => acc + (parseFloat(i.amount) || 0), 0);
        const totalProfit = totalGross * 0.6; // Simple 60% markup simulation

        return {
            totalPayroll: formatMoney(totalGross || 0),
            avgHourly: formatMoney(avgRate || 0),
            outstanding: formatMoney(totalOutstanding || 0),
            profit: formatMoney(totalProfit || 0)
        };
    }, [payrollTimesheets, storeInvoices, summary]);

    return (
        <div className="space-y-3.5 pb-6 max-w-full overflow-x-hidden box-border px-4 md:px-0">
            {/* Header */}
            <div className="relative z-30 flex flex-col md:flex-row md:items-center justify-between gap-2.5 animate-fade-in">
                <div>
                    <div className="flex items-center gap-2 mb-0.5">
                        <h1 className="font-serif text-2xl font-normal text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Financials</h1>
                        <span className="hidden xs:inline-block px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold border border-emerald-200">System Healthy</span>
                    </div>
                    <p className="text-[11px] text-[#777367] dark:text-[#B8B3A7] font-medium">Payroll processing & invoice management.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(activeTab === 'overview' || activeTab === 'payslips') && <GlobalCalendar />}
                    <button
                        onClick={handleDownloadReports}
                        className="h-8 px-2.5 border border-[#D6CDBC] dark:border-[#384232] text-[#29291F] dark:text-[#F5F1E9] rounded-lg bg-[#EEE8DD] dark:bg-[#1E2419] flex items-center justify-center gap-1.5 hover:border-[#B9955B] hover:text-[#B9955B] transition-all active:scale-95 shadow-warm-xs text-[11px] font-semibold cursor-pointer"
                        title="Download payroll consolidated report as CSV"
                    >
                        <Download size={13} strokeWidth={2.2} />
                        <span>Reports</span>
                    </button>
                </div>
            </div>

            {/* Tabs */}
            <div className="overflow-x-auto">
                <div className="flex items-center gap-6 border-b border-[#E5DED2] dark:border-[#384232] min-w-max">
                    {[
                        ['overview', 'Overview'],
                        ['payslips', 'Payslips'],
                        ['invoices', 'Invoices']
                    ].filter(([key]) => key !== 'invoices' || isAdmin).map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => setActiveTab(key)}
                            className={`pb-2.5 text-xs uppercase tracking-wider font-bold transition-all relative cursor-pointer ${
                                activeTab === key
                                    ? 'text-[#B9955B] font-bold'
                                    : 'text-[#777367] hover:text-[#29291F] dark:hover:text-[#F5F1E9]'
                            }`}
                        >
                            {label}
                            {activeTab === key && <div className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#B9955B] rounded-full" />}
                        </button>
                    ))}
                </div>
            </div>

            {/* Stats Overview */}
            {activeTab === 'overview' && (
                <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 animate-slide-up">
                    <StatCard title="Total Payroll" value={stats.totalPayroll} subValue="Next run: Feb 28" trend={summary?.trend || 5.2} icon={Banknote} color="bg-emerald-600 shadow-sm" accentClass="border-l-[#5E7D64]" />
                    <StatCard title="Avg Hourly Rate" value={stats.avgHourly} subValue={`Across ${employees.length} Staff`} trend={summary?.avgRateTrend || 1.2} icon={Clock} color="bg-blue-600 shadow-sm" accentClass="border-l-blue-500" />
                    <StatCard title="Outstanding Invoices" value={stats.outstanding} subValue={`${storeInvoices.filter(isOutstanding).length} Invoices Pending`} trend={-8} icon={Receipt} color="bg-amber-500 shadow-sm" accentClass="border-l-[#B9955B]" />
                    <StatCard title="Net Profit est." value={stats.profit} subValue="Based on 60% Margin" trend={12} icon={TrendingUp} color="bg-purple-600 shadow-sm" accentClass="border-l-purple-500" />
                </div>
            )}

            {/* Main Content Area */}
            {(activeTab === 'overview' || activeTab === 'payslips') && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 animate-fade-in">
                    {/* Charts & Graphs */}
                    {activeTab === 'overview' && (
                    <div className="lg:col-span-3">
                        <div className="rounded-xl border border-[#D6CDBC] bg-[#FBF9F5] p-4 dark:border-[#384232] dark:bg-[#252B20] shadow-warm-xs">
                            <h3 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9] mb-2.5">Payroll Cost vs Hours</h3>
                            <div className="h-[175px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={earningsData}>
                                        <defs>
                                            <linearGradient id="colorEarnings" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="colorHours" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600 }} stroke="#94a3b8" />
                                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }} />
                                        <Area type="monotone" dataKey="earnings" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorEarnings)" name={`Cost (${currencySymbol()})`} />
                                        <Area type="monotone" dataKey="hours" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorHours)" name="Hours" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                    )}

                    {/* Employee Payroll List */}
                    {activeTab === 'payslips' && (
                    <div className="lg:col-span-3 rounded-xl border border-[#D6CDBC] bg-[#FBF9F5] overflow-visible dark:border-[#384232] dark:bg-[#252B20] shadow-warm-xs">
                        <div className="px-4 py-2.5 border-b border-[#D6CDBC] dark:border-[#384232] bg-[#F5F1E9]/60 dark:bg-[#1E2419]/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5">
                            <h3 className="font-serif text-base font-semibold text-[#29291F] dark:text-[#F5F1E9]">Employee Timesheets & Payslips</h3>
                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                <div className="relative flex-1 sm:w-60">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" size={13} />
                                    <input
                                        type="text"
                                        placeholder="Search by employee..."
                                        className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#D6CDBC] bg-[#FBF9F5] dark:bg-[#1E2419] dark:border-[#384232] focus:border-[#B9955B] focus:outline-none font-medium text-xs text-[#29291F] dark:text-[#F5F1E9]"
                                        value={searchQuery}
                                        onChange={(e) => {
                                            setSearchQuery(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                    />
                                </div>
                                <FilterDropdown />
                            </div>
                        </div>
                        {isAdmin && (
                            <div className="flex items-center justify-between gap-3 border-b border-[#D6CDBC]/60 dark:border-[#384232]">
                            <p className="px-4 py-1.5 text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                                {monthOver
                                    ? `Finalizing month ${slipMonth}: lock its attendance first (Time & Attendance > Monthly Attendance > Lock month). A finalized payslip is saved and frozen; reopen it to correct a mistake.`
                                    : 'To finalize payslips, choose one full finished month (for example Last Month) in the date filter.'}
                            </p>
                            {monthOver && (
                                <button onClick={finalizeAllSlips} disabled={bulkBusy}
                                    className="mr-4 shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider disabled:opacity-50">
                                    {bulkBusy ? 'Finalizing...' : 'Finalize all'}
                                </button>
                            )}
                            </div>
                        )}
                        {isAdmin && bulkResult && (
                            <div className="px-4 py-2 text-[11px] border-b border-[#D6CDBC]/60 dark:border-[#384232] bg-[#F5F1E9]/60 dark:bg-[#1E2419]">
                                <div className="flex items-center justify-between">
                                    <span className="font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                        {bulkResult.month}: {bulkResult.finalized.length} finalized, {bulkResult.skipped.length} skipped
                                    </span>
                                    <button onClick={() => setBulkResult(null)} className="text-[10px] font-bold text-[#777367] hover:underline">Close</button>
                                </div>
                                {bulkResult.skipped.length > 0 && (
                                    <ul className="mt-1 space-y-0.5 text-[#777367] dark:text-[#B8B3A7]">
                                        {bulkResult.skipped.map(s => (
                                            <li key={s.employeeId}><span className="font-semibold">{s.name}</span>: {s.reason}</li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}
                        <div className="overflow-x-hidden md:overflow-x-auto">
                            <table className="w-full text-left block md:table">
                                <thead className="bg-[#EEE8DD]/70 dark:bg-[#1E2419] border-b border-[#D6CDBC] dark:border-[#384232] hidden md:table-header-group">
                                    <tr>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Employee</th>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Period</th>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Hours</th>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Gross Pay</th>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">Status</th>
                                        <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#D6CDBC]/60 dark:divide-[#384232] block md:table-row-group">
                                    {paginatedPayroll.map((row) => (
                                        <tr key={row.id} className="bg-[#FBF9F5] dark:bg-[#1E2419] hover:bg-[#EEE8DD]/40 dark:hover:bg-[#252B20] transition-colors border-b border-[#D6CDBC]/50 group flex flex-col md:table-row p-3 md:p-0">
                                            <td className="px-0 py-1.5 md:px-4 md:py-2 block md:table-cell">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-7 w-7 rounded-full bg-[#EEE8DD] overflow-hidden ring-1 ring-[#D6CDBC] dark:ring-[#384232] shrink-0">
                                        <img src={row.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(row.employee)}&background=random`} alt={row.employee} className="w-full h-full object-cover" />
                                    </div>
                                                    <div>
                                                        <p className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] leading-tight">{row.employee}</p>
                                                        <p className="text-[10px] text-[#777367] font-semibold uppercase tracking-tight">{row.role}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-0 py-1 md:px-4 md:py-2 text-[11px] md:text-xs font-semibold text-[#777367] dark:text-[#B8B3A7] block md:table-cell">
                                                <span className="md:hidden opacity-50 uppercase mr-2 text-[9px]">Period:</span>
                                                {row.period || 'Current'}
                                            </td>
                                            <td className="px-0 py-1 md:px-4 md:py-2 block md:table-cell">
                                                <div className="flex items-center md:block gap-2">
                                                    <span className="md:hidden opacity-50 uppercase text-[9px] font-bold">Hours:</span>
                                                    <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{row.payableDays ?? 0} days</div>
                                                    <div className="text-[10px] text-[#777367] font-medium">{row.totalHours}h tracked</div>
                                                </div>
                                            </td>
                                             <td className="px-0 py-1 md:px-4 md:py-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums block md:table-cell">
                                                <span className="md:hidden opacity-50 uppercase mr-2 text-[9px] font-bold">Gross:</span>
                                                {formatMoney(row.grossPay || 0)}
                                            </td>
                                            <td className="px-0 py-1.5 md:px-4 md:py-2 block md:table-cell">
                                                {(() => {
                                                    const isRejected = row.timesheetStatus === 'REJECTED';
                                                    const isFinal = !!slips[row.id];
                                                    const isApproved = isFinal || row.status === 'Approved' || row.status === 'Ready';
                                                    const isNoHours = row.status === 'No Hours';

                                                    const badgeClass = isRejected
                                                        ? "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-900/25 dark:text-rose-400 dark:border-rose-800/40"
                                                        : isApproved
                                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-900/25 dark:text-emerald-400 dark:border-emerald-800/40"
                                                        : isNoHours
                                                        ? "bg-[#EEE8DD] text-[#777367] border border-[#D6CDBC] dark:bg-[#1E2419] dark:text-[#B8B3A7] dark:border-[#384232]"
                                                        : "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-900/25 dark:text-amber-400 dark:border-amber-800/40";

                                                    const Icon = isRejected ? X : isApproved ? CheckCircle2 : isNoHours ? Clock : Timer;

                                                    return (
                                                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider", badgeClass)}>
                                                            <Icon size={11} />
                                                            {isFinal ? 'Finalized' : (isRejected ? 'Rejected' : row.status)}
                                                        </span>
                                                    );
                                                })()}
                                            </td>
                                            <td className="px-0 py-2 md:px-4 md:py-2 text-right block md:table-cell">
                                                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                    {isAdmin && monthOver && row.payType === 'MONTHLY' && (slips[row.id] ? (
                                                        <button disabled={busySlip === row.id} onClick={() => reopenSlip(row)}
                                                            className="px-2.5 py-1 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-400 text-[10px] font-semibold uppercase tracking-wider hover:bg-amber-50 dark:hover:bg-amber-900/20 disabled:opacity-50 cursor-pointer">
                                                            Reopen
                                                        </button>
                                                    ) : (
                                                        <button disabled={busySlip === row.id} onClick={() => finalizeSlip(row)}
                                                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-semibold uppercase tracking-wider hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                                                            Finalize
                                                        </button>
                                                    ))}
                                                    <button
                                                        onClick={() => openSlip(row)}
                                                        className="w-full md:w-auto px-2.5 py-1 rounded-lg bg-[#30382B] text-[#FDFBF7] text-[10px] font-semibold hover:bg-[#3C4536] transition-all shadow-warm-xs uppercase tracking-wider cursor-pointer"
                                                    >
                                                        View Slip
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {totalPages > 1 && (
                            <div className="px-4 py-2.5 border-t border-[#D6CDBC]/60 dark:border-[#384232] flex flex-col sm:flex-row items-center justify-between bg-[#FBF9F5] dark:bg-[#252B20] gap-2.5">
                                <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-widest text-center sm:text-left">
                                    Showing <span className="text-slate-900 dark:text-white">{(currentPage - 1) * itemsPerPage + 1}</span> to <span className="text-slate-900 dark:text-white">{Math.min(currentPage * itemsPerPage, filteredPayroll.length)}</span> of <span className="text-slate-900 dark:text-white">{filteredPayroll.length}</span> entries
                                </p>
                                <div className="flex items-center gap-1.5 md:gap-2">
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                        disabled={currentPage === 1}
                                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <div className="flex items-center gap-1">
                                        {[...Array(totalPages)].map((_, i) => (
                                            <button
                                                key={i}
                                                onClick={() => setCurrentPage(i + 1)}
                                                className={cn(
                                                    "w-8 h-8 rounded-lg text-xs font-bold transition-all",
                                                    currentPage === i + 1
                                                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-md"
                                                        : "text-slate-400 hover:text-slate-900 hover:bg-slate-50 dark:hover:text-white dark:hover:bg-slate-800"
                                                )}
                                            >
                                                {i + 1}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                        disabled={currentPage === totalPages}
                                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                    )}
                </div>
            )}

            {activeTab === 'invoices' && (
                <InvoicesTab invoices={storeInvoices} onReload={fetchInvoices} onManual={() => setIsInvoiceModalOpen(true)} />
            )}

            {/* Create Invoice Modal */}
            {isInvoiceModalOpen && createPortal(
                <div
                    className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-300 pointer-events-auto"
                    style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100vh' }}
                    onClick={() => setIsInvoiceModalOpen(false)}
                >
                    <div
                        className="w-full max-w-lg bg-[#FBF9F5] dark:bg-[#1E2419] rounded-2xl p-6 md:p-8 shadow-2xl border border-[#E5DED2] dark:border-[#384232] text-left animate-in zoom-in-95 duration-200"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-6 pb-4 border-b border-[#E5DED2] dark:border-[#384232]">
                            <h3 className="text-xl font-bold text-[#29291F] dark:text-[#F5F1E9] tracking-tight">Create New Invoice</h3>
                            <button onClick={() => setIsInvoiceModalOpen(false)} className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-[#EEE8DD] dark:hover:bg-[#252B20] text-[#777367] transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1.5 block">Client name</label>
                                <input 
                                    type="text" 
                                    placeholder="Enter client name"
                                    className="w-full h-11 px-4 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9]"
                                    value={newInvoice.clientName}
                                    onChange={(e) => setNewInvoice({...newInvoice, clientName: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1.5 block">Client email (Optional)</label>
                                <input 
                                    type="email" 
                                    placeholder="client@example.com"
                                    className="w-full h-11 px-4 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9]"
                                    value={newInvoice.clientEmail}
                                    onChange={(e) => setNewInvoice({...newInvoice, clientEmail: e.target.value})}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1.5 block">Amount ({currencySymbol()})</label>
                                    <input 
                                        type="number" 
                                        placeholder="0.00"
                                        className="w-full h-11 px-4 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9]"
                                        value={newInvoice.amount}
                                        onChange={(e) => setNewInvoice({...newInvoice, amount: e.target.value})}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1.5 block">Due Date</label>
                                    <input 
                                        type="date" 
                                        className="w-full h-11 px-4 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9]"
                                        value={newInvoice.dueDate}
                                        onChange={(e) => setNewInvoice({...newInvoice, dueDate: e.target.value})}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-[#777367] dark:text-[#A8A295] uppercase tracking-wider mb-1.5 block">Notes</label>
                                <textarea 
                                    placeholder="Add any additional details..."
                                    className="w-full h-20 p-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#EEE8DD]/40 dark:bg-[#252B20] focus:border-[#C9A96E] focus:outline-none font-semibold text-xs text-[#29291F] dark:text-[#F5F1E9] resize-none"
                                    value={newInvoice.notes}
                                    onChange={(e) => setNewInvoice({...newInvoice, notes: e.target.value})}
                                />
                            </div>

                            <button 
                                onClick={handleCreateInvoice}
                                className="w-full py-3.5 mt-2 bg-[#C9A96E] hover:bg-[#d8b87d] text-[#161C14] rounded-xl font-bold text-xs uppercase tracking-wider shadow-md hover:scale-[1.01] transition-all active:scale-95 cursor-pointer"
                            >
                                Generate Invoice
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Payslip Modal */}
            {selectedPayslip && createPortal(
                <div
                    className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-300 pointer-events-auto"
                    style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100vw', height: '100vh' }}
                    onClick={() => setSelectedPayslip(null)}
                >
                    <div
                        className="w-full max-w-2xl bg-white dark:bg-[#1C2419] rounded-2xl p-5 sm:p-7 shadow-2xl border border-slate-200 dark:border-[#384232] animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto custom-scrollbar text-left text-slate-800 dark:text-[#F5F1E9]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Top Header: Company & Payslip Title */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#384232]">
                            <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-xl bg-[#30382B] text-[#FDFBF7] flex items-center justify-center font-serif font-bold text-base shrink-0 overflow-hidden">
                                    {selectedPayslip.avatar ? (
                                        <img src={selectedPayslip.avatar} alt={selectedPayslip.employee} className="w-full h-full object-cover" />
                                    ) : (
                                        <span>{(selectedPayslip.employee || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}</span>
                                    )}
                                </div>
                                <div>
                                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-[#F5F1E9] leading-tight">
                                        {selectedPayslip.team ? `${selectedPayslip.team} • Payroll` : 'Employee Monitoring Payroll'}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 dark:text-[#B8B3A7] font-medium">
                                        Official Salary Statement
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-start justify-between sm:justify-end gap-3">
                                <div className="sm:text-right">
                                    <h4 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-[#F5F1E9] leading-none">Payslip</h4>
                                    <p className="text-[11px] font-semibold text-slate-600 dark:text-[#B8B3A7] mt-1">
                                        For {selectedPayslip.period || 'Current Month'}
                                    </p>
                                    <p className="text-[11px] font-medium text-slate-500 dark:text-[#9E988A]">
                                        Status: <span className="font-bold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.status || 'Ready'}</span>
                                    </p>
                                </div>
                                <button
                                    onClick={() => setSelectedPayslip(null)}
                                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#252B20] text-slate-500 hover:text-slate-900 dark:hover:text-[#F5F1E9] transition-colors shrink-0 cursor-pointer"
                                    aria-label="Close"
                                >
                                    <X size={17} />
                                </button>
                            </div>
                        </div>

                        {/* Employee Details Section */}
                        <div className="mt-4 rounded-lg border border-slate-200 dark:border-[#384232] overflow-hidden">
                            <div className="bg-slate-100 dark:bg-[#22291E] px-3.5 py-1.5 border-b border-slate-200 dark:border-[#384232]">
                                <p className="text-xs font-extrabold text-slate-800 dark:text-[#F5F1E9]">Employee Details</p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#384232] bg-white dark:bg-[#161C14] text-xs">
                                <div className="p-3.5 space-y-1.5">
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Employee Name</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-bold text-slate-900 dark:text-[#F5F1E9] truncate">{selectedPayslip.employee}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Employee ID</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{String(selectedPayslip.id || '—').slice(0, 8).toUpperCase()}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Designation</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.role || 'Employee'}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Department</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.team || 'General'}</span>
                                    </div>
                                </div>
                                <div className="p-3.5 space-y-1.5">
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Pay Period</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.period || 'Current Month'}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Rate</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{formatMoney(selectedPayslip.dailyRate || 0)}/day · {formatMoney(selectedPayslip.hourlyRate || 0)}/hr</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Paid Days</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.payableDays ?? 0} ({selectedPayslip.totalHours || 0}h)</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr] items-center">
                                        <span className="text-slate-500 dark:text-[#B8B3A7] font-medium">Full / Part-day / Leave</span>
                                        <span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.fullDays ?? 0} / {selectedPayslip.halfDays ?? 0} / {selectedPayslip.leaveDays ?? 0}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Particulars Table */}
                        <div className="mt-4 rounded-lg border border-slate-200 dark:border-[#384232] overflow-hidden">
                            <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                    <tr className="bg-slate-100 dark:bg-[#22291E] border-b border-slate-200 dark:border-[#384232] text-slate-800 dark:text-[#F5F1E9] font-extrabold">
                                        <th className="px-3 py-2 w-10">#</th>
                                        <th className="px-3 py-2">Particulars</th>
                                        <th className="px-3 py-2 text-right">Fixed Pay ({currencySymbol()})</th>
                                        <th className="px-3 py-2 text-right">Actual Pay ({currencySymbol()})</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-[#384232] bg-white dark:bg-[#161C14]">
                                    {getPayslipParticulars(selectedPayslip).map((item, idx) => (
                                        <tr key={idx}>
                                            <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-[#F5F1E9]">{item.label}</td>
                                            <td className="px-3 py-2 text-right tabular-nums text-slate-500 dark:text-[#B8B3A7]">{item.monthly == null ? '-' : formatMoneyPlain(item.monthly || 0)}</td>
                                            <td className={cn('px-3 py-2 text-right font-semibold tabular-nums', item.type === 'Earning' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>{formatMoneyPlain(item.amount || 0)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot className="border-t-2 border-slate-200 dark:border-[#384232] bg-white dark:bg-[#161C14]">
                                    <tr className="border-b border-slate-200 dark:border-[#384232]">
                                        <td colSpan={2} className="px-3 py-2 font-extrabold text-slate-800 dark:text-[#F5F1E9]">Total Earnings</td>
                                        <td className="px-3 py-2 text-right tabular-nums text-slate-500 dark:text-[#B8B3A7]">{fixedTotal(selectedPayslip, 'Earning')}</td>
                                        <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-[#F5F1E9]">{formatMoneyPlain(selectedPayslip.grossPay || 0)}</td>
                                    </tr>
                                    <tr className="border-b border-slate-200 dark:border-[#384232]">
                                        <td colSpan={2} className="px-3 py-2 font-extrabold text-slate-800 dark:text-[#F5F1E9]">Total Deductions</td>
                                        <td className="px-3 py-2 text-right tabular-nums text-slate-500 dark:text-[#B8B3A7]">{fixedTotal(selectedPayslip, 'Deduction')}</td>
                                        <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-900 dark:text-[#F5F1E9]">{formatMoneyPlain(selectedPayslip.deductions || 0)}</td>
                                    </tr>
                                    <tr className="bg-blue-50 dark:bg-[#22291E]">
                                        <td colSpan={3} className="px-3 py-2.5 text-sm font-black text-slate-900 dark:text-[#F5F1E9]">Net Pay (Payable Amount)</td>
                                        <td className="px-3 py-2.5 text-right text-sm font-black tabular-nums text-slate-900 dark:text-[#F5F1E9]">{formatMoney(selectedPayslip.netPay || 0)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        {/* Bottom Two Summary Boxes */}
                        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="rounded-lg border border-slate-200 dark:border-[#384232] overflow-hidden">
                                <div className="bg-slate-100 dark:bg-[#22291E] px-3 py-1.5 border-b border-slate-200 dark:border-[#384232] font-extrabold text-slate-800 dark:text-[#F5F1E9]">
                                    Attendance Summary
                                </div>
                                <div className="p-3 space-y-1 bg-white dark:bg-[#161C14]">
                                    <div className="grid grid-cols-[110px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Hours Tracked</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.totalHours || 0}h</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Full Days</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.fullDays ?? 0}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Part Days</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.halfDays ?? 0}</span>
                                    </div>
                                    <div className="grid grid-cols-[110px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Leave Days</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9]">{selectedPayslip.leaveDays ?? 0}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-lg border border-slate-200 dark:border-[#384232] overflow-hidden">
                                <div className="bg-slate-100 dark:bg-[#22291E] px-3 py-1.5 border-b border-slate-200 dark:border-[#384232] font-extrabold text-slate-800 dark:text-[#F5F1E9]">
                                    Pay Summary
                                </div>
                                <div className="p-3 space-y-1 bg-white dark:bg-[#161C14]">
                                    <div className="grid grid-cols-[115px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Total Earnings</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-slate-800 dark:text-[#F5F1E9] tabular-nums">{formatMoney(selectedPayslip.grossPay || 0)}</span>
                                    </div>
                                    <div className="grid grid-cols-[115px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Total Deductions</span><span className="text-slate-400">:</span>
                                        <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">{formatMoney(selectedPayslip.deductions || 0)}</span>
                                    </div>
                                    <div className="grid grid-cols-[115px_12px_1fr]">
                                        <span className="text-slate-500 dark:text-[#B8B3A7]">Net Pay</span><span className="text-slate-400">:</span>
                                        <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">{formatMoney(selectedPayslip.netPay || 0)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Footer Note & Actions */}
                        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#384232] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <p className="text-[11px] text-slate-500 dark:text-[#B8B3A7]">
                                <strong className="text-slate-700 dark:text-[#F5F1E9]">Note:</strong> This is a system-generated payslip and does not require a signature.
                            </p>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    onClick={() => handleDownloadIndividualPayslip(selectedPayslip)}
                                    className="h-8 px-3 rounded-lg bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                                >
                                    <Download size={13} className="text-[#C9A96E]" />
                                    Download PDF
                                </button>
                                {isAdmin && (() => {
                                    // Finalizing is how a payslip reaches the employee's My Payslip page
                                    const sent = !!slips[selectedPayslip?.id] || selectedPayslip?.finalized;
                                    const reason = sent ? '' : (!slipMonth ? 'Choose one full month (for example Last Month) in the date filter.'
                                        : !monthOver ? `The month ${slipMonth} is not over yet. Available after its last day.`
                                        : selectedPayslip?.payType !== 'MONTHLY' ? 'Only employees paid by a monthly salary can be sent to My Payslip.' : '');
                                    return (<>
                                        {reason && <span className="text-[10px] leading-tight text-amber-700 dark:text-amber-400 max-w-[230px]">{reason}</span>}
                                        <button
                                            disabled={sent || !!reason || busySlip === selectedPayslip?.id}
                                            title={sent ? 'This payslip is already in the employee\'s My Payslip' : reason}
                                            onClick={async () => {
                                                if (await finalizeSlip(selectedPayslip)) await openSlip(selectedPayslip);
                                            }}
                                            className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {busySlip === selectedPayslip?.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                                            {sent ? 'In My Payslip' : 'Send to My Payslip'}
                                        </button>
                                    </>);
                                })()}
                                <button
                                    disabled={isSendingSlip}
                                    onClick={async () => {
                                        if (!selectedPayslip?.id || isSendingSlip) return;
                                        setIsSendingSlip(true);
                                        try {
                                            // The server calculates the amounts itself (or uses the finalized payslip), only the person and period are sent
                                            const res = await payrollService.emailSlip({
                                                employeeId: selectedPayslip.id,
                                                startDate: dateRange.start,
                                                endDate: dateRange.end
                                            });
                                            const data = res?.data;
                                            if (data?.sent) {
                                                addNotification(`Payslip email sent to ${data.email}`, "success");
                                            } else if (data?.simulated) {
                                                addNotification(`Payslip logged for ${data.email} (SMTP not configured)`, "info");
                                            } else {
                                                addNotification(data?.error || "Payslip notification sent", "info");
                                            }
                                            if (socket) {
                                                socket.emit('admin:notify_employee', {
                                                    employeeId: selectedPayslip.id,
                                                    title: `Your payslip for ${selectedPayslip.period || 'current period'} has been sent`,
                                                    type: 'success'
                                                });
                                            }
                                        } catch (err) {
                                            addNotification(err.response?.data?.message || err.message || "Failed to send payslip email", "alert");
                                        } finally {
                                            setIsSendingSlip(false);
                                        }
                                    }}
                                    className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#384232] bg-slate-50 dark:bg-[#252B20] text-slate-800 dark:text-[#F5F1E9] hover:bg-slate-100 dark:hover:bg-[#2E3727] font-bold text-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    {isSendingSlip ? <Loader2 size={13} className="animate-spin text-[#C9A96E]" /> : <Send size={13} className="text-[#C9A96E]" />}
                                    {isSendingSlip ? 'Sending...' : 'Email Slip'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
