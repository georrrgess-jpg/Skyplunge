'use strict';
// The page "Carry over" in Bob's real window, in Chromium without a network. The engine behind it is the real one, on a
// sheet and papers in memory; where a state is hard to come by, its view is written out here.
// BOB_CARRY_SHOTS=<folder> keeps a picture of each state, BOB_CARRY_ONLY=<look> takes one look only.
require('./own-home');
const YES = '.cv-yes:not(.parting *)'; // the button, and not what is still seen fading of the one before it
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { playwright } = require('./access-checks');
const { clean } = require('./documents-home');
const { easeOf } = require('../src/main/ease');
const { EventEmitter } = require('node:events');
const { noted } = require('../src/main/carry-over/to/common');
const { cards, put } = require('./carry-over/cards');
const { bob, invoice } = require('./carry-over/bob');

const tool = playwright(), ROOT = path.join(__dirname, '..'), skip = tool ? false : 'Playwright is not installed here', SHOTS = process.env.BOB_CARRY_SHOTS;
let browser;
test.before(async () => { if (tool) browser = await tool.chromium.launch(); });
test.after(() => browser?.close());

const NOW = Date.now(), H = 3600e3;
const WAYS = [
  { id: 'w1', name: 'Harbour Print into Expenses', from: 'invoice from Harbour Print', to: 'Expenses', used: 12, at: NOW - 2 * H, order: 'dmy', fields: [['Rechnungsdatum', 'Date'], ['the sender', 'Supplier'], ['Rechnungsnummer', 'Invoice no.'], ['Nettobetrag', 'Net'], ['MwSt.', 'VAT'], ['Gesamtbetrag', 'Total'], ['always “Print”', 'Category']] },
  { id: 'w2', name: 'receipt into Household', from: 'receipt', to: 'Household', used: 1, at: NOW - 60 * H, order: '', fields: [['Total', 'Amount'], ['its date', 'Day']] },
];
const view = (more = {}) => ({ stage: 'empty', trouble: '', names: null, card: null, batch: null, ways: [], waiting: [], kept: true, choose: null, sent: 0, fresh: false, asking: false, paused: false, ...more });
const papers = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `f${from + i}`, name: `Invoice ${1043 + from + i}.pdf` }));
const batchOf = (more = {}) => ({ id: 'b1', undo: true, out: 0, name: 'March', to: 'Expenses', total: 23, more: 0, done: 0, running: false, in: 0, there: 0, wait: 0, left: 0, ready: 0, stopped: false, why: '', code: '', last: [], waiting: [], failed: [], broken: 0, ...more });
const GROUPS = [
  { why: 'order|c1|a', kind: 'order', text: '3 dates that can be read in two ways', items: papers(3, 4).map((i) => ({ ...i, why: 'Date: This date can be read in two ways.', open: true })) },
  { why: 'habit|c7|b', kind: 'habit', text: '2 values taken over from earlier rows', items: papers(2, 9).map((i) => ({ ...i, why: 'Category: As in the last three rows of this supplier.', open: true })) },
  { why: 'twin||', kind: 'twin', text: '1 entry that is there already with other values', items: papers(1, 14).map((i) => ({ ...i, why: 'It is there already, in row 5, with another total.', open: true })) },
];
const FAILED = [{ id: 'f20', name: 'Scan 0007.pdf', why: 'It is protected with a password.' }];

