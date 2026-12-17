import apiClient from './apiClient';

const taskService = {
    createTask: (data) => apiClient.post('/tasks', data).then(res => res.data),
    getTasks: (employeeId) => apiClient.get('/tasks', { params: { employeeId } }).then(res => res.data),
    getBoardTasks: (employeeId) => apiClient.get('/tasks/board', { params: { employeeId } }).then(res => res.data),
    updateTask: (id, data) => apiClient.patch(`/tasks/${id}`, data).then(res => res.data),
    updateTaskStatus: (id, status) => apiClient.patch(`/tasks/${id}/status`, { status }).then(res => res.data),
    startTimer: (id) => apiClient.post(`/tasks/${id}/timer/start`, {}).then(res => res.data),
    stopTimer: () => apiClient.post('/tasks/timer/stop', {}).then(res => res.data),
    getActiveTimer: () => apiClient.get('/tasks/timer/active', { skipToast: true }).then(res => res.data),
    deleteTask: (id) => apiClient.delete(`/tasks/${id}`).then(res => res.data),
    getCycleTimeAnalytics: (params = {}) => apiClient.get('/tasks/analytics/cycle-time', { params }).then(res => res.data),
};

export default taskService;
