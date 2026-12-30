'use strict';
// The attacks of test/safety-90*.test.js on a real Windows, with git, Python and its libraries: see reports/90-safety.md.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..', '..'), at = (f) => path.join('test', f);
const files = [...fs.readdirSync(path.join(root, 'test')).filter((f) => /^safety-90.*\.test\.js$/.test(f)), 'opened.test.js', 'craft-notebook.test.js'].map(at);
const r = spawnSync(process.execPath, ['--require', './test/own-home.js', '--test', '--test-reporter=tap', '--test-timeout=480000', ...files], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
fs.writeFileSync(path.join(root, 'test-output', 'safety-90.tap'), `${r.stdout}\n${r.stderr}`);
const lines = `${r.stdout}`.split(/\r?\n/);
// What failed with its reason, what was left out, and the sums: the whole of it is in the file.
lines.forEach((l, i) => { if (/^not ok/.test(l)) console.log(lines.slice(i, i + 40).join('\n')); else if (/# lead there|# SKIP|^# (?:tests|pass|fail|skipped)/.test(l)) console.log(l); });
process.exit(r.status ?? 1);