/** Bob's window with this page open. @param pages { view, … } what the part behind the page would answer */
async function open(t, answers, { width = 1180, height = 860, theme = 'dark', ease = {} } = {}) {
  const p = await browser.newPage({ viewport: { width, height } }), errors = [], calls = [];
  t.after(() => p.close());
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.stack || e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url()), f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    if (url.origin !== 'https://bob.invalid') { errors.push('Asked for ' + url.origin); return route.abort(); }
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await p.exposeFunction('askBob', async (req) => {
    if (req.page === 'home') return req.name === 'start' ? { page: 'carry-over', pages: ['start', 'settings', 'documents', 'carry-over'], state: { state: 'ready' } } : {};
    if (req.page !== 'carry-over') return { ok: true };
    if (req.name === 'enter') return { ok: true, value: 'visit-1' };
    if (req.name !== 'view') calls.push([req.name, req.name === 'leave' ? req.data : req.data?.data]);
    if (req.name === 'leave') return { ok: true };
    assert.equal(req.data?.id, 'visit-1');
    try {
      if (!answers[req.name]) throw Error('Nobody answers ' + req.name);
      return { ok: true, value: structuredClone(await answers[req.name](req.data.data)) };
    } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript(({ settings, ease }) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn({ page: 'carry-over', data: d }));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send() {}, paths: () => [],
      async invoke(name, req) {
        if (name === 'settings:get') return settings;
        if (req.page === 'home' && req.name === 'there') window.ready = true;
        return window.askBob(req);
      } };
  }, { settings: { ...require('../src/main/settings').DEFAULTS, look: theme === 'light' ? 'light' : 'dark', shortcutsWork: true }, ease: easeOf({ contrast: theme === 'high' ? 'high' : 'auto', ...ease }) });
  await p.goto('https://bob.invalid/home.html');
  await p.waitForFunction(() => window.ready).catch(() => { throw Error('The window did not open. ' + errors.join(' | ')); });
  await p.locator('.cv-now > *').first().waitFor();
  return { p, errors, calls, tell: (v) => p.evaluate((v) => window.tell(v), v), press: (name, o) => p.getByRole('button', { name, exact: true, ...o }).first().click(), fine: () => assert.deepEqual(errors, []) };
}
const c = cards();
const wrongMade = put(structuredClone(c.wrong), 'Total', { state: 'doubt', why: 'It did not arrive as it should.' }) && c.wrong;
/** Every state of the page: what is told, and what is pressed to get there. */
const STATES = {
  empty: { view: view({ ways: WAYS }) },
  first: { view: view({ kept: false }) },
  choose: { view: view({ choose: { what: 'target', options: [{ id: 'a', name: 'Expenses 2026.xlsx' }, { id: 'b', name: 'Expenses 2025.xlsx, in OneDrive' }, { id: 'c', name: 'Travel expenses.docx' }] } }) },
  reading: { view: view({ stage: 'reading', names: { from: 'Harbour Print 1043.pdf', to: 'Expenses' }, step: 'Reading page 3 of 8' }), wait: 800 },
  ready: { view: view({ stage: 'ready', card: c.sure }) },
  doubt: { view: view({ stage: 'ready', card: c.doubt, sent: 3, asking: true }) },
  twin: { view: view({ stage: 'ready', card: c.twin }) },
  long: { view: view({ stage: 'ready', card: c.long }) },
  dates: { view: view({ stage: 'ready', card: c.dates }) },
  writing: { view: view({ stage: 'writing', card: { ...c.sure, stage: 'writing' } }) },
  done: { view: view({ stage: 'done', fresh: true, card: (() => { const x = structuredClone(c.sure); Object.assign(x, { stage: 'done', place: 'row 13' }); x.rows[0].at = 13; return x; })() }) },
  wrong: { view: view({ stage: 'done', fresh: true, card: (() => { const x = structuredClone(wrongMade); x.rows[0].at = 13; return x; })() }) },
  undone: { view: view({ stage: 'done', fresh: false, card: { ...c.sure, stage: 'done', place: 'row 13' } }) },
  trouble: { view: view({ stage: 'trouble', trouble: 'Expenses.xlsx is open on another PC.' }) },
  running: { view: view({ stage: 'batch', batch: batchOf({ running: true, done: 8, in: 5, there: 1, wait: 2, left: 15, last: [...papers(4), papers(1, 4)[0]].map((i, k) => ({ ...i, state: k === 4 ? 'look' : k === 2 ? 'there' : 'in', at: k + 13 })) }) }) },
  needs: { view: view({ stage: 'batch', ways: WAYS, batch: batchOf({ done: 23, in: 15, there: 1, wait: 6, last: [], waiting: GROUPS, failed: FAILED }) }) },
  over: { view: view({ stage: 'batch-done', batch: batchOf({ done: 23, in: 22, there: 1 }) }) },
  halted: { view: view({ stage: 'batch', batch: batchOf({ done: 8, in: 8, left: 15, ready: 0, why: 'Expenses.xlsx is open on another PC.', code: 'open-elsewhere', more: 40 }) }) },
};
const LOOKS = { dark: { theme: 'dark' }, light: { theme: 'light' }, high: { theme: 'high' }, narrow: { width: 460, height: 900, theme: 'light' }, large: { width: 1180, height: 860, theme: 'dark', ease: { textSize: 200 } }, least: { width: 560, height: 700, theme: 'light', ease: { textSize: 200 } } };

