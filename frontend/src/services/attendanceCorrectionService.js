import apiClient from './apiClient';

const attendanceCorrectionService = {
    // Own requests (employee), team (manager) or everyone (admin). filters: { status, employeeId, month }
    list: async (filters = {}) => {
        const res = await apiClient.get('/attendance-corrections', { params: filters });
        return res.data;
    },

    // { date, clockIn: 'HH:mm', clockOut: 'HH:mm', dayStatus?: 'FULL' | 'HALF' | 'ABSENT', reason }
    create: async (data) => {
        const res = await apiClient.post('/attendance-corrections', data);
        return res.data;
    },

    // { decision: 'APPROVED' | 'REJECTED', note? }
    review: async (id, data) => {
        const res = await apiClient.patch(`/attendance-corrections/${id}/review`, data);
        return res.data;
    },

    cancel: async (id) => {
        const res = await apiClient.delete(`/attendance-corrections/${id}`);
        return res.data;
    },

    // Admin: change a correction row again. { clockIn, clockOut, dayStatus?, reason, status?: 'APPROVED' | 'REJECTED' }
    edit: async (id, data) => {
        const res = await apiClient.put(`/attendance-corrections/${id}`, data);
        return res.data;
    },

    // Admin: edit a day directly. { employeeId, date, clockIn, clockOut, dayStatus?, reason }
    adminEdit: async (data) => {
        const res = await apiClient.post('/attendance-corrections/admin-edit', data);
        return res.data;
    },
};

export default attendanceCorrectionService;
