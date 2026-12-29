// Agent approval: a new agent starts pending; heartbeat / activity never override pending or rejected.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let agents;
const match = (a, w = {}) => Object.entries(w).every(([k, v]) => {
    if (v && typeof v === 'object' && v.notIn) return !v.notIn.includes(a[k]);
    return a[k] === v;
});
const find = (w) => agents.find(a => match(a, w));
const db = {
    employee: { findUnique: async () => ({ id: 'e1', organizationId: 'o1', status: 'ACTIVE' }) },
    agent: {
        findUnique: async ({ where }) => {
            const a = find(where);
            return a ? { ...a, employee: { id: a.employeeId, organizationId: 'o1', status: 'ACTIVE' } } : null;
        },
        upsert: async ({ where, update, create }) => {
            const a = find(where);
            if (a) { Object.assign(a, update); return { ...a }; }
            const n = { id: 'a' + (agents.length + 1), ...create };
            agents.push(n);
            return { ...n };
        },
        update: async ({ where, data }) => { const a = find(where); Object.assign(a, data); return { ...a }; },
        updateMany: async ({ where, data }) => { const hit = agents.filter(a => match(a, where)); hit.forEach(a => Object.assign(a, data)); return { count: hit.length }; }
    }
};
stub('config/db.js', db);
stub('modules/attendance/attendance.service.js', {});
stub('utils/imageStorage.js', { uploadImageBuffer: async () => '' });
stub('utils/resolveAppActivityForOrg.js', { resolveAppActivityForOrg: async () => ({}) });
stub('utils/upsertAppUsageLog.js', { upsertAppUsageLog: async () => ({}) });
stub('utils/attendanceSession.js', { onAgentPulse: async () => {}, processStaleAttendanceForEmployee: async () => {} });

const service = require(root + 'modules/agent/agent.service.js');

let pass = 0, fail = 0;
const check = (name, ok) => { if (ok) pass++; else { fail++; console.log('FAIL', name); } };

(async () => {
    agents = [];
    const a1 = await service.registerAgent('e1', 'D1', {});
    check('new agent starts pending', a1.status === 'pending');

    const again = await service.registerAgent('e1', 'D1', {});
    check('registering again keeps pending', again.status === 'pending');

    await service.heartbeat('D1');
    check('heartbeat does not approve a pending agent', agents[0].status === 'pending');

    await service.updateAgentStatus('a1', 'active');
    check('admin approve makes it active', agents[0].status === 'active');

    await service.registerAgent('e1', 'D1', {});
    check('registering again keeps active', agents[0].status === 'active');

    await service.updateAgentStatus('a1', 'rejected');
    await service.heartbeat('D1');
    check('heartbeat does not re-activate a rejected agent', agents[0].status === 'rejected');

    await service.registerAgent('e1', 'D1', {});
    check('registering again keeps rejected', agents[0].status === 'rejected');

    await service.updateAgentStatus('a1', 'active');
    check('rejected agent can be approved later', agents[0].status === 'active');

    agents[0].status = 'inactive';
    await service.heartbeat('D1');
    check('deactivated (inactive) agent becomes active on heartbeat as before', agents[0].status === 'inactive' ? false : agents[0].status === 'active');

    agents[0].status = 'inactive';
    await service.registerAgent('e1', 'D1', {});
    check('inactive agent becomes active on re-register as before', agents[0].status === 'active');

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
