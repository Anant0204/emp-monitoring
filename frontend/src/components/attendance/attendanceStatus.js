// How each day status looks in the monthly attendance table, the legend and the Excel file.
// The statuses come from the server (backend dayPay.resolveDay + monthlyAttendance.service).

export const STATUS = {
    FULL: { code: 'P', label: 'Present', cls: 'text-[#15803D] dark:text-[#4ADE80]' },
    HALF: { code: '½', label: 'Half Day', cls: 'text-[#B45309] dark:text-[#FBBF24]' },
    ABSENT: { code: 'A', label: 'Absent', cls: 'text-[#DC2626] dark:text-[#F87171]' },
    LEAVE_PAID: { code: 'L', label: 'Paid Leave', cls: 'text-[#6D28D9] dark:text-[#A78BFA]' },
    LEAVE_UNPAID: { code: 'U', label: 'Unpaid Leave', cls: 'text-[#C2410C] dark:text-[#FB923C]' },
    HALF_LEAVE_PAID: { code: '½L', label: 'Half Day Paid Leave', cls: 'text-[#6D28D9] dark:text-[#A78BFA]' },
    HALF_LEAVE_UNPAID: { code: '½U', label: 'Half Day Unpaid Leave', cls: 'text-[#C2410C] dark:text-[#FB923C]' },
    HOLIDAY: { code: 'H', label: 'Holiday (paid)', cls: 'text-[#1D4ED8] dark:text-[#60A5FA]' },
    HOLIDAY_UNPAID: { code: 'H', label: 'Holiday (unpaid)', cls: 'text-[#475569] dark:text-[#94A3B8]' },
    WEEKOFF: { code: 'W', label: 'Weekly Off', cls: 'text-[#8A8577] dark:text-[#9CA3AF]' },
    PENDING: { code: '·', label: 'Not finished yet', cls: 'text-[#B9B3A5] dark:text-[#6E7266]' },
    FUTURE: { code: '', label: 'Upcoming', cls: '' },
    NA: { code: '–', label: 'Before joining', cls: 'text-[#C9C3B5] dark:text-[#555A4E]' }
};

export const statusOf = (status) => STATUS[status] || STATUS.FUTURE;

// The legend shows each look once
export const LEGEND = ['FULL', 'HALF', 'ABSENT', 'LEAVE_PAID', 'LEAVE_UNPAID', 'HOLIDAY', 'WEEKOFF'];
