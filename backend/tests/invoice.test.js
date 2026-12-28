// Invoice tests: approved time -> invoice -> send -> paid (in-memory DB stub, no real database, no real email).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

const org = { id: 'o1', legalName: 'Acme Studio', timeZone: 'UTC', currency: 'INR' };
const people = [{ id: 'E1', fullName: 'Asha Rao' }, { id: 'E2', fullName: 'Ravi Shah' }];

let invoices, items, logs, sheets, audits, seq, mails, mailResult;
const reset = () => {
    invoices = []; items = []; audits = []; seq = 0; mails = []; mailResult = { sent: true };
    // E1 week of Mon 2026-03-02 is approved; E2's is not
    sheets = [{ organizationId: 'o1', employeeId: 'E1', weekStart: '2026-03-02', status: 'APPROVED' },
              { organizationId: 'o1', employeeId: 'E2', weekStart: '2026-03-02', status: 'SUBMITTED' }];
    logs = [
        { id: 'L1', projectId: 'P1', employeeId: 'E1', duration: 7200, loggedAt: new Date('2026-03-02T10:00:00Z'), invoiceId: null },
        { id: 'L2', projectId: 'P1', employeeId: 'E1', duration: 3600, loggedAt: new Date('2026-03-04T10:00:00Z'), invoiceId: null },
        { id: 'L3', projectId: 'P1', employeeId: 'E2', duration: 7200, loggedAt: new Date('2026-03-03T10:00:00Z'), invoiceId: null },
        { id: 'L4', projectId: 'P1', employeeId: 'E1', duration: 3600, loggedAt: new Date('2026-04-20T10:00:00Z'), invoiceId: null },
        { id: 'L5', projectId: 'P2', employeeId: 'E1', duration: 3600, loggedAt: new Date('2026-03-02T11:00:00Z'), invoiceId: null },
    ];
};

const inList = (v, list) => list.includes(v);
const matchVal = (actual, cond) => {
    if (cond === undefined) return true;
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('in' in cond) return inList(actual, cond.in);
        if ('gte' in cond || 'lt' in cond) {
            const a = new Date(actual).getTime();
            if ('gte' in cond && a < new Date(cond.gte).getTime()) return false;
            if ('lt' in cond && a >= new Date(cond.lt).getTime()) return false;
            return true;
        }
    }
    return actual === cond;
};
const matchWhere = (row, where = {}) => Object.entries(where).every(([k, v]) => matchVal(row[k], v));
const withItems = (inv) => ({ ...inv, items: items.filter((i) => i.invoiceId === inv.id) });

const db = {
    $transaction: async (fn) => fn(db),
    organization: { findUnique: async () => org },
    project: { findFirst: async ({ where }) => [{ id: 'P1', organizationId: 'o1', name: 'Website', billableRate: 500, clientName: 'Acme Client' }, { id: 'P2', organizationId: 'o1', name: 'No Rate', billableRate: 0, clientName: null }, { id: 'PX', organizationId: 'o2', name: 'Other org', billableRate: 100, clientName: 'X' }].find((p) => matchWhere(p, where)) || null },
    employee: { findMany: async ({ where }) => people.filter((p) => matchWhere(p, where)) },
    timesheet: { findMany: async ({ where }) => sheets.filter((s) => matchWhere(s, where)) },
    projectTimeLog: {
        findMany: async ({ where }) => logs.filter((l) => matchWhere(l, where)),
        updateMany: async ({ where, data }) => { const hit = logs.filter((l) => matchWhere(l, where)); hit.forEach((l) => Object.assign(l, data)); return { count: hit.length }; },
    },
    invoice: {
        findMany: async ({ where } = {}) => invoices.filter((i) => matchWhere(i, where)).map(withItems),
        findFirst: async ({ where }) => { const i = invoices.find((x) => matchWhere(x, where)); return i ? withItems(i) : null; },
        create: async ({ data }) => {
            const { items: nested, ...rest } = data;
            const inv = { id: 'I' + (++seq), issueDate: new Date(), createdAt: new Date(), status: 'DRAFT', sentAt: null, paidAt: null, paymentMethod: null, paymentRef: null, ...rest };
            invoices.push(inv);
            if (nested && nested.create) nested.create.forEach((l) => items.push({ id: 'T' + (++seq), invoiceId: inv.id, ...l }));
            return withItems(inv);
        },
        update: async ({ where, data }) => { const inv = invoices.find((x) => x.id === where.id); Object.assign(inv, data); return withItems(inv); },
        delete: async ({ where }) => { invoices = invoices.filter((x) => x.id !== where.id); items = items.filter((i) => i.invoiceId !== where.id); return {}; },
    },
    auditLog: { create: async ({ data }) => { audits.push(data); return data; } },
};
stub('config/db', db);
stub('utils/email.service', { sendMail: async (m) => { mails.push(m); return mailResult; } });

