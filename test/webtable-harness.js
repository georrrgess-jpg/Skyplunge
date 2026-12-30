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
  const { Browser } = require('../src/main/web/browser'), { visitor } = require('../src/main/webtable/visit'), { collect, ask } = require('../src/main/webtable/run'), { small, hear } = require('../src/main/webtable/heard');
  const site = await serve({ robots: 'User-agent: *\nDisallow: /l9', head: { shy: { 'X-Robots-Tag': 'noai' } }, pages: { shy: `<ul>${'<li class=x><h3>Lamp</h3><b>$1.50</b></li>'.repeat(9)}</ul>`, big: 'x'.repeat(5e6) } }), browser = new Browser({ ask: async () => false, downloads: () => process.env.WEB_OUT, allow: [new URL(site.url).host], workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), onSaved() {} });
  const get = (url) => small(browser, url);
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
  await check('the server asks in its headers to be left alone', async () => {
    const tab = browser.open(), deaf = hear(browser, tab);
    try {
      await assert.rejects(visit.look(tab, `${site.url}/shy`, { wait }), (e) => e.refused === 'asks');
      await tab.go(`${site.url}/l1`);
      assert.deepEqual(tab.said, {});
    } finally { deaf(); tab.close(); }
  });
  await check('a huge file is cut off', async () => assert.equal((await small(browser, `${site.url}/big`)).text.length, 2e6));
  await check('addresses of the home network', async () => {
    const strict = new Browser({ ask: async () => false, downloads: () => process.env.WEB_OUT, allow: ['a.invalid'], workArea: () => ({ x: 0, y: 0, width: 800, height: 600 }), onSaved() {} });
    assert.ok(await strict.gate.check('http://192.168.1.1/list', { frame: true }));
    strict.close();
  });
  browser.close();
  site.close();
  app.exit(0);
});
