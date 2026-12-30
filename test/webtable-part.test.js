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
  assert.match(await s.say('Turn this website into a table'), /^I found 12 entries on this page, 48 in all\. I suggest these columns: title, price, availability and link\. .*Say “start”/);
  assert.equal(s.api.now.phase, 'columns');
  assert.ok(s.api.now.picture);
  assert.match(await s.say('drop the availability'), /^The columns are now title, price and link\.$/);
  assert.match(await s.say('add the brand'), /^I don’t see “brand” there\. There is still/);
  assert.match(await s.say('add the stock'), /availability\.$/);
  assert.match(await s.say('rename title to product'), /product/);
  assert.match(await s.say('start'), /my own browser, at a calm pace/);
  assert.match(await s.done(), /^The table from 127\.0\.0\.1 has 48 entries\./);
  const { rows, recipe, report } = s.api.now;
  assert.deepEqual(rows.map((r) => r.cells[0]), by('shop cards').rows.map((e) => e.name));
  assert.deepEqual(recipe.columns.map((c) => c.name), ['Product', 'Price', 'Link', 'Availability']);
  assert.equal(report[0].text, 'The page says 48, and I have all 48.');
  // Between two pages there is a pause of seconds, and nothing is asked for twice as fast.
  const pages = s.waits.filter((w) => w >= 2600);
  assert.equal(pages.length, 3);
  assert.match(await s.say('send it to Excel'), /^I saved “.+\.xlsx” in Documents, Bob\.$/);
  const [sheet] = readXlsx(fs.readFileSync(s.opened.at(-1)));
  assert.deepEqual(sheet.rows[0], ['Product', 'Price', 'Link', 'Availability', 'Source', 'Date read']);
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
  assert.match(await s.say('the same again next Monday, and show me what’s new'), /^I’ll do “Lamps” again (?:on )?Mon.* and show you what’s new\.$/i);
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

/** A page that a test writes itself, from the sentence to the finished table. */
async function made(s, id, html, start = 'start') {
  s.site.world.pages = { ...s.site.world.pages, [id]: html };
  s.address = { address: `${s.site.url}/${id}`, hidden: false };
  const first = await s.say('turn this website into a table');
  if (s.api.now.phase !== 'columns') return first;
  await s.say(start);
  return s.done();
}

test('A cell that goes over several rows counts for each of them, and two rows of names are one', { skip }, async (t) => {
  const s = await setup(t), days = [0, 1, 2, 3];
  await made(s, 'matches', `<title>Matches</title><h1>Results</h1><table><thead><tr><th>Date</th><th>Home</th><th>Away</th><th>Score</th></tr></thead><tbody>${days.map((d) => [0, 1, 2].map((i) => `<tr>${i ? '' : `<td rowspan=3>May ${d + 1}</td>`}<td>Team ${d}${i}</td><td>Club ${i}${d}</td><td>${d}:${i}</td></tr>`).join('')).join('')}</tbody></table>`);
  assert.deepEqual(s.api.now.recipe.columns.map((c) => c.name), ['Date', 'Home', 'Away', 'Score']);
  assert.deepEqual(s.api.now.rows.map((r) => r.cells), days.flatMap((d) => [0, 1, 2].map((i) => [`May ${d + 1}`, `Team ${d}${i}`, `Club ${i}${d}`, `${d}:${i}`])));
  const towns = ['Rome', 'Oslo', 'Bern', 'Lyon', 'Kyiv', 'Riga'];
  await made(s, 'towns', `<title>Towns</title><table><tr><th rowspan=2>City</th><th colspan=2>Population</th></tr><tr><th>2010</th><th>2020</th></tr>${towns.map((c, i) => `<tr><td>${c}</td><td>${i + 1}00,000</td><td>${i + 1}20,000</td></tr>`).join('')}</table>`);
  assert.deepEqual(s.api.now.recipe.columns.map((c) => c.name), ['City', 'Population 2010', 'Population 2020']);
  assert.deepEqual(s.api.now.rows.map((r) => r.cells), towns.map((c, i) => [c, `${i + 1}00,000`, `${i + 1}20,000`]));
  // What does not fit is left out, and that is said.
  await made(s, 'uneven', `<title>Uneven</title><table><tr><th>Name</th><th>Price</th><th>Stock</th></tr>${towns.map((c, i) => `<tr><td>${c} lamp</td><td>$${i + 3}.00</td><td>${i} left</td></tr>`).join('')}<tr><td>Oval lamp</td><td>sold</td></tr></table>`);
  assert.equal(s.api.now.rows.length, 6);
  assert.ok(s.api.now.report.some((r) => r.text === 'One row of the table is built in another way, so I left it out.'), JSON.stringify(s.api.now.report));
});

