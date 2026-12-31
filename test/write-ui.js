'use strict';
// The pages "Templates" and "Proofreader" with the real parts behind them, and the small card and the thin lines beside a text:
// a pasted text becomes a template by a few clicks, a mistake in the box is marked and put right, dark and light, narrow and wide.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip, tool } = require('./documents-home');
const { FAMILIES, family } = require('./templates-bench');

const all = family(FAMILIES[0][0]), ROOT = path.join(__dirname, '..');
async function show(t, page, o = {}) {
  const files = all.slice(1).map((x, i) => ({ path: `/d/${i}`, name: `Offer ${['June', 'July', 'August', 'May'][i]}.docx`, mtime: Date.now() - (i + 1) * 30 * 864e5, whole: x.text })), values = { marks: true };
  const library = { search: async () => files, words: async (p) => ({ passages: [{ text: files.find((f) => f.path === p).whole }] }) };
  return open(t, { page, also: [page], ...o, parts: { library: { library } }, ctx: { isWin: true, ROOT, broadcast() {}, onSettings() {}, input: { raw: { foreground: () => 1 } },
    settings: { get: (k) => values[k], set: (p) => Object.assign(values, p), key: () => 'synthetic', view: () => ({}) }, clip: { leave: async (s) => { values.copied = s; } },
    templates: { soon: 1e8, make: () => Object.assign(new EventEmitter(), { postMessage() {} }) }, proof: { soon: 1e8 } } });
}

for (const [width, theme] of [[1180, 'dark'], [460, 'light']]) test(`a pasted mail becomes a template, ${theme} at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const r = await show(t, 'templates', { width, theme, height: 1000 }), { p } = r;
  await p.getByText('No templates yet').first().waitFor();
  await clean(r, `templates empty ${width}`);
  await p.getByLabel('A text for a new template').fill(all[0].text);
  await r.press('Find what changes');
  await p.getByRole('heading', { name: 'Here is what changes' }).waitFor();
  assert.equal(await p.locator('.tp-gap').count(), 5);
  await clean(r, `templates draft ${width}`);
  // A click on a gap brings its card, and what is changed there counts at once.
  await p.locator('.tp-gap', { hasText: 'Miller Ltd' }).click();
  await p.locator('.tp-bubble input').first().fill('company');
  await clean(r, `templates gap ${width}`);
  await r.press('Done');
  await p.locator('.tp-gap', { hasText: 'company' }).waitFor();
  await p.locator('.tp-gap', { hasText: 'garden house' }).click();
  await p.getByRole('combobox', { name: 'Kind' }).selectOption('choice');
  await p.locator('.tp-bubble textarea').fill('the garden house\na wooden shed');
  await clean(r, `templates choice ${width}`);
  await p.keyboard.press('Escape');
  await p.locator('.tp-bubble').waitFor({ state: 'detached' });
  // Words that are selected become a gap of their own.
  await p.evaluate(() => { const s = [...document.querySelectorAll('.tp-paper span[data-from]')].find((x) => x.textContent.includes('just call me')), i = s.textContent.indexOf('call'), q = document.createRange(); q.setStart(s.firstChild, i); q.setEnd(s.firstChild, i + 4); getSelection().removeAllRanges(); getSelection().addRange(q); });
  await r.press('Make a gap');
  await p.locator('.tp-bubble input').first().fill('how');
  await p.keyboard.press('Enter');
  await p.locator('.tp-gap', { hasText: 'how' }).click();
  await r.press('No gap');
  await p.locator('.tp-bubble').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.tp-gap').count(), 5);
  await r.press('Edit the text');
  assert.match(await p.locator('.tp-edit textarea').inputValue(), /interest in ‹[^›]*: the garden house \| a wooden shed›\. We are glad to offer it to ‹company› for/);
  await clean(r, `templates as text ${width}`);
  await r.press('Show the gaps');
  await p.locator('.tp-paper').waitFor();
  await p.getByRole('textbox', { name: /^Mark \(/ }).fill('the');
  await r.press('Save');
  await p.getByText(/So short a word/).first().waitFor();
  await p.getByRole('textbox', { name: /^Mark \(/ }).fill(';offer');
  await r.press('Save');
  await p.locator('.tp-list .row', { hasText: 'Offer' }).waitFor();
  const dir = path.join(r.dir, 'Bob', 'Templates');
  assert.match(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]), 'utf8'), /^Name: Offer\nMark: ;offer\nKind: mail\n/);
  // More of them, one of a file that is gone.
  for (const [n, m, x] of [['Thank you', ';ty', 'Thank you for coming in on ‹date: date›. We liked talking to you and will write again soon.'], ['A rather long name for a letter that goes to every parent of the class', ';parentsofclass', 'Dear parents,']]) fs.writeFileSync(path.join(dir, `${n}.template.txt`), `Name: ${n}\nMark: ${m}\nKind: text\n---\n${x}\n`);
  fs.writeFileSync(path.join(dir, 'Bill.template.txt'), 'Name: Bill\nKind: excel\nFile: Bill.template.xlsx\n---\n');
  await p.evaluate(() => window.tell({ page: 'templates', data: { refresh: true } }));
  await p.locator('.tp-list .row').nth(3).waitFor();
  await p.locator('.toast').waitFor({ state: 'hidden' }); // the words it lies on for a moment are read as well
  await clean(r, `templates list ${width}`);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.tp-list .row')].filter((row) => { const k = row.querySelector('.mark kbd')?.getBoundingClientRect(), n = row.querySelector('.title').getBoundingClientRect(); return k && k.right > n.left + 1 && k.bottom > n.top + 1; }).map((row) => row.innerText)), [], 'a mark lies on a name');
  await p.getByRole('button', { name: 'More for Thank you' }).click();
  await p.getByRole('menuitem', { name: 'Delete' }).click();
  await p.getByText('“Thank you” is deleted.').first().waitFor();
  await r.press('Undo');
  await p.locator('.tp-list .row', { hasText: 'Thank you' }).waitFor();
  await p.locator('.tp-list .row', { hasText: ';offer' }).getByRole('button', { name: /Change/ }).click();
  await p.getByRole('heading', { name: 'Change this template' }).waitFor();
  assert.equal(await p.locator('.tp-gap').count(), 5);
  await r.press('Cancel');
  r.fine();
});

for (const [width, theme] of [[1180, 'light'], [460, 'dark']]) test(`the proofreader: mistakes in the box, both levels, words, ${theme} at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const r = await show(t, 'proof', { width, theme, height: 1000 }), { p } = r;
  await p.locator('.pf-fix', { hasText: '→ receive' }).waitFor();
  await clean(r, `proof ${width}`);
  await p.locator('.pf-fix', { hasText: '→ receive' }).click();
  await p.locator('.pf-fix', { hasText: 'recieve' }).waitFor({ state: 'detached' });
  assert.match(await p.locator('.pf-text').inputValue(), /will receive/);
  await p.getByRole('switch', { name: 'Check what I write' }).click();
  await p.getByText(/It’s on/).first().waitFor();
  await p.getByRole('button', { name: 'Languages and words' }).click();
  await p.getByLabel('A word of yours').fill('Zorbix');
  await r.press('Add');
  await p.locator('.pf-chip', { hasText: 'zorbix' }).waitFor();
  await clean(r, `proof words ${width}`);
  r.fine();
});

