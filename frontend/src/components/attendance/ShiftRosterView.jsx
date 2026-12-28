import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft,
    ChevronRight,
    Copy,
    SlidersHorizontal,
    AlertTriangle,
    Loader2,
    X,
    Plus,
    Pencil,
    Trash2,
    Search,
    Clock,
    CalendarDays,
    CalendarRange,
    ChevronDown,
} from 'lucide-react';
import rosterService from '../../services/rosterService';
import attendanceService from '../../services/attendanceService';
import leaveBalanceService from '../../services/leaveBalanceService';
import { useAuthStore } from '../../store/authStore';
import { useRealTime } from '../../hooks/RealTimeContext';
import { toast } from '../../utils/toastManager';
import { cn } from '../../utils/cn';

const LEAVE_TYPES = ['Sick Leave', 'Paid Leave', 'Casual Leave', 'Maternity Leave', 'Paternity Leave', 'Unpaid Leave', 'Other'];

// Popup placement: keep it inside the screen and let it scroll when it is taller than the space left
const popupTop = (rect, wantedHeight) => Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - wantedHeight));
const popupMaxHeight = (top) => Math.max(160, window.innerHeight - top - 8);

const PRESET_COLORS = ['#30382B', '#B9955B', '#2F6F4E', '#2B5B84', '#8B4A39', '#6B5B95'];

