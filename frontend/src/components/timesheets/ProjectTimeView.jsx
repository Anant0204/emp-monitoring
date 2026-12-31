import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Loader2, Pencil, Plus, Send, Trash2, Unlock } from 'lucide-react';
import projectTimeService from '../../services/projectTimeService';
import { mondayOf, addDaysStr } from '../../services/timesheetService';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../utils/toastManager';
import { PageBar, PAGE_SIZE } from '../attendance/PageBar';
import { WeekCalendarPicker, formatWeekRange } from '../attendance/ShiftRosterView';
import { ProjectTimeFormModal } from './ProjectTimeFormModal';
import { ProjectTimeApprovals } from './ProjectTimeApprovals';
import { ReasonModal } from './ReasonModal';
import { hm, dayText, clockText } from './projectTimeFormat';

const SOURCE = { TIMER: 'Timer', AGENT: 'Agent', MANUAL: 'Manual' };
const STATUS = {
    DRAFT: ['Draft', 'bg-[#E5DDCF] dark:bg-[#252B20] text-[#777367] dark:text-[#B8B3A7] border-[#D6CDBC] dark:border-[#384232]'],
    SUBMITTED: ['Submitted', 'bg-[#FAF0E1] dark:bg-[#2C2415] text-[#C98A3C] dark:text-[#E5B56D] border-[#E8D4B8] dark:border-[#5C4A28]'],
    APPROVED: ['Approved', 'bg-[#EAEFEA] dark:bg-[#1E2B20] text-[#5E7D64] dark:text-[#8BB394] border-[#C5D7C7] dark:border-[#325238]'],
    REJECTED: ['Rejected', 'bg-[#FAF3F2] dark:bg-[#2E1E1E] text-[#A84B4B] dark:text-[#E07A7A] border-[#F2D6D3] dark:border-[#572E2E]'],
};
const EMPTY = { entries: [], loginWarnings: [], totalMinutes: 0, billableMinutes: 0, approvedMinutes: 0 };
const selectCls = 'h-8 px-2.5 rounded-lg bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] max-w-[200px]';
const iconBtn = 'h-7 w-7 inline-flex items-center justify-center rounded-md text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] cursor-pointer disabled:opacity-40';

const softBtn = 'h-8 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const weekBtn = 'h-8 w-8 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer';

