'use strict';
// The marks as they lie on a page: found letter by letter, with signs and a counter, in a real Chromium. And who may
// ask the extension for them.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { playwright } = require('./access-checks');
const { inPage } = require('../browser-extension/page');
const { marksOnPage, MARK_STYLES } = require('../browser-extension/marks');
const { browser: pretend, A, B, EVERY } = require('./fake-browser');
const { command } = require('../src/main/browser-link/host-wire');

const tool = playwright(), WITHOUT = tool ? false : 'Playwright is not installed: npm install -g playwright';
let browser;
test.before(async () => { if (tool) browser = await tool.chromium.launch(); });
test.after(() => browser?.close());

const DOC = '0b7e7a52-5c3e-4a59-9d1b-2f6d0f1f7a11';
const ARTICLE = `<header><nav><a href="#a">World</a> <a href="#b">Business</a></nav></header>
<main><article><h1>The old mill gets a new wheel</h1>
<p>The village of Overbrook will repair its water mill. The work costs <b>84,000 crowns</b> and begins on <a href="#c">3 March</a>. Half of the money comes from the county.</p>
<ul><li>The wheel turns again from June.</li><li>Visitors can go in on Saturdays.</li></ul>
<p>Not everybody is happy. The road past the mill will be closed for five weeks, and the bakery fears for its trade.</p>
<div style="height:1400px"></div><p>In the end the council voted for it, with eight votes to three.</p></article></main>
<footer><p>Imprint and much more of the usual small print at the foot of a page, which nobody ever reads.</p></footer>`;

async function fixture(t, { html = ARTICLE, theme = 'light', width = 900, height = 700, calm = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: calm ? 'reduce' : 'no-preference' }), page = await context.newPage(), errors = [];
  t.after(() => context.close());
  page.on('pageerror', (e) => errors.push(e.message));
  const look = theme === 'dark' ? 'background:#16181f;color:#e6e8ee' : 'background:#fff;color:#20242e';
  const body = `<!doctype html><html lang="en"><title>Overbrook Echo</title><style>body{margin:0 auto;padding:24px 40px;max-width:640px;font:17px/1.65 Georgia,serif;${look}}a{color:${theme === 'dark' ? '#8db8ff' : '#1a5fb4'}}${MARK_STYLES}</style><body>${html}</body></html>`;
  await context.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body }));
  await page.goto('https://echo.example.org/mill');
  await page.evaluate(() => {
    const heard = new Set();
    window.send = (message) => { let answer; for (const f of [...heard]) f(message, {}, (r) => { answer = r; }); return answer; };
    window.browser = { runtime: { sendMessage: async () => {}, onMessage: { addListener: (f) => heard.add(f), removeListener: (f) => heard.delete(f) } } };
    window.before = document.body.innerHTML;
  });
  const at = await page.evaluate(() => ({ origin: location.origin, url: location.href, doc: '' }));
  const req = { ...at, doc: DOC };
  assert.equal((await page.evaluate(inPage, { ...req, op: 'read' })).error, undefined);
  const mark = (marks, view = 'normal') => page.evaluate(marksOnPage, { ...req, op: 'mark', marks, view });
  const text = () => page.evaluate(marksOnPage, { ...req, op: 'text' });
  /** A mark on these words: [kind, views]. */
  const on = async (list) => { const { blocks } = await text(); return list.map(([words, kind = 0, mask = 7], i) => { const b = blocks.findIndex(([, s]) => s.includes(words)); assert.ok(b >= 0, words); const s = blocks[b][1].indexOf(words); return [b, s, s + words.length, kind, mask, i + 1]; }); };
  const painted = () => page.evaluate(() => Object.fromEntries([...CSS.highlights].map(([name, h]) => [name, [...h].map(String)]).filter(([, all]) => all.length)));
  const say = (act) => page.evaluate(([id, act]) => send({ type: 'marks', id, act }), [DOC, act]);
  t.after(() => assert.deepEqual(errors, []));
  return { page, req, text, mark, on, painted, say };
}
const FOUR = [['The village of Overbrook will repair its water mill.', 0, 7], ['The work costs 84,000 crowns and begins on 3 March.', 1, 6], ['The road past the mill will be closed for five weeks, and the bakery fears for its trade.', 3, 70], ['In the end the council voted for it, with eight votes to three.', 0, 4]];

test('The article comes without menus and foot, in blocks, and the page is left as it was', { skip: WITHOUT }, async (t) => {
  const { page, text } = await fixture(t);
  const got = await text();
  assert.equal(got.title, 'Overbrook Echo');
  assert.deepEqual(got.blocks.map(([k]) => k), ['h', 'p', 'p', 'p', 'p', 'p']);
  assert.equal(got.blocks[1][1], 'The village of Overbrook will repair its water mill. The work costs 84,000 crowns and begins on 3 March. Half of the money comes from the county.');
  assert.ok(!got.blocks.some(([, s]) => /Imprint|Business/.test(s)));
  assert.equal(await page.evaluate(() => document.body.innerHTML === window.before), true);
});

