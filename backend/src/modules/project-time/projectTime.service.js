/**
 * Project time: which project, phase and task the time was spent on (attendance only says how long a person was at work).
 * Timer, agent and hand-typed time are all rows of project_time_entries, told apart by `source`.
 *
 * Who sees what: an employee their own time, a manager their own and their team's, an admin everything.
 * Who changes what: everyone their own time; an admin also the time of others.
 */
const prisma = require('../../config/db');
const { tzOffsetMinutes } = require('../../utils/orgTime');
const { createAuditLog } = require('../../utils/audit.util');

const DAY_SECONDS = 24 * 3600;
const MAX_LIST_DAYS = 93;

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const dayDate = (key) => new Date(`${key}T00:00:00Z`);
const keyOf = (value) => new Date(value).toISOString().slice(0, 10);

/** Today's date in the organization time zone */
const todayOf = async (organizationId) => {
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true } });
    return keyOf(Date.now() + tzOffsetMinutes(org?.timeZone) * 60000);
};

const include = {
    employee: { select: { id: true, fullName: true } },
    project: { select: { id: true, name: true } },
    phase: { select: { id: true, name: true } },
    task: { select: { id: true, name: true } },
};

const present = (row, user) => ({
    id: row.id,
    date: keyOf(row.date),
    minutes: Math.round(row.duration / 60),
    startTime: row.startTime,
    endTime: row.endTime,
    description: row.description || '',
    billable: row.billable,
    source: row.source,
    employee: row.employee,
    project: row.project,
    phase: row.phase,
    task: row.task,
    canEdit: canChange(user, row.employeeId),
    canDelete: row.source === 'MANUAL' && canChange(user, row.employeeId),
});

const canChange = (user, employeeId) => user.role === 'ADMIN' || (Boolean(user.employeeId) && user.employeeId === employeeId);

/** The projects a person may put time on: they are in the team of the project, have a task in it, or manage it */
const ownProjects = (employeeId = '') => ({
    OR: [
        { assignments: { some: { employeeId } } },
        { tasks: { some: { employeeId } } },
        { managerId: employeeId },
    ],
});

/** Whose time is being entered */
const resolvePerson = async (organizationId, user, requestedId) => {
    const employeeId = requestedId || user.employeeId;
    if (!employeeId) throw fail('Choose an employee');
    if (!canChange(user, employeeId)) throw fail('You can only enter your own time', 403);
    const person = await prisma.employee.findFirst({ where: { id: employeeId, organizationId }, select: { id: true } });
    if (!person) throw fail('Employee not found', 404);
    return employeeId;
};

const loadProject = async (organizationId, user, projectId) => {
    const project = await prisma.project.findFirst({
        where: { id: projectId, organizationId, ...(user.role === 'ADMIN' ? {} : ownProjects(user.employeeId)) },
        select: { id: true, name: true, phases: { select: { id: true } } },
    });
    if (!project) throw fail('Choose one of your own projects', 403);
    return project;
};

/** The phase must belong to the project, and is needed when the project has phases */
const checkPhase = (project, phaseId) => {
    if (phaseId && !project.phases.some((p) => p.id === phaseId)) throw fail('This phase belongs to another project');
    if (!phaseId && project.phases.length) throw fail('Choose a phase');
};

/** Checks the project, task and phase together. A task that is in a phase decides the phase. */
const resolvePlace = async (organizationId, user, { projectId, phaseId, taskId }) => {
    const project = await loadProject(organizationId, user, projectId);
    let phase = phaseId;
    if (taskId) {
        const task = await prisma.task.findFirst({
            where: { id: taskId, organizationId, projectId },
            select: { id: true, phaseId: true, employeeId: true },
        });
        if (!task) throw fail('This task belongs to another project');
        if (user.role === 'EMPLOYEE' && task.employeeId !== user.employeeId) throw fail('Choose one of your own tasks', 403);
        if (task.phaseId && phase && task.phaseId !== phase) throw fail('This task belongs to another phase');
        phase = task.phaseId || phase;
    }
    checkPhase(project, phase);
    return { projectId, phaseId: phase || null, taskId: taskId || null };
};

/** A date that has come, and no more than 24 hours of one person on one day */
const checkDay = async (organizationId, employeeId, date, seconds, exceptId) => {
    if (date > await todayOf(organizationId)) throw fail('You cannot enter time for a future date');
    const { _sum } = await prisma.projectTimeEntry.aggregate({
        where: { employeeId, date: dayDate(date), ...(exceptId ? { id: { not: exceptId } } : {}) },
        _sum: { duration: true },
    });
    const used = _sum.duration || 0;
    if (used + seconds > DAY_SECONDS) {
        const left = Math.max(0, Math.floor((DAY_SECONDS - used) / 60));
        throw fail(`A day has only 24 hours. ${Math.floor(left / 60)}h ${left % 60}m is left on this date`);
    }
};

