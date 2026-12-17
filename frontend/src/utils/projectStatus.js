export const PROJECT_STATUS_LABELS = {
    PLANNED: 'Planned',
    ACTIVE: 'Active',
    ON_HOLD: 'On Hold',
    COMPLETED: 'Completed'
};

export const projectStatusLabel = (status) => PROJECT_STATUS_LABELS[status] || 'Active';

// Dates are saved as midnight UTC, so read them back in UTC to keep the chosen day
export const toDateInput = (value) => (value ? String(value).slice(0, 10) : '');
export const formatProjectDate = (value) =>
    value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-';

export const todayString = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const isProjectOverdue = (project) =>
    !!project?.dueDate && project.status !== 'COMPLETED' && toDateInput(project.dueDate) < todayString();
