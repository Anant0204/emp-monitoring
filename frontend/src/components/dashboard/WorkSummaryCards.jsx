import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, AlertTriangle, ListChecks, Hourglass, CalendarClock, Timer } from 'lucide-react';
import projectService from '../../services/projectService';
import taskService from '../../services/taskService';
import { useAuthStore } from '../../store/authStore';
import { useTaskStore, formatDuration } from '../../store/taskStore';
import { toDateInput, todayString, isProjectOverdue } from '../../utils/projectStatus';

const isOpen = (task) => task.status !== 'FINALIZED';
const isTaskOverdue = (task) => isOpen(task) && !!task.dueDate && toDateInput(task.dueDate) < todayString();

export function WorkSummaryCards() {
    const navigate = useNavigate();
    const { role, user, hasAccess } = useAuthStore();
    const activeTask = useTaskStore((state) => state.activeTask);
    const seconds = useTaskStore((state) => state.seconds);
    const [data, setData] = useState({ projects: null, tasks: null });
    const currentRole = role?.toUpperCase() || 'EMPLOYEE';

    // The server already limits both lists to what this login may see
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const [projects, tasks] = await Promise.allSettled([projectService.getProjects(), taskService.getTasks()]);
            if (cancelled) return;
            setData(prev => ({
                projects: projects.status === 'fulfilled' ? projects.value.data || [] : prev.projects,
                tasks: tasks.status === 'fulfilled' ? tasks.value.data || [] : prev.tasks
            }));
        };
        load();
        const interval = setInterval(load, 60000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [role, user?.id]);

    const { projects, tasks } = data;
    const count = (list, test) => (list ? list.filter(test).length : '—');
    const projectsCard = (title, test, extra = {}) => ({ module: 'projects', title, value: count(projects, test), icon: Briefcase, ...extra });
    const tasksCard = (title, test, extra = {}) => ({ module: 'tasks', title, value: count(tasks, test), icon: ListChecks, ...extra });

    const overdue = { icon: AlertTriangle, alert: true };
    const review = tasksCard('Waiting for Review', t => t.status === 'QUALITY_ASSURANCE', { icon: Hourglass });
    const mine = (p) => !!user?.employeeId && p.managerId === user.employeeId;

    const cardsByRole = {
        ADMIN: [
            projectsCard('Active Projects', p => p.status === 'ACTIVE'),
            projectsCard('Overdue Projects', isProjectOverdue, overdue),
            tasksCard('Overdue Tasks', isTaskOverdue, overdue),
            review
        ],
        MANAGER: [
            projectsCard('My Projects', p => mine(p) && p.status !== 'COMPLETED'),
            projectsCard('My Overdue Projects', p => mine(p) && isProjectOverdue(p), overdue),
            tasksCard('Overdue Tasks', isTaskOverdue, overdue),
            review
        ],
        EMPLOYEE: [
            tasksCard('My Open Tasks', isOpen),
            tasksCard('Due Today', t => isOpen(t) && toDateInput(t.dueDate) === todayString(), { icon: CalendarClock }),
            tasksCard('My Overdue Tasks', isTaskOverdue, overdue),
            {
                module: 'tasks',
                title: 'Running Timer',
                value: activeTask ? formatDuration(seconds) : 'Not running',
                note: activeTask?.title,
                icon: Timer
            }
        ]
    };

    const cards = (cardsByRole[currentRole] || []).filter(card => hasAccess(card.module));
    if (cards.length === 0) return null;

    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            {cards.map(({ module, title, value, note, icon: Icon, alert }) => (
                <button
                    key={title}
                    type="button"
                    onClick={() => navigate(`/${currentRole.toLowerCase()}/${module}`)}
                    className="text-left rounded-2xl p-4 bg-[#FBF9F5] dark:bg-[#252B20] border border-[#D6CDBC] dark:border-[#384232] shadow-warm-xs hover:border-[#B9955B] transition-all cursor-pointer min-w-0"
                >
                    <span className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#777367] dark:text-[#B8B3A7]">{title}</span>
                        <Icon size={15} className={alert && value > 0 ? 'text-[#A84B4B]' : 'text-[#B9955B]'} />
                    </span>
                    <span className={`block mt-2 text-2xl font-bold ${alert && value > 0 ? 'text-[#A84B4B]' : 'text-[#29291F] dark:text-[#F5F1E9]'}`}>
                        {value}
                    </span>
                    {note && <span className="block text-[10px] text-[#777367] dark:text-[#B8B3A7] truncate">{note}</span>}
                </button>
            ))}
        </div>
    );
}

export default WorkSummaryCards;
