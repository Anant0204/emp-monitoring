// Employee daily pay rate (rupees per day) is accepted, kept and validated.
const path = require('path');
const { inviteEmployeeSchema, updateEmployeeSchema } = require(path.join(__dirname, '..', 'src/modules/employees/employees.validation'));

let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(ok ? 'PASS' : 'FAIL', name); };

const invite = { fullName: 'Asha Rao', email: 'asha@example.com' };
check('create keeps the daily rate', inviteEmployeeSchema.parse({ ...invite, dailyRate: 1200 }).dailyRate === 1200);
check('create works without a daily rate', inviteEmployeeSchema.safeParse(invite).success);
check('create rejects a negative rate', !inviteEmployeeSchema.safeParse({ ...invite, dailyRate: -5 }).success);
check('update keeps the daily rate', updateEmployeeSchema.parse({ dailyRate: 800.5 }).dailyRate === 800.5);
check('update rejects a negative rate', !updateEmployeeSchema.safeParse({ dailyRate: -1 }).success);
check('update rejects a text rate', !updateEmployeeSchema.safeParse({ dailyRate: 'abc' }).success);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
