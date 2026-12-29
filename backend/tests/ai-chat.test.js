// AI chat with a fake OpenAI client: no network, no key, no cost.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const employees = [
    { id: 'e1', fullName: 'Asha', role: 'EMPLOYEE', status: 'ACTIVE', organizationId: 'o1', dailyRate: 999, payRateType: 'DAILY' },
    { id: 'x1', fullName: 'Outsider', role: 'EMPLOYEE', status: 'ACTIVE', organizationId: 'o2', hourlyRate: 1, payRateType: 'HOURLY' }
];
const projects = [
    { id: 'p1', name: 'Villa', organizationId: 'o1' },
    { id: 'p2', name: 'Villa Annex', organizationId: 'o1' },
    { id: 'p3', name: 'Tower', organizationId: 'o1' },
    { id: 'p9', name: 'Secret', organizationId: 'o2' }
];
let costCalls = [];
let settings, logs, metricCalls;
const reset = (extra = {}) => { settings = { enabled: true, ...extra }; logs = []; metricCalls = []; };
stub('config/db', {
    aiSetting: { findUnique: async () => settings },
    aiUsageLog: {
        count: async () => logs.filter(l => l.status !== 'FAILED').length,
        create: async ({ data }) => { const log = { id: 'l' + logs.length, ...data }; logs.push(log); return log; },
        update: async ({ where, data }) => Object.assign(logs.find(l => l.id === where.id), data)
    },
    employee: {
        findFirst: async ({ where }) => employees.find(e => e.id === where.id && e.organizationId === where.organizationId) || null,
        findMany: async ({ where }) => employees.filter(e => e.organizationId === where.organizationId)
    },
    team: { findFirst: async () => null, findMany: async () => [] },
    project: { findMany: async ({ where }) => projects.filter(p => p.organizationId === where.organizationId) }
});
stub('modules/time-cost/timeCost.service', {
    summary: async (organizationId, query) => { costCalls.push({ fn: 'summary', organizationId, query }); return { from: '2026-01-01', to: '2026-01-31', currency: 'INR', totals: {}, projects: [{ name: 'Villa', trackedHours: 12, labourCost: 4321 }], waitingApprovalHours: 2 }; },
    project: async (organizationId, id, query) => { costCalls.push({ fn: 'project', organizationId, id, query }); return { currency: 'INR', project: { id, name: 'Villa' }, totals: { labourCost: 4321 }, phases: [{ name: 'Design', trackedHours: 5 }], people: [] }; }
});
stub('modules/dashboard/dashboard.service', {
    calculateMetrics: async (organizationId, employeeId) => {
        metricCalls.push({ organizationId, employeeId });
        return { utilization: 75, rawSeconds: { workTime: 14400, productiveTime: 10800, idleTime: 3600 } };
    }
});

const { ask } = require(path.join(root, 'modules/ai/ai.chat'));
const tools = require(path.join(root, 'modules/ai/ai.tools'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
const failure = async (p) => { try { await p; return null; } catch (e) { return e; } };

const call = (name, args) => ({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 't' + Math.random(), type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }], usage: { prompt_tokens: 100, completion_tokens: 10 } });
const say = (content) => ({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 200, completion_tokens: 20 } });
const fake = (...replies) => {
    const requests = [];
    return { requests, chat: { completions: { create: async (body) => { requests.push(JSON.parse(JSON.stringify(body))); const next = replies.shift(); if (next instanceof Error) throw next; return next; } } } };
};
const question = { organizationId: 'o1', employeeId: 'admin1', message: 'How was Asha today?' };
const toolOutput = (client) => client.requests[1].messages.filter(m => m.role === 'tool').map(m => m.content).join(' ');

