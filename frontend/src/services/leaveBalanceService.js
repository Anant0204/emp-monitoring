import apiClient from './apiClient';

const leaveBalanceService = {
    // Own balance, or (admin / manager) the balance of employeeId
    getBalances: async ({ employeeId, year } = {}) => {
        const res = await apiClient.get('/leave-balance', { params: { ...(employeeId ? { employeeId } : {}), ...(year ? { year } : {}) } });
        return res.data;
    },

    // Admin / manager: balance of every employee they can see
    getTeamBalances: async ({ year } = {}) => {
        const res = await apiClient.get('/leave-balance/team', { params: year ? { year } : {} });
        return res.data;
    },

    // What a leave would do to the balance (used while filling a leave form)
    check: async (payload) => {
        const res = await apiClient.post('/leave-balance/check', payload);
        return res.data;
    },

    getQuotas: async () => {
        const res = await apiClient.get('/leave-balance/quotas');
        return res.data;
    },

    saveQuota: async (payload) => {
        const res = await apiClient.put('/leave-balance/quotas', payload);
        return res.data;
    },

    // Annual total + how it is divided into Paid / Casual / Sick (employeeId = that person's own policy)
    savePolicy: async (payload) => {
        const res = await apiClient.put('/leave-balance/policy', payload);
        return res.data;
    },

    deletePolicy: async (employeeId) => {
        const res = await apiClient.delete('/leave-balance/policy', { params: { employeeId } });
        return res.data;
    },

    // Month by month credit for a division (shown before saving)
    preview: async (splits) => {
        const res = await apiClient.post('/leave-balance/preview', { splits });
        return res.data;
    },

    deleteQuota: async (id) => {
        const res = await apiClient.delete(`/leave-balance/quotas/${id}`);
        return res.data;
    },
};

export default leaveBalanceService;
