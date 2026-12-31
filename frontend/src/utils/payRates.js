// Per day and per hour pay from a monthly salary (a preview: the server does the real calculation).
//   working days = days of the month - weekly offs (holidays stay in, they are paid)
//   per day      = monthly gross / working days
//   per hour     = per day / hours of a full day (Payroll Rules)

const NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DEFAULT_WORK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// "YYYY-MM" -> how many days of that month are working days (workDays: ['Monday', ...])
export const workingDaysInMonth = (month, workDays) => {
    const [y, m] = String(month || '').split('-').map(Number);
    if (!y || !m) return 0;
    const list = typeof workDays === 'string' ? workDays.split(',') : workDays;
    const working = new Set((Array.isArray(list) && list.length ? list : DEFAULT_WORK_DAYS).map(d => String(d).trim().toLowerCase()));
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let count = 0;
    for (let d = 1; d <= last; d++) {
        if (working.has(NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()])) count++;
    }
    return count;
};

export const currentMonth = () => new Date().toISOString().slice(0, 7);

// { days, perDay, perHour } (perDay and perHour are 0 when there is nothing to divide)
export const ratesFromMonthly = (monthlyGross, { month = currentMonth(), workDays, fullDayMinutes = 480 } = {}) => {
    const days = workingDaysInMonth(month, workDays);
    const gross = Number(monthlyGross) > 0 ? Number(monthlyGross) : 0;
    const hours = (Number(fullDayMinutes) > 0 ? Number(fullDayMinutes) : 480) / 60;
    const perDay = days > 0 ? gross / days : 0;
    return { days, hours, perDay, perHour: perDay / hours };
};