/** One week of project time: an employee sees their own, a manager their team's, an admin everyone's */
export function ProjectTimeView({ employees = [] }) {
    const { role, user } = useAuthStore();
    const myId = user?.employeeId || user?.employee?.id;
    const isAdmin = role === 'ADMIN';
    const isStaff = isAdmin || role === 'MANAGER';

    const [weekStart, setWeekStart] = useState(() => mondayOf());
    const [person, setPerson] = useState('');
    const [projectId, setProjectId] = useState('');
    const [data, setData] = useState(EMPTY);
    const [options, setOptions] = useState(null);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [form, setForm] = useState(null); // { entry? }
    const [deletingId, setDeletingId] = useState(null);
    const [view, setView] = useState('time'); // admin: 'time' | 'approvals'
    const [approvals, setApprovals] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [reopening, setReopening] = useState(false);
    const lastLoad = useRef(0);

    const weekEnd = addDaysStr(weekStart, 6);
    const people = useMemo(() => (employees || [])
        .filter((e) => e?.id)
        .map((e) => ({ id: e.id, name: e.name || e.fullName || e.email }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name))), [employees]);

    const load = useCallback(async () => {
        const current = ++lastLoad.current; // an older, slower answer must not replace a newer one
        setLoading(true);
        try {
            const res = await projectTimeService.list({
                from: weekStart, to: addDaysStr(weekStart, 6), employeeId: person || undefined, projectId: projectId || undefined,
            });
            if (current === lastLoad.current) setData(res?.data || EMPTY);
        } catch {
            if (current === lastLoad.current) setData(EMPTY); // the api client already shows the error
        } finally {
            if (current === lastLoad.current) setLoading(false);
        }
    }, [weekStart, person, projectId]);

    const loadOptions = useCallback(async () => {
        const res = await projectTimeService.options();
        setOptions(res.data);
        return res.data;
    }, []);

    const loadApprovals = useCallback(async () => {
        if (!isAdmin) return;
        try {
            const res = await projectTimeService.approvals();
            setApprovals(res.data || []);
        } catch {
            setApprovals([]); // the api client already shows the error
        }
    }, [isAdmin]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { loadApprovals(); }, [loadApprovals]);
    const reload = () => Promise.all([load(), loadApprovals()]);
    useEffect(() => {
        loadOptions()
            .then((loaded) => setWeekStart(mondayOf(loaded.today))) // the current week in the organization time zone
            .catch(() => { /* the api client already shows the error */ });
    }, [loadOptions]);
    useEffect(() => { setPage(1); }, [weekStart, person, projectId]);

    const openForm = async (entry) => {
        try {
            await loadOptions(); // projects and phases may have changed since the page was opened
            setForm({ entry });
        } catch {
            // the api client already shows the error
        }
    };

    const remove = async (entry) => {
        if (!window.confirm(`Delete ${hm(entry.minutes)} on ${entry.project?.name}, ${dayText(entry.date)}?`)) return;
        setDeletingId(entry.id);
        try {
            await projectTimeService.remove(entry.id);
            toast.success('Time deleted');
            await reload();
        } catch {
            // the api client already shows the error
        } finally {
            setDeletingId(null);
        }
    };

    // Whose week the Submit and Reopen buttons are about: an admin can choose a person, everyone else has their own week
    const weekOf = isAdmin && person ? person : myId;
    const weekEntries = data.entries.filter((e) => e.employee?.id === weekOf);
    const canSubmit = weekEntries.some((e) => ['DRAFT', 'REJECTED'].includes(e.status));
    const canReopen = isAdmin && Boolean(person) && weekEntries.some((e) => e.status === 'APPROVED' && !e.invoiced);

    const submitWeek = async () => {
        if (!window.confirm(`Submit all project time of ${dayText(weekStart)} - ${dayText(addDaysStr(weekStart, 6))} for approval?\nIt cannot be changed while it waits for approval.`)) return;
        setSubmitting(true);
        try {
            await projectTimeService.submit({ employeeId: weekOf, weekStart });
            toast.success('Submitted for approval');
        } catch {
            // the api client already shows the error
        } finally {
            setSubmitting(false);
            await reload();
        }
    };

    const reopenWeek = async (reason) => {
        try {
            await projectTimeService.reopen({ employeeId: person, weekStart, reason });
            toast.success('Week reopened');
            await reload();
            return true;
        } catch {
            return false; // the api client already shows the error
        }
    };

    // An admin who is not in the employee list can still enter their own time
    const formPeople = myId && !people.some((p) => p.id === myId) ? [{ id: myId, name: 'Myself' }, ...people] : people;
    const { entries, totalMinutes, billableMinutes, approvedMinutes } = data;
    const lastPage = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
    const shownPage = Math.min(page, lastPage);
    const shown = entries.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);
    const cols = isStaff ? 10 : 9;
    const today = options?.today;
    const defaultDate = today && today >= weekStart && today <= weekEnd ? today : (today && weekStart > today ? today : weekEnd);

    return (
        <div className="space-y-4">
            {isAdmin && (
                <div className="flex items-center gap-0.5 w-fit bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-lg p-0.5">
                    {[['time', 'Time'], ['approvals', `Approvals${approvals?.length ? ` (${approvals.length})` : ''}`]].map(([key, label]) => (
                        <button
                            key={key}
                            onClick={() => { setView(key); if (key === 'approvals') loadApprovals(); else load(); }}
                            className={`h-7 px-2.5 rounded-md text-[10px] font-bold uppercase tracking-wider cursor-pointer ${view === key ? 'bg-[#30382B] text-[#FDFBF7]' : 'text-[#777367] dark:text-[#B8B3A7]'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            )}
            {view === 'approvals' ? (
                <ProjectTimeApprovals
                    weeks={approvals}
                    onChanged={loadApprovals}
                    onView={(week) => { setWeekStart(week.weekStart); setPerson(week.employee.id); setProjectId(''); setView('time'); }}
                />
            ) : (<>
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                    <button className={weekBtn} onClick={() => setWeekStart((w) => addDaysStr(w, -7))} aria-label="Previous week"><ChevronLeft size={15} /></button>
                    <WeekCalendarPicker
                        weekStart={weekStart}
                        todayKey={today}
                        label={formatWeekRange(weekStart)}
                        onSelectWeek={(monday) => setWeekStart(today && monday > mondayOf(today) ? mondayOf(today) : monday)} // no future weeks
                    />
                    <button className={weekBtn + ' disabled:opacity-40 disabled:cursor-not-allowed'} onClick={() => setWeekStart((w) => addDaysStr(w, 7))} disabled={Boolean(today) && weekEnd >= today} aria-label="Next week"><ChevronRight size={15} /></button>
                    <button className="h-8 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer" onClick={() => today && setWeekStart(mondayOf(today))}>This week</button>
                </div>
                {isStaff && (
                    <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Employee" className={selectCls}>
                        <option value="">All employees</option>
                        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                )}
                <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project" className={selectCls}>
                    <option value="">All projects</option>
                    {(options?.projects || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                {loading && <Loader2 size={14} className="animate-spin text-[#B9955B]" />}
                <div className="ml-auto flex items-center gap-2">
                {canReopen && <button onClick={() => setReopening(true)} className={softBtn}><Unlock size={13} /> Reopen week</button>}
                {canSubmit && (
                    <button onClick={submitWeek} disabled={submitting} className={softBtn}>
                        {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} {weekOf === myId ? 'Submit my week' : 'Submit week'}
                    </button>
                )}
                <button
                    onClick={() => openForm(null)}
                    disabled={!options}
                    className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[11px] tracking-wider cursor-pointer active:scale-95 disabled:opacity-60"
                >
                    <Plus size={13} /> Add time
                </button>
                </div>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#777367] dark:text-[#B8B3A7]">
                {[['Total', totalMinutes], ['Billable', billableMinutes], ['Non-billable', totalMinutes - billableMinutes], ['Approved', approvedMinutes]].map(([label, minutes]) => (
                    <span key={label}>{label}: <b className="text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{hm(minutes)}</b></span>
                ))}
            </div>

            {(data.loginWarnings || []).length > 0 && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <p className="font-bold flex items-center gap-1.5"><AlertTriangle size={14} /> More project time than login time on {data.loginWarnings.length} day{data.loginWarnings.length > 1 ? 's' : ''}</p>
                    <p className="mt-0.5 text-[11px]">Pay follows the login hours (clock in to clock out, minus breaks). Project time only says where those hours went, so please check these days.</p>
                    <ul className="mt-1.5 space-y-0.5 text-[11px] tabular-nums">
                        {data.loginWarnings.slice(0, 8).map((w) => (
                            <li key={`${w.employeeId}-${w.date}`}>{w.date}{isStaff && w.employeeName ? ` · ${w.employeeName}` : ''}: project {hm(w.projectMinutes)} · login {hm(w.loginMinutes)}</li>
                        ))}
                        {data.loginWarnings.length > 8 && <li>and {data.loginWarnings.length - 8} more</li>}
                    </ul>
                </div>
            )}

            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[960px]">
                    <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] border-b border-[#E5DED2] dark:border-[#384232]">
                            <th className="px-3.5 py-2.5">Date</th>
                            {isStaff && <th className="px-3.5 py-2.5">Employee</th>}
                            <th className="px-3.5 py-2.5">Project</th>
                            <th className="px-3.5 py-2.5">Phase / Task</th>
                            <th className="px-3.5 py-2.5">Description</th>
                            <th className="px-3.5 py-2.5 text-right">Time</th>
                            <th className="px-3.5 py-2.5">Billable</th>
                            <th className="px-3.5 py-2.5">Source</th>
                            <th className="px-3.5 py-2.5">Status</th>
                            <th className="px-3.5 py-2.5 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {!shown.length && (
                            <tr>
                                <td colSpan={cols} className="p-10 text-center text-[#777367] dark:text-[#B8B3A7]">
                                    {loading ? 'Loading project time...' : <><Clock size={22} className="mx-auto mb-2 opacity-60" />No project time in this week.</>}
                                </td>
                            </tr>
                        )}
                        {shown.map((e) => (
                            <tr key={e.id} className="border-b border-[#E5DED2]/60 dark:border-[#384232]/60 last:border-0 align-top text-[#29291F] dark:text-[#F5F1E9]">
                                <td className="px-3.5 py-2.5 font-semibold whitespace-nowrap">{dayText(e.date)}</td>
                                {isStaff && <td className="px-3.5 py-2.5 font-semibold">{e.employee?.fullName}</td>}
                                <td className="px-3.5 py-2.5 font-semibold">{e.project?.name || 'Unassigned'}</td>
                                <td className="px-3.5 py-2.5">
                                    <div>{e.phase?.name || '-'}</div>
                                    {e.task && <div className="text-[11px] text-[#777367] dark:text-[#B8B3A7]">{e.task.name}</div>}
                                </td>
                                <td className="px-3.5 py-2.5 max-w-[260px] whitespace-pre-wrap break-words">{e.description || '-'}</td>
                                <td className="px-3.5 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">
                                    {hm(e.minutes)}
                                    {e.clock && <div className="mt-0.5 text-[10px] font-medium text-[#777367] dark:text-[#B8B3A7]">{clockText(e)}</div>}
                                </td>
                                <td className="px-3.5 py-2.5">{e.billable ? 'Yes' : 'No'}</td>
                                <td className="px-3.5 py-2.5 text-[#777367] dark:text-[#B8B3A7]">{SOURCE[e.source]}</td>
                                <td className="px-3.5 py-2.5">
                                    <span className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span>
                                    {e.invoiced && <div className="mt-1 text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">On an invoice</div>}
                                    {e.reviewNote && <div className="mt-1 text-[10px] text-[#A84B4B] dark:text-[#E07A7A] max-w-[180px] break-words">{e.reviewNote}</div>}
                                </td>
                                <td className="px-3.5 py-2 text-right whitespace-nowrap">
                                    {e.canEdit && <button className={iconBtn} onClick={() => openForm(e)} title="Edit" aria-label="Edit"><Pencil size={13} /></button>}
                                    {e.canDelete && (
                                        <button className={iconBtn} onClick={() => remove(e)} disabled={deletingId === e.id} title="Delete" aria-label="Delete">
                                            {deletingId === e.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <PageBar page={shownPage} total={entries.length} onPage={setPage} noun="entries" />
            </div>
            </>)}

            {reopening && (
                <ReasonModal
                    title="Reopen this week"
                    text="The approved time becomes a draft again and has to be submitted again. Time that is on an invoice stays locked."
                    action="Reopen"
                    onClose={() => setReopening(false)}
                    onSubmit={reopenWeek}
                />
            )}

            {form && options && (
                <ProjectTimeFormModal
                    entry={form.entry}
                    options={options}
                    people={isAdmin ? formPeople : []}
                    myId={myId}
                    defaultDate={defaultDate}
                    onClose={() => setForm(null)}
                    onDone={() => { setForm(null); reload(); }}
                />
            )}
        </div>
    );
}

export default ProjectTimeView;