const loadEntry = async (organizationId, user, id) => {
    const entry = await prisma.projectTimeEntry.findFirst({ where: { id, organizationId } });
    if (!entry) throw fail('Time entry not found', 404);
    if (!canChange(user, entry.employeeId)) throw fail('You can only change your own time', 403);
    return entry;
};

/** A change an admin makes to the time of someone else is kept in the audit log */
const audit = async (organizationId, user, action, entry, ipAddress) => {
    if (entry.employeeId === user.employeeId) return;
    await createAuditLog({
        organizationId, userId: user.employeeId, action, status: 'Success', ipAddress,
        metadata: { entryId: entry.id, employeeId: entry.employeeId, projectId: entry.projectId, date: keyOf(entry.date), minutes: Math.round(entry.duration / 60) },
    });
};

/** What the form needs: today's date and the person's projects with phases and tasks */
const options = async (organizationId, user, requestedId) => {
    const employeeId = requestedId || user.employeeId;
    const projects = await prisma.project.findMany({
        where: { organizationId, ...(user.role === 'ADMIN' ? {} : ownProjects(user.employeeId)) },
        orderBy: { name: 'asc' },
        select: {
            id: true,
            name: true,
            phases: { orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } },
            tasks: {
                where: user.role === 'EMPLOYEE' ? { employeeId } : {},
                orderBy: { name: 'asc' },
                select: { id: true, name: true, phaseId: true },
            },
        },
    });
    return { today: await todayOf(organizationId), projects };
};

const list = async (organizationId, user, { from, to, employeeId, projectId }) => {
    if (to < from) throw fail('The end date is before the start date');
    if ((dayDate(to) - dayDate(from)) / 86400000 >= MAX_LIST_DAYS) throw fail(`Choose at most ${MAX_LIST_DAYS} days`);

    const where = { organizationId, date: { gte: dayDate(from), lte: dayDate(to) } };
    if (projectId) where.projectId = projectId;
    if (employeeId) where.employeeId = employeeId;
    if (user.role !== 'ADMIN') {
        // Without an employee id nothing may match (an empty filter would match everything)
        const visible = [{ employeeId: user.employeeId || '' }];
        if (user.role === 'MANAGER' && user.teamId) visible.push({ employee: { teamId: user.teamId, role: { not: 'ADMIN' } } });
        where.OR = visible;
    }

    const rows = await prisma.projectTimeEntry.findMany({ where, include, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    const entries = rows.map((row) => present(row, user));
    const sum = (items) => items.reduce((total, e) => total + e.minutes, 0);
    return {
        entries,
        totalMinutes: sum(entries),
        billableMinutes: sum(entries.filter((e) => e.billable)),
    };
};

const create = async (organizationId, user, body, ipAddress) => {
    const employeeId = await resolvePerson(organizationId, user, body.employeeId);
    const place = await resolvePlace(organizationId, user, body);
    const duration = body.minutes * 60;
    await checkDay(organizationId, employeeId, body.date, duration);
    const entry = await prisma.projectTimeEntry.create({
        data: {
            organizationId, employeeId, ...place,
            date: dayDate(body.date),
            duration,
            description: body.description,
            billable: body.billable,
            source: 'MANUAL',
        },
        include,
    });
    await audit(organizationId, user, 'Project time added', entry, ipAddress);
    return present(entry, user);
};

/** `parse(isManual)` gives the checked request body: timer and agent time accept fewer fields */
const update = async (organizationId, user, id, parse, ipAddress) => {
    const existing = await loadEntry(organizationId, user, id);
    const isManual = existing.source === 'MANUAL';
    const body = parse(isManual);

    const data = { description: body.description, billable: body.billable };
    if (isManual) {
        const duration = body.minutes * 60;
        Object.assign(data, await resolvePlace(organizationId, user, body), { date: dayDate(body.date), duration });
        await checkDay(organizationId, existing.employeeId, body.date, duration, id);
    } else {
        if (body.phaseId) {
            const phase = await prisma.phase.findFirst({ where: { id: body.phaseId, organizationId }, select: { projectId: true } });
            if (!phase || phase.projectId !== existing.projectId) throw fail('This phase belongs to another project');
        }
        data.phaseId = body.phaseId;
    }

    const entry = await prisma.projectTimeEntry.update({ where: { id }, data, include });
    await audit(organizationId, user, 'Project time changed', entry, ipAddress);
    return present(entry, user);
};

const remove = async (organizationId, user, id, ipAddress) => {
    const entry = await loadEntry(organizationId, user, id);
    if (entry.source !== 'MANUAL') throw fail('Timer and agent time cannot be deleted');
    await prisma.projectTimeEntry.delete({ where: { id } });
    await audit(organizationId, user, 'Project time deleted', entry, ipAddress);
    return { id };
};

module.exports = { options, list, create, update, remove };
