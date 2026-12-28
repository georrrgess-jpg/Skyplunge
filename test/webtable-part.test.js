'use strict';
// "Turn this website into a table" from the sentence to the file: with the lists of webtable-lists.js behind a real server
// and Chromium in place of Bob's own browser. The pauses are counted, not waited for.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { LISTS, serve, entries } = require('./webtable-lists');
const { tabs } = require('./webtable-tab');
const { readXlsx, readCsv } = require('../src/main/toolkit/sheets');
const { playwright } = require('./access-checks');

const skip = !playwright() && 'Playwright is not here';
const by = (title) => LISTS.find((l) => l.title === title);

async function setup(t, { world = {}, key = '', model, approve = () => true, address } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webtable-')), site = await serve(world), chromium = await tabs();
  t.after(async () => { await chromium.close(); site.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const s = { dir, site, waits: [], asked: [], models: [], opened: [], copied: null, tasks: [], told: [], jobs: [], skills: [], open: 0, address, front: null };
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true });
  let actions, visit;
  const jobs = { room: true, show() {}, async hold(job, signal) { while (job.paused && !signal.aborted) await new Promise((r) => setTimeout(r, 5)); }, duringWait: (_job, _signal, fn) => fn(),
    aside(text, { title, work }) { const ctl = new AbortController(), job = { id: 'side-' + s.jobs.length, title, spent: { usd: 0 }, ctl }; s.jobs.push(job); job.over = Promise.resolve().then(() => work(job, ctl.signal)).catch((e) => (ctl.signal.aborted ? 'stopped' : Promise.reject(e))); return job; },
    drop: (id) => s.jobs.find((j) => j.id === id).ctl.abort(), pause: (id, on) => { s.jobs.find((j) => j.id === id).paused = on; return true; } };
  const talk = Object.assign(new EventEmitter(), { active: true, request: 0, jobs, use: (k) => s.skills.push(k), addCost() {} });
  const ctx = {
    app: { getPath: (n) => path.join(dir, n) }, talk, isWin: true, onQuit() {}, openLink: async (u) => s.opened.push(u), shell: { openPath: async (f) => (s.opened.push(f), '') }, clip: { leave: async (text, html) => (s.copied = { text, html }) },
    agent: { front: () => ({ id: 7 }), assistPrivate: () => s.private, spent: 0, limit: 5, thrift: { pick: () => ({ model: 'm', effort: 'low', tier: 'default' }), cost: () => 0.002 }, socket: { once: async (body, o) => { s.models.push(body); const r = { status: 'completed', usage: {}, output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(model(JSON.parse(body.input[0].content[0].text))) }] }] }; return r; } } },
    settings: { key: () => key, get: () => true }, input: { windowInfo: () => ({}) }, uia: { address: async () => s.address },
    home: { window: () => win, page: (_n, a) => (actions = a), tell: (_n, v) => s.told.push(v), open: () => s.open++ },
    parts: { web: { engine: () => ({ open: () => s.tab }), askUser: async (q) => (s.asked.push(q), approve(q)) }, tasks: { add: (x) => s.tasks.push(x) } },
    webtablePace: async (ms, signal) => { s.waits.push(ms); signal?.throwIfAborted(); await new Promise((r) => setTimeout(r, ms > 1000 ? 0 : 30)); },
    webtableGet: async (url) => { const r = await fetch(url); return { status: r.status, text: await r.text() }; },
  };
  s.tab = await chromium.open();
  s.tab.close = () => (s.closed = (s.closed || 0) + 1);
  s.tab.picture = async () => 'data:image/jpeg;base64,x';
  s.api = require('../src/main/parts/webtable')(ctx);
  s.say = async (text) => { talk.request++; const m = s.skills[0].match(text, { direct: 'spoken' }); if (!m) return null; const got = await m.run(); return got.answer ?? got; };
  s.done = () => s.jobs.at(-1).over;
  s.call = (name, data) => actions[name]({ id: visit, data });
  visit = actions.enter();
  s.at = (title) => ({ address: `${site.url}/${by(title).id}`, hidden: false });
  s.ctx = ctx;
  return s;
}

