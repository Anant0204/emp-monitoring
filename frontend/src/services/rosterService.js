import apiClient from './apiClient';

const rosterService = {
    getTemplates: async () => {
        const res = await apiClient.get('/roster/templates');
        return res.data;
    },

    createTemplate: async (payload) => {
        const res = await apiClient.post('/roster/templates', payload);
        return res.data;
    },

    updateTemplate: async (id, payload) => {
        const res = await apiClient.put(`/roster/templates/${id}`, payload);
        return res.data;
    },

    deleteTemplate: async (id) => {
        const res = await apiClient.delete(`/roster/templates/${id}`);
        return res.data;
    },

    getWeek: async (weekStart) => {
        const res = await apiClient.get('/roster/week', {
            params: weekStart ? { weekStart } : {},
        });
        return res.data;
    },

    setCell: async ({ employeeId, date, templateId }) => {
        const res = await apiClient.put('/roster/cell', { employeeId, date, templateId });
        return res.data;
    },

    fillWeek: async ({ employeeId, weekStart, templateId, offDays }) => {
        const res = await apiClient.put('/roster/employee-week', {
            employeeId,
            weekStart,
            templateId,
            ...(Array.isArray(offDays) ? { offDays } : {}),
        });
        return res.data;
    },

    copyWeek: async ({ fromWeekStart, toWeekStart, teamId, overwrite = false }) => {
        const res = await apiClient.post('/roster/copy-week', {
            fromWeekStart,
            toWeekStart,
            ...(teamId ? { teamId } : {}),
            overwrite,
        });
        return res.data;
    },
};

export default rosterService;