test('Prices reach Excel as the numbers they are, and what can be read in two ways stays a text and is said', { skip }, async (t) => {
  const s = await setup(t), shop = (lang, prices) => `<html lang="${lang}"><title>Shop</title><h1>Laptops</h1><ul>${prices.map((p, i) => `<li class=i><a href="/p/${i}"><h3>Rechner ${i}</h3></a><span class=price>${p}</span></li>`).join('')}</ul>`;
  const column = async (id, lang, prices) => { await made(s, id, shop(lang, prices)); const said = await s.say('send it to excel'), xml = require('../src/main/toolkit/sheets').readXlsx(fs.readFileSync(s.opened.at(-1)))[0].rows, at = xml[0].findIndex((h) => /price/i.test(h)); return { said, cells: xml.slice(1).map((r) => r[at]) }; };
  const de = await column('de', 'de', ['1.299 €', '999 €', '2.499 €', '1.749 €', '849 €', '1.099 €']);
  assert.deepEqual(de.cells.map((c) => parseFloat(String(c).replace(/[^\d.]/g, ''))), [1299, 999, 2499, 1749, 849, 1099]);
  const odd = await column('odd', 'en', ['1.299 €', '999 €', '2.499 €', '1.749 €', '849 €', '1.099 €']);
  assert.match(odd.said, /I left “.*” as text, because “1\.299 €” can be read in two ways\./);
  assert.equal(odd.cells[0], '1.299 €');
});

test('A round that comes to nothing does not cost them the table that they have', { skip }, async (t) => {
  const s = await setup(t);
  s.address = s.at('shop table');
  await s.say('turn this website into a table');
  await s.say('start');
  await s.done();
  assert.equal(s.api.now.rows.length, 40);
  s.site.world.wall = '<h1>Report</h1><p>Subscribe to continue reading.</p>';
  await s.say('the same again');
  assert.match(await s.say('send it to excel'), /^The new round is not done yet, so this is the table from \d+:\d\d .M\. I saved/);
  assert.match(await s.done(), /paywall.* I still have the table from \d+:\d\d .M, with 40 entries\.$/);
  assert.equal(s.api.now.rows.length, 40);
  assert.match(await s.say('make it a csv'), /\.csv” in Documents/);
  s.site.world.wall = undefined;
  await s.say('the same again');
  assert.match(await s.say('stop the table'), /^I stopped the table\. I still have the table from .*40 entries\.$/);
  await s.done();
  assert.equal(s.api.now.rows.length, 40);
});

test('He stays at the site that was chosen: another one has rules that nobody has read', { skip }, async (t) => {
  const s = await setup(t), other = await serve({ robots: 'User-agent: *\nDisallow: /' });
  t.after(() => other.close());
  // 127.0.0.1 and localhost are two sites as good as any.
  const away = other.url.replace('127.0.0.1', 'localhost'), row = (i) => `<li class=x><a href="/p/${i}"><h3>Lamp ${i}</h3></a><span class=price>$${i}.50</span></li>`;
  const said = await made(s, 'away', `<title>Lamps</title><p>40 results</p><ul>${[...Array(20)].map((_, i) => row(i)).join('')}</ul><div class="pagination"><a rel=next href="${away}/l1?page=2">Next</a></div>`);
  assert.equal(s.api.now.rows.length, 20);
  assert.match(said, /goes on at another site, so I stopped there/);
  assert.ok(!other.asked.some((q) => /^\/l1/.test(q.path)), 'the other site was asked for its page');
});

test('A page that says no to programs, and a list of members with uncommon names, are left alone', { skip }, async (t) => {
  const s = await setup(t), shop = (robots) => `<title>Shop</title><meta name=robots content="${robots}"><ul>${[...Array(9)].map((_, i) => `<li class=x><h3>Lamp ${i}</h3><span class=price>$${i}.50</span></li>`).join('')}</ul>`;
  assert.match(await made(s, 'noai', shop('noai, noimageai')), /asks programs in the page itself to leave it alone/);
  assert.match(await made(s, 'fine', shop('index, follow')), /has 9 entries/);
  const who = ['Rowan Ellery', 'Priya Raman', 'Smith, Priya', 'Ottilie Brandt', 'Kofi Mensah', 'Ines Duarte'];
  for (const title of ['Members directory', 'Our members', 'Allotment list 2027']) assert.match(await made(s, 'who', `<title>${title}</title><h1>${title}</h1><table><tr><th>Name</th><th>Phone</th><th>Address</th></tr>${who.map((n, i) => `<tr><td>${n}</td><td>0555 01${i}2</td><td>${i + 1} Mill Lane</td></tr>`).join('')}</table>`), /private people/, title);
});

