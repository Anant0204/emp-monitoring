import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZE = 25;

// Previous / next bar for a list shown 25 at a time. Shows nothing when everything fits on one page.
export function PageBar({ page, total, pageSize = PAGE_SIZE, onPage, noun = 'rows' }) {
    const pages = Math.ceil(total / pageSize);
    if (pages <= 1) return null;
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    const btn = 'h-7 w-7 flex items-center justify-center rounded-lg border border-[#E5DED2] dark:border-[#384232] text-[#777367] dark:text-[#B8B3A7] hover:border-[#B9955B] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';
    return (
        <div className="flex items-center justify-between px-3 py-2 border-t border-[#E5DED2] dark:border-[#384232]">
            <p className="text-[11px] font-semibold text-[#777367] dark:text-[#B8B3A7]">
                Showing {from}-{to} of {total} {noun}
            </p>
            <div className="flex items-center gap-2">
                <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={14} /></button>
                <span className="text-[11px] font-bold text-[#29291F] dark:text-[#F5F1E9] tabular-nums">{page} / {pages}</span>
                <button className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={14} /></button>
            </div>
        </div>
    );
}
