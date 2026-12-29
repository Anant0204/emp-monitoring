process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const people = {
    m1: { organizationId: 'o1', role: 'MANAGER', status: 'ACTIVE' },
    e1: { organizationId: 'o1', role: 'EMPLOYEE', status: 'ACTIVE' },
    x1: { organizationId: 'o2', role: 'MANAGER', status: 'ACTIVE' },
    d1: { organizationId: 'o1', role: 'MANAGER', status: 'DEACTIVATED' }
};
let saved;
let existing = { organizationId: 'o1', startDate: null, dueDate: null, managerId: null };
const full = () => ({ id: 'p1', name: 'P', organizationId: 'o1', assignments: [], tasks: [], timeLogs: [], _count: { tasks: 0 }, budget: 0, status: 'ACTIVE', ...saved });
const prisma = {
    employee: { findUnique: async ({ where }) => people[where.id] || null },
    project: {
        create: async ({ data }) => { saved = data; return { id: 'p1', status: 'ACTIVE', ...data }; },
        update: async ({ data }) => { saved = data; return {}; },
        findUnique: async ({ select }) => (select ? existing : full())
    },
    projectAssignment: { createMany: async () => {}, deleteMany: async () => {} },
    projectTimeEntry: { groupBy: async () => [] },
    $transaction: async (fn) => fn(prisma)
};
stub('config/db', prisma);
stub('socket/server', { getIO: () => null });
const projects = require(path.join(root, 'modules/projects/projects.service'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const error = async (p) => { try { await p; return null; } catch (e) { return e; } };
const rejected = async (p) => (await error(p))?.statusCode === 400;

(async () => {
    const created = await projects.createProject({ name: 'P', clientName: '  ABC  ', status: 'PLANNED', startDate: '2026-01-01', dueDate: '2026-02-01', managerId: 'm1' }, 'o1');
    check('create saves all new fields', saved.clientName === 'ABC' && saved.status === 'PLANNED' && saved.managerId === 'm1' && saved.dueDate instanceof Date);
    check('create returns new fields', created.clientName === 'ABC' && created.managerId === 'm1');
    await projects.createProject({ name: 'Plain' }, 'o1');
    check('create works without new fields', !('clientName' in saved) && !('status' in saved));
    check('unknown status rejected', await rejected(projects.createProject({ name: 'P', status: 'DONE' }, 'o1')));
    check('deadline before start rejected', await rejected(projects.createProject({ name: 'P', startDate: '2026-03-01', dueDate: '2026-02-01' }, 'o1')));
    check('employee as manager rejected', await rejected(projects.createProject({ name: 'P', managerId: 'e1' }, 'o1')));
    check('other organization manager rejected', await rejected(projects.createProject({ name: 'P', managerId: 'x1' }, 'o1')));
    check('deactivated manager rejected', await rejected(projects.createProject({ name: 'P', managerId: 'd1' }, 'o1')));

    await projects.updateProject('p1', { name: 'Renamed' });
    check('name-only edit keeps new fields', !('clientName' in saved) && !('managerId' in saved) && !('dueDate' in saved));
    await projects.updateProject('p1', { name: 'P', clientName: '', dueDate: '', managerId: '' });
    check('empty values clear fields', saved.clientName === null && saved.dueDate === null && saved.managerId === null);
    existing = { ...existing, startDate: new Date('2026-03-01'), managerId: 'd1' };
    check('deadline checked against saved start', await rejected(projects.updateProject('p1', { dueDate: '2026-02-01' })));
    check('unchanged manager does not block edit', (await error(projects.updateProject('p1', { name: 'P', managerId: 'd1' }))) === null);
    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