const lamps = (n, from = 0, more = '') => `<ul>${[...Array(n)].map((_, i) => `<li class=x><h3>Lamp ${i + from}</h3><span class=price>$${i + from}.50</span>${more.replace('#', i + from)}</li>`).join('')}</ul>`;
test('A page is left alone when its server or an old way of writing asks for it, also in the middle of a round', { skip }, async (t) => {
  const s = await setup(t);
  assert.match(await made(s, 'loud', `<title>Shop</title><META NAME="ROBOTS" CONTENT="NOAI">${lamps(9)}`), /leave it alone/);
  assert.match(await made(s, 'tdm', `<title>Shop</title><meta name="TDM-Reservation" content="1">${lamps(9)}`), /leave it alone/);
  for (const [id, head] of [['tag', { 'X-Robots-Tag': 'noai' }], ['mining', { 'TDM-Reservation': '1' }]]) {
    s.site.world.head = { [id]: head };
    assert.match(await made(s, id, `<title>Shop</title>${lamps(9)}`), /leave it alone/, id);
  }
  s.site.world.head = { two: { 'X-Robots-Tag': 'noai' } };
  s.site.world.pages = { two: `<title>Shop</title>${lamps(9, 9)}` };
  const said = await made(s, 'one', `<title>Shop</title>${lamps(9)}<div class=pagination><a rel=next href="/two">Next</a></div>`);
  assert.equal(s.api.now.rows.length, 9);
  assert.match(said, /asks programs to leave it alone, so I stopped there/);
});

test('A page in place of the robots file allows nothing', { skip }, async (t) => {
  const s = await setup(t, { world: { robots: '<!doctype html><title>One moment</title>' } });
  assert.match(await made(s, 'shop', `<title>Shop</title>${lamps(9)}`), /could not read what .* allows/);
});

test('Another list of people is never offered, and a saved list that turned into one is not fetched again', { skip }, async (t) => {
  const s = await setup(t), who = ['Anna Berger', 'Tom Hill', 'Sara Lind', 'Paul Weber', 'Laura Stein'];
  const staff = `<h2>Contact</h2><table><tr><th>Name</th><th>Phone</th></tr>${who.map((n, i) => `<tr><td>${n}</td><td>0555 01${i}2</td></tr>`).join('')}</table>`;
  assert.match(await made(s, 'both', `<title>Lamps</title><main>${lamps(30, 0, '<p class=about>A lamp of oak with a long cord and a warm light</p>')}</main>${staff}`), /has 30 entries/);
  assert.match(await made(s, 'both', s.site.world.pages.both, 'another list'), /./);
  assert.ok(!s.api.now.found.lists.some((l) => l.columns.some((c) => c.samples.includes('Anna Berger'))));
  await s.call('clear');
  await made(s, 'both', s.site.world.pages.both);
  const [list] = s.api.list();
  s.site.world.pages.both = `<title>Lamps</title><ul>${who.map((n, i) => `<li class=x><h3>${n}</h3><span class=price>0555 01${i}2</span></li>`).join('')}</ul>`;
  await s.call('again', { id: list.id });
  assert.match(await s.done(), /private people/);
  assert.ok(!JSON.stringify(s.api.now.rows).includes('Berger'));
});

test('A list that grows is waited for by the entries that count, and only the new ones are fetched', { skip }, async (t) => {
  const s = await setup(t);
  // A row that is built in another way must not be taken for one that has been added.
  const row = (i) => `<tr><td>Lamp ${i}</td><td>$${i}.50</td></tr>`;
  const said = await made(s, 'endless', `<title>Lamps</title><p>60 results</p><table><tbody id=b><tr><td colspan=2>Advert</td></tr>${[...Array(20)].map((_, i) => row(i)).join('')}</tbody></table><div style="height:3000px"></div>
    <script>let n = 20, busy = false; addEventListener('scroll', () => { if (busy || n >= 60) return; busy = true; setTimeout(() => { for (let k = 0; k < 20; k++, n++) { const r = document.getElementById('b').insertRow(); r.insertCell().textContent = 'Lamp ' + n; r.insertCell().textContent = '$' + n + '.50'; } busy = false; }, 90); });</script>`);
  assert.equal(s.api.now.rows.length, 60, said);
});

test('No time is told that nobody asked for', { skip }, async (t) => {
  const s = await setup(t);
  s.address = s.at('shop cards');
  await s.say('turn this website into a table');
  assert.equal((await s.call('view')).now.time, undefined);
  assert.doesNotMatch(await s.say('start'), /takes|minute/);
  await s.done();
});
