'use strict';
// How well jobs go that nobody watches: a set of them on rough pages, in research, in Office programs and several at once,
// with a model of good sense in place of the real one. Says what worked, in how many turns and how long it took, so that
// two versions of Bob can be held side by side.
//
//   xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/crew-jobs.js [words of a name]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');

const only = process.argv.slice(2).filter((a) => !a.startsWith('-') && !/crew-jobs/.test(a)).join(' ');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-crewjobs-'));
app.setPath('userData', path.join(out, 'user'));
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const rows = [], add = (name, ok, more = '') => (rows.push({ name, ok }), console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(46)} ${more}`));
  const { Browser } = require('../src/main/web/browser'), { Helper } = require('../src/main/web/helper');
  const { start, sensible, JOBS: WEB } = require('./rough-web');
  const web = await start(), browser = new Browser({ ask: async () => false, downloads: () => out, allow: web.allow, workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), onSaved() {} });
  let turns = 0, seconds = 0;
  for (const [name, plan, more] of WEB) {
    if (only && !name.includes(only)) continue;
    const say = sensible({ ...plan, ways: plan.ways.map((w) => web.origin + w) }), helper = new Helper({ browser, ask: say }), began = Date.now();
    let ok = false, why = '';
    try {
      const r = await helper.run('When and how?');
      const cookies = (await browser.session.cookies.get({})).map((c) => `${c.name}=${c.value}`).join(';');
      ok = plan.goal.test(r.spoken) && (!more || more(r, { cookies, sent: web.sent }));
    } catch (e) {
      why = e.message;
    }
    helper.close();
    await browser.session.clearStorageData();
    turns += say.turns;
    seconds += (Date.now() - began) / 1000;
    add(name, ok, `${say.turns} turns, ${((Date.now() - began) / 1000).toFixed(1)} s ${why}`);
  }
  const pages = rows.length;
  for (const [name, fn] of require('./crew-jobs-more')) {
    if (only && !name.includes(only)) continue;
    let ok = false, why = '';
    try {
      ok = !!(await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 8000))]));
    } catch (e) {
      why = String(e.message).split('\n')[0].slice(0, 120);
    }
    add(name, ok, why);
  }
  console.log(`\nWEB ${turns} turns, ${seconds.toFixed(1)} s for ${pages} jobs\nALL ${rows.filter((r) => r.ok).length} of ${rows.length} worked`);
  browser.close();
  web.close();
  app.exit(0);
}).catch((e) => (console.error(e), app.exit(1)));
