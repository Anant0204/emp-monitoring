import { useCurrencyStore } from '../store/currencyStore';

// All money is in the organization's currency (set by the admin). The pages are
// remounted when it changes, so reading it at render time is enough.
export const currencyCode = () => useCurrencyStore.getState().currency || 'INR';

const localeOf = (code) => (code === 'INR' ? 'en-IN' : 'en-US');

const digitsOf = (code) => {
    try {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
    } catch {
        return 2;
    }
};

const formatters = {};
export const formatMoney = (value, code = currencyCode()) => {
    try {
        if (!formatters[code]) {
            formatters[code] = new Intl.NumberFormat(localeOf(code), {
                style: 'currency',
                currency: code,
                currencyDisplay: 'narrowSymbol', // the sign (₹, $, €, ৳...) and not the code (BND, BDT...)
                minimumFractionDigits: 0,
                maximumFractionDigits: digitsOf(code)
            });
        }
        return formatters[code].format(Number(value) || 0);
    } catch {
        return `${code} ${Number(value) || 0}`;
    }
};

// Plain text for PDFs: the standard PDF font cannot draw symbols like the rupee sign
export const formatMoneyPlain = (value, code = currencyCode()) => {
    const number = new Intl.NumberFormat(localeOf(code), {
        minimumFractionDigits: 0,
        maximumFractionDigits: digitsOf(code)
    }).format(Number(value) || 0);
    return `${code === 'INR' ? 'Rs.' : code} ${number}`;
};

// The sign for labels like "Daily Rate (₹/day)"
export const currencySymbol = (code = currencyCode()) => {
    try {
        const part = new Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
            .formatToParts(0).find((p) => p.type === 'currency');
        return part ? part.value : code;
    } catch {
        return code;
    }
};
