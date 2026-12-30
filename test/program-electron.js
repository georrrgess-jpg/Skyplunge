'use strict';
// node test/program-electron.js [words of a name …]
// Takes the programs in test/programs-written, which are written as a good and as a poor model would answer, through the real
// tool: hidden pages, clicks, keys, tests. Needs a screen (xvfb-run on Linux). Pictures and findings go into test-output/program.
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const only = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('.js') && !/electron/.test(a));

if (!process.versions.electron) {
  const env = { ...process.env, BOB_PROGRAM_ONLY: only.join(',') };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const r = require('node:child_process').spawnSync(require('electron'), [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--disable-gpu', `--user-data-dir=${path.join(home, 'program')}`, __filename], { env, stdio: ['ignore', 'inherit', 'pipe'], timeout: 540000 });
  process.stderr.write(String(r.stderr).split('\n').filter((l) => l && !/ERROR:|dbus|libva|Failed to connect/i.test(l)).join('\n'));
  process.exitCode = r.status ?? 1;
} else {
  const { app } = require('electron');
  app.on('window-all-closed', () => {});
  app.whenReady().then(all).then((bad) => app.exit(bad ? 1 : 0), (e) => { console.error(e); app.exit(1); });
}

async function all() {
  const { make } = require('../src/main/craft/maker'), { Craft } = require('../src/main/craft'), critic = require('../src/main/critic'), tool = require('../src/main/craft/tools/program');
  const from = path.join(__dirname, 'programs-written'), out = path.join(__dirname, '..', 'test-output', 'program'), names = (process.env.BOB_PROGRAM_ONLY || '').split(',').filter(Boolean);
  const craft = new Craft({ tools: new Map([['program', tool]]) });
  let bad = 0;
  await new Promise((r) => setTimeout(r, 300));
  for (const f of fs.readdirSync(from).filter((n) => n.endsWith('.txt') && (!names.length || names.some((x) => n.includes(x)))).sort()) {
    const text = fs.readFileSync(path.join(from, f), 'utf8').replace(/\r\n/g, '\n'), request = /^request: (.+)$/m.exec(text)[1], answer = text.replace(/^request: .+\n/, ''), good = /\.good\./.test(f), dir = path.join(out, f.replace(/\.txt$/, ''));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const asked = [], questions = [], start = Date.now();
    let made = null, error = '';
    try {
      // The poor ones get no second chance here: what is of interest is what they are told.
      made = await make({ tool, craft, critic, request, dir, rounds: 1, think: async (input) => { asked.push(input); if (asked.length > 1) throw Object.assign(new Error('enough'), { enough: true }); return answer; }, ask: async (q) => (questions.push(q), true) });
    } catch (e) { error = e.enough ? '' : e.stack; }
    const back = asked[1]?.at(-1).content.filter((c) => c.text).map((c) => c.text).join('\n').split('Now be the critic')[0].trim() || '';
    const found = [...back.matchAll(/^- .+$/gm)].map((m) => m[0]), refused = /^That did not work/.test(back);
    // A good one may have small things to say about it, but none that is grave
    const kept = fs.existsSync(path.join(dir, 'v1', 'files')), fine = good ? !error && kept && !refused : refused || found.length > 0;
    if (!fine) bad++;
    console.log(`${fine ? 'ok ' : 'NOT'} ${f} ${((Date.now() - start) / 1000).toFixed(1)}s${questions.length ? `\n    asked: ${questions[0]}` : ''}\n    ${(error || back || 'nothing to say').split('\n').map((l) => l.slice(0, 330)).slice(0, 26).join('\n    ')}`);
    fs.writeFileSync(path.join(dir, 'told.txt'), error || back);
  }
  assert.ok(fs.existsSync(out));
  return bad;
}
