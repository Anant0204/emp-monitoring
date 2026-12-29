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
    remove: (id) => apiClient.delete(`/project-time/${id}`).then(res => res.data),
};

export default projectTimeService;
