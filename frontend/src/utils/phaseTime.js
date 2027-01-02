/** Time tracked on a phase = the time tracked on the tasks inside it */
export const trackedSeconds = (tasks = []) => tasks.reduce((sum, t) => sum + (Number(t.actualSeconds) || 0), 0);

export const formatTracked = (seconds) => {
    const s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s >= 3600) {
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        return m ? `${h}h ${m}m` : `${h}h`;
    }
    if (s >= 60) return `${Math.floor(s / 60)}m`;
    return s ? `${s}s` : '0h';
};

/**
 * "Approved 0h · Pending 3h · Draft 2h · Planned 5h" (draft and rejected only when there are any): the same figures as the Time tab (they come from the project's time),
 * so a phase never shows two different hour counts. `time` is project.time, phaseId null = time without a phase.
 */
export const phaseHoursText = (time, phaseId, plannedHours) => {
    const row = (time?.phases || []).find((p) => (p.id || null) === (phaseId || null));
    const parts = [`Approved ${formatTracked(row?.approvedSeconds)}`, `Pending ${formatTracked(row?.pendingSeconds)}`];
    if (row?.draftSeconds > 0) parts.push(`Draft ${formatTracked(row.draftSeconds)}`);
    if (row?.rejectedSeconds > 0) parts.push(`Rejected ${formatTracked(row.rejectedSeconds)}`);
    if (Number(plannedHours) > 0) parts.push(`Planned ${plannedHours}h`);
    return parts.join(' · ');
};

/** "2h 30m of 12h (21%)" — the % is the phase hours used out of planned hours */
export const phaseTimeText = (seconds, plannedHours) => {
    const used = formatTracked(seconds);
    const planned = Number(plannedHours) || 0;
    if (!planned) return used;
    return `${used} of ${planned}h (${Math.round((seconds / 3600 / planned) * 100)}%)`;
};
