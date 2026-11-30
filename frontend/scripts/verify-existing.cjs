const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { BASE } = require('./test-env.cjs');
for (const script of ['verify-dock.cjs','verify-toolbar.cjs','verify-timeline.cjs','verify-ui.cjs']) {
 console.log(`\nRunning ${script} with isolated API fixtures`);
 const result = spawnSync(process.execPath, ['--require',path.join(__dirname,'register-fixtures.cjs'),path.join(__dirname,script)], { stdio:'inherit',env:{...process.env,BASE} });
 if (result.status !== 0) { process.exitCode = result.status || 1; break; }
}
