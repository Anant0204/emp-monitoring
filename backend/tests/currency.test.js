// Organization currency: rate lookup, one-time conversion of every stored amount, all-or-nothing, admin only.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let db, failOn;
const fresh = () => ({
    org: { id: 'o1', currency: 'INR' },
    employees: [
        { id: 'e1', organizationId: 'o1', dailyRate: 1000 },
        { id: 'e2', organizationId: 'o1', dailyRate: 1234.5 },
        { id: 'e3', organizationId: 'o1', dailyRate: 0 },
        { id: 'x1', organizationId: 'o2', dailyRate: 777 }
    ],
    projects: [
        { id: 'p1', organizationId: 'o1', billableRate: 5000, budget: 1000000 },
        { id: 'p2', organizationId: 'o1', billableRate: 0, budget: 0 }
    ],
    entries: [
        { id: 'h1', organizationId: 'o1', costRate: 250 },
        { id: 'h2', organizationId: 'o1', costRate: null },
        { id: 'h3', organizationId: 'o2', costRate: 250 }
    ],
    invoices: [{ id: 'i1', organizationId: 'o1', amount: 50000, subtotal: 45000, taxAmount: 5000, discount: 0, currency: 'INR' }],
    invoiceItems: [{ id: 'it1', invoiceId: 'i1', rate: 500, amount: 45000 }],
    timesheets: [
        { id: 't1', organizationId: 'o1', totalPay: 8000 },
        { id: 't2', organizationId: 'o1', totalPay: 0 }
    ],
    changes: []
});
const where = (list, w = {}) => list.filter(r => Object.entries(w).every(([k, v]) => r[k] === v));
const table = (name) => ({
    findMany: async ({ where: w } = {}) => where(db[name], w).map(r => ({ ...r })),
    count: async ({ where: w } = {}) => where(db[name], w).length,
    update: async ({ where: w, data }) => {
        if (failOn === name) throw new Error('disk full');
        Object.assign(db[name].find(r => r.id === w.id), data);
    }
});
const tx = {
    organization: {
        findUnique: async () => ({ ...db.org }),
        update: async ({ data }) => Object.assign(db.org, data)
    },
    employee: table('employees'),
    project: table('projects'),
    projectTimeEntry: {
        updateMany: async ({ where: w, data }) => db.entries
            .filter(e => e.organizationId === w.organizationId && e.costRate !== null)
            .forEach(e => { e.costRate *= data.costRate.multiply; })
    },
    invoice: table('invoices'),
    invoiceItem: table('invoiceItems'),
    timesheet: table('timesheets'),
    currencyChange: {
        create: async ({ data }) => { db.changes.push({ id: 'c' + db.changes.length, createdAt: new Date(), ...data }); },
        findMany: async () => db.changes.slice().reverse()
    }
};
stub('config/db', {
    ...tx,
    // all or nothing: undo everything when the work throws
    $transaction: async (work) => {
        const snapshot = JSON.stringify(db);
        try { return await work(tx); } catch (e) { db = JSON.parse(snapshot); throw e; }
    }
});
stub('socket/server', { getIO: () => null });

let rates, fetchCalls, fetchHook, apiBase = null;
globalThis.fetch = async (url) => {
    fetchCalls.push(url);
    if (fetchHook) await fetchHook();
    if (rates === null) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ result: 'success', rates, ...(apiBase ? { base_code: apiBase } : {}) }) };
};
const reset = () => { apiBase = null; db = fresh(); failOn = null; fetchCalls = []; fetchHook = null; rates = { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0095, AED: 0.044, SGD: 0.016 }; service.clearRateCache(); };

process.env.EXCHANGE_RATE_API_URL = 'https://rates.example/latest/{BASE}';
const service = require(path.join(root, 'modules/currency/currency.service'));
const controller = require(path.join(root, 'modules/currency/currency.controller'));
const money = require(path.join(root, 'utils/money'));
const invoiceService = require(path.join(root, 'modules/payroll/invoice.service'));

