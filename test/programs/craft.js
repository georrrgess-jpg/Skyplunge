'use strict';
// Builds Bob as he is packed, without the installer, and lets him make one real thing with every tool out of his archive, with
// the programs that ./craft.ps1 has put onto this Windows. His folder for passing things has a name with umlauts and spaces, as
// it has for everybody whose user name is written so. The checks are in ../windows-craft.js.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..'), out = path.join(root, 'test-output'), dist = path.join(root, 'dist', 'win-unpacked');
fs.mkdirSync(out, { recursive: true });
const go = (file, args, more = {}) => spawnSync(file, args, { cwd: root, stdio: 'inherit', timeout: 15 * 60e3, ...more });
if (!fs.existsSync(path.join(dist, 'resources', 'app.asar'))) {
  const from = Date.now(), r = [go('npm run predist', [], { shell: true }), go('npx electron-builder --dir', [], { shell: true })];
  console.log(`== built in ${Math.round((Date.now() - from) / 1000)} s: ${r.map((x) => x.status)}`);
}
// electron.exe itself, since only it takes a script to be tested. What it loads is the packed Bob.
const electron = require('electron'), home = path.join('C:\\', 'Benutzer', 'Zoë Müller', 'Temp'), log = path.join(out, 'packed.log');
fs.mkdirSync(home, { recursive: true });
const to = fs.openSync(log, 'w'), ps = spawnSync('where.exe', ['pdflatex'], { encoding: 'utf8' });
console.log(`== pdflatex: ${ps.stdout}`);
const r = go(electron, [path.join(dist, 'resources', 'app.asar')], {
  stdio: ['ignore', to, to], timeout: 20 * 60e3,
  env: { ...process.env, TEMP: home, TMP: home, BOB_TEST: 'test/windows-craft.js', BOB_OPENAI_KEY: 'not-a-real-key', BOB_USER_DATA: path.join(home, 'Bob data'), CRAFT_MS: String(19 * 60e3), CRAFT_LOOK: '1', CRAFT_LONGEST: String(12 * 60e3), CRAFT_HAS: process.env.CRAFT_HAS || 'Blender,GIMP' },
});
fs.closeSync(to);
console.log(fs.readFileSync(log, 'utf8'));
console.log(`== packed: ${r.status} ${r.error || ''}`);
process.exitCode = r.status === 0 ? 0 : 1;
