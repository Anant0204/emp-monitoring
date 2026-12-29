import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import projectTimeService from '../../services/projectTimeService';
import { mondayOf, addDaysStr } from '../../services/timesheetService';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../utils/toastManager';
import { PageBar, PAGE_SIZE } from '../attendance/PageBar';
import { WeekCalendarPicker, formatWeekRange } from '../attendance/ShiftRosterView';
import { ProjectTimeFormModal } from './ProjectTimeFormModal';

const SOURCE = { TIMER: 'Timer', AGENT: 'Agent', MANUAL: 'Manual' };
const EMPTY = { entries: [], totalMinutes: 0, billableMinutes: 0 };
const selectCls = 'h-8 px-2.5 rounded-lg bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] max-w-[200px]';
const iconBtn = 'h-7 w-7 inline-flex items-center justify-center rounded-md text-[#777367] dark:text-[#B8B3A7] hover:bg-[#EEE8DD] dark:hover:bg-[#30382B] cursor-pointer disabled:opacity-40';

const weekBtn = 'h-8 w-8 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer';
const hm = (minutes) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
const dayText = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });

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

    useEffect(() => { load(); }, [load]);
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
            await load();
        } catch {
            // the api client already shows the error
        } finally {
            setDeletingId(null);
        }
    };

    // An admin who is not in the employee list can still enter their own time
    const formPeople = myId && !people.some((p) => p.id === myId) ? [{ id: myId, name: 'Myself' }, ...people] : people;
    const { entries, totalMinutes, billableMinutes } = data;
    const lastPage = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
    const shownPage = Math.min(page, lastPage);
    const shown = entries.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);
    const cols = isStaff ? 9 : 8;
    const today = options?.today;
    const defaultDate = today && today >= weekStart && today <= weekEnd ? today : (today && weekStart > today ? today : weekEnd);

    return (
        <div className="space-y-4">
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
                <button
                    onClick={() => openForm(null)}
                    disabled={!options}
                    className="ml-auto flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#B9955B] hover:bg-[#A17D45] text-white font-semibold text-[11px] tracking-wider cursor-pointer active:scale-95 disabled:opacity-60"
                >
                    <Plus size={13} /> Add time
                </button>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#777367] dark:text-[#B8B3A7]">
                {[['Total', totalMinutes], ['Billable', billableMinutes], ['Non-billable', totalMinutes - billableMinutes]].map(([label, minutes]) => (
                    <span key={label}>{label}: <b className="text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{hm(minutes)}</b></span>
                ))}
            </div>

            <div className="bg-[#FDFBF7] dark:bg-[#161C14] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[860px]">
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
                                <td className="px-3.5 py-2.5 text-right font-bold tabular-nums whitespace-nowrap">{hm(e.minutes)}</td>
                                <td className="px-3.5 py-2.5">{e.billable ? 'Yes' : 'No'}</td>
                                <td className="px-3.5 py-2.5 text-[#777367] dark:text-[#B8B3A7]">{SOURCE[e.source]}</td>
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

            {form && options && (
                <ProjectTimeFormModal
                    entry={form.entry}
                    options={options}
                    people={isAdmin ? formPeople : []}
                    myId={myId}
                    defaultDate={defaultDate}
                    onClose={() => setForm(null)}
                    onDone={() => { setForm(null); load(); }}
                />
            )}
        </div>
    );
}

export default ProjectTimeView;
