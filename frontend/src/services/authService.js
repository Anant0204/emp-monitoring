import api from "./apiClient";

const authService = {
    /**
     * Login user
     * @param {string} email 
     * @param {string} password 
     */
    login: async (email, password) => {
        const response = await api.post("/auth/login", { email, password });
        if (response.data.success) {
            localStorage.setItem("token", response.data.data.token);
        }
        return response.data;
    },

    /**
     * Register user
     * @param {Object} userData 
     */
    register: async (userData) => {
        const response = await api.post("/auth/register", userData);
        if (response.data.success) {
            localStorage.setItem("token", response.data.data.token);
        }
        return response.data;
    },

    /**
     * Get current user
     */
    getCurrentUser: async () => {
        const response = await api.get("/auth/me");
        return response.data;
    },

    /**
     * Update user profile
     */
    updateProfile: async (data) => {
        const response = await api.put("/auth/profile", data);
        return response.data;
    },

    /**
     * Change password
     */
    changePassword: async (currentPassword, newPassword) => {
        const response = await api.put("/auth/change-password", { currentPassword, newPassword });
        // The old tokens of every device stopped: keep the new one for this device
        const newToken = response.data?.data?.token;
        if (newToken) {
            localStorage.setItem("token", newToken);
            try {
                const { useAuthStore } = await import("../store/authStore");
                useAuthStore.setState({ token: newToken });
            } catch (error) {
                // the next request reads the token from localStorage anyway
            }
        }
        return response.data;
    },

    /**
     * Forgot password
     */
    forgotPassword: async (email) => {
        const response = await api.post("/auth/forgot-password", { email });
        return response.data;
    },

    /**
     * Logout user
     */
    logout: async (explicitToken = null) => {
        const token = explicitToken || localStorage.getItem("token");
        localStorage.removeItem("token");
        try {
            if (token) {
                await api.post(
                    "/auth/logout",
                    {},
                    {
                        headers: { Authorization: `Bearer ${token}` },
                        timeout: 3000,
                    }
                );
            }
        } catch (error) {
            // Silently swallow 401/timeout during logout as client session is already cleared
            if (error.response?.status !== 401) {
                console.error("Logout API notice:", error.message);
            }
        }
    }
};

export default authService;
