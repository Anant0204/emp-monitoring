// 90 -> "1h 30m"
export const hm = (minutes) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
// 15 -> "15m", 90 -> "1h 30m"
export const shortHm = (minutes) => (minutes < 60 ? `${minutes}m` : hm(minutes));
// "10:00 - 12:00, 15m idle deducted": why the time of a row can be less than its end minus its start
export const clockText = ({ clock, source }) => {
    if (!clock) return '';
    const deducted = clock.deductedMinutes > 0
        ? `, ${shortHm(clock.deductedMinutes)} ${source === 'TIMER' ? 'idle deducted' : 'gap'}`
        : '';
    return `${clock.start} - ${clock.end}${deducted}`;
};
// "2026-03-02" -> "Mon, 02 Mar"
export const dayText = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
