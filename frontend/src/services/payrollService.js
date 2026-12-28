import api from './apiClient';

const payrollService = {
    getSummary: async (params) => {
        const response = await api.get('/payroll/summary', { params });
        return response.data;
    },
    getRecords: async (params) => {
        const response = await api.get('/payroll/records', { params });
        return response.data;
    },
    getInvoices: async () => {
        const response = await api.get('/payroll/invoices');
        return response.data;
    },
    createInvoice: async (invoiceData) => {
        const response = await api.post('/payroll/invoices', invoiceData);
        return response.data;
    },
    // Invoice from approved project time. input: { projectId, periodStart, periodEnd, rate?, taxPercent?, discount?, removeEmployeeIds? }
    previewInvoice: async (input) => {
        const response = await api.post('/payroll/invoices/preview', input);
        return response.data;
    },
    createInvoiceFromTime: async (input) => {
        const response = await api.post('/payroll/invoices/from-time', input);
        return response.data;
    },
    updateInvoice: async (id, data) => {
        const response = await api.put(`/payroll/invoices/${id}`, data);
        return response.data;
    },
    sendInvoice: async (id) => {
        const response = await api.post(`/payroll/invoices/${id}/send`);
        return response.data;
    },
    markInvoicePaid: async (id, data) => {
        const response = await api.post(`/payroll/invoices/${id}/mark-paid`, data);
        return response.data;
    },
    cancelInvoice: async (id) => {
        const response = await api.post(`/payroll/invoices/${id}/cancel`);
        return response.data;
    },
    deleteInvoice: async (id) => {
        const response = await api.delete(`/payroll/invoices/${id}`);
        return response.data;
    },
    getInvoiceHtml: async (id) => {
        const response = await api.get(`/payroll/invoices/${id}/html`);
        return response.data;
    },
    emailSlip: async (slipData) => {
        const response = await api.post('/payroll/email-slip', slipData);
        return response.data;
    }
};

export default payrollService;
