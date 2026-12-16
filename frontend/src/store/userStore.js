import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import employeeService from '../services/employeeService';

const makeId = () => Math.random().toString(36).slice(2, 9);

const INITIAL_USERS = [];

const INITIAL_ORG_GROUPS = [];

const getInitialUser = () => {
    try {
        const u = localStorage.getItem('user');
        const parsed = u ? JSON.parse(u) : null;
        if (parsed) {
            return {
                id: parsed.id,
                name: parsed.fullName || parsed.name || '',
                email: parsed.email || '',
                role: parsed.role || 'Admin',
                avatar: parsed.avatar || null,
                language: parsed.language || "English",
                timeFormat: parsed.timeFormat || "12h",
                timeZonePreference: parsed.timeZonePreference || "organization",
                twoFactorEnabled: !!parsed.twoFactorEnabled,
                connectedAccounts: parsed.connectedAccounts || { google: false, slack: false }
            };
        }
    } catch (e) {
        // ignore
    }
    return {
        id: null,
        name: "",
        email: "",
        role: "",
        avatar: null,
        language: "English",
        timeFormat: "12h",
        timeZonePreference: "organization",
        twoFactorEnabled: false,
        connectedAccounts: {
            google: false,
            slack: false
        }
    };
};

export const ALL_FEATURES = [
    { id: 'productivity', label: 'Productivity' },
    { id: 'screenshots', label: 'Screenshots' },
    { id: 'reports', label: 'Reports' },
    { id: 'timeAttendance', label: 'Time & Attendance' },
    { id: 'activities', label: 'Activities' },
    { id: 'projects', label: 'Projects' },
];

export const ALL_PERMISSIONS = [
    { id: 'canManageEmployees', label: 'Can manage employees' },
    { id: 'canManageTeams', label: 'Can manage teams' },
    { id: 'canManageProjects', label: 'Can manage projects' },
    { id: 'canEditTracking', label: 'Can edit tracking settings' },
    { id: 'canViewAnalytics', label: 'Can view advanced analytics' },
];

