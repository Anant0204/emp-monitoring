import apiClient from './apiClient';
import { captureCurrentPosition } from '../utils/gpsCapture';

function assertGpsCaptured(payload, actionLabel) {
    if (
        payload &&
        payload.locationStatus === 'CAPTURED' &&
        typeof payload.latitude === 'number' &&
        typeof payload.longitude === 'number' &&
        Number.isFinite(payload.latitude) &&
        Number.isFinite(payload.longitude)
    ) {
        return;
    }

    if (payload?.locationStatus === 'PERMISSION_DENIED') {
        throw new Error(`Location permission is denied. Please allow Location access in browser site settings to ${actionLabel}.`);
    }
    if (payload?.locationStatus === 'INSECURE_CONTEXT') {
        throw new Error(`GPS requires HTTPS or localhost. Cannot ${actionLabel} on an insecure connection.`);
    }
    if (payload?.locationStatus === 'TIMEOUT') {
        throw new Error(`GPS request timed out. Please turn on device Location/GPS and try again to ${actionLabel}.`);
    }
    throw new Error(`GPS location is unavailable. Please turn on device Location/GPS and allow browser permission to ${actionLabel}.`);
}

const attendanceService = {
    clockIn: async (gpsPayload) => {
        const payload = gpsPayload ?? (await captureCurrentPosition());
        assertGpsCaptured(payload, 'Clock In');
        const res = await apiClient.post('/attendance/clock-in', payload);
        return res.data;
    },

    clockOut: async (gpsPayload) => {
        const payload = gpsPayload ?? (await captureCurrentPosition());
        assertGpsCaptured(payload, 'Clock Out');
        const res = await apiClient.post('/attendance/clock-out', payload);
        return res.data;
    },

    getTimesheets: async (params = {}) => {
        const res = await apiClient.get('/attendance/timesheets', { params });
        return res.data;
    },

    addManualTime: async (data) => {
        const res = await apiClient.post('/attendance/manual-time', data);
        return res.data;
    },

    getManualTimes: async (params = {}) => {
        const res = await apiClient.get('/attendance/manual-time', { params });
        return res.data;
    },

    getShifts: async (params = {}) => {
        const res = await apiClient.get('/attendance/shifts', { params });
        return res.data;
    },

    createShift: async (data) => {
        const res = await apiClient.post('/attendance/shifts', data);
        return res.data;
    },

    getTimeOffs: async (params = {}) => {
        const res = await apiClient.get('/attendance/time-off', { params });
        return res.data;
    },

    createTimeOff: async (data) => {
        const res = await apiClient.post('/attendance/time-off', data);
        return res.data;
    },

    updateTimeOff: async (id, data) => {
        const res = await apiClient.put(`/attendance/time-off/${id}`, data);
        return res.data;
    },

    reviewTimeOff: async (id, data) => {
        const res = await apiClient.patch(`/attendance/time-off/${id}/review`, data);
        return res.data;
    },

    cancelTimeOff: async (id) => {
        const res = await apiClient.delete(`/attendance/time-off/${id}`);
        return res.data;
    },

    // Monthly attendance: one status for every employee for every day of the month
    getMonthlyAttendance: async (params = {}) => {
        const res = await apiClient.get('/attendance/monthly', { params });
        return res.data;
    },

    // Month lock (admin: check, lock, unlock; everybody: the list of locked months)
    getLocks: async () => (await apiClient.get('/attendance/locks')).data,
    getLockStatus: async (month) => (await apiClient.get('/attendance/lock', { params: { month }, skipToast: true })).data,
    // employeeIds is optional: only those people are locked (the others stay open); without it everybody is
    lockMonth: async (month, employeeIds) => (await apiClient.post('/attendance/lock', { month, ...(employeeIds ? { employeeIds } : {}) }, { skipToast: true })).data,
    reopenPerson: async (month, employeeId, reason) => (await apiClient.post('/attendance/unlock/person', { month, employeeId, reason }, { skipToast: true })).data,
    relockPerson: async (month, employeeId) => (await apiClient.post('/attendance/lock/person', { month, employeeId }, { skipToast: true })).data,
    unlockMonth: async (month, reason) => (await apiClient.post('/attendance/unlock', { month, reason }, { skipToast: true })).data,

    getHolidays: async (params = {}) => {
        const res = await apiClient.get('/attendance/holidays', { params });
        return res.data;
    },

    createHoliday: async (data) => {
        const res = await apiClient.post('/attendance/holidays', data);
        return res.data;
    },

    // Several dates at once: { dates: ['YYYY-MM-DD', ...], name, isPaid }
    createHolidays: async (data) => {
        const res = await apiClient.post('/attendance/holidays/bulk', data);
        return res.data;
    },

    updateHoliday: async (id, data) => {
        const res = await apiClient.put(`/attendance/holidays/${id}`, data);
        return res.data;
    },

    deleteHoliday: async (id) => {
        const res = await apiClient.delete(`/attendance/holidays/${id}`);
        return res.data;
    },

    startBreak: async () => {
        const res = await apiClient.post('/attendance/start-break');
        return res.data;
    },

    endBreak: async () => {
        const res = await apiClient.post('/attendance/end-break');
        return res.data;
    }
};

export default attendanceService;
