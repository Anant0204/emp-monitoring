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

/** "2h 30m of 12h (21%)" — the % is the phase hours used out of planned hours */
export const phaseTimeText = (seconds, plannedHours) => {
    const used = formatTracked(seconds);
    const planned = Number(plannedHours) || 0;
    if (!planned) return used;
    return `${used} of ${planned}h (${Math.round((seconds / 3600 / planned) * 100)}%)`;
};
