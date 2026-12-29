import apiClient from './apiClient';

// Time & Cost (admin only): approved project time, what it bills and what it costs
const timeCostService = {
    // params { from?, to? } -> { from, to, currency, totals, projects, waitingApprovalHours, peopleWithoutRate }
    summary: (params) => apiClient.get('/time-cost/summary', { params }).then(res => res.data.data),
    // params { projectId, from?, to? } -> { project, totals, phases, people, ... }
    project: (params) => apiClient.get('/time-cost/project', { params }).then(res => res.data.data),
    // The CSV file as a blob; with projectId it is that project's phases and people
    exportCsv: (params) => apiClient.get('/time-cost/export', { params, responseType: 'blob' }),
};

export default timeCostService;