for (const [look, more] of Object.entries(LOOKS)) {
  if (process.env.BOB_CARRY_ONLY && process.env.BOB_CARRY_ONLY !== look) continue;
  test(`every state, ${look}`, { skip }, async (t) => {
    let now;
    const r = await open(t, { view: () => now || STATES.empty.view }, more);
    for (const [name, s] of Object.entries(STATES)) {
      await r.tell(now = s.view);
      if (s.wait) await r.p.waitForTimeout(s.wait);
      if (SHOTS) { await r.p.evaluate(() => { document.querySelector('.cv')?.scrollIntoView(); }); await r.p.waitForTimeout(450); await r.p.screenshot({ path: path.join(SHOTS, `page-${name}-${look}.png`) }); }
      await clean(r, `${name}, ${look}`, { least: look === 'high' ? 7 : 4.5 });
    }
  });
}

/** The page with the whole of Bob behind it: his own part and engine, papers and a sheet in memory. */
async function live(t, papers, { world, setup, look, kept, ...more } = {}) {
  const pages = new Map(), win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection() {} });
  const b = await bob(t, papers, { pages, homeWindow: () => win, world, setup, ...more });
  const act = (name) => (data) => pages.get('carry-over')[name]({ id: b.visit, data });
  // The sheet in memory notes a step for the undo that says nothing: here the rows that came last go out again.
  b.w.noted = () => noted(b.ctx, { op: 'added', to: 'file', id: 'memory', sheet: '', ids: [], n: 1, name: 'Expenses' });
  b.parts.undo.inside.undoJob = async (...ids) => {
    const { journal } = b.parts.undo.inside;
    let all = 0;
    for (const id of ids) { const n = b.adds?.shift() ?? 1; b.w.rows.splice(-n); journal.jobs.find((j) => j.id === id).undone = 1; all += n; }
    return `Taken back: ${all} new rows in Expenses.`;
  };
  b.visit = pages.get('carry-over').enter();
  b.dialogs = [];
  b.ctx.electron = { ...b.ctx.electron, dialog: { showOpenDialog: async (_, o) => { b.dialogs.push(o); return b.picks?.length ? { canceled: false, filePaths: [b.picks.shift()] } : { canceled: true, filePaths: [] }; } } };
  const r = await open(t, Object.fromEntries([...Object.keys(pages.get('carry-over'))].filter((n) => !['enter', 'leave'].includes(n)).map((n) => [n, act(n)])), look);
  b.ctx.home.tell = (page, data) => page === 'carry-over' && r.p.evaluate((d) => window.tell(d), structuredClone(data)).catch(() => {});
  return { b, ...r, sees: (words) => r.p.getByText(words).first().waitFor(), row: (label) => r.p.locator('.cv-table tr', { has: r.p.locator('th span', { hasText: label }) }) };
}
const begin = async (r, into = 'expenses') => {
  await r.p.locator('[data-kind="say"]').nth(1).click();
  await r.p.getByLabel('Into: By its name').fill(into);
  await r.press('Show me what goes where');
};
const last = (b) => b.w.rows.at(-1);
const shots = async (r, name) => { if (SHOTS) { await r.p.waitForTimeout(500); await r.p.screenshot({ path: path.join(SHOTS, `live-${name}.png`) }); } };
const shot = shots;

