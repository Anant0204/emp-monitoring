// What a person may read in an error: clear messages stay, technical ones are hidden (no database, no network).
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + path.sep;
const { errorResponse, safeMessage } = require(root + 'utils/response');
const errorMiddleware = require(root + 'middlewares/error.middleware');
console.error = () => {}; // the hidden text is logged on purpose

let passed = 0, failed = 0;
const check = (name, ok, extra) => { if (ok) { passed += 1; } else { failed += 1; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || extra === undefined ? '' : ` -> ${JSON.stringify(extra)}`}`); };
const reply = () => { const r = { code: 200, body: null, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
const via = (fn) => { const r = reply(); fn(r); return r; };

for (const text of ['Month is locked', 'Employee not found', 'Dates must be YYYY-MM-DD', 'Choose a phase']) {
    check(`clear message is kept: ${text}`, via((r) => errorResponse(r, text, 500)).body.message === text);
}
const technical = [
    'Invalid `prisma.employee.findMany()` invocation:\n\nUnknown argument',
    "Cannot read properties of null (reading 'id')",
    'connect ECONNREFUSED 127.0.0.1:3306',
    'ENOENT: no such file or directory, open C:\\Users\\x\\public\\uploads\\a.png',
    'Unique constraint failed on the fields: (`email`)',
    'x is not a function',
    'a'.repeat(400),
];
for (const text of technical) {
    const r = via((res) => errorResponse(res, text, 500));
    check(`technical text is hidden: ${text.slice(0, 35).replace(/\n/g, ' ')}`, r.code === 500 && !/prisma|ECONN|ENOENT|Cannot read|Unique|aaaa|function/.test(r.body.message) && r.body.success === false, r.body);
}
check('a hidden message under 500 keeps its status', via((r) => errorResponse(r, 'Unique constraint failed on `email`', 400)).code === 400);
check('error code and success flag are unchanged', (() => { const r = via((res) => errorResponse(res, 'Not allowed', 403)); return r.code === 403 && r.body.success === false && r.body.message === 'Not allowed'; })());
check('safeMessage works for an Error object', safeMessage(new Error('x is not defined'), 500) !== undefined);

// The shared error handler
const handle = (err) => via((r) => errorMiddleware(err, {}, r, () => {}));
check('handler: own status and clear message are kept', (() => { const r = handle(Object.assign(new Error('Month is locked'), { statusCode: 409 })); return r.code === 409 && r.body.message === 'Month is locked'; })());
check('handler: a database error shows a general message', (() => { const r = handle(new Error('Invalid `prisma.task.update()` invocation: column missing')); return r.code === 500 && !/prisma/.test(r.body.message); })());
check('handler: record not found (P2025) is a 404', handle(Object.assign(new Error('x'), { code: 'P2025' })).code === 404);
check('handler: record still in use (P2003) is a 409', handle(Object.assign(new Error('x'), { code: 'P2003' })).code === 409);
check('handler: duplicate email (P2002) is a 400', handle(Object.assign(new Error('x'), { code: 'P2002', meta: { target: 'Employee_email_key' } })).code === 400);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
