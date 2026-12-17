import apiClient from './apiClient';

// ADMIN only. The API key stays on the server.
const aiService = {
    getSettings: async () => (await apiClient.get('/ai/settings')).data.data,
    updateSettings: async (changes) => (await apiClient.put('/ai/settings', changes)).data.data,
    getUsage: async () => (await apiClient.get('/ai/usage')).data.data,
    getSummary: async () => (await apiClient.get('/ai/summary', { skipToast: true })).data.data,
    setSummaryFrequency: async (frequency) => (await apiClient.put('/ai/summary', { frequency })).data.data,
    runSummary: async () => (await apiClient.post('/ai/summary/run')).data.data,
    // Errors are shown inside the chat, not as a toast
    ask: async (message, history) => (await apiClient.post('/ai/chat', { message, history }, { skipToast: true })).data.data
};

export default aiService;
