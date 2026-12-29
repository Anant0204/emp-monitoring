import apiClient from './apiClient';

// Time spent on projects (timer, agent and typed by hand). skipToast: the form shows the error itself.
const projectTimeService = {
    // { today, projects: [{ id, name, phases, tasks }] }
    options: () => apiClient.get('/project-time/options').then(res => res.data),
    // params { from, to, employeeId?, projectId? } -> { entries, totalMinutes, billableMinutes }
    list: (params) => apiClient.get('/project-time', { params }).then(res => res.data),
    // { employeeId?, date, projectId, phaseId, taskId, minutes, description, billable }
    create: (data) => apiClient.post('/project-time', data, { skipToast: true }).then(res => res.data),
    // Timer and agent time: only { phaseId, description, billable }
    update: (id, data) => apiClient.put(`/project-time/${id}`, data, { skipToast: true }).then(res => res.data),
    // Weekly approval. weekStart = the Monday
    submit: (data) => apiClient.post('/project-time/submit', data).then(res => res.data),
    // Admin only: [{ key, weekStart, employee, entries, totalMinutes, billableMinutes }]
    approvals: () => apiClient.get('/project-time/approvals').then(res => res.data),
    // Admin only: { employeeId, weekStart, decision: 'APPROVED' | 'REJECTED', reason?, minutes }
    review: (data) => apiClient.post('/project-time/review', data).then(res => res.data),
    // Admin only: { employeeId, weekStart, reason }
    reopen: (data) => apiClient.post('/project-time/reopen', data).then(res => res.data),
    remove: (id) => apiClient.delete(`/project-time/${id}`).then(res => res.data),
};

export default projectTimeService;
