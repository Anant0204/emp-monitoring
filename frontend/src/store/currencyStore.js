import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import currencyService from '../services/currencyService';

// The organization's currency. Every stored amount is in it.
// Kept in the browser too, so a page does not flash the wrong symbol on load.
export const useCurrencyStore = create(
    persist(
        (set) => ({
            currency: 'INR',
            load: async () => {
                try {
                    const data = await currencyService.getSettings();
                    if (data?.currency) set({ currency: data.currency });
                } catch {
                    // keep the last known currency
                }
            },
            setCurrency: (currency) => set({ currency })
        }),
        { name: 'org-currency', partialize: (state) => ({ currency: state.currency }) }
    )
);