test('from the first press to the row in the sheet, shown, and taken back', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice() }), { b, p } = r;
  await r.press('Show me what goes where');
  await r.sees('Choose where it goes.');
  assert.deepEqual(r.calls, []);
  await begin(r);
  await p.locator(YES).waitFor();
  assert.equal(await r.row('Total').locator('.cc-show').textContent(), '226.10 EUR');
  assert.match(await r.row('Total').locator('.cv-source').innerText(), /Gesamtbetrag 226,10 €/);
  assert.equal(b.w.rows.length, 4, 'nothing is written before the yes');
  await p.locator(YES).click();
  await r.sees(/It’s in Expenses, row 6\. I read it back\./);
  assert.equal(last(b)[5], 226.1);
  await shot(r, 'done');
  await r.press('Show row 6');
  await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
  assert.ok(b.w.log.includes('show 6'));
  await p.locator('.cv-acts').first().getByRole('button', { name: 'Undo', exact: true }).click();
  await r.sees('Taken back: 1 new rows in Expenses.');
  assert.equal(b.w.rows.length, 4);
  await r.press('Show it once more');
  await p.locator(YES).waitFor();
  assert.equal(b.w.rows.length, 4);
  r.fine();
});

test('a value is put right in its place; a wrong one is said, and nothing moves while somebody types', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice(1044, { date: '03/04/2026' }) }), { b, p } = r;
  await begin(r);
  await p.locator(YES).waitFor();
  assert.equal(await p.locator('.cv-table tbody tr').first().locator('th').innerText(), 'Date', 'what is to be looked at comes first');
  await r.row('Date').locator('.cc-option').last().click();
  await p.waitForFunction(() => !document.querySelector('.cc-option'));
  await r.row('Total').locator('.cc-value').click();
  const box = p.locator('.cc-input');
  await box.fill('a lot');
  assert.equal(await p.locator(YES).textContent(), 'Keep it');
  // Told in the middle of it: the box stays.
  await r.tell({ ...b.engine.view(), asking: false, paused: true });
  assert.equal(await box.inputValue(), 'a lot');
  await box.press('Enter');
  await r.sees('That is no number.');
  assert.equal(await p.getByText('That is no number.').count(), 1);
  assert.equal(await p.locator(YES).textContent(), 'Keep it');
  assert.equal(await box.inputValue(), 'a lot', 'what they typed is not lost');
  await shot(r, 'refused');
  await box.fill('227.10');
  await p.locator(YES).click(); // keeps it, and does not write yet
  await p.waitForFunction(() => /227\.10/.test([...document.querySelectorAll('.cv-table tr')].map((e) => e.innerText).join()));
  assert.equal(b.w.rows.length, 4);
  await p.locator(YES).click();
  await r.sees(/I read it back/);
  assert.equal(last(b)[5], 227.1);
  r.fine();
});

test('from the keyboard alone, and with less motion', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice() }, { look: { ease: { motion: 'less' } } }), { b, p } = r;
  const on = () => p.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.getAttribute('aria-label'));
  await p.locator('[data-kind="say"]').nth(1).focus();
  await p.keyboard.press('Enter');
  assert.equal(await on(), 'Into: By its name');
  await p.keyboard.type('expenses');
  await p.keyboard.press('Enter');
  await p.locator(YES).waitFor();
  await r.row('Net').locator('.cc-value').focus();
  await p.keyboard.press('ArrowDown');
  assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /36\.10/);
  await p.keyboard.press('Enter');
  await p.keyboard.type('40');
  await p.keyboard.press('Escape');
  await p.locator('.cc-input').waitFor({ state: 'detached' });
  assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /36\.10/, 'Escape puts it back, and the keyboard stays there');
  await p.locator(YES).focus();
  await p.keyboard.press('Enter');
  await r.sees(/I read it back/);
  assert.equal(b.w.rows.length, 5);
  assert.notEqual(await p.evaluate(() => document.activeElement.tagName), 'BODY', 'the keyboard is not lost');
  assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 200 && a.effect.target?.closest('.cv')).length), 0);
  r.fine();
});

