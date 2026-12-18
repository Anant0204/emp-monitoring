/**
 * Pay by the day, in rupees.
 *
 * A day's worked time is its net minutes: clocked time and manual time with
 * breaks taken out (the "minutes" of each entry from buildDailyBreakdown).
 *   full day: at least FULL_DAY_MINUTES  -> pays 1 day
 *   half day: at least HALF_DAY_MINUTES  -> pays 0.5 day
 *   less than that                       -> pays nothing
 * There is no overtime: working longer than a full day pays one day.
 * An approved leave day (a day flagged leave: true) is paid as one full day.
 */

const { mondayOf, addDays, buildDailyBreakdown } = require('./timesheetCalc');

const DEFAULT_RULES = Object.freeze({ fullDayMinutes: 480, halfDayMinutes: 240 });

const toMinutes = (value) => {
    const minutes = Number(value);
    return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
};

const cleanRules = (rules = {}) => {
    const full = Number(rules.fullDayMinutes) > 0 ? Number(rules.fullDayMinutes) : DEFAULT_RULES.fullDayMinutes;
    const half = Number(rules.halfDayMinutes) > 0 ? Number(rules.halfDayMinutes) : DEFAULT_RULES.halfDayMinutes;
    // A half day can never need more time than a full day
    return { fullDayMinutes: full, halfDayMinutes: Math.min(half, full) };
};

// 1 = full day, 0.5 = half day, 0 = not paid
const dayValue = (minutes, rules) => {
    const { fullDayMinutes, halfDayMinutes } = cleanRules(rules);
    const worked = toMinutes(minutes);
    if (worked >= fullDayMinutes) return 1;
    if (worked >= halfDayMinutes) return 0.5;
    return 0;
};

const roundMoney = (amount) => Math.round(amount * 100) / 100;

/**
 * @param {Array<{date: string, minutes: number}>} days  one entry per calendar day
 * @param {number} dailyRate                              rupees per full day
 */
const calculateDayPay = (days = [], dailyRate = 0, rules) => {
    const rate = Number(dailyRate) > 0 ? Number(dailyRate) : 0;
    const perDay = days.map(({ date, minutes, leave }) => ({
        date,
        minutes: toMinutes(minutes),
        leave: !!leave,
        value: leave ? 1 : dayValue(minutes, rules)
    }));

    const leaveDays = perDay.filter(day => day.leave).length;
    const fullDays = perDay.filter(day => !day.leave && day.value === 1).length;
    const halfDays = perDay.filter(day => day.value === 0.5).length;
    const payableDays = fullDays + leaveDays + halfDays * 0.5;

    return {
        dailyRate: rate,
        fullDays,
        halfDays,
        leaveDays,
        payableDays,
        totalPay: roundMoney(payableDays * rate),
        days: perDay,
        rules: cleanRules(rules)
    };
};

/**
 * Net minutes for every calendar day from startKey to endKey (both "YYYY-MM-DD", inclusive),
 * using the same break and overlap handling as the weekly timesheet.
 */
const dailyMinutesInRange = ({ attendance = [], manual = [], breaks = [], startKey, endKey, nowMs = Date.now(), offsetMinutes = 0, leaveDates }) => {
    const days = [];
    for (let monday = mondayOf(startKey); monday <= endKey; monday = addDays(monday, 7)) {
        for (const day of buildDailyBreakdown(attendance, manual, breaks, monday, nowMs, offsetMinutes)) {
            if (day.date >= startKey && day.date <= endKey) {
                days.push({ date: day.date, minutes: day.minutes, leave: !!(leaveDates && leaveDates.has(day.date)) });
            }
        }
    }
    return days;
};

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * The paid leave dates (Set of "YYYY-MM-DD") inside startKey..endKey.
 * Only APPROVED leave counts, and only on the organization's working days
 * (workDays like "Monday,Tuesday"; missing means Monday to Friday).
 */
const leaveDateKeys = (leaves = [], startKey, endKey, workDays) => {
    const working = new Set(
        (workDays ? String(workDays).split(',') : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
            .map(d => d.trim().toLowerCase())
    );
    const keys = new Set();
    for (const leave of leaves) {
        if (!leave || leave.status !== 'APPROVED') continue;
        const from = new Date(leave.startDate).toISOString().slice(0, 10);
        const to = new Date(leave.endDate).toISOString().slice(0, 10);
        for (let d = from < startKey ? startKey : from; d <= to && d <= endKey; d = addDays(d, 1)) {
            if (working.has(WEEKDAY_NAMES[new Date(d + 'T00:00:00Z').getUTCDay()])) keys.add(d);
        }
    }
    return keys;
};

module.exports = { DEFAULT_RULES, dayValue, calculateDayPay, dailyMinutesInRange, leaveDateKeys };
