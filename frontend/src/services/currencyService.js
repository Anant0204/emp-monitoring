import apiClient from './apiClient';

// getSettings works for every role; preview and switch are ADMIN only (the server checks).
// Errors are shown inside the switch panel, not as a toast.
const currencyService = {
    getSettings: async () => (await apiClient.get('/currency', { skipToast: true })).data.data,
    preview: async (to) => (await apiClient.get('/currency/preview', { params: { to }, skipToast: true })).data.data,
    switchTo: async ({ to, expectedRate }) =>
        (await apiClient.post('/currency/switch', { to, expectedRate, confirm: true }, { skipToast: true })).data.data
};

export default currencyService;
