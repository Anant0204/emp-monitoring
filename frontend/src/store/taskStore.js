import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import taskService from '../services/taskService';
import { toast } from '../utils/toastManager';
import { useAuthStore } from './authStore';

// Module-level interval holders (singleton across app)
let tickerInterval = null;
let syncInterval = null;
let timerVersion = 0; // bumps on start/stop so a slower sync cannot overwrite them

const IDLE_TIMER = {
    activeTask: null,
    isRunning: false,
    startTime: null,
    accumulatedElapsedSeconds: 0,
    seconds: 0,
    assignedEmployeeId: null
};

export function formatDuration(totalSeconds) {
    const sec = Math.max(0, Number(totalSeconds) || 0);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function formatFriendlyDuration(totalSeconds) {
    const sec = Math.max(0, Number(totalSeconds) || 0);
    if (sec === 0) return '0h';
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    if (sec < 3600) return `${mins}m`;
    const hrs = Math.floor(sec / 3600);
    const remainMins = Math.floor((sec % 3600) / 60);
    return remainMins > 0 ? `${hrs}h ${remainMins}m` : `${hrs}h`;
}

function startInternalTicker(set, get) {
    if (tickerInterval) clearInterval(tickerInterval);

    // Immediate initial sync
    const initialElapsed = get().getElapsedSeconds();
    set({ seconds: initialElapsed });

    tickerInterval = setInterval(() => {
        const state = get();
        if (state.isRunning && state.startTime) {
            set({ seconds: state.getElapsedSeconds() });
        } else {
            clearInterval(tickerInterval);
            tickerInterval = null;
        }
    }, 1000);
}

// The server owns the timer; refresh so clock-out, break or another device shows up here
function startTimerSync(get) {
    if (syncInterval) return;
    syncInterval = setInterval(() => get().syncTimer(), 30000);
}

function stopInternalTimers() {
    if (tickerInterval) {
        clearInterval(tickerInterval);
        tickerInterval = null;
    }
}

// Show a timer that is running on the server
function showRunningTimer(set, get, activeTask, priorSeconds, elapsedSeconds) {
    set({
        activeTask,
        isRunning: true,
        startTime: Date.now() - elapsedSeconds * 1000,
        accumulatedElapsedSeconds: priorSeconds,
        assignedEmployeeId: useAuthStore.getState().user?.employeeId || null,
        seconds: priorSeconds + elapsedSeconds
    });
    startInternalTicker(set, get);
}

export const useTaskStore = create(
    persist(
        (set, get) => ({
            // --- Task Data State ---
            tasks: [],
            board: {
                BACKLOG: [],
                IN_PROGRESS: [],
                QA: [],
                COMPLETED: []
            },
            loading: false,
            error: null,
            timerActionLoading: false,

            // --- Centralized Timer State ---
            activeTask: null, // { id, title, projectId, projectName }
            isRunning: false,
            startTime: null, // timestamp (epoch ms)
            accumulatedElapsedSeconds: 0,
            assignedEmployeeId: null,
            seconds: 0, // Current reactive seconds for UI rendering
            taskDurations: {}, // Unused: task totals come from the server

            // --- Accurate Duration Calculation ---
            getElapsedSeconds: () => {
                const state = get();
                if (!state.isRunning || !state.startTime) {
                    return state.accumulatedElapsedSeconds || 0;
                }
                const currentDelta = Math.max(0, Math.floor((Date.now() - state.startTime) / 1000));
                return (state.accumulatedElapsedSeconds || 0) + currentDelta;
            },

            // --- Start Task Action ---
            startTask: async (task) => {
                const state = get();

                if (!task || !task.id) {
                    toast.error('Invalid task selected');
                    return false;
                }

                if (task.status === 'FINALIZED' || task.status === 'Finalized') {
                    toast.info('Completed tasks cannot be tracked.');
                    return false;
                }

                if (state.timerActionLoading) return false;

                // Guard against concurrent running tasks
                if (state.isRunning) {
                    if (state.activeTask?.id === task.id) {
                        toast.info(`Task "${state.activeTask.title}" is already tracking.`);
                        return false;
                    }
                    toast.warning(
                        `Task "${state.activeTask?.title || 'Another task'}" is currently running. Please stop it first before starting another task.`
                    );
                    return false;
                }

                timerVersion += 1;
                set({ timerActionLoading: true });
                try {
                    const response = await taskService.startTimer(task.id);
                    const title = task.title || task.name || 'Untitled Task';
                    showRunningTimer(set, get, {
                        id: task.id,
                        title,
                        projectId: task.projectId || task.project?.id || null,
                        projectName: task.project?.name || task.project || ''
                    }, Number(response.data?.priorSeconds) || 0, 0);
                    startTimerSync(get);
                    toast.success(`Started tracking: ${title}`);
                    return true;
                } catch (err) {
                    // apiClient already shows the server message (e.g. not clocked in)
                    console.warn('[TaskTimer] Could not start timer:', err.message);
                    return false;
                } finally {
                    timerVersion += 1;
                    set({ timerActionLoading: false });
                }
            },

            // --- Stop Task Action ---
            stopTask: async () => {
                const state = get();
                if (!state.isRunning && !state.activeTask) {
                    return null;
                }

                const finalSeconds = get().getElapsedSeconds();
                const stoppedTask = state.activeTask;

                timerVersion += 1;
                stopInternalTimers();
                set({ ...IDLE_TIMER, timerActionLoading: true });

                let failed = false;
                try {
                    const response = await taskService.stopTimer();
                    if (response.data?.savedSeconds === 0) toast.warning('Timer stopped. Less than 1 minute of work, so no time was saved.');
                    else toast.success(`Stopped tracking "${stoppedTask?.title || 'Task'}" (${formatDuration(finalSeconds)})`);
                } catch (err) {
                    failed = true;
                    console.warn('[TaskTimer] Could not stop timer:', err.message);
                } finally {
                    timerVersion += 1;
                    set({ timerActionLoading: false });
                }

                // If the request failed, show whatever the server says is true
                if (failed) await get().syncTimer();
                try {
                    await get().fetchBoardTasks();
                } catch (_) {}

                return { task: stoppedTask, durationSeconds: finalSeconds };
            },

            // --- Read the running timer from the server ---
            syncTimer: async () => {
                const { role, user } = useAuthStore.getState();
                if (!user || role !== 'EMPLOYEE') {
                    if (syncInterval) {
                        clearInterval(syncInterval);
                        syncInterval = null;
                    }
                    stopInternalTimers();
                    set(IDLE_TIMER);
                    return;
                }
                if (get().timerActionLoading) return;

                const version = timerVersion;
                try {
                    const response = await taskService.getActiveTimer();
                    if (version !== timerVersion) return;
                    const session = response.data?.session;
                    if (!session) {
                        stopInternalTimers();
                        set(IDLE_TIMER);
                        return;
                    }
                    showRunningTimer(set, get, {
                        id: session.taskId,
                        title: session.taskName || 'Untitled Task',
                        projectId: session.projectId || null,
                        projectName: session.projectName || ''
                    }, Number(session.priorSeconds) || 0, Number(session.elapsedSeconds) || 0);
                } catch (err) {
                    console.warn('[TaskTimer] Timer sync failed:', err.message);
                }
            },

            // --- Restore Active Task on Auth/Refresh ---
            restoreActiveTask: (currentEmployeeId) => {
                const state = get();

                // Guard: Do not show a timer belonging to a different employee
                if (currentEmployeeId && state.assignedEmployeeId && state.assignedEmployeeId !== currentEmployeeId) {
                    stopInternalTimers();
                    set(IDLE_TIMER);
                }

                if (useAuthStore.getState().role === 'EMPLOYEE') startTimerSync(get);
                get().syncTimer();
            },

            // --- Existing CRUD Actions (Preserved & Role-Scoped) ---
            fetchTasks: async (employeeId = null) => {
                set({ loading: true, error: null });
                try {
                    const authState = useAuthStore.getState();
                    const targetEmpId = employeeId !== null 
                        ? employeeId 
                        : (authState.role === 'EMPLOYEE' ? (authState.user?.employeeId || authState.user?.id) : null);
                    const response = await taskService.getTasks(targetEmpId);
                    set({ tasks: response.data || [], loading: false });
                } catch (error) {
                    set({ error: error.message, loading: false });
                }
            },

            fetchBoardTasks: async (employeeId = null) => {
                set({ loading: true, error: null });
                try {
                    const authState = useAuthStore.getState();
                    const targetEmpId = employeeId !== null 
                        ? employeeId 
                        : (authState.role === 'EMPLOYEE' ? (authState.user?.employeeId || authState.user?.id) : null);
                    const response = await taskService.getBoardTasks(targetEmpId);
                    set({ board: response.data || {}, loading: false });
                } catch (error) {
                    set({ error: error.message, loading: false });
                }
            },

            createTask: async (taskData) => {
                set({ loading: true, error: null });
                try {
                    const response = await taskService.createTask(taskData);
                    await get().fetchBoardTasks();
                    set({ loading: false });
                    toast.success('Task created successfully');
                    return response.data;
                } catch (error) {
                    set({ error: error.message, loading: false });
                    throw error;
                }
            },

            updateTaskStatus: async (taskId, status) => {
                try {
                    const state = get();
                    const isFinalized = status === 'FINALIZED' || status === 'Finalized';
                    if (isFinalized && state.isRunning && state.activeTask?.id === taskId) {
                        await get().stopTask();
                    }
                    await taskService.updateTaskStatus(taskId, status);
                    await get().fetchBoardTasks();
                    toast.success(isFinalized ? 'Task marked as Completed' : 'Task status updated');
                } catch (error) {
                    set({ error: error.message });
                    throw error;
                }
            },

            deleteTask: async (taskId) => {
                try {
                    await taskService.deleteTask(taskId);
                    await get().fetchBoardTasks();
                    toast.success('Task deleted successfully');
                } catch (error) {
                    set({ error: error.message });
                    throw error;
                }
            },

            updateTask: async (taskId, taskData) => {
                try {
                    await taskService.updateTask(taskId, taskData);
                    await get().fetchBoardTasks();
                    toast.success('Task updated successfully');
                } catch (error) {
                    set({ error: error.message });
                    throw error;
                }
            }
        }),
        {
            name: 'dsp-task-timer-v3', // v3: drops durations saved by the old browser-only timer
            partialize: (state) => ({
                activeTask: state.activeTask,
                isRunning: state.isRunning,
                startTime: state.startTime,
                accumulatedElapsedSeconds: state.accumulatedElapsedSeconds,
                assignedEmployeeId: state.assignedEmployeeId
            }),
            onRehydrateStorage: () => (state) => {
                if (state && state.isRunning && state.startTime) {
                    const currentDelta = Math.max(0, Math.floor((Date.now() - state.startTime) / 1000));
                    state.seconds = (state.accumulatedElapsedSeconds || 0) + currentDelta;
                    // Auto-start ticker on rehydrate in browser
                    if (typeof window !== 'undefined') {
                        startInternalTicker(useTaskStore.setState, useTaskStore.getState);
                    }
                }
            }
        }
    )
);

export default useTaskStore;
