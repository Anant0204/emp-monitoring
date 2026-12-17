// Automatic AI summary with a fake OpenAI client.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let ai, summary, logs;
const reset = (frequency = 'DAILY', enabled = true) => {
    ai = { enabled };
    summary = { organizationId: 'o1', frequency, lastRunKey: '' };
    logs = [];
};
stub('config/db', {
    aiSetting: { findUnique: async () => ai },
    aiSummarySetting: {
        findUnique: async () => summary,
        findMany: async () => (['DAILY', 'WEEKLY'].includes(summary.frequency) ? [summary] : []),
        updateMany: async ({ where, data }) => {
            if (summary.lastRunKey === where.lastRunKey.not) return { count: 0 };
            Object.assign(summary, data);
            return { count: 1 };
        },
        upsert: async ({ update }) => Object.assign(summary, update)
    },
    aiUsageLog: {
        count: async () => 0,
        create: async ({ data }) => { const log = { id: 'l' + logs.length, createdAt: new Date(), ...data }; logs.push(log); return log; },
        update: async ({ where, data }) => Object.assign(logs.find(l => l.id === where.id), data),
        findFirst: async () => [...logs].reverse().find(l => l.employeeId === 'auto-summary' && l.status === 'SUCCESS') || null
    },
    organization: { findUnique: async () => ({ timeZone: 'Asia/Kolkata' }) }
});

const service = require(path.join(root, 'modules/ai/ai.summary'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };
let calls = 0;
const client = { chat: { completions: { create: async () => { calls += 1; return { choices: [{ message: { content: 'Good day.' } }], usage: {} }; } } } };
const broken = { chat: { completions: { create: async () => { calls += 1; throw Object.assign(new Error('x'), { status: 429 }); } } } };
const at = (iso) => new Date(iso);

(async () => {
    const daily = service.periodFor('DAILY', '2026-01-01');
    check('daily covers yesterday', daily.startDate === '2025-12-31' && daily.endDate === '2025-12-31');
    const weekly = service.periodFor('WEEKLY', '2026-01-08');
    check('weekly covers last Monday to Sunday', weekly.startDate === '2025-12-29' && weekly.endDate === '2026-01-04');
    check('organization time zone is used', service.localNow('Asia/Kolkata', at('2026-01-05T20:00:00Z')).today === '2026-01-06');

    reset('OFF'); calls = 0;
    await service.runDue(at('2026-01-05T05:00:00Z'), client);
    check('off creates nothing', calls === 0);

    reset('DAILY', false);
    await service.runDue(at('2026-01-05T05:00:00Z'), client);
    check('AI switched off creates nothing', calls === 0 && summary.lastRunKey === '');

    reset();
    await service.runDue(at('2026-01-05T01:00:00Z'), client);
    check('waits until 8 AM', calls === 0);
    await service.runDue(at('2026-01-05T05:00:00Z'), client);
    await service.runDue(at('2026-01-05T06:00:00Z'), client);
    check('one summary per day', calls === 1 && logs[0].question === 'Daily summary: 2026-01-04');
    await service.runDue(at('2026-01-06T05:00:00Z'), client);
    check('next day creates the next one', calls === 2);

    const saved = await service.getSummary('o1');
    check('latest summary is returned', saved.frequency === 'DAILY' && saved.latest.text === 'Good day.' && /2026-01-05/.test(saved.latest.title));

    reset(); calls = 0;
    await service.runDue(at('2026-01-05T05:00:00Z'), broken);
    await service.runDue(at('2026-01-05T06:00:00Z'), broken);
    check('a failure does not crash or repeat', calls === 1 && logs[0].status === 'FAILED');

    reset('WEEKLY'); calls = 0;
    const result = await service.generateNow('o1', client);
    check('generate now works', calls === 1 && /^Weekly summary/.test(result.latest.title) && summary.lastRunKey === '');

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
