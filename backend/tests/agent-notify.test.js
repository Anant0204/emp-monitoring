// Agent notifications: pending agent -> admin, approve/reject -> employee, idle alert -> saved notification.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

let rows = [], failCreate = false;
stub('config/db', {
    notification: {
        findFirst: async ({ where }) => rows.find(r => r.unread && r.organizationId === where.organizationId && r.metadata.includes(where.metadata.contains)) || null,
        create: async ({ data }) => {
            if (failCreate) throw new Error('db down');
            const row = { id: 'n' + (rows.length + 1), unread: true, ...data };
            rows.push(row);
            return row;
        }
    }
});
const emitted = [], roomEmits = [];
stub('socket/server', {
    emitToManagers: (org, ev, data) => emitted.push({ org, ev, data }),
    getIO: () => ({ to: (room) => ({ emit: (ev, data) => roomEmits.push({ room, ev, data }) }) })
});
const { notifyAgentPending, notifyAgentDecision, notifyIdleAlert } = require(root + 'modules/agent/agent.notify');

(async () => {
    const n = await notifyAgentPending({ organizationId: 'o1', agentId: 'a1', employeeId: 'e1', employeeName: 'Emily' });
    check('pending creates a row', rows.length === 1 && n.title === 'New agent waiting for approval');
    check('pending is not targeted at the employee', n.targetUserId === undefined || n.targetUserId === null);
    check('pending is marked staff-only', JSON.parse(n.metadata).audience === 'staff');
    check('pending metadata has employeeId for manager scope', JSON.parse(n.metadata).employeeId === 'e1');
    check('pending pushed to managers live', emitted.length === 1 && emitted[0].ev === 'notification:new' && emitted[0].org === 'o1');
    check('pending links to agents page', n.link === '/admin/agents');

    const again = await notifyAgentPending({ organizationId: 'o1', agentId: 'a1', employeeId: 'e1', employeeName: 'Emily' });
    check('same agent re-registering does not duplicate', again === null && rows.length === 1);
    await notifyAgentPending({ organizationId: 'o1', agentId: 'a2', employeeId: 'e2', employeeName: 'Santa' });
    check('different agent gets its own row', rows.length === 2);

    const ok = await notifyAgentDecision({ organizationId: 'o1', employeeId: 'e1', status: 'active' });
    check('approve row targets the employee', ok.targetUserId === 'e1' && ok.title === 'Device approved' && ok.type === 'success');
    check('approve pushed to employee room', roomEmits.some(r => r.room === 'employee_e1' && r.ev === 'notification:new'));
    const bad = await notifyAgentDecision({ organizationId: 'o1', employeeId: 'e1', status: 'rejected' });
    check('reject row is a warning', bad.title === 'Device rejected' && bad.type === 'warning');
    const none = await notifyAgentDecision({ organizationId: 'o1', employeeId: 'e1', status: 'pending' });
    check('pending status makes no decision row', none === null);

    const idle = await notifyIdleAlert({ organizationId: 'o1', employeeId: 'e1', message: 'You have been inactive for 5 minutes.', alertId: 'al1' });
    check('idle row is addressed to the idle employee', idle.targetUserId === 'e1' && idle.description.includes('inactive for 5') && idle.type === 'warning');
    check('idle row is marked idle (hidden from admin/manager)', JSON.parse(idle.metadata).event === 'idle' && JSON.parse(idle.metadata).alertId === 'al1');
    check('idle pushed to that employee only', roomEmits.some(r => r.room === 'employee_e1' && r.data.id === idle.id) && !emitted.some(e => e.data.id === idle.id));

    failCreate = true;
    const before = rows.length;
    const f1 = await notifyAgentPending({ organizationId: 'o1', agentId: 'a9', employeeId: 'e9', employeeName: 'X' });
    const f2 = await notifyAgentDecision({ organizationId: 'o1', employeeId: 'e1', status: 'active' });
    const f3 = await notifyIdleAlert({ organizationId: 'o1', employeeId: 'e1', message: 'm' });
    check('db failure never throws', f1 === null && f2 === null && f3 === null && rows.length === before);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