const MARCH = { 'One.pdf': invoice(1043), 'Two.pdf': invoice(1050), 'Three.pdf': invoice(1051, { date: '03/04/2026' }), 'Four.pdf': invoice(1052, { date: '05/04/2026' }), 'Five.pdf': invoice(1053) };
for (const wide of [true, false]) test(`the same for a folder: those that are clear go in, one answer settles the dates, one is opened${wide ? '' : ', narrow'}`, { skip }, async (t) => {
  const shot = (r, name) => shots(r, wide ? name : `${name}-narrow`), r = await live(t, MARCH, { look: wide ? {} : LOOKS.narrow }), { b, p } = r;
  await begin(r);
  await p.locator(YES).click();
  await r.sees(/I read it back/);
  await r.press('Do it for more');
  await shot(r, 'more');
  await p.getByRole('menuitem', { name: 'All papers in the same folder' }).click();
  await r.sees('Needs you');
  await p.waitForFunction(() => /wait for you/.test(document.querySelector('.cv-count')?.textContent));
  assert.equal(b.w.rows.length, 7, 'three of five are clear');
  await shot(r, 'needs');
  await p.locator('.cv-group').getByRole('button', { name: 'Open: Three.pdf' }).click();
  await p.locator('.cv-inner .cv-table:not(.parting *)').waitFor();
  await shot(r, 'opened');
  await clean(r, 'opened');
  assert.equal(await p.evaluate(() => document.activeElement.className), 'cv-name');
  await p.locator('.cv-group').getByRole('button', { name: 'Close: Three.pdf' }).click();
  await r.press('Day first');
  const put = p.getByRole('button', { name: /^Put in/ });
  await Promise.race([put.first().waitFor(), p.waitForFunction(() => !document.querySelector('.cv-group'))]);
  if (await put.count()) await put.first().click();
  await b.until(() => b.w.rows.length === 9);
  await p.waitForFunction(() => /5 are in\./.test(document.querySelector('.cv-count')?.textContent) || /are in/.test(document.querySelector('.cv-count')?.textContent));
  assert.deepEqual(b.w.rows.slice(-2).map((x) => x[0].date), ['2026-04-03', '2026-04-05']);
  await shot(r, 'over');
  // Two entries in the history by now, and the card of the first one is not touched.
  assert.equal(b.engine.batch.entries.length, 2);
  b.adds = [2, 2];
  await r.press('Undo all');
  await p.waitForFunction(() => document.querySelector('.cv-count').textContent === '4 were taken back.');
  assert.equal(b.w.rows.length, 5);
  assert.equal(b.engine.entry.undone, undefined);
  assert.equal(await p.getByRole('button', { name: 'Undo all' }).count(), 0);
  await shot(r, 'back');
  r.fine();
});

test('ways: what goes where, a new name, forgotten and brought back', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice() }), { b, p } = r;
  await begin(r);
  await p.locator(YES).click();
  await r.sees(/I read it back/);
  await p.locator('.cv-now').getByRole('button', { name: 'Close', exact: true }).click();
  await r.sees('Ways I remember');
  await p.locator('.cv-unfold').click();
  assert.match(await p.locator('.cv-pairs').innerText(), /Rechnungsnummer/);
  await shot(r, 'way');
  await p.locator('.cv-way [aria-haspopup]').click();
  await p.getByRole('menuitem', { name: 'Rename' }).click();
  await p.keyboard.type('Printer');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('.cv-wayname')?.textContent === 'Printer');
  await b.until(() => b.engine.ways.list()[0].name === 'Printer');
  await p.locator('.cv-way [aria-haspopup]').click();
  await p.getByRole('menuitem', { name: 'Delete' }).click();
  await r.sees('Forgotten: Printer');
  assert.equal(b.engine.ways.list().length, 0);
  await shot(r, 'forgotten');
  await p.locator('.undone').getByRole('button', { name: 'Undo' }).click();
  await b.until(() => b.engine.ways.list().length === 1);
  await p.locator('.cv-way').waitFor();
  await p.getByRole('button', { name: /^Use it/ }).click();
  assert.match(await p.locator('[data-kind="way"]').innerText(), /Expenses/);
  r.fine();
});

