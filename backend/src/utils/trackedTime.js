const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');

/**
 * Time worked on tasks and projects. Every screen must take its totals from here, so one minute is counted once.
 *
 * The same minute can be saved by the task timer (task_time_logs), by the agent on the task (activity_logs)
 * and by the agent on the project, when the window title has the project name (project_time_logs). The rules:
 *   1. While a person's timer runs, only the timer counts.
 *   2. Without a timer, the active time of the agent counts, each minute of a person once.
 *   3. Idle and break records never count.
 *   4. The agent puts guessed time on the first task of a project. On a task it counts only for a person
 *      who has the task, or who used its timer.
 * Time typed by hand (type MANUAL) is always added: its date is when it was typed, not when the work was done.
 */

/** Seconds of one timer record; a running timer counts up to now */
const timerSeconds = (log, now = Date.now()) => (log.isRunning && log.startTime
    ? Math.max(0, Math.floor((now - new Date(log.startTime).getTime()) / 1000))
    : log.duration || 0);

/**
 * A record is matched with the timers of the same person and day (a search through all timers per record is far
 * too slow on a year of data). A timer is listed on the day it started and the day it ended; one that is still
 * running, or that ran over several days, is matched by person only (DISTINCT makes MySQL read that short list
 * once; without it the timers are searched again for every record).
 */
const buildQuery = ({ taskIds, projectIds, employeeId }) => {
    const ids = Prisma.join(taskIds || projectIds);
    const raw = Prisma.raw;
    const activityOwner = raw(taskIds ? 'a.taskId' : 't.projectId');
    const projectOwner = raw(taskIds ? 'p.taskId' : 'p.projectId');
    const only = (column) => (employeeId ? Prisma.sql`AND ${raw(column)} = ${employeeId}` : Prisma.empty);
    const timers = Prisma.sql`task_time_logs
        WHERE organizationId IN (SELECT organizationId FROM ${raw(taskIds ? 'tasks' : 'projects')} WHERE id IN (${ids})) ${only('employeeId')}`;
    const covers = (timer, moment) => raw(`${timer}.startTime <= ${moment} AND (${timer}.endTime IS NULL OR ${timer}.endTime >= ${moment})`);
    const joinTimers = (person, moment) => Prisma.sql`
        LEFT JOIN (
            SELECT employeeId, DATE(startTime) AS day, startTime, endTime FROM ${timers}
            UNION ALL
            SELECT employeeId, DATE(endTime) AS day, startTime, endTime FROM ${timers} AND DATE(endTime) > DATE(startTime)
        ) d ON d.employeeId = ${raw(person)} AND d.day = DATE(${raw(moment)}) AND ${covers('d', moment)}
        LEFT JOIN (
            SELECT DISTINCT employeeId, startTime, endTime FROM ${timers} AND (endTime IS NULL OR DATEDIFF(endTime, startTime) > 1)
        ) o ON o.employeeId = ${raw(person)} AND ${covers('o', moment)}`;

    // slot = the minute of the record (hand-typed time: the record itself, so it is never merged)
    return Prisma.sql`
        SELECT ownerId, isManual, SUM(seconds) AS seconds FROM (
            SELECT ownerId, isManual, MAX(duration) AS seconds FROM (
                SELECT ${activityOwner} AS ownerId, 0 AS isManual, a.employeeId AS employeeId,
                    SUBSTR(a.timestamp, 1, 16) AS slot, a.duration AS duration
                FROM activity_logs a
                JOIN tasks t ON t.id = a.taskId
                LEFT JOIN (SELECT DISTINCT taskId, employeeId FROM ${timers}) u ON u.taskId = a.taskId AND u.employeeId = a.employeeId
                ${joinTimers('a.employeeId', 'a.timestamp')}
                WHERE ${activityOwner} IN (${ids}) ${only('a.employeeId')}
                    AND a.activityType = 'ACTIVE' AND a.duration > 0
                    AND (a.employeeId = t.employeeId OR u.taskId IS NOT NULL)
                    AND d.employeeId IS NULL AND o.employeeId IS NULL
                UNION ALL
                SELECT ${projectOwner}, 0, p.employeeId, SUBSTR(p.loggedAt, 1, 16), p.duration
                FROM project_time_logs p
                ${joinTimers('p.employeeId', 'p.loggedAt')}
                WHERE ${projectOwner} IN (${ids}) ${only('p.employeeId')}
                    AND p.type <> 'MANUAL' AND p.duration > 0
                    AND d.employeeId IS NULL AND o.employeeId IS NULL
                UNION ALL
                SELECT ${projectOwner}, 1, p.employeeId, p.id, p.duration
                FROM project_time_logs p
                WHERE ${projectOwner} IN (${ids}) ${only('p.employeeId')} AND p.type = 'MANUAL' AND p.duration > 0
            ) records GROUP BY ownerId, isManual, employeeId, slot
        ) minutes GROUP BY ownerId, isManual`;
};

const run = async (scope, client = prisma) => {
    const totals = new Map();
    if (!(scope.taskIds || scope.projectIds).length) return totals;
    for (const row of await client.$queryRaw(buildQuery(scope))) {
        const total = totals.get(row.ownerId) || { agent: 0, manual: 0 };
        total[Number(row.isManual) ? 'manual' : 'agent'] += Number(row.seconds) || 0;
        totals.set(row.ownerId, total);
    }
    return totals;
};

/** Map of taskId -> seconds worked outside the timer. Add the timer time to get the total. */
const untimedSecondsByTask = async (taskIds) => new Map(
    [...await run({ taskIds })].map(([id, total]) => [id, total.agent + total.manual])
);

/**
 * Totals of projects: Map of projectId -> { totalSeconds, clockedSeconds, manualSeconds }.
 * Each project needs its tasks with their timeLogs. `employeeId` keeps only the agent and typed time of one person.
 * Inside a transaction, pass it as `client`.
 */
const projectTotals = async (projects, { employeeId, client } = {}) => {
    const untimed = await run({ projectIds: projects.map((p) => p.id), employeeId }, client);
    const now = Date.now();
    return new Map(projects.map((project) => {
        const { agent, manual } = untimed.get(project.id) || { agent: 0, manual: 0 };
        const timer = (project.tasks || []).flatMap((t) => t.timeLogs || []).reduce((sum, log) => sum + timerSeconds(log, now), 0);
        return [project.id, { totalSeconds: timer + agent + manual, clockedSeconds: timer + agent, manualSeconds: manual }];
    }));
};

module.exports = { timerSeconds, untimedSecondsByTask, projectTotals, buildQuery };
