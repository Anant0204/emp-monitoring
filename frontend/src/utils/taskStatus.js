/** Turns any task status text into one of: Backlog, In Operations, Quality Assurance, Finalized */
export const normalizeTaskStatus = (status) => {
    if (!status) return 'Backlog';
    const s = String(status).toUpperCase().replace(/\s+/g, '_');
    if (s === 'BACKLOG' || s === 'TO_DO' || s === 'TODO') return 'Backlog';
    if (s === 'IN_OPERATIONS' || s === 'IN_OPERATION' || s === 'OPERATIONS' || s === 'IN_PROGRESS' || s === 'WORKING_ON_IT') return 'In Operations';
    if (s === 'QUALITY_ASSURANCE' || s === 'QA' || s === 'IN_REVIEW') return 'Quality Assurance';
    if (s === 'FINALIZED' || s === 'DONE' || s === 'COMPLETED') return 'Finalized';
    return 'Backlog';
};
