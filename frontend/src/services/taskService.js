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
    getDetails: (id) => apiClient.get(`/tasks/${id}/details`).then(res => res.data),
    addSubtask: (id, title) => apiClient.post(`/tasks/${id}/subtasks`, { title }).then(res => res.data),
    setSubtaskDone: (id, subtaskId, isDone) => apiClient.patch(`/tasks/${id}/subtasks/${subtaskId}`, { isDone }).then(res => res.data),
    deleteSubtask: (id, subtaskId) => apiClient.delete(`/tasks/${id}/subtasks/${subtaskId}`).then(res => res.data),
    addComment: (id, message) => apiClient.post(`/tasks/${id}/comments`, { message }).then(res => res.data),
    markDone: (id) => apiClient.post(`/tasks/${id}/mark-done`, {}).then(res => res.data),
    review: (id, decision, message) => apiClient.post(`/tasks/${id}/review`, { decision, message }).then(res => res.data),
    deleteTask: (id) => apiClient.delete(`/tasks/${id}`).then(res => res.data),
    getCycleTimeAnalytics: (params = {}) => apiClient.get('/tasks/analytics/cycle-time', { params }).then(res => res.data),
};

export default taskService;