test('“Turn this website into a table”: columns first, changed by voice, then calmly page after page, and into Excel', { skip }, async (t) => {
  const s = await setup(t);
  s.address = s.at('shop cards');
  assert.match(await s.say('Turn this website into a table'), /^I found 12 entries on this page, 48 in all\. I suggest these columns: link, title, price and availability\. .*Say “start”/);
  assert.equal(s.api.now.phase, 'columns');
  assert.ok(s.api.now.picture);
  assert.match(await s.say('drop the availability'), /^The columns are now link, title and price\.$/);
  assert.match(await s.say('add the brand'), /^I don’t see “brand” there\. There is still/);
  assert.match(await s.say('add the stock'), /availability\.$/);
  assert.match(await s.say('rename title to product'), /product/);
  assert.match(await s.say('start'), /my own browser, at a calm pace/);
  assert.match(await s.done(), /^The table from 127\.0\.0\.1 has 48 entries\./);
  const { rows, recipe, report } = s.api.now;
  assert.deepEqual(rows.map((r) => r.cells[1]), by('shop cards').rows.map((e) => e.name));
  assert.deepEqual(recipe.columns.map((c) => c.name), ['Link', 'Product', 'Price', 'Availability']);
  assert.equal(report[0].text, 'The page speaks of 48, and that is what I have.');
  // Between two pages there is a pause of seconds, and nothing is asked for twice as fast.
  const pages = s.waits.filter((w) => w >= 2600);
  assert.equal(pages.length, 3);
  assert.match(await s.say('send it to Excel'), /^I saved “.+\.xlsx” in Documents, Bob\.$/);
  const [sheet] = readXlsx(fs.readFileSync(s.opened.at(-1)));
  assert.deepEqual(sheet.rows[0], ['Link', 'Product', 'Price', 'Availability', 'Source', 'Date read']);
  assert.equal(sheet.rows.length, 49);
  assert.match(sheet.rows[20][4], /\?page=2$/);
  assert.match(sheet.rows[20][5], /^\d{4}-\d\d-\d\d$/);
  assert.match(await s.say('put it in Google Sheets'), /I copied 48 rows .* Press Ctrl and V/);
  assert.equal(s.opened.at(-1), 'https://sheets.new');
  assert.equal(s.copied.text.split('\n').length, 49);
});

test('What a site forbids is left alone, in its robots file and in its terms, and he names the official way', { skip }, async (t) => {
  const s = await setup(t, { world: { robots: 'User-agent: *\nDisallow: /l\nAllow: /terms\nCrawl-delay: 12' } });
  s.address = s.at('shop cards');
  assert.match(await s.say('make a table from this website'), /its robots file says so\. So I leave it\./);
  assert.ok(!s.site.asked.some((q) => /^\/l/.test(q.path)), 'the page was not even opened');
  assert.equal(s.api.now.phase, 'refused');
  const b = await setup(t, { world: { terms: 'You may read this site. You agree not to use robots, spiders or other automated means to collect its content.' } });
  b.address = b.at('shop cards');
  assert.match(await b.say('turn this page into a table'), /The terms of 127\.0\.0\.1 do not allow .*“You agree not to use robots/);
  for (const [wall, said] of [['<form><h1>Please sign in to continue</h1><input type=password></form>', /behind a login/], ['<h1>One moment</h1><p>Checking your browser</p><div class="cf-turnstile"></div>', /checks for robots/], ['<h1>Report</h1><p>Subscribe to continue reading.</p>', /paywall/]]) {
    b.site.world.wall = wall; b.site.world.terms = undefined;
    assert.match(await b.say('turn this page into a table'), said);
  }
});

test('The pause grows with what the robots file asks for, and entries that are off limits are not opened', { skip }, async (t) => {
  const s = await setup(t, { world: { robots: 'User-agent: *\nCrawl-delay: 12\nDisallow: /entry/' } });
  s.address = s.at('shop table with a picture and a button');
  await s.say('turn this website into a table');
  await s.say('start');
  await s.done();
  assert.equal(s.api.now.rows.length, 50);
  assert.ok(s.waits.filter((w) => w >= 12000).length >= 1);
  assert.ok(!s.site.asked.some((q) => /^\/entry/.test(q.path)));
});

test('What only stands on the page of an entry is fetched there, when that column is wanted', { skip }, async (t) => {
  const s = await setup(t);
  s.address = s.at('clubs, more on their pages');
  assert.match(await s.say('scrape this page'), /On the pages of the entries there is also town, phone and group/);
  await s.say('add the phone number and the town');
  assert.match(await s.say('go ahead'), /I open each entry/);
  await s.done();
  assert.deepEqual(s.api.now.rows.map((r) => r.cells.slice(2)), by('clubs, more on their pages').rows.map((e) => [e.phone, e.town]));
});

test('A page with a new look: he stops, asks, mends the recipe and goes on; “no” keeps what is there', { skip }, async (t) => {
  for (const yes of [true, false]) {
    const s = await setup(t, { world: { changed: 3 }, approve: () => yes });
    s.address = s.at('events with a date box');
    await s.say('turn this website into a table');
    await s.say('start');
    const said = await s.done();
    assert.equal(s.asked.length, 1);
    assert.match(s.asked[0], /^Page 3 of 127\.0\.0\.1 looks different: .* I found the list again there, with 9 entries.*\. Go on with the changed recipe\?$/);
    const { rows, recipe } = s.api.now, name = recipe.columns.findIndex((c) => c.name === 'Name');
    assert.equal(rows.length, yes ? 27 : 18);
    if (yes) assert.deepEqual(rows.map((r) => r.cells[name]), by('events with a date box').rows.map((e) => e.name));
    else assert.match(said, /I stopped where the page looked different/);
  }
});

