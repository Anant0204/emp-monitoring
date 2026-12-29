import apiClient from './apiClient';

const phaseService = {
    // { phases: [...with taskCount, doneCount, progress], noPhase: { taskCount, doneCount, progress } }
    list: (projectId) => apiClient.get('/phases', { params: { projectId }, skipToast: true }).then(res => res.data),
    // { projectId, name, plannedHours?, startDate?, dueDate?, status? }
    create: (data) => apiClient.post('/phases', data).then(res => res.data),
    update: (id, data) => apiClient.put(`/phases/${id}`, data).then(res => res.data),
    remove: (id) => apiClient.delete(`/phases/${id}`).then(res => res.data),
    // phaseIds = every phase of the project in its new order
    reorder: (projectId, phaseIds) => apiClient.post('/phases/reorder', { projectId, phaseIds }).then(res => res.data),

    // Templates: { name, description?, phases: [{ name, plannedHours?, tasks: ['name', ...] }] }
    listTemplates: () => apiClient.get('/phases/templates', { skipToast: true }).then(res => res.data),
    createTemplate: (data) => apiClient.post('/phases/templates', data).then(res => res.data),
    updateTemplate: (id, data) => apiClient.put(`/phases/templates/${id}`, data).then(res => res.data),
    deleteTemplate: (id) => apiClient.delete(`/phases/templates/${id}`).then(res => res.data),
    applyTemplate: (projectId, templateId) => apiClient.post('/phases/apply-template', { projectId, templateId }).then(res => res.data),
};

export default phaseService;
