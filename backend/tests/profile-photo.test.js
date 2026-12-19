// Profile photo: a small picture or link is saved, bad ones are refused, null removes it, the hash never goes back.
process.on('unhandledRejection', (e) => { process.stdout.write(String(e && e.stack || e)); process.exit(1); });
const path = require('path');
const root = path.join(__dirname, '..', 'src') + '/';
const stub = (rel, exports) => {
    const p = require.resolve(path.join(root, rel));
    require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

let user, employee;
const reset = () => {
    user = { id: 'u1', email: 'a@x.com', name: 'Asha', password: 'HASH', avatar: null, employeeId: 'e1' };
    employee = { id: 'e1', fullName: 'Asha', email: 'a@x.com', avatar: 'https://ui-avatars.com/api/?name=Asha' };
};
const db = {
    user: {
        findUnique: async () => ({ ...user, employee }),
        update: async ({ data }) => { Object.assign(user, data); return { ...user }; }
    },
    employee: { update: async ({ data }) => { Object.assign(employee, data); return { ...employee }; } }
};
db.$transaction = async (fn) => fn(db);
stub('config/db', db);

const authService = require(root + 'modules/auth/auth.service');
const PIC = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

(async () => {
    reset();
    let out = await authService.updateProfile('u1', { name: 'Asha', email: 'a@x.com', avatar: PIC });
    check('a small picture is saved on the login and the employee', user.avatar === PIC && employee.avatar === PIC);
    check('the password hash is not returned', !('password' in out) && out.avatar === PIC);

    out = await authService.updateProfile('u1', { name: 'Asha B' });
    check('saving without a photo field keeps the photo', user.avatar === PIC && employee.avatar === PIC && user.name === 'Asha B');

    await authService.updateProfile('u1', { avatar: null });
    check('null removes the photo from both', user.avatar === null && employee.avatar === null);

    await authService.updateProfile('u1', { avatar: 'https://example.com/me.png' });
    check('an http link is accepted', user.avatar === 'https://example.com/me.png');

    reset();
    const refused = async (avatar) => { try { await authService.updateProfile('u1', { avatar }); return null; } catch (e) { return e; } };
    let e = await refused('data:text/html;base64,PHNjcmlwdD4=');
    check('a non picture data url is refused with 400', e && e.statusCode === 400);
    e = await refused('data:image/jpeg;base64,' + 'A'.repeat(61000));
    check('a too large picture is refused with 400', e && e.statusCode === 400);
    e = await refused('javascript:alert(1)');
    check('a script link is refused', e && e.statusCode === 400);
    e = await refused(12345);
    check('a non text value is refused', e && e.statusCode === 400);
    check('a refused photo changes nothing', user.avatar === null && employee.avatar === 'https://ui-avatars.com/api/?name=Asha');

    console.log(`${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
