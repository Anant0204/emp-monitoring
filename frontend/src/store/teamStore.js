import { create } from 'zustand';
import teamService from '../services/teamService';
import { toast } from '../utils/toastManager';

export const useTeamStore = create((set, get) => ({
    teams: [],
    isLoading: false,
    error: null,

    fetchTeams: async () => {
        set({ isLoading: true, error: null });
        try {
            const response = await teamService.getTeams();
            set({ teams: response.data, isLoading: false });
        } catch (error) {
            set({ error: error.message, isLoading: false });
        }
    },

    addTeam: async (teamData) => {
        set({ isLoading: true, error: null });
        try {
            const response = await teamService.createTeam(teamData);
            const createdTeam = response?.data;
            if (createdTeam?.id) {
                set((state) => {
                    const exists = state.teams.some((t) => t.id === createdTeam.id);
                    const nextTeams = exists
                        ? state.teams
                        : [...state.teams, createdTeam].sort((a, b) => a.name.localeCompare(b.name));
                    return { teams: nextTeams };
                });
            }
            await get().fetchTeams();
            toast.success('Department / Team created successfully!');
            return response;
        } catch (error) {
            set({ error: error.response?.data?.message || error.message, isLoading: false });
            throw error;
        }
    },

    deleteTeam: async (id) => {
        try {
            await teamService.deleteTeam(id);
            set((state) => ({
                teams: state.teams.filter((t) => t.id !== id)
            }));
            toast.success('Team deleted successfully!');
        } catch (error) {
            set({ error: error.message });
            throw error;
        }
    },

    updateTeam: async (id, teamData) => {
        set({ isLoading: true });
        try {
            const response = await teamService.updateTeam(id, teamData);
            set((state) => ({
                teams: state.teams.map((t) => t.id === id ? response.data : t),
                isLoading: false
            }));
            toast.success('Team updated successfully!');
            return response;
        } catch (error) {
            set({ error: error.message, isLoading: false });
            throw error;
        }
    }
}));
