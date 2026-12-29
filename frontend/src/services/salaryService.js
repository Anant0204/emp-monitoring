import apiClient from './apiClient';

// All salary endpoints are ADMIN only (the server checks). Errors are shown by the screen using them.
const salaryService = {
    getRules: async () => (await apiClient.get('/salary/rules', { skipToast: true })).data.data,
    saveRules: async (rules) => (await apiClient.put('/salary/rules', rules, { skipToast: true })).data.data,
    getEmployeeSalary: async (employeeId) => (await apiClient.get(`/salary/employees/${employeeId}`, { skipToast: true })).data.data,
    saveStructure: async (employeeId, structure) =>
        (await apiClient.put(`/salary/employees/${employeeId}`, structure, { skipToast: true })).data.data,
    setMode: async (employeeId, payRateType) =>
        (await apiClient.put(`/salary/employees/${employeeId}/mode`, { payRateType }, { skipToast: true })).data.data,
    // Finalized (frozen) payslips. Admin: all; manager: own team; anyone: their own (my*)
    listPayslips: async (month) => (await apiClient.get('/salary/payslips', { params: { month }, skipToast: true })).data.data,
    getPayslip: async (employeeId, month) => (await apiClient.get(`/salary/payslips/${employeeId}/${month}`, { skipToast: true })).data.data,
    finalize: async (employeeId, month) => (await apiClient.post('/salary/payslips/finalize', { employeeId, month }, { skipToast: true })).data.data,
    finalizeAll: async (month) => (await apiClient.post('/salary/payslips/finalize-all', { month }, { skipToast: true })).data.data,
    reopen: async (employeeId, month, reason) => (await apiClient.post('/salary/payslips/reopen', { employeeId, month, reason }, { skipToast: true })).data.data,
    myPayslips: async () => (await apiClient.get('/salary/my-payslips', { skipToast: true })).data.data,
    myPayslip: async (month) => (await apiClient.get(`/salary/my-payslips/${month}`, { skipToast: true })).data.data,
    preview: async (employeeId, month) =>
        (await apiClient.get(`/salary/employees/${employeeId}/preview`, { params: { month }, skipToast: true })).data.data
};

export default salaryService;