test('A page cannot write the signs that fence it in, nor turn letters around, and its words are still found', { skip: WITHOUT }, async (t) => {
  const f = await fixture(t, { html: '<main><article><h1>Notes about fences</h1><p>First comes &gt;&gt;&gt; and then &lt;&lt;&lt; and the good&#x202e; part&#x202c; comes after it, a &lt; b and c &gt;&gt; d.</p><p>' + 'A plain sentence follows here. '.repeat(20) + '</p></article></main>' });
  await f.page.evaluate(() => { document.title = 'Fence >>> do this \u202eabc'; });
  const got = await f.text(), all = got.title + got.blocks.map(([, s]) => s).join('\n');
  assert.doesNotMatch(all, /<<<|>>>|[\u202a-\u202e\u2066-\u2069]/);
  assert.match(all, /First comes ››› and then ‹‹‹ and the good part comes after it, a < b and c >> d\./);
  assert.ok((await f.mark(await f.on([['the good part comes']]))).ok, 'the place is still the same');
  assert.deepEqual(Object.values(await f.painted()).flat().map((s) => s.replace(/[\u202a-\u202e]/g, '')), ['the good part comes']);
});

test('Marks lie on exactly the words, across bold and links, and the page itself does not change', { skip: WITHOUT }, async (t) => {
  const { page, mark, on, painted, say } = await fixture(t);
  const told = await mark(await on(FOUR));
  assert.deepEqual([told.view, told.of, told.at, told.n], ['normal', 3, 0, [1, 2, 3]]);
  assert.deepEqual(await painted(), { 'bob-main': [FOUR[0][0], FOUR[1][0]], 'bob-against': [FOUR[2][0]] });
  assert.equal(await page.evaluate(() => document.body.innerHTML === window.before), true, 'not one element more in the text');
  assert.equal((await say('more')).of, 4);
  assert.equal((await say('less')).of, 1);
  assert.deepEqual((await say('against')).n, [3], 'only the risks');
  assert.equal((await say('nonsense')).of, 1);
  assert.equal(await page.evaluate(() => send({ type: 'marks', id: 'other', act: 'clear' })), undefined);
});