test('a file from the dialog, one of several sheets, and what cannot be found is said once', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice() }, { setup: (w) => { w.targets = () => (w.some ? [{ id: 't1', kind: 'excel', name: 'Expenses' }, { id: 't2', kind: 'excel', name: 'Expenses 2025' }] : []); } }), { b, p } = r;
  b.picks = ['/papers/Harbour Print.pdf'];
  await p.locator('[data-kind="file"]').first().click();
  await p.locator('[data-kind="file"][aria-pressed="true"]').waitFor();
  assert.match(await p.locator('[data-kind="file"]').first().innerText(), /Harbour Print\.pdf/);
  assert.doesNotMatch(await p.content(), /\/papers\//, 'no path is known on the page');
  await begin(r, 'nowhere');
  await p.locator('.cv-line .note').waitFor();
  assert.match(await p.locator('.cv-line').innerText(), /nowhere/i);
  assert.equal(await p.locator('.cv-first').count(), 1);
  await shot(r, 'nowhere');
  b.w.some = true;
  await r.press('Show me what goes where');
  await r.sees('Which one shall it go into?');
  await r.press('Expenses 2025');
  await p.locator(YES).waitFor();
  r.fine();
});

test('what a paper says is text, wherever it stands', { skip }, async (t) => {
  const evil = '<img src=x onerror=alert(1)>', r = await live(t, { [`${evil}.pdf`]: invoice(1060, { who: `Harbour ${evil} GmbH` }) }), { p } = r;
  await begin(r);
  await p.locator(YES).waitFor();
  assert.equal(await p.locator('.cv img').count(), 0);
  assert.match(await p.locator('.cv-table:not(.parting *)').innerText(), /<img src=x/);
  r.fine();
});

test('presses in the first moment count, and leaving ends the visit', { skip }, async (t) => {
  const r = await open(t, { view: () => STATES.ready.view, write: () => STATES.writing.view, close: () => view() });
  await r.press('Put them in');
  await r.p.waitForFunction(() => /Putting it in/.test(document.querySelector('.cv-title')?.innerText));
  assert.deepEqual(r.calls.map(([n]) => n), ['write']);
  await r.p.getByRole('button', { name: 'Documents', exact: true }).first().click();
  await r.p.waitForFunction(() => !document.querySelector('.cv'));
  assert.deepEqual(r.calls.at(-1), ['leave', 'visit-1']);
});

/** A real list: many people with what stands about them, one of them hard to read. */
const PEOPLE = ['First name', 'Last name', 'Mail address', 'Phone', 'Street', 'Town', 'Member since'];
const NAMES = [['Anneliese', 'Hoffmann-Berger', 'anneliese.hoffmann@example.org', '+49 170 0000000', 'Lindenstrasse 14', 'Hamburg', '01.01.2020'], ['Jonathan', 'Whitfield', 'jonathan.whitfield@example.org', '+44 7700 900123', 'Mill Lane 3', 'Northwick', '12.05.2019']];
const people = (n, more = {}) => ({ id: `people-${n}`, stage: 'ready', title: 'New members → Members', from: 'New members.pdf', to: 'Members', place: 'below row 88', note: '', asked: { lines: 0 }, yes: 'Put them in', others: [], counts: { sure: n * 7 - 1, doubt: 1, empty: 0, yours: 0 },
  rows: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: NAMES[i % 2][0], on: true, how: 'add', at: '', twin: null, notes: [], cells: PEOPLE.map((label, k) => ({ key: `c${k}`, label, show: NAMES[i % 2][k], state: 'sure', why: '', where: `row ${i + 2}`, quote: NAMES[i % 2][k], by: 'pc', was: '', type: 'text', options: [], ...(i === n - 4 && k === 3 && { state: 'doubt', why: 'The picture is hard to read here.' }) })) })), ...more });
