import apiClient from './apiClient';

const organizationService = {
    getOrganization: () => apiClient.get('/organization').then(res => res.data),
    updateOrganization: (id, data) => apiClient.put(`/organization/${id}`, data).then(res => res.data),
    createOrganization: (data) => apiClient.post('/organization', data).then(res => res.data),
    uploadLogo: (file) => {
        const formData = new FormData();
        formData.append('logo', file);
        return apiClient.post('/organization/logo', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        }).then(res => res.data);
    },
    deleteLogo: () => apiClient.delete('/organization/logo').then(res => res.data),
    getOffices: () => apiClient.get('/organization/offices').then(res => res.data),
    createOffice: (data) => apiClient.post('/organization/offices', data).then(res => res.data),
    updateOffice: (officeId, data) => apiClient.put(`/organization/offices/${officeId}`, data).then(res => res.data),
    deleteOffice: (officeId) => apiClient.delete(`/organization/offices/${officeId}`).then(res => res.data),
};

export default organizationService;