(async () => {
    reset();
    let client = fake(call('get_productivity_summary', { employeeId: 'e1' }), say('Asha was 75% productive.'));
    const result = await ask(question, client);
    check('answer is returned', result.answer === 'Asha was 75% productive.');
    check('chart comes from backend numbers', result.charts.length === 1 && result.charts[0].items[0].value === 3);
    check('data is read for own organization', metricCalls[0].organizationId === 'o1' && metricCalls[0].employeeId === 'e1');
    check('usage and tokens are saved', logs[0].status === 'SUCCESS' && logs[0].inputTokens === 300 && logs[0].outputTokens === 30);
    const names = client.requests[0].tools.map(t => t.function.name);
    check('sensitive tools are not offered by default', !names.includes('get_pay_and_budgets') && !names.includes('get_work_locations'));

    reset();
    client = fake(call('get_productivity_summary', { employeeId: 'x1' }), say('Not found.'));
    await ask(question, client);
    check('another organization is not readable', metricCalls.length === 0 && /Employee not found/.test(toolOutput(client)) && !/Outsider/.test(toolOutput(client)));

    reset();
    client = fake(call('get_pay_and_budgets', {}), say('Not allowed.'));
    await ask(question, client);
    check('switched-off data is refused even if asked for', /not allowed/.test(toolOutput(client)) && !/999/.test(toolOutput(client)));

    reset({ allowPayroll: true });
    client = fake(call('get_pay_and_budgets', {}), say('Done.'));
    await ask(question, client);
    check('switched-on data is readable, own organization only', /999/.test(toolOutput(client)) && !/Outsider/.test(toolOutput(client)));

    reset();
    costCalls = [];
    client = fake(call('get_project_time_and_cost', { projectName: 'tower' }), say('Not allowed.'));
    await ask(question, client);
    check('project cost is not offered or readable while payroll is off', !client.requests[0].tools.some(t => t.function.name === 'get_project_time_and_cost') && costCalls.length === 0 && !/4321/.test(toolOutput(client)));

    reset({ allowPayroll: true });
    costCalls = [];
    client = fake(call('get_project_time_and_cost', { projectName: 'TOWER', startDate: '2026-01-01', endDate: '2026-01-31' }), say('Done.'));
    await ask(question, client);
    check('project found by name, any capitals', costCalls.length === 1 && costCalls[0].fn === 'project' && costCalls[0].id === 'p3' && costCalls[0].organizationId === 'o1');
    check('dates are passed on', costCalls[0].query.from === '2026-01-01' && costCalls[0].query.to === '2026-01-31');
    check('project cost reaches the answer', /4321/.test(toolOutput(client)));

    costCalls = [];
    client = fake(call('get_project_time_and_cost', { projectName: 'villa' }), say('Done.'));
    await ask(question, client);
    check('exact name wins over a partial match', costCalls.length === 1 && costCalls[0].id === 'p1');

    costCalls = [];
    client = fake(call('get_project_time_and_cost', { projectName: 'vil' }), say('Which one?'));
    await ask(question, client);
    check('several matches: asks instead of guessing', costCalls.length === 0 && /Villa Annex/.test(toolOutput(client)));

    costCalls = [];
    client = fake(call('get_project_time_and_cost', { projectName: 'Secret' }), say('None.'));
    await ask(question, client);
    check('project of another organization is not found', costCalls.length === 0 && /Project not found/.test(toolOutput(client)) && !/p9/.test(toolOutput(client)));

    costCalls = [];
    client = fake(call('get_project_time_and_cost', {}), say('Done.'));
    await ask(question, client);
    check('no project name gives the all projects summary', costCalls.length === 1 && costCalls[0].fn === 'summary' && /waitingApprovalHours/.test(toolOutput(client)));

    reset({ enabled: false });
    client = fake(say('x'));
    check('turned off means no AI call', (await failure(ask(question, client)))?.statusCode === 403 && client.requests.length === 0);

    reset({ dailyQuestionLimit: 1 });
    await ask(question, fake(say('one')));
    check('daily limit stops the next question', (await failure(ask(question, fake(say('two')))))?.statusCode === 429);

    reset({ dailyQuestionLimit: 1 });
    const bad = Object.assign(new Error('key sk-secret rejected'), { status: 401 });
    const error = await failure(ask(question, fake(bad)));
    check('bad key gives a clear safe message', /API key is not valid/.test(error.message) && !/sk-secret/.test(error.message));
    check('failed question does not use the limit', logs[0].status === 'FAILED' && (await failure(ask(question, fake(say('ok'))))) === null);

    reset();
    client = fake(...Array.from({ length: 4 }, () => call('list_people', {})), say('final'));
    await ask(question, client);
    check('tool rounds are limited', client.requests.length === 5 && client.requests[4].tool_choice === 'none');

    const range = tools.getRange({ startDate: '2020-01-01', endDate: '2026-01-31' });
    check('date range is capped', range.startDate === '2025-11-01' && range.endDate === '2026-01-31');

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
