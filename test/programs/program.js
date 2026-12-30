'use strict';
// Small programs on a real Windows, for .github/workflows/programs.yml: every program in test/programs-written goes through the
// hidden page of the real Electron, a PowerShell script is read by the real PowerShell, and the tests that hold scripts in their
// folder run with the real Python and the real paths.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..'), out = path.join(root, 'test-output');
fs.mkdirSync(out, { recursive: true });

const go = (name, args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 9 * 60e3 });
  fs.writeFileSync(path.join(out, `${name}.log`), `${r.stdout}\n${r.stderr}`);
  console.log(`== ${name}: ${r.status}\n${r.stdout.split('\n').filter((l) => !/^\s+(?:---|\.\.\.|duration_ms|type:)/.test(l)).slice(-260).join('\n')}\n${r.status ? r.stderr.slice(-3000) : ''}`);
  return r.status === 0;
};
const tests = fs.readdirSync(path.join(root, 'test')).filter((f) => /^(?:program|program-routes|program-wishes|code-precise|projects[\w-]*|craft|know-engineer)\.test\.js$/.test(f)).map((f) => `test/${f}`);

async function powershell() {
  const { run } = require('../../src/main/craft/run'), tool = require('../../src/main/craft/tools/program'), dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-ps-'));
  const make = (body) => tool.make({ source: `=== big.ps1 ===\nparam([string]$Folder = '.', [switch]$Apply)\n${body}\n=== README.md ===\nLists big files.`, title: 'Big files', options: { kind: 'script', main: 'big.ps1' }, dir: fs.mkdtempSync(path.join(dir, 'v')), run, ask: async () => true });
  const fine = await make('Get-ChildItem -LiteralPath $Folder -File | Sort-Object Length -Descending | Select-Object -First 5 Name, Length # größte');
  if (!fine.files.length) throw new Error('nothing was made');
  await make('if ($Apply { }').then(() => { throw new Error('a broken script was let through'); }, (e) => { if (!e.mend || !/line \d/.test(e.message)) throw e; console.log(`PowerShell says: ${e.message.split('\n')[1]}`); });
}

(async () => {
  let ok = go('tests', ['--require', './test/own-home.js', '--test', ...tests]);
  ok = go('pages', ['test/program-electron.js']) && ok;
  if (process.platform === 'win32') await powershell().then(() => console.log('== PowerShell: fine'), (e) => { ok = false; console.log(`== PowerShell: ${e.stack}`); });
  process.exitCode = ok ? 0 : 1;
})();
