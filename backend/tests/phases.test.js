// Project phases tests: Project -> Phase -> Task, templates, tasks in a phase (in-memory DB stub, no real database).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let projects, phases, tasks, templates, templatePhases, history, seq, assignments;
const reset = () => {
    seq = 0; history = [];
    projects = [{ id: 'P1', organizationId: 'o1', name: 'A-101 Villa' }, { id: 'P2', organizationId: 'o1', name: 'Office' }, { id: 'PX', organizationId: 'o2', name: 'Other org' }];
    assignments = [{ projectId: 'P1', employeeId: 'E1' }];
    phases = []; tasks = []; templates = []; templatePhases = [];
};

const matchVal = (actual, cond) => (cond === undefined ? true : actual === cond);
const matchWhere = (row, where = {}) => Object.entries(where).every(([k, v]) => (k === 'OR' || k === 'AND') ? true : matchVal(row[k], v));
const sortBy = (list, orderBy) => {
    if (!orderBy) return list;
    const [[k, dir]] = Object.entries(orderBy);
    return [...list].sort((a, b) => (a[k] > b[k] ? 1 : -1) * (dir === 'desc' ? -1 : 1));
};
const tplWithPhases = (t) => (t ? { ...t, phases: templatePhases.filter((p) => p.templateId === t.id) } : null);

const db = {
    $transaction: async (fn) => fn(db),
    $executeRawUnsafe: async (sql, id, taskId, org, from, to) => { history.push({ taskId, from, to }); return 1; },
    employee: { findUnique: async () => ({ status: 'ACTIVE', fullName: 'X', organizationId: 'o1', role: 'EMPLOYEE' }), findMany: async () => [] },
    project: {
        findFirst: async ({ where }) => {
            const p = projects.find((x) => x.id === where.id && (where.organizationId === undefined || x.organizationId === where.organizationId));
            if (!p) return null;
            if (where.OR) {
                const emp = where.OR[0].assignments.some.employeeId;
                const onIt = assignments.some((a) => a.projectId === p.id && a.employeeId === emp) || tasks.some((t) => t.projectId === p.id && t.employeeId === emp);
                if (!onIt) return null;
            }
            return p;
        },
        create: async ({ data }) => { const p = { id: 'P' + (++seq) + 'n', ...data }; projects.push(p); return { ...p, manager: null }; },
    },
    projectAssignment: { createMany: async () => ({}) },
    phase: {
        findMany: async ({ where, orderBy } = {}) => sortBy(phases.filter((p) => matchWhere(p, where)), orderBy),
        findFirst: async ({ where }) => phases.find((p) => matchWhere(p, where)) || null,
        create: async ({ data }) => { const p = { id: 'H' + (++seq), status: 'NOT_STARTED', plannedHours: null, startDate: null, dueDate: null, createdAt: new Date(), ...data }; phases.push(p); return p; },
        update: async ({ where, data }) => { const p = phases.find((x) => x.id === where.id); Object.assign(p, data); return p; },
        delete: async ({ where }) => { phases = phases.filter((x) => x.id !== where.id); return {}; },
    },
    task: {
        findMany: async ({ where }) => tasks.filter((t) => matchWhere(t, where)),
        findUnique: async ({ where }) => tasks.find((t) => t.id === where.id) || null,
        create: async ({ data }) => {
            const t = { id: 'T' + (++seq), status: 'BACKLOG', employeeId: null, ...data };
            if (data.phase && data.phase.connect) { t.phaseId = data.phase.connect.id; delete t.phase; }
            if (data.project && data.project.connect) { t.projectId = data.project.connect.id; delete t.project; }
            if (data.organization && data.organization.connect) { t.organizationId = data.organization.connect.id; delete t.organization; }
            if (data.createdBy) delete t.createdBy;
            tasks.push(t);
            return { ...t, phase: t.phaseId ? { id: t.phaseId, name: (phases.find((p) => p.id === t.phaseId) || {}).name } : null };
        },
        update: async ({ where, data }) => { const t = tasks.find((x) => x.id === where.id); Object.assign(t, data); return { ...t, phase: t.phaseId ? { id: t.phaseId, name: (phases.find((p) => p.id === t.phaseId) || {}).name } : null }; },
        updateMany: async ({ where, data }) => { const hit = tasks.filter((t) => matchWhere(t, where)); hit.forEach((t) => Object.assign(t, data)); return { count: hit.length }; },
    },
    phaseTemplate: {
        findMany: async ({ where }) => templates.filter((t) => matchWhere(t, where)).map(tplWithPhases),
        findFirst: async ({ where }) => tplWithPhases(templates.find((t) => matchWhere(t, where))),
        create: async ({ data }) => {
            const { phases: nested, ...rest } = data;
            const t = { id: 'TP' + (++seq), createdAt: new Date(), ...rest };
            templates.push(t);
            (nested.create || []).forEach((r) => templatePhases.push({ id: 'TR' + (++seq), templateId: t.id, ...r }));
            return tplWithPhases(t);
        },
        update: async ({ where, data }) => {
            const t = templates.find((x) => x.id === where.id);
            const { phases: nested, ...rest } = data;
            Object.assign(t, rest);
            (nested.create || []).forEach((r) => templatePhases.push({ id: 'TR' + (++seq), templateId: t.id, ...r }));
            return tplWithPhases(t);
        },
        delete: async ({ where }) => { templates = templates.filter((x) => x.id !== where.id); templatePhases = templatePhases.filter((p) => p.templateId !== where.id); return {}; },
    },
    projectTimeEntry: { count: async () => 0 },
    phaseTemplatePhase: { deleteMany: async ({ where }) => { templatePhases = templatePhases.filter((p) => p.templateId !== where.templateId); return {}; } },
};
stub('config/db', db);
stub('socket/server', { getIO: () => null });