const table = (p) => p.evaluate(() => {
  const box = document.querySelector('.cv-table'), seen = box.getBoundingClientRect(), rows = (el) => { const g = document.createRange(); g.selectNodeContents(el); return new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size; }, all = [...document.querySelectorAll('.cc-show')].slice(0, 14);
  const yes = document.querySelector('.cv-yes').getBoundingClientRect();
  return { broken: all.filter((e) => rows(e) > 1).map((e) => e.textContent), cut: all.filter((e) => e.getBoundingClientRect().right > seen.right + 1).length, more: box.hasAttribute('data-after'), before: box.hasAttribute('data-before'), yes: yes.top >= 0 && yes.bottom <= innerHeight };
});

test('a long list can be read: no value is broken, its answers stay in sight, and what is to be looked at is one press away', { skip }, async (t) => {
  for (const [look, wide] of [[LOOKS.light, true], [LOOKS.narrow, false]]) {
    const r = await open(t, { view: () => view({ stage: 'ready', card: people(24) }) }, look), { p } = r;
    await p.locator(YES).waitFor();
    const now = await table(p);
    assert.deepEqual(now.broken, wide ? [] : ['anneliese.hoffmann@example.org', 'jonathan.whitfield@example.org'], 'only a long address, and only where there is no room for it');
    assert.equal(now.yes, true, 'both answers are in sight');
    if (wide) {
      assert.equal(now.more, true, 'that there are more columns can be seen');
      await p.locator('.cv-table:not(.parting *)').evaluate((e) => { e.scrollLeft = e.scrollWidth; });
      await p.waitForFunction(() => { const e = document.querySelector('.cv-table'); return e.hasAttribute('data-before') && !e.hasAttribute('data-after'); });
    } else assert.equal(now.cut, 0, 'nothing stands beside the window');
    await r.press('1 to look at');
    const here = await p.evaluate(() => { const td = document.activeElement.closest('td'), box = td.getBoundingClientRect(), foot = document.querySelector('.cv-acts').getBoundingClientRect(); return { state: td.dataset.state, seen: box.top > 0 && box.bottom < foot.top }; });
    assert.deepEqual(here, { state: 'doubt', seen: true });
    await clean(r, wide ? 'long list' : 'long list, narrow');
    r.fine();
  }
});

test('what could not be taken out again is shown and can be undone; no second try, and no “nothing was written”', { skip }, async (t) => {
  const card = structuredClone(c.sure);
  Object.assign(card, { stage: 'trouble', place: 'row 13' });
  card.rows[0].at = 13;
  const r = await open(t, { view: () => view({ stage: 'trouble', trouble: 'Total didn’t arrive as it should, and I couldn’t take that out again.', stuck: { at: 13 }, card }), show: () => view(), undo: () => view() }), { p } = r;
  await p.getByRole('button', { name: 'Show row 13', exact: true }).waitFor();
  assert.equal(await p.getByRole('button', { name: 'Try again', exact: true }).count(), 0);
  assert.equal(await p.getByText('Nothing was written').count(), 0);
  assert.equal(await p.locator('.cv-mark[data-how="sure"], .cv-mark[data-how="done"]').count(), 0, 'nothing on it is called sure or in');
  await r.press('Undo');
  assert.deepEqual(r.calls, [['undo', {}]]);
  r.fine();
});

