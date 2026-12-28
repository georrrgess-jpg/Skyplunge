'use strict';
// Runs in Electron, started by webtable-browser.test.js: "turn this website into a table" with Bob's real background browser
// (src/main/web/browser.js), on lists of webtable-lists.js. Only the pauses are short.
const assert = require('node:assert/strict');
const path = require('node:path');
const { app } = require('electron');
const { LISTS, serve } = require('./webtable-lists');

app.setPath('userData', path.join(process.env.WEB_OUT, 'user'));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const { Browser } = require('../src/main/web/browser'), { visitor } = require('../src/main/webtable/visit'), { collect, ask } = require('../src/main/webtable/run');
  const site = await serve({ robots: 'User-agent: *\nDisallow: /l9' }), browser = new Browser({ ask: async () => false, downloads: () => process.env.WEB_OUT, allow: [new URL(site.url).host], workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), onSaved() {} });
  const get = async (url) => { const why = await browser.gate.check(url, { frame: true }); if (why) throw Error(why); const r = await browser.session.fetch(url, { credentials: 'omit' }); return { status: r.status, text: await r.text() }; };
  const visit = visitor({ get }), wait = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 250)));
  const check = async (name, fn) => {
    const began = Date.now();
    let problem = '';
    try { await fn(); } catch (e) { problem = String(e.stack || e).slice(0, 2000); }
    console.log(`CHECK ${JSON.stringify({ name, problem, ms: Date.now() - began })}`);
  };
  const run = async (title) => {
    const it = LISTS.find((l) => l.title === title), url = `${site.url}/${it.id}`, tab = browser.open();
    try {
      tab.guard = async () => { await tab.look(); };
      const got = await visit.look(tab, url, { wait });
      const marked = await ask(tab, { op: 'mark', entry: got.recipe.entry, n: 0 }), picture = await tab.picture(960, 74);
      await ask(tab, { op: 'unmark' });
      const out = await collect(tab, { recipe: got.recipe, url, rules: got.rules, wait, on: { rows() {}, step() {}, odd: async () => false } });
      return { it, got, out, marked, picture };
    } finally { tab.close(); }
  };
  for (const title of ['shop cards', 'jobs endless', 'courses by script', 'shop utility classes', 'timetable by day']) await check(title, async () => {
    const { it, out, marked, picture } = await run(title), lead = out.recipe.columns.findIndex((c) => /^(?:title|name|stop)/i.test(c.name));
    assert.ok(marked.ok);
    assert.match(picture, /^data:image\/jpeg;base64,.{4000}/);
    assert.deepEqual(out.rows.map((r) => r.cells[lead]), it.rows.map((e) => e.name));
    assert.equal(out.stopped, '');
  });
  await check('off limits', () => assert.rejects(run('league table'), (e) => e.refused === 'robots'));
  await check('addresses of the home network', async () => {
    const strict = new Browser({ ask: async () => false, downloads: () => process.env.WEB_OUT, allow: ['a.invalid'], workArea: () => ({ x: 0, y: 0, width: 800, height: 600 }), onSaved() {} });
    assert.ok(await strict.gate.check('http://192.168.1.1/list', { frame: true }));
    strict.close();
  });
  browser.close();
  site.close();
  app.exit(0);
});
