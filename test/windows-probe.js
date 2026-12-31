'use strict';
// Only on this branch: what goes wrong with the flyer picture on Windows, and only there.
const { execFile } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
module.exports = async ({ app }) => {
  for (let i = 0; i < 6; i++) require('node:child_process').spawn('node', ['-e', 'for (const e = Date.now() + 90000; Date.now() < e;) Math.sqrt(2)'], { stdio: 'ignore' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-letters-')), out = path.join(dir, 'r.json');
  await new Promise((done) => execFile('node', ['--require', './test/own-home.js', path.join(__dirname, 'master-bench.js'), '--set', 'blind2', '--run', 'xyz', '--jobs', '4', '--letters', dir, '--answers', path.join(__dirname, 'blind/master/answers-2.json'), '--json', out, '--verbose'], { cwd: path.join(__dirname, '..'), maxBuffer: 1e8, timeout: 200000 }, (e, so, se) => { console.log(so.split('\n').filter((l) => /^\[(?:flyer|door)/.test(l)).join('\n').slice(0, 30000)); console.log(se.slice(0, 6000)); if (e) console.log('ERR', e.message.slice(0, 300)); done(); }));
  try { const d = JSON.parse(fs.readFileSync(out, 'utf8')).demos.find((x) => x.name === 'flyer picture'); console.log('LINES', JSON.stringify(d.lines)); console.log('SKILL', JSON.stringify(d.skill).slice(0, 5000)); console.log('RUNS', JSON.stringify(d.runs.map((r) => ({ ...r, letters: r.letters?.length })))); } catch (e) { console.log(e.message); }
  app.exit(0);
};