const svc = require(root + 'modules/payroll/invoice.service');
const admin = { employeeId: 'A' };
const P = { projectId: 'P1', periodStart: '2026-03-01', periodEnd: '2026-03-31' };

let pass = 0, failN = 0;
const ok = (name, cond) => { if (cond) pass++; else { failN++; console.log('FAIL: ' + name); } };
const fails = async (name, fn, text, code) => {
    try { await fn(); failN++; console.log('FAIL (no error): ' + name); }
    catch (e) { if ((!text || String(e.message).includes(text)) && (!code || e.statusCode === code)) pass++; else { failN++; console.log(`FAIL: ${name} -> ${e.statusCode} ${e.message}`); } }
};

(async () => {
    reset();

    // ---- preview: only approved time ----
    const pv = await svc.previewFromTime('o1', { ...P, taxPercent: 18, discount: 100 });
    ok('preview has one line (only the approved person)', pv.items.length === 1 && pv.items[0].employeeId === 'E1');
    ok('hours 3', pv.items[0].hours === 3);
    ok('rate comes from the project', pv.rate === 500 && pv.items[0].amount === 1500);
    ok('not-approved time is shown separately', pv.notApprovedHours === 2);
    ok('other project time is not included', !pv.items.some((i) => i.hours > 3));
    ok('totals: 1500 - 100 + 18% tax = 1652', pv.totals.subtotal === 1500 && pv.totals.discount === 100 && pv.totals.taxAmount === 252 && pv.totals.amount === 1652);
    ok('preview saves nothing', invoices.length === 0 && logs.every((l) => !l.invoiceId));
    ok('preview hides log ids', pv.items[0].logIds === undefined);
    const pvRemoved = await svc.previewFromTime('o1', { ...P, removeEmployeeIds: ['E1'] });
    ok('a removed line is flagged and left out of the total', pvRemoved.items[0].removed === true && pvRemoved.totals.amount === 0);
    const pvRate = await svc.previewFromTime('o1', { ...P, rate: 600 });
    ok('a typed rate replaces the project rate', pvRate.items[0].amount === 1800);
    ok('period outside the time gives nothing', (await svc.previewFromTime('o1', { projectId: 'P1', periodStart: '2026-05-01', periodEnd: '2026-05-31' })).items.length === 0);
    ok('time of the later, unapproved week is not billed', pv.items[0].hours === 3);

    await fails('preview needs a project', () => svc.previewFromTime('o1', { ...P, projectId: '' }), 'Choose a project', 400);
    await fails('preview needs valid dates', () => svc.previewFromTime('o1', { projectId: 'P1', periodStart: 'x', periodEnd: 'y' }), 'valid period', 400);
    await fails('start after end', () => svc.previewFromTime('o1', { projectId: 'P1', periodStart: '2026-03-10', periodEnd: '2026-03-01' }), 'before the end', 400);
    await fails('period longer than a year', () => svc.previewFromTime('o1', { projectId: 'P1', periodStart: '2024-01-01', periodEnd: '2026-03-01' }), 'one year', 400);
    await fails('project of another organization', () => svc.previewFromTime('o1', { ...P, projectId: 'PX' }), 'not found', 404);

    // ---- create from time ----
    const inv = await svc.createFromTime('o1', { ...P, taxPercent: 18, discount: 100, clientEmail: 'client@acme.test', dueDate: '2026-04-15' }, admin, '1.1.1.1');
    ok('invoice is a draft', inv.status === 'DRAFT' && inv.displayStatus === 'DRAFT');
    ok('number INV-001', inv.invoiceNumber === 'INV-001');
    ok('client name comes from the project', inv.clientName === 'Acme Client');
    ok('total saved', inv.amount === 1652 && inv.subtotal === 1500 && inv.taxAmount === 252 && inv.discount === 100);
    ok('one item saved with hours and rate', items.length === 1 && items[0].hours === 3 && items[0].rate === 500 && items[0].amount === 1500);
    ok('period saved', inv.projectId === 'P1' && inv.periodStart.toISOString().slice(0, 10) === '2026-03-01');
    ok('the billed time is marked', logs.filter((l) => l.invoiceId === inv.id).map((l) => l.id).sort().join() === 'L1,L2');
    ok('unapproved and other time stays free', logs.find((l) => l.id === 'L3').invoiceId === null && logs.find((l) => l.id === 'L5').invoiceId === null);
    ok('audit written', audits.some((a) => a.action === 'Invoice created from approved time' && a.userId === 'A'));

    // ---- no double billing ----
    const again = await svc.previewFromTime('o1', P);
    ok('billed time does not come again', again.items.length === 0 && again.alreadyInvoicedHours === 3);
    await fails('second invoice for the same time', () => svc.createFromTime('o1', P, admin, 'ip'), 'no approved time', 400);

    // ---- an approved week that is billed later ----
    sheets.find((s) => s.employeeId === 'E2').status = 'APPROVED';
    const late = await svc.previewFromTime('o1', P);
    ok('time becomes billable once the week is approved', late.items.length === 1 && late.items[0].employeeId === 'E2' && late.items[0].hours === 2);
    await fails('project without a billing rate', () => svc.createFromTime('o1', { projectId: 'P2', periodStart: '2026-03-01', periodEnd: '2026-03-31' }, admin, 'ip'), 'no billing rate', 400);

    // removing a line
    await fails('all lines removed', () => svc.createFromTime('o1', { ...P, removeEmployeeIds: ['E2'] }, admin, 'ip'), 'no approved time', 400);
    const inv2 = await svc.createFromTime('o1', { ...P, clientName: 'Custom Client', rate: 1000 }, admin, 'ip');
    ok('second invoice number INV-002', inv2.invoiceNumber === 'INV-002');
    ok('typed client name and rate used', inv2.clientName === 'Custom Client' && inv2.amount === 2000);
    logs.push({ id: 'L9', projectId: 'P1', employeeId: 'E1', duration: 3600, loggedAt: new Date('2026-03-05T10:00:00Z'), invoiceId: null });
    await fails('invoice with a blank client name', () => svc.createFromTime('o1', { ...P, clientName: ' ' }, admin, 'ip'), 'Client name', 400);
    ok('a refused invoice marks no time', logs.find((l) => l.id === 'L9').invoiceId === null && invoices.length === 2);
    logs = logs.filter((l) => l.id !== 'L9');

    // ---- update (draft only) ----
    const upd = await svc.updateInvoice('o1', inv.id, { taxPercent: 5, discount: 0, clientName: 'Acme Ltd' }, admin, 'ip');
    ok('draft edit recalculates: 1500 + 5% = 1575', upd.amount === 1575 && upd.taxAmount === 75 && upd.clientName === 'Acme Ltd');
    await fails('empty client name on edit', () => svc.updateInvoice('o1', inv.id, { clientName: '  ' }, admin, 'ip'), 'Client name', 400);

    // ---- send ----
    const noMail = await svc.createInvoice('o1', { clientName: 'Walk-in', amount: 500 }, admin, 'ip');
    ok('manual invoice still works', noMail.amount === 500 && noMail.status === 'DRAFT');
    await fails('manual invoice needs an amount', () => svc.createInvoice('o1', { clientName: 'X', amount: 0 }, admin, 'ip'), 'more than 0', 400);
    await fails('send needs the client email', () => svc.sendInvoice('o1', noMail.id, admin, 'ip'), 'email', 400);

    mailResult = { sent: false, simulated: false, error: 'SMTP down' };
    await fails('email failure keeps it a draft', () => svc.sendInvoice('o1', inv.id, admin, 'ip'), 'could not be sent', 502);
    ok('status unchanged after a failed email', invoices.find((i) => i.id === inv.id).status === 'DRAFT');

    mailResult = { sent: true };
    const sent = await svc.sendInvoice('o1', inv.id, admin, 'ip');
    ok('sent', sent.invoice.status === 'SENT' && sent.invoice.sentAt instanceof Date && sent.emailSimulated === false);
    ok('the mail goes to the client with the number and total', mails.length === 2 && mails[1].to === 'client@acme.test' && mails[1].subject.includes('INV-001') && mails[1].html.includes('1,575'));
    await fails('a sent invoice cannot be edited', () => svc.updateInvoice('o1', inv.id, { notes: 'x' }, admin, 'ip'), 'draft', 400);
    await fails('a sent invoice cannot be deleted', () => svc.deleteInvoice('o1', inv.id, admin, 'ip'), 'draft', 400);
    mailResult = { sent: false, simulated: true };
    const again2 = await svc.sendInvoice('o1', inv.id, admin, 'ip');
    ok('sending again works; an unconfigured mail is reported as simulated', again2.emailSimulated === true && again2.invoice.status === 'SENT');

    // ---- overdue is worked out ----
    invoices.find((i) => i.id === inv.id).dueDate = new Date(Date.now() - 86400000);
    ok('sent and past due shows OVERDUE', (await svc.getInvoice('o1', inv.id)).displayStatus === 'OVERDUE' && (await svc.getInvoices('o1')).find((i) => i.id === inv.id).displayStatus === 'OVERDUE');
    ok('the stored status is not changed', invoices.find((i) => i.id === inv.id).status === 'SENT');

    // ---- paid ----
    await fails('bad payment method', () => svc.markPaid('o1', inv.id, { paymentMethod: 'BITCOIN' }, admin, 'ip'), 'payment method', 400);
    await fails('future payment date', () => svc.markPaid('o1', inv.id, { paidAt: '2099-01-01' }, admin, 'ip'), 'future', 400);
    const paid = await svc.markPaid('o1', inv.id, { paidAt: '2026-04-10', paymentMethod: 'upi', paymentRef: 'UTR123' }, admin, 'ip');
    ok('paid with details', paid.status === 'PAID' && paid.displayStatus === 'PAID' && paid.paymentMethod === 'UPI' && paid.paymentRef === 'UTR123' && paid.paidAt.toISOString().slice(0, 10) === '2026-04-10');
    ok('an overdue invoice that is paid is no longer overdue', paid.displayStatus === 'PAID');
    await fails('paying twice', () => svc.markPaid('o1', inv.id, {}, admin, 'ip'), 'already paid', 400);
    await fails('a paid invoice cannot be cancelled', () => svc.cancelInvoice('o1', inv.id, admin, 'ip'), 'paid', 400);
    ok('paid time stays billed', logs.filter((l) => l.invoiceId === inv.id).length === 2);

    // ---- cancel releases the time ----
    const cancelled = await svc.cancelInvoice('o1', inv2.id, admin, 'ip');
    ok('cancelled', cancelled.status === 'CANCELLED');
    ok('its time is free again', logs.filter((l) => l.invoiceId === inv2.id).length === 0 && (await svc.previewFromTime('o1', P)).items.some((i) => i.employeeId === 'E2'));
    await fails('cancelling twice', () => svc.cancelInvoice('o1', inv2.id, admin, 'ip'), 'already cancelled', 400);
    await fails('a cancelled invoice cannot be paid', () => svc.markPaid('o1', inv2.id, {}, admin, 'ip'), 'cancelled', 400);
    await fails('a cancelled invoice cannot be sent', () => svc.sendInvoice('o1', inv2.id, admin, 'ip'), 'cancelled', 400);

    // ---- delete a draft releases the time ----
    const draft = await svc.createFromTime('o1', P, admin, 'ip');
    ok('draft took the free time', logs.filter((l) => l.invoiceId === draft.id).length >= 1);
    await svc.deleteInvoice('o1', draft.id, admin, 'ip');
    ok('deleted draft frees its time and items', !invoices.some((i) => i.id === draft.id) && logs.every((l) => l.invoiceId !== draft.id) && !items.some((i) => i.invoiceId === draft.id));

    // ---- other organization ----
    invoices.push({ id: 'IZ', invoiceNumber: 'INV-900', organizationId: 'o2', clientName: 'Z', amount: 1, status: 'DRAFT', dueDate: new Date() });
    await fails('another organization invoice is not found', () => svc.getInvoice('o1', 'IZ'), 'not found', 404);
    await fails('and cannot be paid', () => svc.markPaid('o1', 'IZ', {}, admin, 'ip'), 'not found', 404);
    ok('the list shows only this organization', (await svc.getInvoices('o1')).every((i) => i.organizationId === 'o1'));

    // ---- print page ----
    const html = await svc.getInvoiceHtml('o1', inv.id);
    ok('print page has number, company, client and total', html.includes('INV-001') && html.includes('Acme Studio') && html.includes('Acme Ltd') && html.includes('1,575') && html.includes('PAID'));
    const xss = await svc.createInvoice('o1', { clientName: '<script>x</script>', amount: 10 }, admin, 'ip');
    ok('text is escaped in the page', !(await svc.getInvoiceHtml('o1', xss.id)).includes('<script>x'));

    // ---- audit ----
    const actions = audits.map((a) => a.action);
    ok('every step is in the audit log', ['Invoice edited', 'Invoice sent', 'Invoice marked paid', 'Invoice cancelled', 'Invoice deleted', 'Invoice created'].every((a) => actions.includes(a)));

    // ---- totals helper ----
    ok('discount cannot be more than the subtotal', svc.totalsOf([{ amount: 100 }], 10, 500).amount === 0);
    ok('tax is capped at 100%', svc.totalsOf([{ amount: 100 }], 500, 0).taxPercent === 100);

    console.log(`${pass} passed, ${failN} failed`);
    process.exit(failN ? 1 : 0);
})();