test('“The same again” marks what is new, changed and gone, by the key, and Monday is planned', { skip }, async (t) => {
  const s = await setup(t);
  s.address = s.at('shop cards');
  await s.say('turn this website into a table');
  await s.say('start');
  await s.done();
  assert.match(await s.say('save the table as Lamps'), /“Lamps” is saved/);
  const rows = structuredClone(by('shop cards').rows), gone = rows.splice(5, 1)[0], extra = { ...entries('shop', 1, 99)[0], id: 'brand-new', name: 'Velvet Lantern' };
  rows[0].price = '1.00 €';
  rows.unshift(extra);
  s.site.world.rows = rows;
  assert.match(await s.say('the same again next Monday, and show me what’s new'), /^I’ll do “Lamps” again on Mon.* and show you what’s new\.$/i);
  assert.equal(s.tasks[0].localOnly, true);
  // What the task will say is understood by the same part.
  s.ctx.talk.request += 20;
  assert.match(await s.say(s.tasks[0].prompt), /^I’m getting “Lamps” again/);
  assert.match(await s.done(), /1 entry is new, among them “Velvet Lantern”, 1 changed and 1 is gone\./);
  const v = await s.call('view');
  assert.equal(v.rows[0].kind, 'new');
  assert.deepEqual(v.rows[1].was, [{ name: 'Price', was: by('shop cards').rows[0].price }]);
  assert.ok(v.gone[0].includes(gone.name));
  const { file } = await s.api.take('csv'), csv = readCsv(fs.readFileSync(file)).rows;
  assert.deepEqual([csv[0][0], csv[1][0], csv.at(-1)[0]], ['What is new', 'New', 'Gone']);
  await s.api.saved();
  // Deleted, it is gone from the disk, and can come back.
  const { id } = s.api.list()[0], kept = s.api.drop(id);
  await s.api.saved();
  assert.deepEqual(fs.readdirSync(path.join(s.dir, 'userData', 'webtables')), ['lists.json']);
  s.api.restore(kept);
  await s.api.saved();
  assert.equal(s.api.list()[0].name, 'Lamps');
});

test('With a key the model is asked once, sees examples and no addresses, and can only choose what is there', { skip }, async (t) => {
  const s = await setup(t, { key: 'k', model: (p) => ({ list: 1, columns: [{ c: 'c2', name: 'Lamp' }, { c: 'c3', name: '=Cost' }, { c: 'c99', name: 'Made up' }, { css: 'body', name: 'x' }], key: ['c2'], people: false }) });
  s.address = s.at('shop cards');
  await s.say('turn this website into a table with name and price');
  assert.deepEqual(s.api.now.recipe.columns.map((c) => c.name), ['Lamp', 'Cost']);
  await s.say('drop the cost');
  await s.say('add the price');
  await s.say('start');
  await s.done();
  assert.equal(s.models.length, 1);
  assert.doesNotMatch(JSON.stringify(s.models[0]), /http|entry\//);
  assert.equal(s.api.now.rows.length, 48);
  const p = await setup(t, { key: 'k', model: () => ({ list: 1, columns: [{ c: 'c1', name: 'x' }], key: [], people: true }) });
  p.address = p.at('shop cards');
  assert.match(await p.say('turn this website into a table'), /private people/, p.api.now?.why);
});

test('Pause, stop, private windows, an address in the sentence, and rows that come in while one looks', { skip }, async (t) => {
  const s = await setup(t);
  s.address = { address: 'https://example.com', hidden: true };
  assert.match(await s.say('turn this website into a table'), /private window/);
  s.address = { address: '', hidden: false };
  assert.match(await s.say('turn this website into a table'), /don’t see a web page in front/);
  s.address = s.at('jobs endless');
  await s.say('get all the jobs on this page into a table');
  await s.say('start');
  assert.match(await s.say('pause the table'), /pausing/);
  assert.match(await s.say('carry on'), /going on/);
  await s.done();
  assert.equal(s.api.now.rows.length, 60);
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(s.told.some((v) => v.rows || v.more));
  s.address = s.at('shop cards');
  await s.say('turn this website into a table');
  await s.say('start');
  await new Promise((r) => setTimeout(r, 60));
  assert.match(await s.say('stop the table'), /stopped/);
  await s.done();
  assert.equal((await s.call('view')).now.stopped, 'user');
});