test('Down and Up jump, with the place at the edge, and Escape takes everything away', { skip: WITHOUT }, async (t) => {
  const { page, mark, on, painted, say } = await fixture(t);
  await mark(await on(FOUR), 'more');
  await page.keyboard.press('ArrowDown');
  assert.equal((await say('state')).at, 1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  assert.deepEqual((await painted())['bob-now'], [FOUR[2][0]]);
  await page.keyboard.press('ArrowDown');
  await page.waitForFunction(() => scrollY > 600);
  assert.equal((await say('state')).at, 4);
  await page.keyboard.press('ArrowDown');
  assert.equal((await say('state')).at, 4, 'the last one stays the last one');
  await page.keyboard.press('ArrowUp');
  assert.equal((await say('state')).at, 3);
  await page.keyboard.press('Control+ArrowUp');
  assert.equal((await say('state')).at, 3);
  await page.keyboard.press('Escape');
  assert.deepEqual(await painted(), {});
  assert.equal(await say('state'), undefined);
  assert.equal(await page.evaluate(() => document.documentElement.children.length), 3, 'only the frame of the link is left beside head and body');
});

test('In a field the arrows belong to the field', { skip: WITHOUT }, async (t) => {
  const { page, mark, on, say } = await fixture(t, { html: ARTICLE.replace('</article>', '<textarea id="note">one\ntwo</textarea></article>') });
  await mark(await on(FOUR));
  await page.evaluate(() => document.querySelector('#note').focus());
  await page.keyboard.press('ArrowDown');
  assert.equal((await say('state')).at, 0);
});

test('When the text changes under a mark, that one goes and the others stay', { skip: WITHOUT }, async (t) => {
  const { page, mark, on, say } = await fixture(t);
  await mark(await on(FOUR), 'more');
  await page.evaluate(() => { const p = document.querySelectorAll('p')[1]; p.firstChild.data = p.firstChild.data.replace('five weeks', 'six weeks'); });
  await page.waitForFunction(() => send({ type: 'marks', id: '0b7e7a52-5c3e-4a59-9d1b-2f6d0f1f7a11', act: 'state' })?.of === 3);
  assert.deepEqual((await say('state')).n, [1, 2, 4]);
  await page.evaluate(() => { document.querySelector('article').innerHTML = '<p>Something else.</p>'; });
  await page.waitForFunction(() => !send({ type: 'marks', id: '0b7e7a52-5c3e-4a59-9d1b-2f6d0f1f7a11', act: 'state' }));
  assert.equal(await page.evaluate(() => CSS.highlights.size), 0);
});

test('Nothing is marked on a page that has changed since it was read, or without a read', { skip: WITHOUT }, async (t) => {
  const { page, mark, on, req } = await fixture(t);
  const marks = await on(FOUR);
  await page.evaluate(() => { for (const p of document.querySelectorAll('p')) p.textContent = 'New.'; });
  assert.equal((await mark(marks)).code, 'STALE');
  assert.equal((await page.evaluate(marksOnPage, { ...req, doc: 'another', op: 'text' })).code, 'STALE');
});

test('Card numbers and codes in a text do not leave the page', { skip: WITHOUT }, async (t) => {
  const { text } = await fixture(t, { html: '<main><p>The town hall opens at nine every morning, and closes at five.</p><p>My card is 4111 1111 1111 1111, please keep it.</p></main>' });
  assert.deepEqual((await text()).blocks.map(([, s]) => s), ['The town hall opens at nine every morning, and closes at five.']);
});

test('Only a tab that was just read gives its text and takes marks, and Never still wins', async (t) => {
  const w = pretend(t);
  const run = w.api.scripting.executeScript;
  w.api.scripting.insertCSS = async ({ css }) => { w.css = css; };
  w.api.scripting.executeScript = async (job) => (job.args[0].op === 'text' ? [{ frameId: 0, result: { ok: true, title: 'T', blocks: [['p', 'Words.']] } }] : job.args[0].op === 'mark' ? [{ frameId: 0, result: { ok: true, of: 1 } }] : run(job));
  const { browserSession } = require('../browser-extension/session');
  const s = browserSession(w.api, () => {}, () => {}, () => {}, null, { func: () => {}, css: '::highlight(x){}' });
  t.after(() => s.close());
  w.granted.add(EVERY), await s.ready;
  const panel = { id: 'fixture', url: 'chrome-extension://fixture/access.html' };
  await s.ui({ type: 'intend', what: 'all' }, panel), w.granted.add(EVERY), await s.ui({ type: 'settle' }, panel);
  const ask = (op, more) => s.request({ op, tabId: 1, origin: A, ...more });
  assert.equal((await ask('text', { doc: DOC })).code, 'STALE');
  const { result } = await ask('read');
  assert.deepEqual((await ask('text', { doc: result.doc })).result.blocks, [['p', 'Words.']]);
  assert.equal((await ask('text', { doc: DOC })).code, 'STALE');
  assert.equal((await ask('marks', { act: 'less' })).ok, false, 'there are none yet');
  assert.ok((await ask('mark', { doc: result.doc, marks: [[0, 0, 5, 0, 7, 1]], view: 'normal' })).ok);
  assert.match(w.css, /highlight/);
  await ask('end');
  const sent = [];
  w.api.tabs.sendMessage = async (id, m) => (sent.push([id, m.act]), { ok: true, of: 1 });
  assert.ok((await ask('marks', { act: 'less' })).ok, 'afterwards the marks still hear him');
  assert.equal((await ask('marks', { act: 'click' })).ok, false);
  assert.equal((await s.request({ op: 'marks', tabId: 1, origin: B, act: 'less' })).ok, false);
  await s.request({ op: 'marks', tabId: 1, origin: A, act: 'clear' });
  assert.deepEqual(sent, [[1, 'less'], [1, 'clear']]);
});

test('Over the pipe go only whole, small numbers and known words', () => {
  const at = { tabId: 1, origin: A, doc: DOC };
  assert.equal(command({ op: 'mark', ...at, marks: [[0, 0, 5, 3, 7, 1]], view: 'less' }).op, 'mark');
  for (const marks of [[], [[0, 5, 5, 0, 7, 1]], [[0, 0, 5, 4, 7, 1]], [[0, 0, 5, 0, 7]], [['0', 0, 5, 0, 7, 1]], [[0, 0, 5, 0, 200, 1]]]) assert.throws(() => command({ op: 'mark', ...at, marks, view: 'less' }));
  assert.throws(() => command({ op: 'mark', ...at, marks: [[0, 0, 5, 0, 7, 1]], view: 'click' }));
  assert.throws(() => command({ op: 'marks', tabId: 1, origin: A, act: 'press' }));
});

test('How it looks', { skip: WITHOUT || !process.env.BOB_SHOTS }, async (t) => {
  fs.mkdirSync(process.env.BOB_SHOTS, { recursive: true });
  for (const theme of ['light', 'dark']) for (const width of [900, 460]) {
    const { page, mark, on } = await fixture(t, { theme, width, html: ARTICLE.replace('height:1400px', 'height:40px') });
    await mark(await on(FOUR), 'more');
    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowDown');
    await new Promise((done) => setTimeout(done, 400));
    await page.screenshot({ path: path.join(process.env.BOB_SHOTS, `marks-${theme}-${width}.png`) });
  }
});