test('once it is taken back, nothing on the card looks as if it were in', { skip }, async (t) => {
  const gone = { stage: 'done', gone: true, counts: { sure: 0, doubt: 0, empty: 0, yours: 0 } };
  const r = await open(t, { view: () => view({ stage: 'done', fresh: false, card: { ...c.sure, ...gone, place: 'Not in Expenses any more' } }) }), { p } = r, colours = () => p.evaluate(() => { const dust = document.createElement('i'); dust.style.color = 'var(--dust)'; document.body.append(dust); const want = getComputedStyle(dust).color; dust.remove(); return [...document.querySelectorAll('.cc-value')].every((e) => getComputedStyle(e).color === want); });
  await p.getByText('Not in Expenses any more').waitFor();
  assert.equal(await p.locator('.cv-table .cv-mark svg').count(), 0);
  assert.equal(await colours(), true);
  await r.tell(view({ stage: 'done', fresh: false, card: people(3, { ...gone, place: 'Not in Members any more' }) }));
  await p.getByText('Not in Members any more').waitFor();
  assert.equal(await p.locator('.cv-table .cv-mark svg').count(), 0);
  r.fine();
});

test('papers whose sums don’t add up are opened first; taking them as printed is the quiet way', { skip }, async (t) => {
  const why = 'Net and tax make 190.40, and the total says 214.20.', items = papers(2, 4).map((i) => ({ ...i, why, open: true }));
  const r = await open(t, { view: () => view({ stage: 'batch', batch: batchOf({ done: 23, in: 21, wait: 2, waiting: [{ why: 'sum|t|', kind: 'sum', text: '2 papers whose sums don’t add up', items }] }) }), putAll: () => view() }), { p } = r;
  await p.getByText(why).first().waitFor();
  assert.match(await p.getByRole('button', { name: /^Open/ }).first().getAttribute('class'), /\bmain\b/);
  assert.match(await p.getByRole('button', { name: 'Put in 2 as printed' }).getAttribute('class'), /\bquiet\b/);
  assert.equal(await p.locator('.cv-group > header .main').count(), 0);
  r.fine();
});

test('the card keeps its height while it is written, and a line that was settled keeps its place', { skip }, async (t) => {
  const r = await live(t, { 'Harbour Print.pdf': invoice(1044, { date: '03/04/2026' }) }, { setup: (w) => { const { write } = w.to; w.to.write = async (...a) => { await new Promise((z) => setTimeout(z, 500)); return write(...a); }; } }), { p } = r;
  await begin(r);
  await p.locator(YES).waitFor();
  await r.row('Total').locator('.cc-value').click();
  await p.locator('.cc-input').fill('227.10');
  await p.locator('.cc-input').press('Enter');
  await p.waitForFunction(() => /227\.10/.test(document.querySelector('.cv-table').innerText));
  assert.equal(await p.locator('.cv-table tbody tr').first().locator('th').innerText(), 'Date');
  await r.row('Date').locator('.cc-option').first().click();
  await p.waitForFunction(() => !document.querySelector('.cc-option'));
  assert.equal(await p.locator('.cv-table tbody tr').first().locator('th').innerText(), 'Date', 'it does not slide away under the eyes');
  await p.waitForTimeout(700);
  await p.evaluate(() => { window.tall = []; const f = () => { tall.push([document.querySelector('.cv-sheet').offsetHeight, /Putting it in/.test(document.querySelector('.cv-title').innerText)]); requestAnimationFrame(f); }; f(); });
  await p.locator(YES).click();
  await r.sees(/I read it back/);
  const tall = await p.evaluate(() => tall), before = tall[0][0], during = tall.filter((x) => x[1]).map((x) => x[0]);
  assert.ok(during.length > 5);
  assert.ok(during.every((x) => x === before), `${before} -> ${[...new Set(during)]}`);
  r.fine();
});

test('a credit note: the minus is taken away with one press', { skip }, async (t) => {
  const r = await live(t, { 'Credit note.txt': 'Harbour Print GmbH\nCredit note\nNumber: C-77\nDate: 14.03.2026\nNet: 100.00\nVAT 20%: 20.00\nTotal: 120.00' }), { p } = r, sum = () => r.row('Total').locator('.cc-show').textContent();
  await begin(r);
  await p.locator(YES).waitFor();
  assert.match(await sum(), /^-120\.00/);
  await r.press('Without the minus');
  await p.getByRole('button', { name: 'With a minus', exact: true }).waitFor();
  assert.match(await sum(), /^120\.00/);
  r.fine();
});
