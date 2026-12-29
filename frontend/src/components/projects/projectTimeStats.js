// 5400 -> "1.5h"
export const hours = (seconds) => `${Math.round(((seconds || 0) / 3600) * 10) / 10}h`;

// Amber from 80%, red above 100%
export const usedTone = (percent) => {
    if (percent > 100) return 'text-[#A84B4B] dark:text-[#E07A7A]';
    if (percent >= 80) return 'text-[#C98A3C] dark:text-[#E5B56D]';
    return 'text-[#5E7D64] dark:text-[#8BB394]';
};