const svc = require(root + 'modules/phases/phases.service');
const tasksService = require(root + 'modules/tasks/tasks.service');
const projectsService = require(root + 'modules/projects/projects.service');

let pass = 0, failN = 0;
const ok = (name, cond) => { if (cond) pass++; else { failN++; console.log('FAIL: ' + name); } };
const fails = async (name, fn, text, code) => {
    try { await fn(); failN++; console.log('FAIL (no error): ' + name); }
    catch (e) { if ((!text || String(e.message).includes(text)) && (!code || e.statusCode === code)) pass++; else { failN++; console.log(`FAIL: ${name} -> ${e.statusCode} ${e.message}`); } }
};

(async () => {
    reset();

    // ---- phases of a project ----
    const a = await svc.createPhase('o1', { projectId: 'P1', name: ' Schematic Design ', plannedHours: 40 });
    const b = await svc.createPhase('o1', { projectId: 'P1', name: 'Design Development' });
    const c = await svc.createPhase('o1', { projectId: 'P1', name: 'Construction Documents', startDate: '2026-03-01', dueDate: '2026-03-31', status: 'IN_PROGRESS' });
    ok('name is trimmed and planned hours kept', a.name === 'Schematic Design' && a.plannedHours === 40);
    ok('phases get 0, 1, 2 in order', [a, b, c].map((p) => p.sortOrder).join() === '0,1,2');
    ok('dates and status saved', c.status === 'IN_PROGRESS' && c.dueDate.toISOString().slice(0, 10) === '2026-03-31');
    ok('default status is not started', b.status === 'NOT_STARTED');

    await fails('a phase needs a name', () => svc.createPhase('o1', { projectId: 'P1', name: '  ' }), 'name is required', 400);
    await fails('planned hours must be more than 0', () => svc.createPhase('o1', { projectId: 'P1', name: 'X', plannedHours: 0 }), 'more than 0', 400);
    await fails('planned hours must be a number', () => svc.createPhase('o1', { projectId: 'P1', name: 'X', plannedHours: 'abc' }), 'more than 0', 400);
    await fails('deadline before start', () => svc.createPhase('o1', { projectId: 'P1', name: 'X', startDate: '2026-03-10', dueDate: '2026-03-01' }), 'before its start', 400);
    await fails('bad status', () => svc.createPhase('o1', { projectId: 'P1', name: 'X', status: 'DONE' }), 'Invalid phase status', 400);
    await fails('bad date', () => svc.createPhase('o1', { projectId: 'P1', name: 'X', startDate: 'zzz' }), 'Invalid date', 400);
    await fails('project of another organization', () => svc.createPhase('o1', { projectId: 'PX', name: 'X' }), 'Project not found', 404);
    await fails('no project', () => svc.createPhase('o1', { name: 'X' }), 'Choose a project', 400);

    // ---- update ----
    const upd = await svc.updatePhase('o1', a.id, { name: 'Concept', plannedHours: null, status: 'COMPLETED' });
    ok('update changes only what is sent', upd.name === 'Concept' && upd.plannedHours === null && upd.status === 'COMPLETED' && upd.sortOrder === 0);
    ok('planned hours can be cleared', upd.plannedHours === null);
    await fails('deadline cannot go before the saved start', () => svc.updatePhase('o1', c.id, { dueDate: '2026-02-01' }), 'before its start', 400);
    await fails('another organization phase is not found', async () => { phases.push({ id: 'HX', organizationId: 'o2', projectId: 'PX', name: 'Z', sortOrder: 0 }); await svc.updatePhase('o1', 'HX', { name: 'A' }); }, 'not found', 404);

    // ---- reorder ----
    await svc.reorderPhases('o1', { projectId: 'P1', phaseIds: [c.id, a.id, b.id] });
    const listed = await svc.listPhases('o1', 'P1', { role: 'ADMIN' });
    ok('new order is saved', listed.phases.map((p) => p.id).join() === [c.id, a.id, b.id].join());
    await fails('reorder needs every phase', () => svc.reorderPhases('o1', { projectId: 'P1', phaseIds: [a.id] }), 'every phase', 400);
    await fails('reorder with a repeated phase', () => svc.reorderPhases('o1', { projectId: 'P1', phaseIds: [a.id, a.id, b.id] }), 'every phase', 400);
    await fails('reorder with a phase of another project', () => svc.reorderPhases('o1', { projectId: 'P1', phaseIds: [a.id, b.id, 'HX'] }), 'every phase', 400);

    // ---- tasks in a phase ----
    const t1 = await tasksService.createTask({ name: 'Initial Floor Plan', projectId: 'P1', phaseId: a.id }, 'o1', 'A');
    const t2 = await tasksService.createTask({ name: 'Concept Design', projectId: 'P1', phaseId: a.id, status: 'FINALIZED' }, 'o1', 'A');
    const t3 = await tasksService.createTask({ name: 'Old style task', projectId: 'P1' }, 'o1', 'A');
    ok('a task is saved in its phase', tasks.find((t) => t.id === t1.id).phaseId === a.id && t1.phase.name === 'Concept');
    ok('a task without a phase is allowed', tasks.find((t) => t.id === t3.id).phaseId === undefined || tasks.find((t) => t.id === t3.id).phaseId === null);
    await fails('a phase of another project is refused', () => tasksService.createTask({ name: 'X', projectId: 'P2', phaseId: a.id }, 'o1', 'A'), 'another project', 400);
    await fails('an unknown phase is refused', () => tasksService.createTask({ name: 'X', projectId: 'P1', phaseId: 'nope' }, 'o1', 'A'), 'Phase not found', 400);
    await fails('a phase of another organization is refused', () => tasksService.createTask({ name: 'X', projectId: 'P1', phaseId: 'HX' }, 'o1', 'A'), 'Phase not found', 400);

    const moved = await tasksService.updateTask(t3.id, { phaseId: b.id });
    ok('a task can be moved into a phase', tasks.find((t) => t.id === t3.id).phaseId === b.id && moved.phase.name === 'Design Development');
    await tasksService.updateTask(t3.id, { name: 'Renamed' });
    ok('not sending the phase leaves it as it is', tasks.find((t) => t.id === t3.id).phaseId === b.id);
    await tasksService.updateTask(t3.id, { phaseId: '' });
    ok('an empty phase clears it', tasks.find((t) => t.id === t3.id).phaseId === null);
    await fails('moving a task into a phase of another project', async () => { const other = await svc.createPhase('o1', { projectId: 'P2', name: 'Other project phase' }); await tasksService.updateTask(t3.id, { phaseId: other.id }); }, 'another project', 400);

    // ---- progress per phase ----
    const stats = await svc.listPhases('o1', 'P1', { role: 'MANAGER' });
    const stat = (id) => stats.phases.find((p) => p.id === id);
    ok('task count and progress of a phase', stat(a.id).taskCount === 2 && stat(a.id).doneCount === 1 && stat(a.id).progress === 50);
    ok('a phase with no task has 0 progress', stat(b.id).taskCount === 0 && stat(b.id).progress === 0);
    ok('tasks without a phase are counted separately', stats.noPhase.taskCount === 1 && stats.noPhase.doneCount === 0);

    // ---- who may look ----
    tasks.push({ id: 'TE', projectId: 'P2', organizationId: 'o1', employeeId: 'E2', status: 'BACKLOG', phaseId: null });
    ok('an assigned employee can look', (await svc.listPhases('o1', 'P1', { role: 'EMPLOYEE', employeeId: 'E1' })).phases.length === 3);
    ok('an employee with a task in the project can look', (await svc.listPhases('o1', 'P2', { role: 'EMPLOYEE', employeeId: 'E2' })).phases.length === 1);
    await fails('an employee not on the project cannot look', () => svc.listPhases('o1', 'P1', { role: 'EMPLOYEE', employeeId: 'E9' }), 'not on this project', 403);
    await fails('an employee without an id cannot look', () => svc.listPhases('o1', 'P1', { role: 'EMPLOYEE' }), 'not on this project', 403);
    await fails('another organization project', () => svc.listPhases('o1', 'PX', { role: 'ADMIN' }), 'Project not found', 404);

    // ---- delete keeps the tasks ----
    await svc.deletePhase('o1', a.id);
    ok('phase removed', !phases.some((p) => p.id === a.id));
    ok('its tasks are kept and go to No phase', tasks.filter((t) => ['T1', t1.id, t2.id].includes(t.id)).every((t) => t.phaseId === null));
    await fails('deleting twice', () => svc.deletePhase('o1', a.id), 'not found', 404);

    // ---- templates ----
    const tpl = await svc.createTemplate('o1', {
        name: 'Architecture Villa', description: 'Standard villa job',
        phases: [
            { name: 'Schematic Design', plannedHours: 80, tasks: ['Initial Floor Plan', 'Concept Design', ' 3D Layout ', ''] },
            { name: 'Design Development', tasks: ['Structural Design', 'Interior Design', 'Material Selection'] },
            { name: 'Construction Documents', tasks: ['Final Drawings', 'Documentation'] },
        ]
    });
    ok('template saved with its phases in order', tpl.phases.map((p) => p.name).join() === 'Schematic Design,Design Development,Construction Documents');
    ok('task names are cleaned (trimmed, blanks dropped)', tpl.phases[0].tasks.join('|') === 'Initial Floor Plan|Concept Design|3D Layout');
    ok('planned hours kept in a template', tpl.phases[0].plannedHours === 80 && tpl.phases[1].plannedHours === null);
    await fails('template needs a name', () => svc.createTemplate('o1', { name: ' ', phases: [{ name: 'A' }] }), 'Template name', 400);
    await fails('template needs a phase', () => svc.createTemplate('o1', { name: 'T', phases: [] }), 'at least one phase', 400);
    await fails('template phase needs a name', () => svc.createTemplate('o1', { name: 'T', phases: [{ name: ' ' }] }), 'needs a name', 400);
    await fails('too many phases', () => svc.createTemplate('o1', { name: 'T', phases: Array.from({ length: 31 }, (_, i) => ({ name: 'P' + i })) }), 'at most 30', 400);
    await fails('bad planned hours in a template', () => svc.createTemplate('o1', { name: 'T', phases: [{ name: 'A', plannedHours: -2 }] }), 'more than 0', 400);

    const updTpl = await svc.updateTemplate('o1', tpl.id, { name: 'Villa v2', phases: [{ name: 'Only phase', tasks: ['One'] }] });
    ok('template edit replaces the phases', updTpl.name === 'Villa v2' && updTpl.phases.length === 1 && templatePhases.filter((p) => p.templateId === tpl.id).length === 1);
    await svc.updateTemplate('o1', tpl.id, { name: 'Architecture Villa', phases: tpl.phases.map((p) => ({ name: p.name, plannedHours: p.plannedHours, tasks: p.tasks })) });
    ok('list shows the templates', (await svc.listTemplates('o1')).length === 1 && (await svc.listTemplates('o2')).length === 0);
    await fails('another organization template is not found', () => svc.updateTemplate('o2', tpl.id, { name: 'x', phases: [{ name: 'A' }] }), 'not found', 404);

    // ---- apply a template to a project ----
    const before = phases.filter((p) => p.projectId === 'P2').length;
    const applied = await svc.applyTemplate('o1', { projectId: 'P2', templateId: tpl.id });
    ok('three phases and eight tasks are created', applied.phases.length === 3 && applied.tasks.length === 8);
    ok('phases are added after the existing ones', applied.phases.map((p) => p.sortOrder).join() === [before, before + 1, before + 2].join());
    ok('each task sits in the right phase', applied.tasks.filter((t) => t.phaseId === applied.phases[0].id).map((t) => t.name).join() === 'Initial Floor Plan,Concept Design,3D Layout');
    ok('new tasks start in backlog and are tied to the project', applied.tasks.every((t) => t.status === 'BACKLOG' && t.projectId === 'P2' && t.organizationId === 'o1'));
    ok('planned hours come from the template', applied.phases[0].plannedHours === 80);
    ok('board history records the new tasks', history.filter((h) => applied.tasks.some((t) => t.id === h.taskId)).length === 8);
    await fails('unknown template', () => svc.applyTemplate('o1', { projectId: 'P2', templateId: 'nope' }), 'Template not found', 404);
    await fails('no template chosen', () => svc.applyTemplate('o1', { projectId: 'P2' }), 'Choose a template', 400);
    await fails('project of another organization', () => svc.applyTemplate('o1', { projectId: 'PX', templateId: tpl.id }), 'Project not found', 404);
    await fails('template of another organization', () => svc.applyTemplate('o2', { projectId: 'PX', templateId: tpl.id }), 'Template not found', 404);

    // ---- new project from a template ----
    const made = await projectsService.createProject({ name: 'New Villa', templateId: tpl.id }, 'o1');
    ok('a new project gets the template phases and tasks', made.phases.length === 3 && made.tasks === 8);
    ok('the phases belong to the new project', phases.filter((p) => p.projectId === made.id).length === 3);
    const plain = await projectsService.createProject({ name: 'Plain project' }, 'o1');
    ok('a project without a template has no phases', plain.phases.length === 0 && plain.tasks === 0);
    await fails('a project with an unknown template is refused', () => projectsService.createProject({ name: 'Bad', templateId: 'nope' }, 'o1'), 'Template not found', 404);

    // ---- new project with phases typed in the form ----
    const inline = await projectsService.createProject({ name: 'Inline Villa', phases: [
        { name: 'Schematic Design', plannedHours: 40, tasks: ['Floor Plan', ' Concept ', ''] },
        { name: '', tasks: [] },
        { name: 'Design Development', tasks: ['Structural'] },
        { name: 'Empty phase' }
    ] }, 'o1');
    ok('inline phases are created (blank row ignored)', inline.phases.length === 3 && inline.tasks === 3);
    ok('inline phases keep the typed order', phases.filter((p) => p.projectId === inline.id).sort((a, b) => a.sortOrder - b.sortOrder).map((p) => p.name).join() === 'Schematic Design,Design Development,Empty phase');
    ok('inline tasks are trimmed and in the right phase', tasks.filter((t) => t.projectId === inline.id && t.phaseId === inline.phases[0].id).map((t) => t.name).join() === 'Floor Plan,Concept');
    await fails('inline phase with tasks but no name', () => projectsService.createProject({ name: 'Bad2', phases: [{ name: '', tasks: ['x'] }] }, 'o1'), 'Every phase needs a name', 400);
    await fails('too many inline phases', () => projectsService.createProject({ name: 'Bad3', phases: Array.from({ length: 31 }, (_, i) => ({ name: 'P' + i })) }, 'o1'), 'at most 30', 400);
    await fails('phases must be a list', () => projectsService.createProject({ name: 'Bad4', phases: 'abc' }, 'o1'), 'Phases must be a list', 400);

    // ---- delete a template ----
    await svc.deleteTemplate('o1', tpl.id);
    ok('template deleted, projects made from it are untouched', (await svc.listTemplates('o1')).length === 0 && phases.filter((p) => p.projectId === made.id).length === 3);

    console.log(`${pass} passed, ${failN} failed`);
    process.exit(failN ? 1 : 0);
})();