const CARDS = {
  mark: { kind: 'mark', keys: true, mark: { kind: 'spelling', words: 'recieve', fix: ['receive', 'relieve'], why: '', serious: false } },
  tone: { kind: 'mark', keys: true, mark: { kind: 'tone', words: 'as I already told you three times', fix: ['as I mentioned'], why: 'It sounds annoyed', serious: true } },
  bracket: { kind: 'mark', mark: { kind: 'bracket', words: '(', fix: [], why: '' } },
  list: { kind: 'list', marks: [{ key: 'a', kind: 'spelling', words: 'recieve', fix: ['receive'], why: '' }, { key: 'b', kind: 'date', words: 'Monday', fix: ['Tuesday'], why: 'October 13, 2026 is a Tuesday' }, { key: 'c', kind: 'double', words: 'the the', fix: ['the'], why: '' }] },
  dot: { kind: 'dot', count: 3, serious: true },
  hold: { kind: 'hold', title: 'This goes to Paula Winter, not to “Peter”', words: 'I’m holding on for one second.' },
  question: { kind: 'hold', question: true, title: '2 gaps are still open', words: 'Fill it in first, or send it as it is.', yes: 'Send anyway' },
  offer: { kind: 'offer', title: 'You’ve written nearly this three times', words: 'Shall I make a template of it? Then a few letters are enough.', yes: 'Make a template', no: 'No, thanks' },
  gaps: { kind: 'gaps', name: 'Offer', go: 'Insert', gaps: [{ key: 'receiver', name: 'receiver', kind: 'person', options: [], value: 'Paula Winter', from: 'who gets it' }, { key: 'price', name: 'price', kind: 'amount', options: [], value: '', from: '' }, { key: 'size', name: 'size', kind: 'choice', options: ['small', 'large'], value: 'large', from: 'from what you copied' }, { key: 'until', name: 'valid until', kind: 'date', options: [], value: 'October 27, 2026', from: 'in two weeks' }, { key: 'more', name: 'a few words about it', kind: 'text', long: true, options: [], value: '', from: '' }] },
};
for (const look of ['dark', 'light']) test(`the small card and the lines, ${look}`, { skip, timeout: 60000 }, async (t) => {
  const browser = await tool.chromium.launch(), p = await browser.newPage({ viewport: { width: 420, height: 560 } }), errors = [], shots = process.env.BOB_DOCUMENTS_SHOTS;
  t.after(() => browser.close());
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (route) => { const f = path.join(ROOT, new URL(route.request().url()).pathname.startsWith('/assets/') ? '' : 'src/renderer', new URL(route.request().url()).pathname); return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 }); });
  await p.addInitScript((settings) => {
    const heard = {};
    window.sent = [];
    window.tell = (n, d) => (heard[n] || []).forEach((fn) => fn(d));
    window.bobApi = { ease: {}, settings, on: (n, fn) => (heard[n] ||= []).push(fn), send: (n, d) => window.sent.push([n, d]), invoke: async () => settings };
  }, { ...require('../src/main/settings').DEFAULTS, look });
  await p.goto('https://bob.invalid/writing-card.html');
  await p.waitForFunction(() => window.sent.some(([n]) => n === 'signs:cardready'));
  await p.evaluate(() => window.tell('settings', window.bobApi.settings));
  await p.evaluate((c) => { document.documentElement.style.background = c; }, look === 'dark' ? '#2b2e38' : '#dfe3ea');
  let id = 0;
  for (const [name, card] of Object.entries(CARDS)) {
    await p.evaluate((d) => window.tell('signs:card', d), { ...card, id: ++id });
    await p.waitForTimeout(260);
    const size = await p.evaluate((n) => window.sent.findLast(([x, d]) => x === 'signs:cardsize' && d.id === n)?.[1], id);
    assert.ok(size.width >= 60 && size.width <= 420 && size.height >= 50 && size.height < 560, `${name}: ${JSON.stringify(size)}`);
    const over = await p.evaluate(() => [...document.querySelectorAll('#card *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className || e.tagName));
    assert.deepEqual(over, [], name);
    if (shots) await p.screenshot({ path: path.join(shots, `card-${name}-${look}.png`), clip: { x: 0, y: 0, width: size.width, height: size.height } });
  }
  // The gaps: the first empty one has the keyboard, Tab goes on, Enter sends all of them, a wrong one is told.
  assert.equal(await p.evaluate(() => document.activeElement.closest('label')?.innerText.trim()), 'price');
  await p.keyboard.type('980');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'SELECT');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Enter');
  const done = await p.evaluate(() => window.sent.findLast(([n]) => n === 'signs:carddo')[1]);
  assert.deepEqual([done.do, done.data.price, done.data.size, done.data.receiver], ['done', '980', 'large', 'Paula Winter']);
  await p.evaluate((d) => window.tell('signs:card', d), { ...CARDS.gaps, id, again: true, wrong: { until: 'I don’t know which day “soon” is.' } });
  await p.getByText('I don’t know which day').first().waitFor();
  if (shots) await p.screenshot({ path: path.join(shots, `card-wrong-${look}.png`) });
  assert.deepEqual(errors, []);
});

test('the lines in other programs stand still when Bob is set to less motion', { skip }, async (t) => {
  const { easeOf } = require('../src/main/ease'), dir = path.join(__dirname, '../src/renderer');
  const b = await tool.chromium.launch();
  t.after(() => b.close());
  for (const [motion, moving] of [['less', 0], ['auto', 2]]) {
    const p = await b.newPage();
    await p.route('**/*', (r) => { const f = path.join(dir, new URL(r.request().url()).pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404 }); });
    await p.addInitScript((ease) => { const h = {}; window.tell = (n, d) => h[n].forEach((f) => f(d)); window.bobApi = { ease, on: (n, f) => (h[n] ||= []).push(f), send() {} }; }, easeOf({ motion }));
    await p.goto('https://bob.invalid/writing-lines.html');
    await p.evaluate(() => window.tell('signs:lines', { marks: [{ kind: 'gap', rects: [[20, 20, 80, 16]] }, { kind: 'spelling', rects: [[20, 60, 80, 16]] }] }));
    assert.equal(await p.evaluate(() => document.getAnimations().length), moving, motion);
  }
});
