// Runs every test file. Uses an in-memory database: no .env, no real database, no emails.
// Run from the backend folder with: npm test   (the frontend packages must be installed)
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const env = { ...process.env, DATABASE_URL: 'mysql://test@127.0.0.1:1/none' };
for (const key of Object.keys(env)) {
    if (/^(SMTP_|BREVO_|CLOUDINARY_|ADMIN_REGISTRATION_KEY)/.test(key)) delete env[key];
}

let failed = 0;
for (const file of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && fs.statSync(path.join(__dirname, f)).size > 0).sort()) {
    const run = spawnSync(process.execPath, [path.join(__dirname, file)], { env, encoding: 'utf8', timeout: 90000 });
    const output = `${run.stdout || ''}${run.stderr || ''}`;
    const summary = output.match(/(\d+) passed, (\d+) failed/);
    const ok = run.status === 0 && summary && summary[2] === '0';
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${file}  ${summary ? summary[0] : 'did not finish'}`);
    if (!ok) {
        failed += 1;
        console.log(output.split('\n').filter(line => /FAIL|Error/.test(line)).slice(0, 15).join('\n'));
    }
}
console.log(failed ? `${failed} test file(s) failed` : 'All test files passed');
process.exit(failed ? 1 : 0);
