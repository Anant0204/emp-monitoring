import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';
import { cn } from '../../utils/cn';

export const formatTime12 = (hhmm) => {
    if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
    const [h24, m] = hhmm.split(':').map(Number);
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
};

export const to24Hour = (hour12, minute, period) => {
    let h = Number(hour12) % 12;
    if (period === 'PM') h += 12;
    return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

export const toMinutes24 = (hhmm) => {
    const [h, m] = (hhmm || '09:00').split(':').map(Number);
    return (h * 60) + (m || 0);
};

export const addMinutes24 = (hhmm, mins) => {
    const total = ((toMinutes24(hhmm) + mins) % 1440 + 1440) % 1440;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const MINUTE_OPTIONS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
const HOUR_OPTIONS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function ClockTimePicker({ label, value, onChange, placeholder = 'Select Time', defaultTime = '09:00', allowClear = false, className = '' }) {
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState('hour'); // 'hour' | 'minute'

    const effective = value || defaultTime;
    const [h24, mStr] = effective.split(':');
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
                onClick={() => {
                    setMode('hour');
                    if (!value) onChange(defaultTime);
                    setOpen(true);
                }}
                className={cn(
                    'w-full flex items-center justify-between bg-[#F5F1E9] dark:bg-[#1E2419] border border-[#E5DED2] dark:border-[#384232] hover:border-[#B9955B] rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer transition-colors',
                    value ? 'text-[#29291F] dark:text-[#F5F1E9]' : 'text-[#777367] dark:text-[#B8B3A7]',
                    className
                )}
            >
                <span>{value ? formatTime12(value) : placeholder}</span>
                <Clock size={14} className="text-[#777367] dark:text-[#B8B3A7]" />
            </button>

            {open && createPortal(
                <div className="fixed inset-0 z-[11000] bg-[#1A1F18]/50 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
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
                                <div className="flex items-center gap-1.5">
                                    {allowClear && value && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                onChange('');
                                                setOpen(false);
                                            }}
                                            className="px-2.5 py-1.5 rounded-xl border border-[#E5DED2] dark:border-[#384232] text-[11px] font-bold text-[#777367] hover:text-rose-600 cursor-pointer"
                                        >
                                            Clear
                                        </button>
                                    )}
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
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
