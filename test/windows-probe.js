'use strict';
// Only on this branch: what goes wrong with the flyer picture on Windows, and only there.
const { execFile } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
module.exports = async ({ app }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-letters-')), out = path.join(dir, 'r.json');
  await new Promise((done) => execFile('node', ['--require', './test/own-home.js', path.join(__dirname, 'master-bench.js'), '--set', 'blind2', '--only', 'flyer', '--run', 'xyz', '--jobs', '1', '--letters', dir, '--answers', path.join(__dirname, 'blind/master/answers-2.json'), '--json', out, '--verbose'], { cwd: path.join(__dirname, '..'), maxBuffer: 1e8, timeout: 100000 }, (e, so, se) => { console.log(so.slice(0, 20000)); console.log(se.slice(0, 6000)); if (e) console.log('ERR', e.message.slice(0, 300)); done(); }));
  try { const d = JSON.parse(fs.readFileSync(out, 'utf8')).demos[0]; console.log('LINES', JSON.stringify(d.lines)); console.log('SKILL', JSON.stringify(d.skill).slice(0, 5000)); console.log('RUNS', JSON.stringify(d.runs.map((r) => ({ ...r, letters: r.letters?.length })))); } catch (e) { console.log(e.message); }
  app.exit(0);
};