export const useUserStore = create(
    persist(
        (set, get) => ({
            users: INITIAL_USERS,
            orgGroups: INITIAL_ORG_GROUPS,
            currentUser: getInitialUser(),
            loading: false,
            error: null,

            fetchUsers: async () => {
                set({ loading: true, error: null });
                try {
                    const res = await employeeService.getEmployees();
                    const backendEmployees = res?.data || res || [];
                    const currentUsers = get().users || [];
                    const existingById = new Map(currentUsers.map(u => [u.id, u]));
                    const existingByEmail = new Map(currentUsers.map(u => [(u.email || '').toLowerCase(), u]));

                    const mappedBackendUsers = (Array.isArray(backendEmployees) ? backendEmployees : []).map((emp) => {
                        const roleLower = (emp.user?.role || emp.role || 'EMPLOYEE').toLowerCase();
                        const existingLocal = existingById.get(emp.id) || existingByEmail.get((emp.email || '').toLowerCase());
                        const teamId = emp.teamId || emp.team?.id || null;
                        const defaultScope = roleLower === 'admin'
                            ? { employees: 'all', teams: 'all', projects: 'all', orgGroups: 'all' }
                            : roleLower === 'manager'
                                ? { employees: 'all', teams: teamId ? [teamId] : 'none', projects: 'all', orgGroups: 'all' }
                                : { employees: 'self', teams: teamId ? [teamId] : 'none', projects: 'assigned', orgGroups: 'all' };

                        return {
                            id: emp.id,
                            name: emp.fullName || emp.name || emp.email,
                            email: emp.email,
                            role: roleLower,
                            loginType: existingLocal?.loginType || 'email',
                            teamId,
                            teamName: emp.team?.name || null,
                            status: emp.status || 'ACTIVE',
                            source: 'backend',
                            features: existingLocal?.features || (roleLower === 'admin' ? 'all' : ALL_FEATURES.map(f => f.id)),
                            scope: existingLocal?.scope || defaultScope,
                            permissions: existingLocal?.permissions || {
                                canManageEmployees: roleLower === 'admin' || roleLower === 'manager',
                                canManageTeams: roleLower === 'admin' || roleLower === 'manager',
                                canManageProjects: roleLower === 'admin' || roleLower === 'manager',
                                canEditTracking: roleLower === 'admin',
                                canViewAnalytics: true,
                            },
                        };
                    });

                    // Preserve local-only client accounts that aren't in the backend Role enum
                    const backendEmails = new Set(mappedBackendUsers.map(u => (u.email || '').toLowerCase()));
                    const localClients = currentUsers.filter(
                        u => u.source === 'local' && !backendEmails.has((u.email || '').toLowerCase())
                    );

                    set({ users: [...mappedBackendUsers, ...localClients], loading: false });
                } catch (error) {
                    set({ error: error.message, loading: false });
                }
            },

            updateProfile: (updates) => set((s) => ({
                currentUser: { ...s.currentUser, ...updates }
            })),

            updatePassword: async (newPassword) => {
                // Password updates handled by auth service
            },

            toggle2FA: () => set((s) => ({
                currentUser: { ...s.currentUser, twoFactorEnabled: !s.currentUser.twoFactorEnabled }
            })),

            connectAccount: (provider) => set((s) => ({
                currentUser: {
                    ...s.currentUser,
                    connectedAccounts: { ...s.currentUser.connectedAccounts, [provider]: true }
                }
            })),

            disconnectAccount: (provider) => set((s) => ({
                currentUser: {
                    ...s.currentUser,
                    connectedAccounts: { ...s.currentUser.connectedAccounts, [provider]: false }
                }
            })),

            updateLocalization: (updates) => set((s) => ({
                currentUser: { ...s.currentUser, ...updates }
            })),

            addUser: async (user) => {
                const roleLower = (user.role || 'employee').toLowerCase();
                if (roleLower === 'admin' || roleLower === 'manager' || roleLower === 'employee') {
                    try {
                        const res = await employeeService.inviteEmployee({
                            fullName: user.name,
                            email: user.email,
                            role: roleLower.toUpperCase(),
                        });
                        const created = res?.data || res;
                        const newUser = {
                            ...user,
                            id: created?.id || makeId(),
                            role: roleLower,
                            source: 'backend',
                            status: created?.status || 'ACTIVE',
                        };
                        set((s) => ({
                            users: [...s.users, newUser],
                        }));
                        return { success: true, user: newUser };
                    } catch (error) {
                        const msg = error?.response?.data?.message || error.message || 'Failed to add user';
                        return { error: msg };
                    }
                }

                // Client accounts are stored locally (backend Role enum supports ADMIN/MANAGER/EMPLOYEE)
                const localUser = { ...user, id: makeId(), source: 'local' };
                set((s) => ({
                    users: [...s.users, localUser],
                }));
                return { success: true, user: localUser };
            },

            updateUser: async (id, updates) => {
                const target = get().users.find((u) => u.id === id);
                const trimmedPassword = updates.password ? updates.password.trim() : '';
                if (target?.source === 'backend' && (updates.name || updates.email || updates.role || trimmedPassword)) {
                    try {
                        await employeeService.updateEmployee(id, {
                            ...(updates.name ? { fullName: updates.name } : {}),
                            ...(updates.email ? { email: updates.email } : {}),
                            ...(updates.role ? { role: updates.role.toUpperCase() } : {}),
                            ...(trimmedPassword ? { password: trimmedPassword } : {}),
                        });
                    } catch (error) {
                        const msg = error?.response?.data?.message || error.message || 'Failed to update user';
                        return { error: msg };
                    }
                }
                const { password: _ignoredPassword, ...safeUpdates } = updates;
                set((s) => ({
                    users: s.users.map((u) => u.id === id ? { ...u, ...safeUpdates } : u),
                }));
                return { success: true };
            },

            removeUser: async (id) => {
                const { users } = get();
                const target = users.find((u) => u.id === id);
                const admins = users.filter((u) => u.role === 'admin');
                // Prevent removing last admin
                if (admins.length === 1 && admins[0].id === id) return { error: 'Cannot remove the last admin.' };

                if (target?.source === 'backend') {
                    try {
                        await employeeService.deleteEmployee(id);
                    } catch (error) {
                        const msg = error?.response?.data?.message || error.message || 'Failed to remove user';
                        return { error: msg };
                    }
                }
                set((s) => ({ users: s.users.filter((u) => u.id !== id) }));
                return { success: true };
            },

            addOrgGroup: (group) =>
                set((s) => {
                    const exists = s.orgGroups.some((g) => g.name.toLowerCase() === group.name.toLowerCase().trim());
                    if (exists) return s; // silently ignore duplicates (caller should validate first)
                    return { orgGroups: [...s.orgGroups, { ...group, id: makeId(), createdAt: Date.now() }] };
                }),

            updateOrgGroup: (id, updates) =>
                set((s) => ({
                    orgGroups: s.orgGroups.map((g) => g.id === id ? { ...g, ...updates } : g),
                })),

            removeOrgGroup: (id) =>
                set((s) => ({
                    orgGroups: s.orgGroups.filter((g) => g.id !== id),
                    users: s.users.map((u) => ({
                        ...u,
                        scope: {
                            ...u.scope,
                            orgGroups: u.scope.orgGroups === id ? 'all' : u.scope.orgGroups,
                        },
                    })),
                })),

            isOrgGroupNameUnique: (name, excludeId) => {
                const { orgGroups } = get();
                return !orgGroups.some(
                    (g) => g.name.toLowerCase() === name.toLowerCase().trim() && g.id !== excludeId
                );
            },
        }),
        { name: 'user-management-storage-v2' }
    )
);