const call = async (fn, role, { body = {}, query = {} } = {}) => {
    const req = { user: { role, employeeId: null, organizationId: 'o1' }, body, query };
    let out;
    const res = { status(code) { this.code = code; return this; }, json(payload) { out = { code: this.code, ...payload }; return this; } };
    await controller[fn](req, res);
    return out;
};
const rejects = async (promise) => { try { await promise; return null; } catch (e) { return e; } };

let pass = 0, fail = 0;
const check = (name, ok, extra) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(extra)); };

(async () => {
    // --- money helper ---
    check('formats each currency with its own symbol', money.formatMoney(1234.5, 'INR') === '₹1,234.5' && money.formatMoney(1000, 'USD') === '$1,000' && /£1,000/.test(money.formatMoney(1000, 'GBP')));
    check('unknown or empty currency falls back to INR', money.formatMoney(5, 'XXX') === '₹5' && money.orgCurrency({}) === 'INR' && money.orgCurrency(null) === 'INR');
    check('rounding follows the currency decimals', money.roundMoney(14.814, 'USD') === 14.81 && money.roundMoney(14.815, 'USD') === 14.82 && money.roundMoney('x', 'USD') === 0);

    // --- settings ---
    reset();
    let r = await call('getSettings', 'EMPLOYEE');
    check('everyone can read the currency, without admin-only details', r.code === 200 && r.data.currency === 'INR' && !('supported' in r.data) && !('history' in r.data) && !('rateApiConfigured' in r.data), r);
    r = await call('getSettings', 'ADMIN');
    check('admin also gets history and rate-service status', r.data.history.length === 0 && r.data.rateApiConfigured === true, r);
    check('admin choices come from the rate service, with symbol and name', r.data.supportedFromService === true && r.data.supported.length === 6 && r.data.supported.find(c => c.code === 'USD').symbol === '$' && r.data.supported.find(c => c.code === 'USD').name === 'US Dollar', r);

    // --- the list is whatever the rate service lists (nothing typed in by hand) ---
    reset(); rates = { INR: 1, USD: 0.012, JPY: 1.8, KWD: 0.0037, ZZZ: 5, usd2: 9 };
    r = await call('getSettings', 'ADMIN');
    const codes = r.data.supported.map(c => c.code);
    check('any currency the service lists is offered, junk codes are not', codes.includes('JPY') && codes.includes('KWD') && codes.includes('INR') && !codes.includes('ZZZ') && codes.length === 4, codes);
    check('decimals come from the currency: yen 0, dinar 3, dollar 2', r.data.supported.find(c => c.code === 'JPY').decimals === 0 && r.data.supported.find(c => c.code === 'KWD').decimals === 3 && r.data.supported.find(c => c.code === 'USD').decimals === 2, r.data.supported);
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'JPY', confirm: true } });
    check('switching to yen rounds to whole yen', r.code === 200 && db.employees[0].dailyRate === 1800 && db.employees[1].dailyRate === 2222 && db.projects[0].billableRate === 9000, db.employees);
    reset(); rates = null;
    r = await call('getSettings', 'ADMIN');
    check('rate service down: admin still gets the short default list', r.code === 200 && r.data.supportedFromService === false && r.data.supported.length === 6, r);

    // --- preview ---
    reset();
    r = await call('preview', 'ADMIN', { query: { to: 'usd' } });
    check('preview gives the rate, an example and the counts', r.code === 200 && r.data.from === 'INR' && r.data.to === 'USD' && r.data.rate === 0.012 && r.data.example.to === 12 && r.data.counts.employees === 3 && r.data.counts.invoices === 1, r);
    check('rate URL is built from the base currency', fetchCalls[0] === 'https://rates.example/latest/INR', fetchCalls);
    await call('preview', 'ADMIN', { query: { to: 'EUR' } });
    check('rates are cached for the next call', fetchCalls.length === 1, fetchCalls);
    r = await call('preview', 'ADMIN', { query: { to: 'XYZ' } });
    check('unsupported currency is refused', r.code === 400, r);
    r = await call('preview', 'ADMIN', { query: { to: 'INR' } });
    check('switching to the current currency is refused', r.code === 409, r);
    check('preview changes nothing', db.org.currency === 'INR' && db.employees[0].dailyRate === 1000 && db.changes.length === 0);

    // --- the service answers for a fixed base (URL without {BASE}): rates are worked out from the answer ---
    reset(); apiBase = 'USD'; rates = { USD: 1, INR: 90, EUR: 0.92 };
    r = await call('preview', 'ADMIN', { query: { to: 'usd' } });
    check('INR to USD is 1/90 even when the service answers in USD (was 1 to 1)', r.code === 200 && Math.abs(r.data.rate - 1 / 90) < 1e-9 && r.data.example.to === 11.11, r);
    reset(); rates = { USD: 1, INR: 90, EUR: 0.92 };
    r = await call('preview', 'ADMIN', { query: { to: 'usd' } });
    check('same when the answer does not say its base', r.code === 200 && Math.abs(r.data.rate - 1 / 90) < 1e-9, r);
    reset(); apiBase = 'USD'; rates = { USD: 1, INR: 90, EUR: 0.92 }; db.org.currency = 'USD';
    r = await call('preview', 'ADMIN', { query: { to: 'inr' } });
    check('USD to INR is 90', r.code === 200 && r.data.rate === 90, r);
    reset(); apiBase = 'USD'; rates = { USD: 1, INR: 90 };
    await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('Emily-style round trip: 2000 INR -> USD is about 22 (not 2000)', Math.abs(db.employees[0].dailyRate - 1000 / 90) < 0.01, db.employees[0]);
    reset(); rates = { INR: 1, USD: 1 };
    r = await call('preview', 'ADMIN', { query: { to: 'usd' } });
    check('a 1 to 1 rate between two different currencies is refused', r.code === 503, r);
    reset(); db.employees[0].hourlyRate = 500;
    await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true, expectedRate: 0.012 } });
    check('employee hourly rate is converted too', db.employees[0].hourlyRate === 6, db.employees[0]);

    // --- the switch ---
    reset();
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD' } });
    check('switch without confirm is refused', r.code === 400 && db.org.currency === 'INR', r);
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true, expectedRate: 0.012 } });
    check('switch works', r.code === 200 && r.data.from === 'INR' && r.data.to === 'USD' && db.org.currency === 'USD', r);
    check('employee daily rates are converted and rounded to cents', db.employees[0].dailyRate === 12 && db.employees[1].dailyRate === 14.81 && db.employees[2].dailyRate === 0);
    check("another organization's data is untouched", db.employees[3].dailyRate === 777);
    check('project bill rate and budget are converted', db.projects[0].billableRate === 60 && db.projects[0].budget === 12000 && db.projects[1].budget === 0);
    check('saved hourly cost of project time is converted, only for this organization', Math.abs(db.entries[0].costRate - 3) < 1e-9 && db.entries[1].costRate === null && db.entries[2].costRate === 250, db.entries);
    check('invoice amount and currency are converted', db.invoices[0].amount === 600 && db.invoices[0].currency === 'USD');
    check('invoice subtotal, tax and item lines are converted too', db.invoices[0].subtotal === 540 && db.invoices[0].taxAmount === 60 && db.invoiceItems[0].rate === 6 && db.invoiceItems[0].amount === 540, db.invoiceItems);
    check('timesheet pay is converted', db.timesheets[0].totalPay === 96 && db.timesheets[1].totalPay === 0);
    check('the switch is logged with rate and counts', db.changes.length === 1 && db.changes[0].fromCurrency === 'INR' && db.changes[0].toCurrency === 'USD' && db.changes[0].rate === 0.012 && JSON.parse(db.changes[0].details).employees === 2, db.changes);
    check('a day of pay still adds up: 22 days at the new rate', Math.round(22 * db.employees[0].dailyRate * 100) / 100 === 264);
    r = await call('getSettings', 'ADMIN');
    check('settings now show USD and the history', r.data.currency === 'USD' && r.data.history.length === 1 && r.data.history[0].to === 'USD', r);

    // --- going back ---
    rates = { USD: 1, INR: 83.333333, EUR: 0.92 };
    service.clearRateCache();
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'INR', confirm: true } });
    check('switching back converts again with the new base rate', r.code === 200 && db.org.currency === 'INR' && db.employees[0].dailyRate === 1000 && db.projects[0].budget === 1000000 && db.invoices[0].currency === 'INR', db.employees[0]);

    // --- refusals and all-or-nothing ---
    reset();
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true, expectedRate: 0.0115 } });
    check('a rate that moved more than 0.5% since the preview is refused', r.code === 409 && db.org.currency === 'INR' && db.employees[0].dailyRate === 1000, r);

    reset(); rates = null;
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('rate service down: nothing is converted', r.code === 503 && db.org.currency === 'INR' && db.employees[0].dailyRate === 1000 && db.changes.length === 0, r);

    reset(); rates = { INR: 1, EUR: 0.011 };
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('no rate for the chosen currency: refused', r.code === 503 && db.org.currency === 'INR', r);

    reset(); rates = { INR: 1, USD: -2 };
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('a bad rate (zero or negative) is refused', r.code === 503 && db.org.currency === 'INR', r);

    const saved = process.env.EXCHANGE_RATE_API_URL;
    delete process.env.EXCHANGE_RATE_API_URL; reset();
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('no rate API set up: refused with a clear message', r.code === 503 && /not set up/.test(r.message) && db.org.currency === 'INR', r);
    r = await call('getSettings', 'ADMIN');
    check('settings tell the admin the rate API is not set up', r.data.rateApiConfigured === false, r);
    process.env.EXCHANGE_RATE_API_URL = saved;

    reset(); failOn = 'timesheets';
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('a failure half way rolls everything back', r.code === 500 && db.org.currency === 'INR' && db.employees[0].dailyRate === 1000 && db.projects[0].budget === 1000000 && db.invoices[0].currency === 'INR' && db.changes.length === 0, { r, org: db.org });

    reset();
    fetchHook = async () => { db.org.currency = 'EUR'; };
    r = await call('switchCurrency', 'ADMIN', { body: { to: 'USD', confirm: true } });
    check('someone else switching at the same time is detected', r.code === 409 && db.employees[0].dailyRate === 1000, r);

    // --- the rest of the backend follows the organization currency ---
    reset(); db.org.currency = 'USD';
    let created;
    require(path.join(root, 'config/db')).invoice = {
        findFirst: async () => null,
        findMany: async () => [],
        create: async ({ data }) => { created = data; return data; }
    };
    await invoiceService.createInvoice('o1', { clientName: 'Acme', amount: 100, currency: 'EUR' });
    check('a new invoice takes the organization currency (not what the request says)', created.currency === 'USD', created);

    // --- only an admin may preview or switch (checked on the real router) ---
    const router = require(path.join(root, 'modules/currency/currency.routes'));
    const layer = (p, m) => router.stack.find(l => l.route && l.route.path === p && l.route.methods[m]);
    const blocked = (l, role) => { let code; l.route.stack[0].handle({ user: { role } }, { status(c) { code = c; return { json() {} }; } }, () => { code = 'next'; }); return code; };
    check('preview and switch run an admin check first', layer('/preview', 'get').route.stack.length === 2 && layer('/switch', 'post').route.stack.length === 2);
    check('manager and employee are blocked from preview and switch', ['MANAGER', 'EMPLOYEE'].every(role => blocked(layer('/preview', 'get'), role) === 403 && blocked(layer('/switch', 'post'), role) === 403));
    check('admin passes the check', blocked(layer('/switch', 'post'), 'ADMIN') === 'next');
    check('reading the currency has no admin check', layer('/', 'get').route.stack.length === 1);

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
