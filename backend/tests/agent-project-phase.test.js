// Agent: project and phase chosen in the agent -> project time (in-memory DB, no network).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
process.env.JWT_SECRET = 'agent-project-phase-test';
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
const dotenv = require.resolve('dotenv');
require.cache[dotenv] = { id: dotenv, filename: dotenv, loaded: true, exports: { config: () => ({}) } };
const db = require('./helpers/memoryDb');
stub('config/db.js', db);
stub('socket/server.js', { getIO: () => null, updateSessionStatus: () => {} });
stub('utils/email.service.js', { sendMail: async () => ({ sent: true }), sendIdleAlertEmail: async () => {} });

const { recordAgentMinute } = require(root + 'modules/project-time/projectTime.recorder');
const agentController = require(root + 'modules/agent/agent.controller');

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };

(async () => {
    const add = async (m, list) => { for (const data of list) await db[m].create({ data }); };
    await add('organization', [{ id: 'o1', legalName: 'Studio', timeZone: 'UTC' }, { id: 'o2', legalName: 'Other', timeZone: 'UTC' }]);
    const person = (id, role, org = 'o1') => ({ id, fullName: id, email: `${id}@test.local`, role, organizationId: org, status: 'ACTIVE' });
    await add('employee', [person('admin', 'ADMIN'), person('ravi', 'EMPLOYEE'), person('outsider', 'EMPLOYEE', 'o2')]);
    await add('project', [
        { id: 'villa', name: 'Villa', organizationId: 'o1' }, { id: 'office', name: 'Office', organizationId: 'o1' },
        { id: 'tower', name: 'Tower', organizationId: 'o1' }, { id: 'far', name: 'Far', organizationId: 'o2' },
    ]);
    await add('projectAssignment', [{ projectId: 'villa', employeeId: 'ravi' }, { projectId: 'tower', employeeId: 'ravi' }]);
    await add('phase', [
        { id: 'concept', name: 'Concept', projectId: 'villa', organizationId: 'o1', sortOrder: 0 },
        { id: 'schematic', name: 'Schematic', projectId: 'villa', organizationId: 'o1', sortOrder: 1 },
        { id: 'tphase', name: 'Tower phase', projectId: 'tower', organizationId: 'o1', sortOrder: 0 },
    ]);
    await add('task', [{ id: 'plan', name: 'Plan', projectId: 'villa', phaseId: 'schematic', employeeId: 'ravi', organizationId: 'o1' }]);

    const minute = (time, extra = {}) => recordAgentMinute({ organizationId: 'o1', employeeId: 'ravi', at: `2026-03-02T${time}Z`, ...extra });
    const entries = () => db.projectTimeEntry.findMany({ where: { employeeId: 'ravi' }, orderBy: { startTime: 'asc' } });
    const wipe = () => db.projectTimeEntry.deleteMany({ where: {} });
    let list;

    // ---- The project list the agent gets ----
    const listFor = async (employeeId) => {
        let body;
        await agentController.getAgentProjects({ user: { employeeId } }, { status() { return this; }, json(b) { body = b; return this; } });
        return body;
    };
    let r = await listFor('ravi');
    check('list: only the person\'s own projects, with phases', r.success && r.data.map((p) => p.id).sort().join() === 'tower,villa'
        && r.data.find((p) => p.id === 'villa').phases.map((p) => p.name).join() === 'Concept,Schematic', r);
    r = await listFor('admin');
    check('list: an admin sees every project of the organization, not other organizations', r.data.map((p) => p.id).sort().join() === 'office,tower,villa', r);

    // ---- Time goes to the chosen project and phase ----
    for (const t of ['10:01:00', '10:02:00', '10:03:00']) await minute(t, { selectedProjectId: 'villa', selectedPhaseId: 'concept' });
    list = await entries();
    check('chosen project and phase get the time, one growing entry', list.length === 1 && list[0].projectId === 'villa' && list[0].phaseId === 'concept' && list[0].taskId === null && list[0].source === 'AGENT' && list[0].duration >= 118, list);
    await minute('10:04:00', { selectedProjectId: 'villa', selectedPhaseId: 'schematic' });
    list = await entries();
    check('changing the phase starts a new entry', list.length === 2 && list[1].phaseId === 'schematic', list);
    await minute('10:05:00', { selectedProjectId: 'villa', selectedPhaseId: 'schematic' });
    check('the same phase keeps growing the same entry', (await entries()).length === 2);
    await wipe();

    // ---- Wrong choices are ignored, never saved against someone else ----
    await minute('11:00:00', { selectedProjectId: 'office', selectedPhaseId: null });
    check('a project that is not the person\'s own is not saved', (await entries()).length === 0);
    await minute('11:01:00', { selectedProjectId: 'far' });
    check('a project of another organization is not saved', (await entries()).length === 0);
    await minute('11:02:00', { selectedProjectId: 'villa', selectedPhaseId: 'tphase' });
    list = await entries();
    check('a phase of another project is dropped, the project is kept', list.length === 1 && list[0].projectId === 'villa' && list[0].phaseId === null, list);
    await wipe();
    await minute('11:03:00', { selectedProjectId: 'office', projectId: 'villa' });
    list = await entries();
    check('a wrong choice falls back to the window title guess', list.length === 1 && list[0].projectId === 'villa', list);
    await wipe();

    // ---- Order: task, then chosen, then guessed ----
    await minute('12:00:00', { taskId: 'plan', selectedProjectId: 'tower', selectedPhaseId: 'tphase' });
    list = await entries();
    check('a chosen task wins over a chosen project and phase', list.length === 1 && list[0].projectId === 'villa' && list[0].phaseId === 'schematic' && list[0].taskId === 'plan', list);
    await wipe();
    await minute('12:10:00', { selectedProjectId: 'tower', selectedPhaseId: 'tphase', projectId: 'villa' });
    list = await entries();
    check('a chosen project wins over the window title guess', list.length === 1 && list[0].projectId === 'tower' && list[0].phaseId === 'tphase', list);
    await wipe();
    await minute('12:20:00', { projectId: 'villa' });
    check('nothing chosen: the window title guess still works', (await entries())[0]?.projectId === 'villa');
    await wipe();

    // ---- Admin may choose any project of the organization ----
    await recordAgentMinute({ organizationId: 'o1', employeeId: 'admin', at: '2026-03-02T13:00:00Z', selectedProjectId: 'office', isAdmin: true });
    check('an admin can choose any project', (await db.projectTimeEntry.findMany({ where: { employeeId: 'admin' } }))[0]?.projectId === 'office');
    await recordAgentMinute({ organizationId: 'o1', employeeId: 'admin', at: '2026-03-02T13:05:00Z', selectedProjectId: 'far', isAdmin: true });
    check('an admin cannot reach another organization', (await db.projectTimeEntry.findMany({ where: { employeeId: 'admin' } })).length === 1);

    console.log(`${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
})();
