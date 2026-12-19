// How each day status looks in the monthly attendance table, the legend and the Excel file.
// The statuses come from the server (backend dayPay.resolveDay + monthlyAttendance.service).

export const STATUS = {
    FULL: { code: 'P', label: 'Present', cls: 'bg-[#DDF1E1] text-[#2E7D45] dark:bg-[#1E3A26] dark:text-[#8BD3A0]' },
    HALF: { code: '½', label: 'Half Day', cls: 'bg-[#FFF1CC] text-[#A87400] dark:bg-[#3A3014] dark:text-[#F0C560]' },
    ABSENT: { code: 'A', label: 'Absent', cls: 'bg-[#FADADA] text-[#C0392B] dark:bg-[#3C1F1F] dark:text-[#F28B82]' },
    LEAVE_PAID: { code: 'L', label: 'Paid Leave', cls: 'bg-[#E8DDF8] text-[#6B3FA0] dark:bg-[#2B2140] dark:text-[#C3A6F0]' },
    LEAVE_UNPAID: { code: 'U', label: 'Unpaid Leave', cls: 'bg-[#FDE3CF] text-[#B85C1E] dark:bg-[#3C2616] dark:text-[#F0A66B]' },
    HALF_LEAVE_PAID: { code: '½L', label: 'Half Day Paid Leave', cls: 'bg-[#E8DDF8] text-[#6B3FA0] dark:bg-[#2B2140] dark:text-[#C3A6F0]' },
    HALF_LEAVE_UNPAID: { code: '½U', label: 'Half Day Unpaid Leave', cls: 'bg-[#FDE3CF] text-[#B85C1E] dark:bg-[#3C2616] dark:text-[#F0A66B]' },
    HOLIDAY: { code: 'H', label: 'Holiday (paid)', cls: 'bg-[#DCEBFA] text-[#2B6CB0] dark:bg-[#1B2C40] dark:text-[#8FBCEB]' },
    HOLIDAY_UNPAID: { code: 'H', label: 'Holiday (unpaid)', cls: 'bg-[#E3E9F0] text-[#5B7490] dark:bg-[#232B35] dark:text-[#9DB2C9]' },
    WEEKOFF: { code: 'W', label: 'Weekly Off', cls: 'bg-[#ECE8E0] text-[#8A8577] dark:bg-[#2A2E26] dark:text-[#A8A394]' },
    PENDING: { code: '·', label: 'Not finished yet', cls: 'text-[#B9B3A5] dark:text-[#6E7266]' },
    FUTURE: { code: '', label: 'Upcoming', cls: '' },
    NA: { code: '–', label: 'Before joining', cls: 'text-[#C9C3B5] dark:text-[#555A4E]' }
};

export const statusOf = (status) => STATUS[status] || STATUS.FUTURE;

// The legend shows each look once
export const LEGEND = ['FULL', 'HALF', 'ABSENT', 'LEAVE_PAID', 'LEAVE_UNPAID', 'HOLIDAY', 'WEEKOFF'];