const addDaysKey = (ymd, days) => {
    if (!ymd) return ymd;
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

const formatDayHeader = (ymd) => {
    const d = new Date(`${ymd}T00:00:00Z`);
    return {
        weekday: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        weekdayLong: d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
        dayNum: d.toLocaleDateString('en-US', { day: '2-digit', timeZone: 'UTC' }),
        dateMonth: d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', timeZone: 'UTC' }),
        full: d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
    };
};

const formatWeekRange = (weekStart) => {
    if (!weekStart) return '';
    const start = new Date(`${weekStart}T00:00:00Z`);
    const end = new Date(`${addDaysKey(weekStart, 6)}T00:00:00Z`);
    const s = start.toLocaleDateString('en-US', { day: '2-digit', month: 'short', timeZone: 'UTC' });
    const e = end.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return `${s} – ${e}`;
};

const warningLabel = (warnings = []) => {
    const map = {
        leave: 'Approved leave',
        holiday: 'Company holiday',
        'weekly-off': 'Weekly off day',
    };
    return warnings.map((w) => map[w] || w).join(' • ');
};

const inputCls = 'w-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] rounded-xl px-3 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B]';
const labelCls = 'text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] block mb-1';

const formatTime12 = (hhmm) => {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
    const [h24, m] = hhmm.split(':').map(Number);
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
};

const to24Hour = (hour12, minute, period) => {
    let h = Number(hour12) % 12;
    if (period === 'PM') h += 12;
    return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

const toMinutes24 = (hhmm) => {
    const [h, m] = (hhmm || '09:00').split(':').map(Number);
    return (h * 60) + (m || 0);
};

const addMinutes24 = (hhmm, mins) => {
    const total = ((toMinutes24(hhmm) + mins) % 1440 + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const MINUTE_OPTIONS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const HOUR_OPTIONS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const mondayOfKey = (ymd) => {
    const d = new Date(`${ymd}T00:00:00Z`);
    const shift = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - shift);
    return d.toISOString().slice(0, 10);
};

function HeaderFilterDropdown({ label, value, options, onChange }) {
    const [open, setOpen] = useState(false);
    const [rect, setRect] = useState(null);
    const isActive = value !== 'ALL';

    return (
        <>
            <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9]">
                    {label}
                </span>
                <button
                    type="button"
                    onClick={(e) => {
                        setRect(e.currentTarget.getBoundingClientRect());
                        setOpen((o) => !o);
                    }}
                    className={cn(
                        'h-5 w-5 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0',
                        isActive
                            ? 'bg-[#B9955B] text-white'
                            : 'text-[#777367] dark:text-[#B8B3A7] hover:bg-[#E5DED2]/70 dark:hover:bg-[#323B2D]'
                    )}
                    title={isActive ? `Filtered: ${value}` : `Filter by ${label}`}
                    aria-label={`Filter by ${label}`}
                >
                    <ChevronDown size={13} />
                </button>
            </div>

            {open && rect && createPortal(
                <div className="fixed inset-0 z-50" onClick={() => setOpen(false)}>
                    <div
                        className="fixed w-40 rounded-xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] shadow-2xl p-1.5 space-y-0.5 max-h-60 overflow-y-auto"
                        style={{
                            top: Math.min(rect.bottom + 6, window.innerHeight - 240),
                            left: Math.min(rect.left - 120, window.innerWidth - 170),
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {options.map((opt) => {
                            const selected = value === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(opt.value);
                                        setOpen(false);
                                    }}
                                    className={cn(
                                        'w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors',
                                        selected
                                            ? 'bg-[#30382B] text-[#FDFBF7]'
                                            : 'text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#F5F1E9] dark:hover:bg-[#1E2419]'
                                    )}
                                >
                                    <span>{opt.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}

function WeekCalendarPicker({ weekStart, todayKey, label, onSelectWeek }) {
    const [open, setOpen] = useState(false);
    const [rect, setRect] = useState(null);
    const [viewMonth, setViewMonth] = useState(() => (weekStart || todayKey || '2026-12-01').slice(0, 7));

    useEffect(() => {
        if (open && weekStart) {
            setViewMonth(weekStart.slice(0, 7));
        }
    }, [open, weekStart]);

    const shiftMonth = (delta) => {
        const [y, m] = viewMonth.split('-').map(Number);
        const d = new Date(Date.UTC(y, m - 1 + delta, 1));
        setViewMonth(d.toISOString().slice(0, 7));
    };

    const monthTitle = useMemo(() => {
        const [y, m] = viewMonth.split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
        });
    }, [viewMonth]);

    const weeks = useMemo(() => {
        const firstDay = `${viewMonth}-01`;
        const gridStart = mondayOfKey(firstDay);
        const rows = [];
        for (let w = 0; w < 6; w++) {
            const rowMonday = addDaysKey(gridStart, w * 7);
            const days = Array.from({ length: 7 }, (_, i) => addDaysKey(rowMonday, i));
            rows.push({ monday: rowMonday, days });
        }
        return rows;
    }, [viewMonth]);

    return (
        <>
            <button
                type="button"
                onClick={(e) => {
                    setRect(e.currentTarget.getBoundingClientRect());
                    setOpen((o) => !o);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] hover:border-[#B9955B] text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-2 cursor-pointer transition-colors"
                title="Pick a week from calendar"
            >
                <CalendarDays size={14} className="text-[#B9955B]" />
                <span>{label || 'Loading...'}</span>
                <ChevronDown size={13} className="text-[#777367]" />
            </button>

            {open && rect && createPortal(
                <div className="fixed inset-0 z-50" onClick={() => setOpen(false)}>
                    <div
                        className="fixed w-[264px] rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] shadow-2xl p-3 space-y-2.5"
                        style={{
                            top: Math.min(rect.bottom + 6, window.innerHeight - 290),
                            left: Math.min(rect.left, window.innerWidth - 280),
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => shiftMonth(-1)}
                                className="h-7 w-7 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <span className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{monthTitle}</span>
                            <button
                                type="button"
                                onClick={() => shiftMonth(1)}
                                className="h-7 w-7 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>

                        <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-[#777367] dark:text-[#B8B3A7]">
                            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                                <div key={d} className="py-1">{d}</div>
                            ))}
                        </div>

                        <div className="space-y-1">
                            {weeks.map((w) => {
                                const isSelected = w.monday === weekStart;
                                return (
                                    <button
                                        key={w.monday}
                                        type="button"
                                        onClick={() => {
                                            onSelectWeek(w.monday);
                                            setOpen(false);
                                        }}
                                        className={cn(
                                            'w-full grid grid-cols-7 rounded-lg py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                                            isSelected
                                                ? 'bg-[#30382B] text-[#FDFBF7]'
                                                : 'hover:bg-[#B9955B]/15 text-[#29291F] dark:text-[#F5F1E9]'
                                        )}
                                    >
                                        {w.days.map((d) => {
                                            const inMonth = d.slice(0, 7) === viewMonth;
                                            const isToday = d === todayKey;
                                            return (
                                                <span
                                                    key={d}
                                                    className={cn(
                                                        'text-center py-0.5 rounded',
                                                        !inMonth && !isSelected && 'opacity-40',
                                                        isToday && !isSelected && 'text-[#B9955B] font-extrabold underline'
                                                    )}
                                                >
                                                    {Number(d.slice(8, 10))}
                                                </span>
                                            );
                                        })}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}

function ClockTimePicker({ label, value, onChange }) {
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState('hour'); // 'hour' | 'minute'

    const [h24, mStr] = (value || '09:00').split(':');
    const hNum = Number(h24);
    const period = hNum >= 12 ? 'PM' : 'AM';
    const hour12 = hNum % 12 === 0 ? 12 : hNum % 12;
    const minute = mStr || '00';

    const update = (nextH12, nextMin, nextPeriod) => {
        onChange(to24Hour(nextH12, nextMin, nextPeriod));
    };

    const items = mode === 'hour' ? HOUR_OPTIONS : MINUTE_OPTIONS;
    const activeIdx = mode === 'hour'
        ? HOUR_OPTIONS.indexOf(hour12)
        : Math.round(Number(minute) / 5) % 12;

    const radius = 76;
    const center = 100;
    const activeRad = ((activeIdx * 30) - 90) * (Math.PI / 180);
    const handX = center + radius * Math.cos(activeRad);
    const handY = center + radius * Math.sin(activeRad);

    return (
        <>
            <button
                type="button"
                onClick={() => { setMode('hour'); setOpen(true); }}
                className="w-full flex items-center justify-between bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] hover:border-[#B9955B] rounded-xl px-3 py-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer transition-colors"
            >
                <span>{formatTime12(value || '09:00')}</span>
                <Clock size={14} className="text-[#777367] dark:text-[#B8B3A7]" />
            </button>

            {open && createPortal(
                <div className="fixed inset-0 z-[70] bg-[#1A1F18]/50 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
                    <div
                        className="w-[270px] rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="bg-[#30382B] text-[#FDFBF7] px-4 py-3 flex items-center justify-between">
                            <div>
                                <div className="text-[10px] uppercase tracking-wider text-[#D3B98D] font-bold">{label || 'Select Time'}</div>
                                <div className="flex items-baseline gap-1 mt-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setMode('hour')}
                                        className={cn(
                                            'text-2xl font-bold px-1.5 py-0.5 rounded-lg cursor-pointer transition-colors',
                                            mode === 'hour' ? 'bg-[#B9955B] text-white' : 'text-[#FDFBF7]/80 hover:text-white'
                                        )}
                                    >
                                        {String(hour12).padStart(2, '0')}
                                    </button>
                                    <span className="text-xl font-bold text-[#D3B98D]">:</span>
                                    <button
                                        type="button"
                                        onClick={() => setMode('minute')}
                                        className={cn(
                                            'text-2xl font-bold px-1.5 py-0.5 rounded-lg cursor-pointer transition-colors',
                                            mode === 'minute' ? 'bg-[#B9955B] text-white' : 'text-[#FDFBF7]/80 hover:text-white'
                                        )}
                                    >
                                        {minute}
                                    </button>
                                </div>
                            </div>
                            <div className="flex flex-col gap-1">
                                {['AM', 'PM'].map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => update(hour12, minute, p)}
                                        className={cn(
                                            'px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors',
                                            period === p ? 'bg-[#B9955B] text-white' : 'bg-[#3C4536] text-[#D3B98D] hover:text-white'
                                        )}
                                    >
                                        {p}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Analog Clock Face */}
                        <div className="p-4 flex flex-col items-center">
                            <div className="relative w-[200px] h-[200px] rounded-full bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232]">
                                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 200 200">
                                    <line x1={center} y1={center} x2={handX} y2={handY} stroke="#B9955B" strokeWidth="2.5" strokeLinecap="round" />
                                    <circle cx={center} cy={center} r="4" fill="#30382B" />
                                </svg>
                                {items.map((item, idx) => {
                                    const rad = ((idx * 30) - 90) * (Math.PI / 180);
                                    const x = center + radius * Math.cos(rad);
                                    const y = center + radius * Math.sin(rad);
                                    const isSelected = mode === 'hour' ? item === hour12 : item === minute;

                                    return (
                                        <button
                                            key={item}
                                            type="button"
                                            onClick={() => {
                                                if (mode === 'hour') {
                                                    update(item, minute, period);
                                                    setMode('minute');
                                                } else {
                                                    update(hour12, item, period);
                                                }
                                            }}
                                            style={{ left: `${x}px`, top: `${y}px` }}
                                            className={cn(
                                                'absolute -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full text-xs font-bold flex items-center justify-center cursor-pointer transition-colors',
                                                isSelected
                                                    ? 'bg-[#30382B] text-[#FDFBF7] shadow-sm'
                                                    : 'text-[#29291F] dark:text-[#F5F1E9] hover:bg-[#E5DED2] dark:hover:bg-[#323B2D]'
                                            )}
                                        >
                                            {item}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="w-full flex items-center justify-between mt-3 pt-2 border-t border-[#E5DED2] dark:border-[#384232]">
                                <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                                    {mode === 'hour' ? 'Pick hour' : 'Pick minute'}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="px-3.5 py-1.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold cursor-pointer"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}

export function ShiftRosterView() {
    const { role } = useAuthStore();
    const { socket } = useRealTime();
    const isAdmin = role === 'ADMIN';
    const canEdit = role === 'ADMIN' || role === 'MANAGER';

    const [weekStart, setWeekStart] = useState(null);
    const [roster, setRoster] = useState(null);
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [shiftFilter, setShiftFilter] = useState('ALL');
    const [weekOffFilter, setWeekOffFilter] = useState('ALL');

    // Cell popover: { employeeId, employeeName, date, currentShift, rect }
    const [activeCell, setActiveCell] = useState(null);
    const [savingCell, setSavingCell] = useState(false);

    // Add-leave form inside the cell popover
    const [leaveForm, setLeaveForm] = useState({ open: false, type: 'Casual Leave', endDate: '', half: false, period: 'AM', status: 'APPROVED' });
    const [savingLeave, setSavingLeave] = useState(false);

    // Fill-week popover: { employeeId, employeeName, rect }
    const [fillTarget, setFillTarget] = useState(null);
    const [fillingWeek, setFillingWeek] = useState(false);
    // Add-leave form inside the fill-week (calendar icon) popover
    const [fillLeave, setFillLeave] = useState({ open: false, editId: null, type: 'Casual Leave', startDate: '', endDate: '', half: false, period: 'AM', status: 'APPROVED' });
    const [savingFillLeave, setSavingFillLeave] = useState(false);
    // Leave balance preview for the leave being filled in, and the admin's "add anyway" tick
    const [fillBalance, setFillBalance] = useState(null);
    const [fillAllowOver, setFillAllowOver] = useState(false);
    const [fillOffDays, setFillOffDays] = useState([]);

    // Copy week confirm modal
    const [copyOpen, setCopyOpen] = useState(false);
    const [copyOverwrite, setCopyOverwrite] = useState(false);
    const [copying, setCopying] = useState(false);

    // Manage shift templates modal (ADMIN only)
    const [manageOpen, setManageOpen] = useState(false);
    const [tplForm, setTplForm] = useState({ id: null, name: '', startTime: '09:00', endTime: '18:00', color: '#30382B' });
    const [tplBusy, setTplBusy] = useState(false);

    const policyDurationMinutes = useMemo(() => {
        const s = toMinutes24(roster?.workStartTime || '09:00');
        const e = toMinutes24(roster?.workEndTime || '18:00');
        const diff = e >= s ? e - s : (1440 - s) + e;
        return diff > 0 ? diff : 540;
    }, [roster?.workStartTime, roster?.workEndTime]);

    const loadData = useCallback(async (targetWeek = weekStart) => {
        setLoading(true);
        setError('');
        try {
            const [weekRes, tplRes] = await Promise.all([
                rosterService.getWeek(targetWeek),
                rosterService.getTemplates(),
            ]);
            const data = weekRes?.data || null;
            setRoster(data);
            if (!targetWeek && data?.weekStart) {
                setWeekStart(data.weekStart);
            }
            setTemplates(Array.isArray(tplRes?.data) ? tplRes.data : []);
        } catch (err) {
            setError(err?.response?.data?.message || err?.message || 'Failed to load shift roster');
        } finally {
            setLoading(false);
        }
    }, [weekStart]);

    useEffect(() => {
        loadData(weekStart);
    }, [weekStart, loadData]);

    useEffect(() => {
        if (!socket) return;
        const onUpdate = (payload) => {
            if (payload?.type === 'roster-update' || payload?.type === 'roster-template') {
                loadData(weekStart);
            }
        };
        socket.on('attendance:update', onUpdate);
        return () => socket.off('attendance:update', onUpdate);
    }, [socket, weekStart, loadData]);

    const shiftMap = useMemo(() => {
        const m = new Map();
        (roster?.shifts || []).forEach((s) => {
            m.set(`${s.employeeId}:${s.date}`, s);
        });
        return m;
    }, [roster]);

    const leaveMap = useMemo(() => {
        const m = new Map();
        (roster?.leaves || []).forEach((l) => {
            (roster?.days || []).forEach((d) => {
                if (l.startDate <= d.date && l.endDate >= d.date) {
                    m.set(`${l.employeeId}:${d.date}`, l);
                }
            });
        });
        return m;
    }, [roster]);

    const templateByTime = useMemo(() => {
        const m = new Map();
        templates.forEach((t) => {
            const key = `${t.startTime}-${t.endTime}`;
            if (!m.has(key)) m.set(key, t);
        });
        return m;
    }, [templates]);

    // Shift label (Morning / Mid / Night...) and off / leave days for one employee in the visible week
    const getWeekSummary = useCallback((empId) => {
        const weekDays = roster?.days || [];
        const names = new Map();
        let shiftCount = 0;
        const offDays = [];
        const leaveDays = [];
        weekDays.forEach((day) => {
            const shift = shiftMap.get(`${empId}:${day.date}`);
            const hdr = formatDayHeader(day.date);
            if (shift) {
                shiftCount += 1;
                const tpl = templateByTime.get(`${shift.startTime}-${shift.endTime}`);
                const key = tpl?.name || 'Custom';
                if (!names.has(key)) names.set(key, tpl?.color || '#30382B');
            } else if (leaveMap.get(`${empId}:${day.date}`)) {
                leaveDays.push(leaveMap.get(`${empId}:${day.date}`).status === 'PENDING' ? `${hdr.weekday} (pending)` : hdr.weekday);
            } else if (!day.holiday) {
                offDays.push(hdr.weekdayLong);
            }
        });
        return { shiftCount, names: Array.from(names.entries()), offDays, leaveDays };
    }, [roster?.days, shiftMap, templateByTime, leaveMap]);

    const filteredEmployees = useMemo(() => {
        const list = roster?.employees || [];
        const q = search.trim().toLowerCase();
        return list.filter((e) => {
            if (q && !(e.fullName || '').toLowerCase().includes(q) && !(e.teamName || '').toLowerCase().includes(q)) {
                return false;
            }
            if (shiftFilter !== 'ALL' || weekOffFilter !== 'ALL') {
                const summary = getWeekSummary(e.id);
                if (shiftFilter === 'UNASSIGNED' && summary.shiftCount !== 0) return false;
                if (shiftFilter !== 'ALL' && shiftFilter !== 'UNASSIGNED' && !summary.names.some(([name]) => name === shiftFilter)) {
                    return false;
                }
                if (weekOffFilter === 'NONE' && (summary.shiftCount === 0 || summary.offDays.length > 0)) return false;
                if (weekOffFilter !== 'ALL' && weekOffFilter !== 'NONE' && (summary.shiftCount === 0 || !summary.offDays.includes(weekOffFilter))) {
                    return false;
                }
            }
            return true;
        });
    }, [roster, search, shiftFilter, weekOffFilter, getWeekSummary]);

    const handleAssignCell = async (templateId) => {
        if (!activeCell || savingCell) return;
        setSavingCell(true);
        try {
            const res = await rosterService.setCell({
                employeeId: activeCell.employeeId,
                date: activeCell.date,
                templateId,
            });
            const warnings = res?.data?.warnings || [];
            if (templateId === null) {
                toast.success('Shift cleared');
            } else if (warnings.length) {
                toast.success(`Shift assigned (${warningLabel(warnings)})`);
            } else {
                toast.success('Shift assigned');
            }
            setActiveCell(null);
            await loadData(weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to update shift');
        } finally {
            setSavingCell(false);
        }
    };

    // A fresh leave form every time a cell is opened
    useEffect(() => {
        setLeaveForm({ open: false, type: 'Casual Leave', endDate: activeCell?.date || '', half: false, period: 'AM', status: 'APPROVED' });
    }, [activeCell]);

    const handleAddLeave = async () => {
        if (!activeCell || savingLeave) return;
        const startDate = activeCell.date;
        const endDate = leaveForm.half ? startDate : (leaveForm.endDate || startDate);
        if (endDate < startDate) {
            toast.error('End date cannot be before the start date');
            return;
        }
        setSavingLeave(true);
        try {
            await attendanceService.createTimeOff({
                employeeId: activeCell.employeeId,
                startDate,
                endDate,
                type: 'Days',
                timeOffType: leaveForm.type,
                singleDay: startDate === endDate,
                halfDay: leaveForm.half,
                halfDayPeriod: leaveForm.half ? leaveForm.period : null,
                status: leaveForm.status,
            });
            toast.success(leaveForm.status === 'PENDING' ? 'Leave added as pending' : 'Leave added and approved');
            setActiveCell(null);
            await loadData(weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || err?.message || 'Failed to add leave');
        } finally {
            setSavingLeave(false);
        }
    };

    // A fresh leave form every time the fill-week popover is opened (starts on today if it is in the shown week)
    useEffect(() => {
        const first = roster?.weekStart || '';
        const today = roster?.today;
        const start = today && first && today >= first && today <= addDaysKey(first, 6) ? today : first;
        setFillLeave({ open: false, editId: null, type: 'Casual Leave', startDate: start, endDate: start, half: false, period: 'AM', status: 'APPROVED' });
    }, [fillTarget]); // eslint-disable-line react-hooks/exhaustive-deps

    // Show what this leave does to the employee's balance (works the same for a new leave and an edit)
    useEffect(() => {
        setFillAllowOver(false);
        if (!fillTarget || !fillLeave.open || !fillLeave.startDate) {
            setFillBalance(null);
            return undefined;
        }
        const endDate = fillLeave.half ? fillLeave.startDate : (fillLeave.endDate || fillLeave.startDate);
        if (endDate < fillLeave.startDate) {
            setFillBalance(null);
            return undefined;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const res = await leaveBalanceService.check({
                    employeeId: fillTarget.employeeId,
                    timeOffType: fillLeave.type,
                    startDate: fillLeave.startDate,
                    endDate,
                    halfDay: fillLeave.half,
                    ...(fillLeave.editId ? { excludeId: fillLeave.editId } : {}),
                });
                if (!cancelled) setFillBalance(res?.data || null);
            } catch {
                if (!cancelled) setFillBalance(null);
            }
        }, 250);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [fillTarget, fillLeave.open, fillLeave.type, fillLeave.startDate, fillLeave.endDate, fillLeave.half, fillLeave.editId]);

    const handleSaveFillLeave = async () => {
        if (!fillTarget || savingFillLeave) return;
        const startDate = fillLeave.startDate;
        const endDate = fillLeave.half ? startDate : (fillLeave.endDate || startDate);
        if (!startDate) {
            toast.error('Please choose the leave date');
            return;
        }
        if (endDate < startDate) {
            toast.error('End date cannot be before the start date');
            return;
        }
        setSavingFillLeave(true);
        try {
            if (fillLeave.editId) {
                // Editing an existing leave (e.g. half day -> full day); its approved / pending status stays as it is
                await attendanceService.updateTimeOff(fillLeave.editId, {
                    startDate,
                    endDate,
                    timeOffType: fillLeave.type,
                    halfDay: fillLeave.half,
                    halfDayPeriod: fillLeave.half ? fillLeave.period : null,
                    allowOverBalance: fillAllowOver,
                });
                toast.success('Leave updated');
            } else {
                await attendanceService.createTimeOff({
                    employeeId: fillTarget.employeeId,
                    startDate,
                    endDate,
                    type: 'Days',
                    timeOffType: fillLeave.type,
                    singleDay: startDate === endDate,
                    halfDay: fillLeave.half,
                    halfDayPeriod: fillLeave.half ? fillLeave.period : null,
                    status: fillLeave.status,
                    allowOverBalance: fillAllowOver,
                });
                toast.success(fillLeave.status === 'PENDING' ? 'Leave added as pending' : 'Leave added and approved');
            }
            setFillTarget(null);
            await loadData(weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || err?.message || 'Failed to add leave');
        } finally {
            setSavingFillLeave(false);
        }
    };

    const handleFillWeek = async (templateId) => {
        if (!fillTarget || !roster?.weekStart || fillingWeek) return;
        setFillingWeek(true);
        try {
            const res = await rosterService.fillWeek({
                employeeId: fillTarget.employeeId,
                weekStart: roster.weekStart,
                templateId,
                offDays: fillOffDays,
            });
            const { filled = 0, skippedDays = [], removed = 0 } = res?.data || {};
            if (templateId === null) {
                toast.success(`Week cleared (${removed} shift(s) removed)`);
            } else {
                toast.success(`Shift set for ${filled} day(s)${skippedDays.length ? `, skipped ${skippedDays.length} (off / holiday / leave)` : ''}`);
            }
            setFillTarget(null);
            await loadData(roster.weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to fill week');
        } finally {
            setFillingWeek(false);
        }
    };

    const handleCopyLastWeek = async () => {
        if (!roster?.weekStart || copying) return;
        setCopying(true);
        try {
            const fromWeekStart = addDaysKey(roster.weekStart, -7);
            const res = await rosterService.copyWeek({
                fromWeekStart,
                toWeekStart: roster.weekStart,
                overwrite: copyOverwrite,
            });
            const { copied = 0, skipped = 0 } = res?.data || {};
            toast.success(`Copied ${copied} shift(s)${skipped ? `, skipped ${skipped}` : ''}`);
            setCopyOpen(false);
            setCopyOverwrite(false);
            await loadData(roster.weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to copy week');
        } finally {
            setCopying(false);
        }
    };

    const handleSaveTemplate = async (e) => {
        e.preventDefault();
        if (tplBusy) return;
        setTplBusy(true);
        try {
            const payload = {
                name: tplForm.name.trim(),
                startTime: tplForm.startTime,
                endTime: tplForm.endTime,
                color: tplForm.color || '#30382B',
            };
            if (tplForm.id) {
                await rosterService.updateTemplate(tplForm.id, payload);
                toast.success('Shift template updated');
            } else {
                await rosterService.createTemplate(payload);
                toast.success('Shift template created');
            }
            setTplForm({ id: null, name: '', startTime: '09:00', endTime: '18:00', color: '#30382B' });
            await loadData(weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to save shift template');
        } finally {
            setTplBusy(false);
        }
    };

    const handleDeleteTemplate = async (id) => {
        if (tplBusy) return;
        setTplBusy(true);
        try {
            await rosterService.deleteTemplate(id);
            toast.success('Shift template deleted');
            if (tplForm.id === id) {
                setTplForm({ id: null, name: '', startTime: '09:00', endTime: '18:00', color: '#30382B' });
            }
            await loadData(weekStart);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to delete shift template');
        } finally {
            setTplBusy(false);
        }
    };

    const currentWeekStart = roster?.weekStart || weekStart;
    const days = roster?.days || [];
    const todayKey = roster?.today;

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] rounded-2xl px-4 py-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => currentWeekStart && setWeekStart(addDaysKey(currentWeekStart, -7))}
                        className="h-8 w-8 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer"
                        title="Previous week"
                    >
                        <ChevronLeft size={15} />
                    </button>
                    <WeekCalendarPicker
                        weekStart={currentWeekStart}
                        todayKey={todayKey}
                        label={formatWeekRange(currentWeekStart)}
                        onSelectWeek={(monday) => setWeekStart(monday)}
                    />
                    <button
                        type="button"
                        onClick={() => currentWeekStart && setWeekStart(addDaysKey(currentWeekStart, 7))}
                        className="h-8 w-8 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] flex items-center justify-center text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer"
                        title="Next week"
                    >
                        <ChevronRight size={15} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setWeekStart(null)}
                        className="h-8 px-3 rounded-xl border border-[#E5DED2] dark:border-[#384232] bg-[#FDFBF7] dark:bg-[#1E2419] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] hover:border-[#B9955B] cursor-pointer"
                    >
                        This week
                    </button>
                </div>

                {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777367]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search employee..."
                                className="h-8 pl-8 pr-3 rounded-xl bg-[#FDFBF7] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] text-xs font-medium text-[#29291F] dark:text-[#F5F1E9] outline-none focus:border-[#B9955B] w-44"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => setCopyOpen(true)}
                            className="h-8 px-3 rounded-xl bg-[#FDFBF7] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] hover:border-[#B9955B] text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                            <Copy size={13} className="text-[#B9955B]" />
                            Copy last week
                        </button>
                        {isAdmin && (
                            <button
                                type="button"
                                onClick={() => setManageOpen(true)}
                                className="h-8 px-3 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <SlidersHorizontal size={13} className="text-[#D3B98D]" />
                                Manage shifts
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Error State */}
            {error && (
                <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 flex items-center justify-between text-xs text-rose-700 dark:text-rose-300">
                    <span>{error}</span>
                    <button
                        type="button"
                        onClick={() => loadData(weekStart)}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Loading State */}
            {loading && !roster ? (
                <div className="rounded-2xl border border-[#E5DED2] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] py-12 flex items-center justify-center gap-2 text-xs font-semibold text-[#777367]">
                    <Loader2 size={16} className="animate-spin text-[#B9955B]" />
                    Loading shift roster...
                </div>
            ) : role === 'EMPLOYEE' ? (
                /* Employee Read-Only "My Shifts" View */
                <div className="bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-[#E5DED2] dark:border-[#384232] flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Clock size={15} className="text-[#B9955B]" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9]">
                                My Shifts
                            </h3>
                        </div>
                        <span className="text-[11px] font-medium text-[#777367] dark:text-[#B8B3A7]">Read-only weekly schedule</span>
                    </div>
                    {days.length === 0 ? (
                        <div className="py-10 text-center text-xs text-[#777367]">No schedule data for this week.</div>
                    ) : (
                        <div className="divide-y divide-[#E5DED2] dark:divide-[#384232]">
                            {days.map((day) => {
                                const myId = roster?.employees?.[0]?.id;
                                const shift = myId ? shiftMap.get(`${myId}:${day.date}`) : null;
                                const leave = myId ? leaveMap.get(`${myId}:${day.date}`) : null;
                                const matchedTpl = shift ? templateByTime.get(`${shift.startTime}-${shift.endTime}`) : null;
                                const isToday = day.date === todayKey;
                                const hdr = formatDayHeader(day.date);

                                return (
                                    <div
                                        key={day.date}
                                        className={cn(
                                            'px-4 py-3 flex items-center justify-between gap-3',
                                            isToday && 'bg-[#B9955B]/10 dark:bg-[#B9955B]/15'
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-28">
                                                <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] flex items-center gap-1.5">
                                                    {hdr.full}
                                                    {isToday && (
                                                        <span className="px-1.5 py-0.5 rounded bg-[#B9955B] text-white text-[9px] uppercase">Today</span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {day.holiday && (
                                                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                                                        Holiday: {day.holiday.name}
                                                    </span>
                                                )}
                                                {day.isWeeklyOff && !day.holiday && (
                                                    <span className="px-2 py-0.5 rounded-md bg-[#E5DED2]/70 dark:bg-[#323B2D] text-[#777367] dark:text-[#B8B3A7] text-[10px] font-bold">
                                                        Weekly Off
                                                    </span>
                                                )}
                                                {leave && (
                                                    <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200 text-[10px] font-bold">
                                                        {leave.timeOffType}{leave.status === 'PENDING' ? ' (pending)' : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            {shift ? (
                                                <span
                                                    className="inline-flex items-center gap-2 px-3 py-1 rounded-xl text-xs font-bold border"
                                                    style={{
                                                        borderColor: matchedTpl?.color || '#30382B',
                                                        backgroundColor: `${matchedTpl?.color || '#30382B'}18`,
                                                        color: matchedTpl?.color || undefined,
                                                    }}
                                                >
                                                    <span
                                                        className="h-2 w-2 rounded-full"
                                                        style={{ backgroundColor: matchedTpl?.color || '#30382B' }}
                                                    />
                                                    <span className="text-[#29291F] dark:text-[#F5F1E9]">
                                                        {matchedTpl?.name ? `${matchedTpl.name} · ` : ''}{formatTime12(shift.startTime)} – {formatTime12(shift.endTime)}
                                                    </span>
                                                </span>
                                            ) : (
                                                <span className="text-xs font-semibold text-[#777367] dark:text-[#B8B3A7]">Off</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : (roster?.employees || []).length === 0 ? (
                <div className="rounded-2xl border border-[#E5DED2] dark:border-[#384232] bg-[#FBF9F5] dark:bg-[#252B20] py-12 text-center text-xs text-[#777367]">
                    No employees found for this roster view.
                </div>
            ) : (
                /* Admin / Manager Weekly Grid */
                <div className="bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] rounded-2xl overflow-x-auto">
                    <table className="w-full border-collapse min-w-[1020px]">
                        <thead>
                            <tr className="border-b border-[#E5DED2] dark:border-[#384232] bg-[#F5F1E9] dark:bg-[#1E2419]">
                                <th className="text-left px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#29291F] dark:text-[#F5F1E9] w-44 border-r border-[#E5DED2] dark:border-[#384232]">
                                    Employee
                                </th>
                                {days.map((day) => {
                                    const hdr = formatDayHeader(day.date);
                                    const isToday = day.date === todayKey;
                                    return (
                                        <th
                                            key={day.date}
                                            className={cn(
                                                'px-2 py-1.5 text-center border-r border-[#E5DED2] dark:border-[#384232]',
                                                isToday && 'bg-[#B9955B]/15 dark:bg-[#B9955B]/20'
                                            )}
                                        >
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7] flex items-center justify-center gap-1">
                                                <span>{hdr.weekday}</span>
                                                {isToday && <span className="h-1.5 w-1.5 rounded-full bg-[#B9955B]" title="Today" />}
                                            </div>
                                            <div className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                {hdr.dateMonth}
                                            </div>
                                            {day.holiday && (
                                                <div className="mt-0.5 flex items-center justify-center">
                                                    <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[9px] font-bold truncate max-w-[90px]" title={day.holiday.name}>
                                                        {day.holiday.name}
                                                    </span>
                                                </div>
                                            )}
                                        </th>
                                    );
                                })}
                                <th className="text-left px-3 py-1.5 min-w-[115px] border-r border-[#E5DED2] dark:border-[#384232]">
                                    <HeaderFilterDropdown
                                        label="Shift"
                                        value={shiftFilter}
                                        onChange={setShiftFilter}
                                        options={[
                                            { value: 'ALL', label: 'All' },
                                            ...templates.map((t) => ({ value: t.name, label: t.name })),
                                            { value: 'UNASSIGNED', label: 'Not assigned' },
                                        ]}
                                    />
                                </th>
                                <th className="text-left px-3 py-1.5 min-w-[135px]">
                                    <HeaderFilterDropdown
                                        label="Week Off"
                                        value={weekOffFilter}
                                        onChange={setWeekOffFilter}
                                        options={[
                                            { value: 'ALL', label: 'All' },
                                            ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => ({ value: d, label: d })),
                                            { value: 'NONE', label: 'None' },
                                        ]}
                                    />
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5DED2] dark:divide-[#384232]">
                            {filteredEmployees.length === 0 ? (
                                <tr>
                                    <td colSpan={days.length + 3} className="py-8 text-center text-xs text-[#777367]">
                                        No employees match the selected filters.
                                    </td>
                                </tr>
                            ) : filteredEmployees.map((emp) => {
                                const summary = getWeekSummary(emp.id);
                                return (
                                <tr key={emp.id} className="hover:bg-[#F5F1E9]/50 dark:hover:bg-[#1E2419]/40">
                                    <td className="px-3 py-1.5 border-r border-[#E5DED2] dark:border-[#384232]">
                                        <div className="flex items-center justify-between gap-1.5">
                                            <div className="min-w-0">
                                                <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9] truncate max-w-[130px]">
                                                    {emp.fullName}
                                                </div>
                                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate max-w-[130px]">
                                                    {emp.teamName || emp.role}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    setFillOffDays([]);
                                                    setFillTarget({ employeeId: emp.id, employeeName: emp.fullName, rect });
                                                }}
                                                className="h-6 w-6 shrink-0 rounded-lg border border-[#E5DED2] dark:border-[#384232] flex items-center justify-center text-[#B9955B] hover:border-[#B9955B] cursor-pointer"
                                                title="Fill whole week with one shift"
                                            >
                                                <CalendarRange size={12} />
                                            </button>
                                        </div>
                                    </td>
                                    {days.map((day) => {
                                        const shift = shiftMap.get(`${emp.id}:${day.date}`);
                                        const leave = leaveMap.get(`${emp.id}:${day.date}`);
                                        // Approved leave: the cell shows PL (paid) / UL (unpaid) instead of the shift and warning
                                        const approvedLeave = leave && leave.status !== 'PENDING' ? leave : null;
                                        const matchedTpl = shift ? templateByTime.get(`${shift.startTime}-${shift.endTime}`) : null;
                                        const isToday = day.date === todayKey;
                                        const color = matchedTpl?.color || '#30382B';

                                        return (
                                            <td
                                                key={day.date}
                                                onClick={(e) => {
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    setActiveCell({
                                                        employeeId: emp.id,
                                                        employeeName: emp.fullName,
                                                        date: day.date,
                                                        currentShift: shift || null,
                                                        rect,
                                                    });
                                                }}
                                                className={cn(
                                                    'px-1 py-1 text-center align-middle border-r border-[#E5DED2] dark:border-[#384232] cursor-pointer transition-colors hover:bg-[#B9955B]/10',
                                                    isToday && 'bg-[#B9955B]/10 dark:bg-[#B9955B]/15'
                                                )}
                                            >
                                                {approvedLeave ? (
                                                    <div
                                                        className="py-0.5 text-center"
                                                        title={`${approvedLeave.timeOffType} (approved)${shift ? ` - shift ${formatTime12(shift.startTime)} – ${formatTime12(shift.endTime)} not applicable` : ''}`}
                                                    >
                                                        <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                                                            {approvedLeave.halfDay ? '½ ' : ''}{approvedLeave.isPaid === false ? 'UL' : (/maternity/i.test(approvedLeave.timeOffType || '') ? 'ML' : 'PL')}
                                                        </span>
                                                    </div>
                                                ) : shift ? (
                                                    <div className="py-0.5 flex items-center justify-center gap-1 whitespace-nowrap">
                                                        <span className="text-[10.5px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                                            {formatTime12(shift.startTime)} – {formatTime12(shift.endTime)}
                                                        </span>
                                                        {shift.warnings?.length > 0 && (
                                                            <AlertTriangle
                                                                size={11}
                                                                className="text-amber-600 dark:text-amber-400 shrink-0"
                                                                title={`Warning: ${warningLabel(shift.warnings)}`}
                                                            />
                                                        )}
                                                        {leave && (
                                                            <span className={cn(
                                                                'px-1 rounded text-[8px] font-bold',
                                                                leave.status === 'PENDING'
                                                                    ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
                                                                    : 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200'
                                                            )}>
                                                                {leave.status === 'PENDING' ? 'Leave?' : 'Leave'}
                                                            </span>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="py-0.5 flex flex-col items-center justify-center">
                                                        {leave ? (
                                                            <span className={cn(
                                                                'px-1.5 py-0.5 rounded text-[9px] font-bold',
                                                                leave.status === 'PENDING'
                                                                    ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
                                                                    : 'bg-sky-100 dark:bg-sky-900/40 text-sky-800 dark:text-sky-200'
                                                            )}>
                                                                {leave.status === 'PENDING' ? 'Leave (pending)' : 'Leave'}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] font-semibold text-[#9C978A] dark:text-[#777367]">
                                                                Off
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                        );
                                    })}
                                    <td className="px-2.5 py-1.5 text-center border-r border-[#E5DED2] dark:border-[#384232] align-middle">
                                        {summary.shiftCount === 0 ? (
                                            <span className="text-[10px] font-semibold text-[#9C978A] dark:text-[#777367]">Not assigned</span>
                                        ) : summary.names.length === 1 ? (
                                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: summary.names[0][1] }} />
                                                {summary.names[0][0]}
                                            </span>
                                        ) : (
                                            <span
                                                className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]"
                                                title={summary.names.map(([name]) => name).join(', ')}
                                            >
                                                Mixed
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-2.5 py-1.5 text-center align-middle">
                                        {summary.shiftCount === 0 ? (
                                            <span className="text-[10px] font-semibold text-[#9C978A] dark:text-[#777367]">-</span>
                                        ) : (
                                            <div className="space-y-0.5">
                                                <div className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                                    {summary.offDays.length ? summary.offDays.join(', ') : 'None'}
                                                </div>
                                                {summary.leaveDays.length > 0 && (
                                                    <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                                        Leave: {summary.leaveDays.join(', ')}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Cell Assignment Popover */}
            {activeCell && createPortal(
                <div className="fixed inset-0 z-50" onClick={() => setActiveCell(null)}>
                    <div
                        className="fixed w-60 rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] shadow-2xl p-3 space-y-2 overflow-y-auto overscroll-contain"
                        style={{
                            maxHeight: popupMaxHeight(popupTop(activeCell.rect, leaveForm.open ? 560 : 420)),
                            top: popupTop(activeCell.rect, leaveForm.open ? 560 : 420),
                            left: Math.min(activeCell.rect.left, window.innerWidth - 256),
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-[#E5DED2] dark:border-[#384232] pb-2">
                            <div>
                                <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{activeCell.employeeName}</div>
                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">{formatDayHeader(activeCell.date).full}</div>
                            </div>
                            <button type="button" onClick={() => setActiveCell(null)} className="text-[#777367] hover:text-[#29291F] cursor-pointer">
                                <X size={14} />
                            </button>
                        </div>

                        <div className="max-h-48 overflow-y-auto space-y-1">
                            {templates.length === 0 ? (
                                <div className="text-[11px] text-[#777367] py-2 text-center">
                                    No shift templates yet.{isAdmin ? ' Use "Manage shifts" to add one.' : ''}
                                </div>
                            ) : (
                                templates.map((tpl) => (
                                    <button
                                        key={tpl.id}
                                        type="button"
                                        disabled={savingCell}
                                        onClick={() => handleAssignCell(tpl.id)}
                                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left hover:bg-[#F5F1E9] dark:hover:bg-[#1E2419] border border-transparent hover:border-[#E5DED2] dark:hover:border-[#384232] cursor-pointer disabled:opacity-60"
                                    >
                                        <span className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: tpl.color || '#30382B' }} />
                                            {tpl.name}
                                        </span>
                                        <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                                            {formatTime12(tpl.startTime)} – {formatTime12(tpl.endTime)}
                                        </span>
                                    </button>
                                ))
                            )}
                        </div>

                        <button
                            type="button"
                            disabled={savingCell}
                            onClick={() => handleAssignCell(null)}
                            className="w-full py-1.5 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-[11px] font-bold text-[#777367] dark:text-[#B8B3A7] hover:text-rose-600 hover:border-rose-300 cursor-pointer disabled:opacity-60"
                        >
                            Off / Clear shift
                        </button>

                        {/* Add leave (approved or pending) */}
                        <div className="border-t border-[#E5DED2] dark:border-[#384232] pt-2 space-y-2">
                            {leaveMap.get(`${activeCell.employeeId}:${activeCell.date}`) && (
                                <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                    Already on leave: {leaveMap.get(`${activeCell.employeeId}:${activeCell.date}`).timeOffType}
                                    {leaveMap.get(`${activeCell.employeeId}:${activeCell.date}`).status === 'PENDING' ? ' (pending)' : ' (approved)'}
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => setLeaveForm((p) => ({ ...p, open: !p.open }))}
                                className="w-full flex items-center justify-between text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer"
                            >
                                <span>Add leave</span>
                                <ChevronDown size={13} className={cn('transition-transform', leaveForm.open && 'rotate-180')} />
                            </button>

                            {leaveForm.open && (
                                <div className="space-y-2">
                                    <div>
                                        <label className={labelCls}>Leave type</label>
                                        <select
                                            value={leaveForm.type}
                                            onChange={(e) => setLeaveForm((p) => ({ ...p, type: e.target.value }))}
                                            className={inputCls}
                                        >
                                            {LEAVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                        </select>
                                    </div>
                                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={leaveForm.half}
                                            onChange={(e) => setLeaveForm((p) => ({ ...p, half: e.target.checked }))}
                                            className="accent-[#B9955B]"
                                        />
                                        Half day
                                    </label>
                                    {leaveForm.half ? (
                                        <div className="flex items-center gap-4 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                            {['AM', 'PM'].map((p) => (
                                                <label key={p} className="flex items-center gap-1.5 cursor-pointer">
                                                    <input
                                                        type="radio"
                                                        name="leave-period"
                                                        checked={leaveForm.period === p}
                                                        onChange={() => setLeaveForm((prev) => ({ ...prev, period: p }))}
                                                        className="accent-[#B9955B]"
                                                    />
                                                    {p === 'AM' ? 'Morning' : 'Afternoon'}
                                                </label>
                                            ))}
                                        </div>
                                    ) : (
                                        <div>
                                            <label className={labelCls}>Leave till (last day)</label>
                                            <input
                                                type="date"
                                                min={activeCell.date}
                                                value={leaveForm.endDate}
                                                onChange={(e) => setLeaveForm((p) => ({ ...p, endDate: e.target.value }))}
                                                className={inputCls}
                                            />
                                        </div>
                                    )}
                                    <div className="flex items-center gap-4 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        {[['APPROVED', 'Approved'], ['PENDING', 'Pending']].map(([val, label]) => (
                                            <label key={val} className="flex items-center gap-1.5 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="leave-status"
                                                    checked={leaveForm.status === val}
                                                    onChange={() => setLeaveForm((p) => ({ ...p, status: val }))}
                                                    className="accent-[#B9955B]"
                                                />
                                                {label}
                                            </label>
                                        ))}
                                    </div>
                                    <button
                                        type="button"
                                        disabled={savingLeave}
                                        onClick={handleAddLeave}
                                        className="w-full py-1.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                                    >
                                        {savingLeave ? 'Saving...' : 'Save leave'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Fill Whole Week Popover */}
            {fillTarget && createPortal(
                <div className="fixed inset-0 z-50" onClick={() => setFillTarget(null)}>
                    <div
                        className="fixed w-72 rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] shadow-2xl p-3 space-y-2.5 overflow-y-auto overscroll-contain"
                        style={{
                            maxHeight: popupMaxHeight(popupTop(fillTarget.rect, fillLeave.open ? 640 : 520)),
                            top: popupTop(fillTarget.rect, fillLeave.open ? 640 : 520),
                            left: Math.min(fillTarget.rect.left, window.innerWidth - 304),
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b border-[#E5DED2] dark:border-[#384232] pb-2">
                            <div>
                                <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{fillTarget.employeeName}</div>
                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">
                                    Fill whole week · {formatWeekRange(currentWeekStart)}
                                </div>
                            </div>
                            <button type="button" onClick={() => setFillTarget(null)} className="text-[#777367] hover:text-[#29291F] cursor-pointer">
                                <X size={14} />
                            </button>
                        </div>
                        <div>
                            <div className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] mb-1.5">Week off</div>
                            <div className="grid grid-cols-7 gap-1">
                                {days.map((day) => {
                                    const checked = fillOffDays.includes(day.date);
                                    const hdr = formatDayHeader(day.date);
                                    return (
                                        <button
                                            key={day.date}
                                            type="button"
                                            onClick={() =>
                                                setFillOffDays((prev) =>
                                                    prev.includes(day.date) ? prev.filter((d) => d !== day.date) : [...prev, day.date]
                                                )
                                            }
                                            title={hdr.full}
                                            className={cn(
                                                'flex flex-col items-center justify-center py-1.5 rounded-xl border text-[10px] font-bold transition-colors cursor-pointer',
                                                checked
                                                    ? 'bg-[#30382B] text-[#FDFBF7] border-[#30382B]'
                                                    : 'bg-[#F5F1E9] dark:bg-[#1E2419] text-[#29291F] dark:text-[#F5F1E9] border-[#E5DED2] dark:border-[#384232] hover:border-[#B9955B]'
                                            )}
                                        >
                                            <span className="text-[9px] uppercase opacity-80">{hdr.weekday.slice(0, 2)}</span>
                                            <span>{hdr.dayNum}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7] mt-1.5">
                                Selected days stay off. Holidays & approved leave are skipped.
                            </div>
                        </div>

                        <div className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9]">Choose shift</div>

                        <div className="max-h-48 overflow-y-auto space-y-1">
                            {templates.length === 0 ? (
                                <div className="text-[11px] text-[#777367] py-2 text-center">
                                    No shift templates yet.{isAdmin ? ' Use "Manage shifts" to add one.' : ''}
                                </div>
                            ) : (
                                templates.map((tpl) => (
                                    <button
                                        key={tpl.id}
                                        type="button"
                                        disabled={fillingWeek}
                                        onClick={() => handleFillWeek(tpl.id)}
                                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left hover:bg-[#F5F1E9] dark:hover:bg-[#1E2419] border border-transparent hover:border-[#E5DED2] dark:hover:border-[#384232] cursor-pointer disabled:opacity-60"
                                    >
                                        <span className="flex items-center gap-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">
                                            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: tpl.color || '#30382B' }} />
                                            {tpl.name}
                                        </span>
                                        <span className="text-[10px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                                            {formatTime12(tpl.startTime)} – {formatTime12(tpl.endTime)}
                                        </span>
                                    </button>
                                ))
                            )}
                        </div>

                        <button
                            type="button"
                            disabled={fillingWeek}
                            onClick={() => handleFillWeek(null)}
                            className="w-full py-1.5 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-[11px] font-bold text-[#777367] dark:text-[#B8B3A7] hover:text-rose-600 hover:border-rose-300 cursor-pointer disabled:opacity-60"
                        >
                            Clear whole week
                        </button>

                        {/* Add leave for this employee (approved or pending) */}
                        <div className="border-t border-[#E5DED2] dark:border-[#384232] pt-2 space-y-2">
                            <button
                                type="button"
                                onClick={() => setFillLeave((p) => ({ ...p, open: !p.open }))}
                                className="w-full flex items-center justify-between text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer"
                            >
                                <span>{fillLeave.editId ? 'Edit leave' : 'Add leave'}</span>
                                <ChevronDown size={13} className={cn('transition-transform', fillLeave.open && 'rotate-180')} />
                            </button>

                            {/* This employee's leaves in the shown week, each with an Edit button */}
                            {(roster?.leaves || []).filter((l) => l.employeeId === fillTarget.employeeId).map((l) => (
                                <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-sky-50 dark:bg-sky-900/20 px-2 py-1.5">
                                    <div className="text-[10px] font-semibold text-sky-800 dark:text-sky-200 leading-tight">
                                        {l.timeOffType} · {l.startDate === l.endDate ? formatDayHeader(l.startDate).full : `${formatDayHeader(l.startDate).full} – ${formatDayHeader(l.endDate).full}`}
                                        {l.halfDay ? ` · Half day (${l.halfDayPeriod === 'PM' ? 'Afternoon' : 'Morning'})` : ''}
                                        {l.status === 'PENDING' ? ' · Pending' : ''}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFillLeave({
                                            open: true,
                                            editId: l.id,
                                            type: l.timeOffType,
                                            startDate: l.startDate,
                                            endDate: l.endDate,
                                            half: !!l.halfDay,
                                            period: l.halfDayPeriod || 'AM',
                                            status: l.status,
                                        })}
                                        className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-sky-300 dark:border-sky-700 text-[10px] font-bold text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/40 cursor-pointer"
                                    >
                                        <Pencil size={10} />
                                        Edit
                                    </button>
                                </div>
                            ))}

                            {fillLeave.open && (
                                <div className="space-y-2">
                                    <div>
                                        <label className={labelCls}>Leave type</label>
                                        <select
                                            value={fillLeave.type}
                                            onChange={(e) => setFillLeave((p) => ({ ...p, type: e.target.value }))}
                                            className={inputCls}
                                        >
                                            {(LEAVE_TYPES.includes(fillLeave.type) ? LEAVE_TYPES : [fillLeave.type, ...LEAVE_TYPES]).map((t) => <option key={t} value={t}>{t}</option>)}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className={labelCls}>From</label>
                                            <input
                                                type="date"
                                                value={fillLeave.startDate}
                                                onChange={(e) => setFillLeave((p) => ({
                                                    ...p,
                                                    startDate: e.target.value,
                                                    endDate: p.endDate < e.target.value ? e.target.value : p.endDate,
                                                }))}
                                                className={inputCls}
                                            />
                                        </div>
                                        <div>
                                            <label className={labelCls}>Till</label>
                                            <input
                                                type="date"
                                                min={fillLeave.startDate}
                                                disabled={fillLeave.half}
                                                value={fillLeave.half ? fillLeave.startDate : fillLeave.endDate}
                                                onChange={(e) => setFillLeave((p) => ({ ...p, endDate: e.target.value }))}
                                                className={cn(inputCls, fillLeave.half && 'opacity-60')}
                                            />
                                        </div>
                                    </div>
                                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={fillLeave.half}
                                            onChange={(e) => setFillLeave((p) => ({ ...p, half: e.target.checked }))}
                                            className="accent-[#B9955B]"
                                        />
                                        Half day
                                    </label>
                                    {fillLeave.half && (
                                        <div className="flex items-center gap-4 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                            {['AM', 'PM'].map((p) => (
                                                <label key={p} className="flex items-center gap-1.5 cursor-pointer">
                                                    <input
                                                        type="radio"
                                                        name="fill-leave-period"
                                                        checked={fillLeave.period === p}
                                                        onChange={() => setFillLeave((prev) => ({ ...prev, period: p }))}
                                                        className="accent-[#B9955B]"
                                                    />
                                                    {p === 'AM' ? 'Morning' : 'Afternoon'}
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-4 text-[11px] font-semibold text-[#29291F] dark:text-[#F5F1E9]">
                                        {[['APPROVED', 'Approved'], ['PENDING', 'Pending']].map(([val, label]) => (
                                            <label key={val} className="flex items-center gap-1.5 cursor-pointer">
                                                <input
                                                    type="radio"
                                                    name="fill-leave-status"
                                                    disabled={!!fillLeave.editId}
                                                    checked={fillLeave.status === val}
                                                    onChange={() => setFillLeave((p) => ({ ...p, status: val }))}
                                                    className="accent-[#B9955B]"
                                                />
                                                {label}
                                            </label>
                                        ))}
                                    </div>
                                    {fillBalance?.applies && (
                                        <div className={cn(
                                            'rounded-xl px-2.5 py-1.5 text-[10px] font-semibold leading-snug',
                                            fillBalance.over
                                                ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                                                : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                                        )}>
                                            {fillBalance.leaveType}: {fillBalance.available} day(s) left. This leave uses {fillBalance.days}
                                            {fillBalance.after < 0 ? ' - more than the balance.' : `, ${fillBalance.after} will be left.`}
                                            {fillBalance.annual && (
                                                <div>
                                                    Annual total (all paid leave): {fillBalance.annual.available} day(s) left
                                                    {fillBalance.annual.after < 0 ? ' - more than the balance.' : `, ${fillBalance.annual.after} will be left.`}
                                                </div>
                                            )}
                                            {fillBalance.over && (
                                                <label className="flex items-center gap-1.5 mt-1 cursor-pointer text-[#29291F] dark:text-[#F5F1E9]">
                                                    <input
                                                        type="checkbox"
                                                        checked={fillAllowOver}
                                                        onChange={(e) => setFillAllowOver(e.target.checked)}
                                                        className="accent-[#B9955B]"
                                                    />
                                                    Add anyway (go over the balance)
                                                </label>
                                            )}
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        disabled={savingFillLeave}
                                        onClick={handleSaveFillLeave}
                                        className="w-full py-1.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                                    >
                                        {savingFillLeave ? 'Saving...' : (fillLeave.editId ? 'Update leave' : 'Save leave')}
                                    </button>
                                    {fillLeave.editId && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const first = roster?.weekStart || '';
                                                setFillLeave({ open: false, editId: null, type: 'Casual Leave', startDate: first, endDate: first, half: false, period: 'AM', status: 'APPROVED' });
                                            }}
                                            className="w-full py-1 text-[10px] font-bold text-[#777367] dark:text-[#B8B3A7] hover:text-[#29291F] cursor-pointer"
                                        >
                                            Cancel edit
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Copy Last Week Confirm Dialog */}
            {copyOpen && createPortal(
                <div className="fixed inset-0 z-50 bg-[#1A1F18]/50 flex items-center justify-center p-4" onClick={() => setCopyOpen(false)}>
                    <div className="w-full max-w-sm rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">Copy last week</h3>
                            <button type="button" onClick={() => setCopyOpen(false)} className="text-[#777367] cursor-pointer"><X size={15} /></button>
                        </div>
                        <p className="text-xs text-[#5A564B] dark:text-[#B8B3A7]">
                            Copy shifts from week of <span className="font-bold">{addDaysKey(currentWeekStart, -7)}</span> into <span className="font-bold">{currentWeekStart}</span>?
                        </p>
                        <label className="flex items-center gap-2 text-xs font-semibold text-[#29291F] dark:text-[#F5F1E9] cursor-pointer">
                            <input
                                type="checkbox"
                                checked={copyOverwrite}
                                onChange={(e) => setCopyOverwrite(e.target.checked)}
                                className="rounded border-[#E5DED2]"
                            />
                            Overwrite shifts that are already assigned
                        </label>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setCopyOpen(false)}
                                className="px-3.5 py-1.5 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-xs font-bold text-[#777367] cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={copying}
                                onClick={handleCopyLastWeek}
                                className="px-4 py-1.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold cursor-pointer disabled:opacity-60"
                            >
                                {copying ? 'Copying...' : 'Copy Shifts'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Manage Shift Templates Dialog (ADMIN only) */}
            {manageOpen && isAdmin && createPortal(
                <div className="fixed inset-0 z-50 bg-[#1A1F18]/50 flex items-center justify-center p-4" onClick={() => setManageOpen(false)}>
                    <div className="w-full max-w-md rounded-2xl bg-[#FBF9F5] dark:bg-[#252B20] border border-[#E5DED2] dark:border-[#384232] p-5 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-[#29291F] dark:text-[#F5F1E9]">Manage Shift Templates</h3>
                            <button type="button" onClick={() => setManageOpen(false)} className="text-[#777367] cursor-pointer"><X size={16} /></button>
                        </div>

                        <form onSubmit={handleSaveTemplate} className="space-y-3 bg-[#F5F1E9] dark:bg-[#1E2419] p-3.5 rounded-xl border border-[#E5DED2] dark:border-[#384232]">
                            <div>
                                <label className={labelCls}>Shift Name</label>
                                <input
                                    type="text"
                                    required
                                    value={tplForm.name}
                                    onChange={(e) => setTplForm((p) => ({ ...p, name: e.target.value }))}
                                    placeholder="e.g. Morning, Night"
                                    className={inputCls}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className={labelCls}>Start Time</label>
                                    <ClockTimePicker
                                        label="Start Time"
                                        value={tplForm.startTime}
                                        onChange={(val) => setTplForm((p) => ({
                                            ...p,
                                            startTime: val,
                                            endTime: addMinutes24(val, policyDurationMinutes),
                                        }))}
                                    />
                                </div>
                                <div>
                                    <label className={labelCls}>End Time</label>
                                    <ClockTimePicker
                                        label="End Time"
                                        value={tplForm.endTime}
                                        onChange={(val) => setTplForm((p) => ({ ...p, endTime: val }))}
                                    />
                                </div>
                            </div>
                            <div>
                                <label className={labelCls}>Color</label>
                                <div className="flex items-center gap-2">
                                    {PRESET_COLORS.map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setTplForm((p) => ({ ...p, color: c }))}
                                            className={cn(
                                                'h-6 w-6 rounded-full border-2 cursor-pointer',
                                                tplForm.color === c ? 'border-[#29291F] dark:border-white scale-110' : 'border-transparent'
                                            )}
                                            style={{ backgroundColor: c }}
                                        />
                                    ))}
                                    <input
                                        type="color"
                                        value={tplForm.color || '#30382B'}
                                        onChange={(e) => setTplForm((p) => ({ ...p, color: e.target.value }))}
                                        className="h-6 w-8 rounded cursor-pointer bg-transparent border-0"
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                                {tplForm.id && (
                                    <button
                                        type="button"
                                        onClick={() => setTplForm({ id: null, name: '', startTime: '09:00', endTime: '18:00', color: '#30382B' })}
                                        className="px-3 py-1.5 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-xs font-bold text-[#777367] cursor-pointer"
                                    >
                                        Cancel Edit
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={tplBusy}
                                    className="px-3.5 py-1.5 rounded-xl bg-[#30382B] hover:bg-[#3C4536] text-[#FDFBF7] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                    <Plus size={13} />
                                    {tplForm.id ? 'Update Template' : 'Add Template'}
                                </button>
                            </div>
                        </form>

                        <div className="max-h-52 overflow-y-auto divide-y divide-[#E5DED2] dark:divide-[#384232]">
                            {templates.length === 0 ? (
                                <div className="py-4 text-center text-xs text-[#777367]">No shift templates created yet.</div>
                            ) : (
                                templates.map((tpl) => (
                                    <div key={tpl.id} className="py-2 flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: tpl.color || '#30382B' }} />
                                            <div>
                                                <div className="text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{tpl.name}</div>
                                                <div className="text-[10px] text-[#777367] dark:text-[#B8B3A7]">{formatTime12(tpl.startTime)} – {formatTime12(tpl.endTime)}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => setTplForm({ id: tpl.id, name: tpl.name, startTime: tpl.startTime, endTime: tpl.endTime, color: tpl.color || '#30382B' })}
                                                className="h-7 w-7 rounded-lg flex items-center justify-center text-[#777367] hover:text-[#29291F] hover:bg-[#F5F1E9] cursor-pointer"
                                                title="Edit"
                                            >
                                                <Pencil size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteTemplate(tpl.id)}
                                                className="h-7 w-7 rounded-lg flex items-center justify-center text-[#777367] hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                                title="Delete"
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
