import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import organizationService from '../services/organizationService';
import { toast } from '../utils/toastManager';

export const INDUSTRY_OPTIONS = [
    'Technology',
    'Healthcare',
    'Finance',
    'Education',
    'Manufacturing',
    'Marketing',
    'Retail',
    'Other',
];

export const COMPANY_FUNCTION_OPTIONS = [
    'Software & IT Services',
    'Sales & Marketing',
    'Customer Support & Operations',
    'Finance & Accounting',
    'Healthcare & Medical',
    'Manufacturing & Logistics',
    'Education & Training',
    'Retail & E-Commerce',
    'Consulting & Legal',
    'Other',
];

export const ORG_SIZE_OPTIONS = [
    '1-10 employees',
    '11-50 employees',
    '51-200 employees',
    '201-500 employees',
    '500+',
];

export const TIMEZONE_OPTIONS = [
    'UTC-12:00 (IDLW)',
    'UTC-8:00 (PST)',
    'UTC-7:00 (MST)',
    'UTC-6:00 (CST)',
    'UTC-5:00 (EST)',
    'UTC-4:00 (AST)',
    'UTC-3:00 (BRT)',
    'UTC+0:00 (GMT)',
    'UTC+1:00 (CET)',
    'UTC+2:00 (EET)',
    'UTC+3:00 (MSK)',
    'UTC+4:00 (GST)',
    'UTC+5:30 (IST)',
    'UTC+6:00 (BST)',
    'UTC+7:00 (ICT)',
    'UTC+8:00 (SGT/CST)',
    'UTC+9:00 (JST)',
    'UTC+10:00 (AEST)',
    'UTC+12:00 (NZST)',
];

const formatOrg = (org) => ({
    ...org,
    companyEmail: org.companyEmail || '',
    companyFunction: org.companyFunction || '',
    logoUrl: org.logoUrl || '',
    workDays: org.workDays ? org.workDays.split(',') : [],
    workHours: { start: org.workStartTime, end: org.workEndTime },
});

export const useOrganizationStore = create(
    persist(
        (set, get) => ({
            organization: null,
            originalOrganization: null,
            offices: [],
            isLoading: false,
            isUploadingLogo: false,
            error: null,

            fetchOrganization: async () => {
                set({ isLoading: true, error: null });
                try {
                    const response = await organizationService.getOrganization();
                    const org = response.data;
                    const formattedOrg = formatOrg(org);
                    set({
                        organization: formattedOrg,
                        originalOrganization: formattedOrg,
                        offices: org.workZones || [],
                        isLoading: false,
                    });
                } catch (error) {
                    set({ error: error.message, isLoading: false });
                }
            },

            fetchOffices: async () => {
                try {
                    const response = await organizationService.getOffices();
                    set({ offices: response.data || [] });
                    return response.data || [];
                } catch (error) {
                    return get().offices || [];
                }
            },

            updateField: (field, value) =>
                set((state) => ({
                    organization: { ...state.organization, [field]: value },
                })),

            uploadLogo: async (file) => {
                set({ isUploadingLogo: true, error: null });
                try {
                    const response = await organizationService.uploadLogo(file);
                    const org = response.data?.organization;
                    if (org) {
                        const formattedOrg = formatOrg(org);
                        set({
                            organization: formattedOrg,
                            originalOrganization: formattedOrg,
                            offices: org.workZones || get().offices,
                            isUploadingLogo: false,
                        });
                    } else {
                        set({ isUploadingLogo: false });
                    }
                    toast.success('Company logo updated!');
                    return response;
                } catch (error) {
                    set({ error: error.message, isUploadingLogo: false });
                    throw error;
                }
            },

            deleteLogo: async () => {
                set({ isUploadingLogo: true, error: null });
                try {
                    const response = await organizationService.deleteLogo();
                    const org = response.data?.organization;
                    if (org) {
                        const formattedOrg = formatOrg(org);
                        set({
                            organization: formattedOrg,
                            originalOrganization: formattedOrg,
                            offices: org.workZones || get().offices,
                            isUploadingLogo: false,
                        });
                    } else {
                        set((state) => ({
                            organization: { ...state.organization, logoUrl: '' },
                            originalOrganization: { ...state.originalOrganization, logoUrl: '' },
                            isUploadingLogo: false,
                        }));
                    }
                    toast.success('Company logo removed!');
                    return response;
                } catch (error) {
                    set({ error: error.message, isUploadingLogo: false });
                    throw error;
                }
            },

            saveOrganization: async () => {
                const { organization } = get();
                set({ isLoading: true, error: null });
                try {
                    const response = await organizationService.updateOrganization(organization.id, {
                        ...organization,
                        workStartTime: organization.workHours.start,
                        workEndTime: organization.workHours.end,
                    });
                    const org = response.data;
                    const formattedOrg = formatOrg(org);
                    set({
                        organization: formattedOrg,
                        originalOrganization: formattedOrg,
                        offices: org.workZones || get().offices,
                        isLoading: false,
                    });
                    toast.success('Organization updated successfully!');
                    return response;
                } catch (error) {
                    set({ error: error.message, isLoading: false });
                    throw error;
                }
            },

            createOffice: async (data) => {
                const response = await organizationService.createOffice(data);
                const created = response.data;
                set((state) => ({ offices: [...(state.offices || []), created] }));
                toast.success('Office location added!');
                return created;
            },

            updateOffice: async (officeId, data) => {
                const response = await organizationService.updateOffice(officeId, data);
                const updated = response.data;
                set((state) => ({
                    offices: (state.offices || []).map((o) => (o.id === officeId ? updated : o)),
                }));
                toast.success('Office location updated!');
                return updated;
            },

            deleteOffice: async (officeId) => {
                await organizationService.deleteOffice(officeId);
                set((state) => ({
                    offices: (state.offices || []).filter((o) => o.id !== officeId),
                }));
                toast.success('Office location removed!');
            },

            resetChanges: () =>
                set((state) => ({
                    organization: { ...state.originalOrganization },
                })),

            hasChanges: () => {
                const { organization, originalOrganization } = get();
                if (!organization || !originalOrganization) return false;
                return JSON.stringify(organization) !== JSON.stringify(originalOrganization);
            },
        }),
        { name: 'organization-storage' }
    )
);
