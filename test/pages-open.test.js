'use strict';
// Every page of Bob's window is really put together here, on a stand-in for the browser: with much in it, with nothing,
// with something wrong, and with hostile names. A page that asks for something that is not there would stay empty.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const at = (f) => pathToFileURL(path.join(__dirname, '../src/renderer', f)).href;
const now = Date.now(), H = 3600e3, D = 24 * H;
const key = (back) => new Date(now - back * D).toLocaleDateString('sv');

class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], parent: null, attrs: {}, dataset: {}, heard: {}, value: '', hidden: false, className: '', scrollTop: 0 }); this.style = { setProperty(name, value) { this[name] = value; } }; }
  get classList() {
    const all = () => new Set(this.className.split(/\s+/).filter(Boolean)), put = (s) => (this.className = [...s].join(' '));
    return { add: (c) => put(all().add(c)), remove: (c) => { const s = all(); s.delete(c); put(s); }, contains: (c) => all().has(c), toggle: (c, on = !all().has(c)) => (on ? put(all().add(c)) : (() => { const s = all(); s.delete(c); put(s); })(), on) };
  }
  get children() { return this.kids.filter((k) => k instanceof El); }
  get childNodes() { return this.kids; }
  get firstChild() { return this.kids[0] ?? null; }
  get lastChild() { return this.kids.at(-1) ?? null; }
  get parentElement() { return this.parent; }
  get firstElementChild() { return this.children[0] ?? null; }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get nextElementSibling() { const all = this.parent?.children || []; return all[all.indexOf(this) + 1] ?? null; }
  get previousElementSibling() { const all = this.parent?.children || []; return all[all.indexOf(this) - 1] ?? null; }
  insertBefore(k, at) { if (k.parent) k.remove(); k.parent = this; this.kids.splice(at ? this.kids.indexOf(at) : this.kids.length, 0, k); return k; }
  get previousSibling() { const { kids } = this.parent; return kids[kids.indexOf(this) - 1] ?? null; }
  get isConnected() { return true; }
  get textContent() { return this.kids.map((k) => (k instanceof El ? k.textContent : k)).join(''); }
  set textContent(v) { this.kids = String(v) ? [String(v)] : []; }
  append(...list) {
    for (const k of list) {
      const kid = k instanceof El ? k : String(k);
      if (kid instanceof El) kid.parent = this;
      this.kids.push(kid);
    }
    if (this.tag === 'head') list.at(-1).onload?.();
  }
  before(...list) { for (const k of list) this.parent.insertBefore(k, this); }
  after(...list) { const next = this.parent.kids[this.parent.kids.indexOf(this) + 1]; for (const k of list) this.parent.insertBefore(k, next); }
  prepend(k) { this.kids.unshift(k); k.parent = this; }
  appendChild(k) { this.append(k); return k; }
  replaceChildren(...list) { this.kids = []; this.append(...list); }
  replaceWith(k) { this.parent.kids[this.parent.kids.indexOf(this)] = k; k.parent = this.parent; }
  remove() { this.parent?.kids.splice(this.parent.kids.indexOf(this), 1); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(name, fn) { (this.heard[name] ||= []).push(fn); }
  removeEventListener() {}
  all() { return [this, ...this.children.flatMap((k) => k.all())]; }
  matches(q) { const not = /^:not\((.+)\)$/.exec(q); return not ? !this.matches(not[1]) : q[0] !== ':' && q.split(',').some((one) => { const [, tag, cls, attr] = /^\s*([\w-]*)((?:\.[\w-]+)*)(?:\[([\w-]+).*\])?/.exec(one.trim()); return (!tag || tag === this.tag) && cls.split('.').filter(Boolean).every((c) => this.classList.contains(c)) && (!attr || attr in this.attrs); }); }
  querySelectorAll(q) { if (q.startsWith(':scope > ')) return this.children.filter((e) => e.matches(q.slice(9))); const last = q.trim().split(/\s+/).at(-1); return this.all().slice(1).filter((e) => e.matches(last)); }
  querySelector(q) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q) { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  contains(e) { return !!e && (e === this || this.contains(e.parent)); }
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: 400, height: 300 }; }
  getContext() { return new Proxy({ measureText: () => ({ width: 9 }) }, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: () => true }); }
  focus() { doc.activeElement = this; }
  click() { return Promise.all((this.heard.click || []).map((fn) => fn({ currentTarget: this, target: this, preventDefault() {} }))); }
  scrollIntoView() {} scrollTo() {} select() {} setSelectionRange() {} blur() {}
}
const doc = Object.assign(new El('document'), { head: new El('head'), body: new El('body'), documentElement: new El('html'), activeElement: null, hasFocus: () => false, createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), getElementById: (id) => (id === 'toast' ? toast : null) }), toast = new El('div');
doc.append(doc.body);
doc.importNode = (e) => e;
Object.assign(globalThis, {
  document: doc, window: { devicePixelRatio: 1, bobApi: { invoke: async () => ({}), on() {}, send() {} } }, matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, innerWidth: 1100, innerHeight: 800,
  DOMParser: class { parseFromString() { return { documentElement: Object.assign(new El('svg'), { localName: 'svg' }), querySelector: () => null }; } }, // a drawing
  requestAnimationFrame: () => 1, cancelAnimationFrame() {}, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} }, OffscreenCanvas: class extends El { constructor() { super('canvas'); } },
});

const PAGES = require('fs').readdirSync(require('path').join(__dirname, '../src/renderer/home')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)); // as home.js hands them to each page
/** Opens a page. `say` are the answers of its part, and what it was asked is in `asked`. */
async function open(t, name, say) {
  const ui = await import(at('home/kit.js')), { mount } = await import(at(`home/${name}.js`)), el = new El('div'), asked = [], ears = [];
  const give = (what, data) => (typeof say[what] === 'function' ? say[what](data) : structuredClone(say[what] ?? null));
  doc.body.append(el);
  const leave = await mount(el, { call: async (what, data) => (asked.push([what, data]), give(what, data)), on: (fn) => ears.push(fn), ui, go() {}, ask: async () => null, pages: PAGES });
  await new Promise((r) => setTimeout(r, 5));
  t.after(() => leave?.());
  const button = (words) => el.all().find((e) => e.tag === 'button' && e.textContent === words);
  return { el, asked, tell: (data) => ears.forEach((fn) => fn(data)), button, words: () => el.all().filter((e) => !e.hidden).map((e) => e.kids.filter((k) => typeof k === 'string').join('')).join('\n'), tags: () => new Set(el.all().map((e) => e.tag)) };
}

const EVIL = '<img src=x onerror=alert(1)>.pdf';
const shown = (more = {}) => ({ name: 'scan.pdf', to: '2026-12-21 Lamps 12.00.pdf', folder: 'Documents › Invoices', copies: [], rows: [{ sheet: 'Invoices.xlsx', there: true, cells: [{ head: 'Date', value: '2026-12-21' }] }], others: [], ...more });
const RULE = { id: 'r1', name: 'Invoices', on: true, why: '', type: 'file', when: 'An invoice lands in Downloads', sentence: 'When an invoice lands in Downloads, move it.', steps: [{ act: 'move', to: 'Documents', text: 'Move to Documents' }], reads: ['date', 'vendor'], trigger: { dir: 'Downloads', kind: 'pdf', named: '', about: 'invoice' }, test: { busy: false, why: '', examples: [shown(), { name: 'x.pdf', problem: 'it is locked' }] } };
const rules = (runs) => ({ view: { kinds: { pdf: 'PDF' }, rules: [RULE, { ...RULE, id: 'r2', on: false, why: 'The folder is gone' }], runs } });

test('rules with everything that can have become of a run, and with none at all', async (t) => {
  const states = ['going', 'done', 'waiting', 'asking', 'held', 'failed', 'undone', 'partly', 'skipped'];
  const p = await open(t, 'rules', rules(states.map((state, i) => ({ id: `n${i}`, rule: 'r1', name: 'Invoices', state, at: now - 5 * 60e3, undo: state === 'done', why: state === 'failed' ? 'It is open in another program' : '', shown: shown(i ? {} : { name: EVIL, to: '' }) }))));
  assert.match(p.words(), /Invoices · 5 min ago · in Documents › Invoices · row in Invoices\.xlsx/);
  assert.match(p.words(), /It is open in another program\./);
  assert.ok(p.words().includes(EVIL) && !p.tags().has('img'), 'a name of a file is only ever words');
  await p.button('Do it').click();
  assert.deepEqual(p.asked.at(-1), ['answer', { id: 'n3', yes: true }]);
  assert.match((await open(t, 'rules', { view: { kinds: {}, rules: [], runs: [] } })).words(), /Three to start with/);
});

test('signs in lists say something: a letter that is always the same, a ring with its number, none where it simply worked', async (t) => {
  const { letter, ring, notice } = await import(at('home/kit.js'));
  assert.deepEqual([letter('https://www.energy.example').textContent, letter('  “notion”').textContent, letter('').textContent], ['E', 'N', '?']);
  assert.deepEqual([ring(0.574, 'How well it sits').attrs['aria-label'], ring(null, 'How well it sits').textContent], ['How well it sits: 57 percent', 'New']);
  const box = notice({ what: 'I couldn’t save your cards', means: 'Your disk is full.' });
  assert.ok(box.className.includes('notice') && /I couldn’t save your cards.*Your disk is full/.test(box.textContent));
  const job = (id, more) => ({ id, at: now - 60e3, text: `Job ${id}`, said: '', did: ['Moved a file'], cost: '', undo: true, undone: 0, outcome: 'done', ...more });
  const p = await open(t, 'history', { list: { days: 30, bytes: 0, jobs: [job('a'), job('b', { outcome: 'failed', undo: false }), job('c', { running: true })] } });
  const rows = p.el.all().filter((e) => e.classList.contains('entry')), signs = rows.map((r) => r.all().filter((e) => e.classList.contains('signed')).length);
  assert.deepEqual(signs.sort(), [0, 1, 1], 'only what failed or is still going on has a sign');
  assert.ok(!rows.some((r) => r.all().some((e) => e.classList.contains('mark'))));
});
/** One of a kind goes at once, and a line with the way back stands where it was, also once the page was drawn without it. */
async function goesAndComes(p, press, { remove, without, back, still }) {
  const was = p.asked.length;
  await press();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(p.asked[was], remove);
  if (without) p.tell(without);
  assert.ok(p.button('Undo'), 'the way back stands there');
  if (still) assert.match(p.words(), still);
  await p.button('Undo').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(p.asked.at(-1)[0], back);
  assert.ok(!p.button('Undo'), 'and goes once it was pressed');
}
test('a single rule, setup, result, way, trick or word goes at once and can be brought back in its place', async (t) => {
  const { rules: [, two], kinds } = rules([]).view;
  const r = await open(t, 'rules', rules([]));
  await goesAndComes(r, () => r.button('Delete').click(), { remove: ['remove', 'r1'], without: { kinds, rules: [two], runs: [] }, back: 'restore', still: /Deleted: Invoices/ });
  const lent = { on: true, corrections: [], ways: [{ key: 'w', ask: 'open my calendar', steps: 1, sure: true, at: now }], tricks: [{ key: 't', app: 'word', not: 'press Insert', but: 'press Layout', sure: true }], words: [{ key: 'k', words: 'my list', thing: 'a checklist' }] };
  for (const [list, drop, key] of [['ways', 'dropWay', 'w'], ['tricks', 'dropTrick', 't'], ['words', 'dropWord', 'k']]) {
    const state = { ...lent, ways: [], tricks: [], words: [], [list]: lent[list] }, p = await open(t, 'learned', { list: state });
    await goesAndComes(p, () => p.button('Forget').click(), { remove: [drop, key], without: { ...state, [list]: [] }, back: 'undrop', still: /Forgotten: / });
  }
  const found = (id) => ({ id, kind: 'done', title: `Dishwashers ${id}`, at: now, steps: 3, usd: 0.02, result: 'Here.', spoken: 'Here.', sources: [], table: null }), web = { live: [], results: [found('a'), found('b')], accounts: [], keep: true };
  const w = await open(t, 'web', { state: web, remove: { ...web, results: [found('b')] }, restore: web });
  await goesAndComes(w, () => w.el.all().find((e) => e.attrs?.['aria-label'] === 'Remove Dishwashers a').click(), { remove: ['remove', 'a'], back: 'restore', still: /Removed: Dishwashers a/ });
  assert.match(w.words(), /Dishwashers a/);
});
test('a setup has two buttons, Open and Edit; replacing it and deleting it stand inside, each with a way back', async (t) => {
  const s = { id: 's1', name: 'School', items: [], screens: [{ x: 0, y: 0, w: 1920, h: 1080, work: { x: 0, y: 0, w: 1920, h: 1032 }, main: true }], used: now, changed: now }, p = await open(t, 'spaces', { list: { open: 2, setups: [s] }, update: { id: 's1', text: 'Updated.' } });
  assert.ok(p.button('Open') && p.button('Edit') && !p.button('Rename') && !p.button('Update') && !p.button('Delete'));
  await p.button('Edit').click();
  assert.ok(p.button('Replace with what is open now') && p.button('Done'));
  await p.button('Replace with what is open now').click();
  await new Promise((r) => setTimeout(r, 5));
  const back = toast.all().find((e) => e.tag === 'button' && e.textContent === 'Undo');
  await back.click();
  assert.deepEqual(p.asked.slice(-2).map(([what]) => what).includes('restore'), true);
  await p.button('Delete').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(p.asked.some(([what]) => what === 'remove') && p.button('Undo'));
});

const SEEN = (id, kind, title, host, more = {}) => ({ id, kind, title, host: kind === 'page' ? host : '', url: kind === 'page' ? `https://${host}` : '', file: kind === 'file' ? host : '', app: 'Chrome', at: new Date().setHours(9, 5, 0, 0), ms: 12 * 60e3, text: 'A heat pump works in an old house', ...more });
const REWIND = { on: true, able: true, paused: 0, keep: 30, skip: '', unproven: [], days: [key(0), key(1)], trouble: '' };
test('Rewind with a day in it, with nothing, and with a disk that is full', async (t) => {
  const items = [SEEN('1', 'page', EVIL, 'a.example'), SEEN('2', 'file', 'Budget.xlsx', 'Budget.xlsx'), SEEN('3', 'app', 'Standup', '')];
  const p = await open(t, 'rewind', { view: { ...REWIND, trouble: 'Your disk is full.' }, day: { day: key(0), items }, search: items });
  assert.match(p.words(), /Morning[^]*Budget\.xlsx[^]*Standup/);
  assert.match(p.words(), /Your disk is full\./);
  assert.ok(p.words().includes(EVIL) && !p.tags().has('img'));
  await p.button('Everything').click();
  assert.ok(!p.asked.some(([what]) => what === 'clear'));
  await p.button('Forget everything').click();
  assert.equal(p.asked.filter(([what]) => what === 'clear').length, 1);
  assert.match((await open(t, 'rewind', { view: { ...REWIND, on: false, days: [] } })).words(), /I keep nothing so far/);
});

test('Rewind shows the sign of a program as Windows has it, and its first letter where there is none', async (t) => {
  const items = [SEEN('1', 'page', 'Heat pumps', 'a.example'), SEEN('2', 'window', 'Standup', '', { app: 'Slack' }), SEEN('3', 'window', 'Notes', '', { app: 'Obsidian' })];
  const p = await open(t, 'rewind', { view: REWIND, day: { day: key(0), items }, search: items, sign: (name) => (name === 'Slack' ? 'data:image/png;base64,AAAA' : '') });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(p.asked.filter(([what]) => what === 'sign').map(([, name]) => name).sort(), ['Obsidian', 'Slack'], 'a page keeps the letter of its site');
  assert.ok(p.tags().has('img'));
  assert.match(p.words(), /O[^]*Notes/);
});

const deck = { id: 'd1', name: 'Biology', source: '', left: '', exam: null, all: 3, back: 3, fresh: 0, count: 60, seen: 30, topics: [{ topic: 'Cells', cards: 60, seen: 30, strength: 0.4, weak: true }] };
const STUDY = { decks: [deck], quiz: null, result: null, streak: 2, next: '', remind: true, hasKey: true, today: 20812, days: Array(14).fill(3), making: null, undo: false, trouble: '' };
test('the study coach with a deck, in a quiz, with a result, and with none', async (t) => {
  const cards = Array.from({ length: 60 }, (_, i) => ({ id: `c${i}`, q: `Question ${i}`, a: EVIL, also: [], hint: '', topic: 'Cells', from: '', due: 'Today' }));
  const p = await open(t, 'study', { view: STUDY, cards });
  assert.match(p.words(), /Biology/);
  await p.button('Open').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.match(p.words(), /Question 39[^]*20 more/, 'a large deck opens with some of its cards');
  assert.ok(!p.words().includes('Question 40') && !p.tags().has('img'));
  const quiz = { name: 'Biology', id: 'c1', q: 'What makes energy?', topic: 'Cells', hint: '', done: 4, left: 8, right: 3, almost: 1, wrong: 0, again: false, checking: false, unsure: { a: 'ATP', said: 'atp?' }, last: { mark: 'almost', said: 'x', q: 'y', a: 'z', from: '', say: 'Almost.' } };
  assert.match((await open(t, 'study', { view: { ...STUDY, quiz } })).words(), /What makes energy\?/);
  assert.match((await open(t, 'study', { view: { ...STUDY, trouble: 'Your disk is full.', result: { name: 'Biology', done: 12, right: 9, almost: 1, wrong: 2, text: '9 of 12 right.' } } })).words(), /I couldn’t save your cards[^]*Try again[^]*9 of 12 right\./);
  assert.ok((await open(t, 'study', { view: { ...STUDY, decks: [] } })).words().length > 100);
});

const GUIDE_CARD = { id: 'g1', title: EVIL, idea: EVIL, kind: 'notes', source: EVIL, count: 2, seen: 1, minutes: 3, at: now, made: now, look: { hue: 'leaf', art: { dark: '', light: '' } }, grasp: 0.2 };
test('study guides: a shelf with hostile names, one being written, one that is explained, no key, and the first time', async (t) => {
  const view = { guides: [GUIDE_CARD], making: null, teaching: null, field: '', hasKey: true, trouble: '', undo: false, show: null, practise: true, decks: [{ id: 'd1', name: EVIL, count: 3 }] };
  const p = await open(t, 'guides', { view });
  assert.match(p.words(), /onerror[^]*Your guides/);
  assert.ok(!p.tags().has('img'), 'a name is only a name');
  assert.ok(p.button('Go on with part 2'));
  const none = (await open(t, 'guides', { view: { ...view, guides: [{ ...GUIDE_CARD, title: 'How to remember', kind: 'example', seen: 0, at: 0 }], decks: [], hasKey: false } }));
  assert.match(none.words(), /I need your OpenAI key[^]*Here is one to begin with/);
  assert.ok(none.button('Start reading') && none.button('Write it').disabled);
  const busy = await open(t, 'guides', { view: { ...view, making: { name: EVIL, guide: 'g1', done: 1, all: 3, sheet: false } } });
  assert.match(busy.words(), /piece 2 of 3/);
  await busy.button('Cancel').click();
  assert.ok(busy.asked.some(([what]) => what === 'cancel'));
  const told = { guide: '', part: 'p1', name: EVIL, stage: 'ask', told: '', ask: EVIL, was: null, history: [0.1, 0.3],
    result: { score: 0.3, good: EVIL, points: [{ point: EVIL, state: 'right', said: EVIL }, { point: 'Water', state: 'missing', said: '' }], wrong: [{ said: EVIL, true: EVIL }] } };
  const teach = await open(t, 'guides', { view: { ...view, teaching: told } });
  assert.match(teach.words(), /1 of 2 points were clear/);
  assert.ok(!teach.tags().has('img'));
  assert.match((await open(t, 'guides', { view: { ...view, trouble: 'Your disk is full.' } })).words(), /disk is full/i);
});

test('the list of the parts of a guide follows what is being read, and tells apart what is read, known and not yet known', async (t) => {
  const part = (id, more) => ({ id, title: `Part ${id}`, say: [{ t: 'Words.' }], way: '', ways: {}, figure: null, formulas: [], example: null, terms: [], mistakes: [], hook: null, check: [], seen: false, know: '', level: 0, ...more });
  const guide = { ...GUIDE_CARD, title: 'Leaves', idea: 'CO2 comes in', count: 4, grasp: 0.3, here: '', noted: false, parts: [part('a', { know: 'yes', seen: true }), part('b', { know: 'not', seen: true }), part('c', { seen: true }), part('d')] };
  let tell = null;
  const had = globalThis.IntersectionObserver;
  globalThis.IntersectionObserver = class { constructor(fn, set) { if (set.rootMargin) tell = fn; } observe() {} disconnect() {} };
  t.after(() => (globalThis.IntersectionObserver = had));
  const p = await open(t, 'guides', { view: { guides: [guide], making: null, teaching: null, field: '', hasKey: true, trouble: '', decks: [] }, guide });
  await p.el.querySelector('.onward').querySelector('button').click();
  await new Promise((r) => setTimeout(r, 90));
  const list = () => p.el.all().filter((e) => e.tag === 'button' && /^Part \d/.test(e.attrs['aria-label'] || '')), here = () => list().filter((b) => /\bhere\b/.test(b.className)).map((b) => b.attrs['aria-label']);
  assert.deepEqual(list().map((b) => b.className.replace(/ ?here/, '')), ['known', 'not', 'seen', '']);
  assert.deepEqual(here(), ['Part 1, Part a, known']);
  p.el.all().filter((e) => e.classList.contains('sg-part')).forEach((e, i) => (e.getBoundingClientRect = () => ({ top: (i - 2) * 500, height: 500 })));
  const find = doc.getElementById;
  doc.getElementById = (id) => (id === 'page' ? p.el : find(id));
  t.after(() => (doc.getElementById = find));
  tell([]);
  assert.deepEqual(here(), ['Part 3, Part c, read'], 'the third is at the top of the page now');
});

test('every way to practise is on the page, and an exam with its result', async (t) => {
  const quiz = { name: 'Biology', id: 'c1', q: 'What makes energy?', topic: 'Cells', hint: '', done: 4, left: 8, right: 3, almost: 1, wrong: 0, part: 0.3, held: false, back: null, unsure: null, last: null, options: null, given: '', gap: '' };
  const last = { id: 'c1', mark: 'wrong', said: 'Mars', q: 'Which one?', a: EVIL, from: `${EVIL} it is.`, say: '', topic: 'Cells', way: 'choice', options: ['Mars', EVIL], right: 1, picked: 0 };
  const item = { id: 'c1', q: 'What makes energy?', topic: 'Cells', way: 'choice', options: ['ATP', EVIL], given: '', gap: '', said: 'ATP', picked: 0 };
  const states = [
    [{ quiz: { ...quiz, way: 'flip' } }, /What makes energy\?[^]*Turn it/], [{ quiz: { ...quiz, way: 'flip', back: { a: EVIL, from: '' } } }, /onerror[^]*Not yet[^]*Almost[^]*I knew it/],
    [{ quiz: { ...quiz, way: 'choice', options: ['ATP', EVIL] } }, /ATP[^]*onerror/], [{ quiz: { ...quiz, way: 'truefalse', given: EVIL } }, /onerror[^]*True[^]*False/],
    [{ quiz: { ...quiz, way: 'gap', gap: 'It is ___ here.' } }, /It is[^]*here\./], [{ quiz: { ...quiz, way: 'choice', held: true, last } }, /Which one\?[^]*Not yet[^]*Your notes[^]*Continue/],
    [{ pairs: { name: 'Biology', board: 0, boards: 1, done: 1, all: 2, slips: 0, ms: 900, best: 0, left: [{ text: 'One' }, { text: EVIL, done: true }], right: [{ text: EVIL, done: true }, { text: 'Two' }] } }, /One[^]*onerror[^]*Two/],
    [{ exam: { id: 'e1', name: 'Biology', i: 0, n: 2, answered: 1, left: 60000, minutes: 2, marking: false, list: [{ done: true }, { done: false }], item } }, /1 of 2 answered[^]*Question 1[^]*onerror[^]*Next/],
  ];
  for (const [more, words] of states) {
    const p = await open(t, 'study', { view: { ...STUDY, ...more } });
    assert.match(p.words(), words);
    assert.ok(!/\[object|undefined|NaN/.test(p.words()) && !p.tags().has('img'), 'elements and words in their place');
  }
  const result = { id: 'e1', name: 'Biology', decks: ['d1'], at: now, ms: 60000, minutes: 2, right: 0, almost: 0, wrong: 1, none: 1, unsure: 0, part: 0, all: 2, missed: ['c1'], topics: [{ topic: 'Cells', part: 0, right: 0, all: 1 }], items: [{ ...item, ...last, there: true }, { ...item, ...last, said: '', picked: null, mark: 'none', there: true }] };
  assert.match((await open(t, 'study', { view: { ...STUDY, examined: 'e1' }, result })).words(), /Cells[^]*0 of 1[^]*Which one\?/);
});

test('worksheets: the shelf, every kind of question, the whole sheet, its result, a test, and with nothing', async (t) => {
  const { part } = require('./pretend-sheets'), { example } = require('../src/main/sheets/example'), { sound } = require('../src/main/sheets/check');
  const b = part(), { sheets, coach } = b.api, steps = [{ do: 'Look.', why: 'It helps.' }], hints = ['Think.'];
  t.after(() => b.quit());
  const say = new Proxy({}, { get: (_, what) => (what === 'here' ? null : (data) => b.call(what, data).then((r) => JSON.parse(JSON.stringify(r ?? null)))) });
  const show = () => open(t, 'sheets', say), wait = () => new Promise((r) => setTimeout(r, 10));
  assert.match((await show()).words(), /Practice with me beside you[^]*Try one now/);
  const more = [{ type: 'true', q: 'Ice floats.', truth: true, because: 'It is lighter.' }, { type: 'order', q: 'Put in order.', items: ['one', 'two', 'three'] }, { type: 'table', q: 'Fill it.', head: ['x', 'y'], rows: [['1', '[[2]]']] }, { type: 'write', q: 'Explain why.', answer: 'Because it is so.', rubric: [{ what: 'A reason', points: 2 }], points: 2 }, { type: 'match', q: 'Match the letters.', pairs: [['a', 'ax'], ['b', 'bx'], ['c', 'cx']] }, { type: 'many', q: 'Which two?', choices: ['p', 'q', 'r'], right: [0, 2] }].map((q) => sound({ topic: 'More', hints, steps, ...q }).q).filter(Boolean);
  assert.equal(more.length, 6);
  const s = sheets.add({ ...example(), title: EVIL, questions: [...example().questions, ...more] });
  coach.open(s);
  let p = await show();
  assert.ok(p.words().includes(EVIL) && !p.tags().has('img') && !p.tags().has('script'));
  for (let i = 0; i < s.questions.length; i++) {
    assert.match(p.words(), new RegExp(`Question ${i + 1}\n`), s.questions[i].type);
    assert.ok(p.button('Check') && p.button('Give me a hint'), s.questions[i].type);
    if (i < s.questions.length - 1) await p.button('Next').click(), await wait(), p.tell(b.api.view());
  }
  // What was typed stays, also when the main process has answered between two places to write in.
  const solve = s.questions.findIndex((q) => q.type === 'solve'), type = (label, v) => { const e = p.el.all().find((x) => x.attrs['aria-label'] === label); e.value = v; e.heard.input.forEach((fn) => fn()); };
  await p.el.all().find((e) => e.attrs['aria-label'] === `Question ${solve + 1}` && e.tag === 'button').click();
  await wait();
  type('Your working', '2x = 8');
  await new Promise((r) => setTimeout(r, 400));
  p.tell(JSON.parse(JSON.stringify(b.api.view())));
  type('Your answer', '4');
  await new Promise((r) => setTimeout(r, 400));
  assert.deepEqual(s.work[s.questions[solve].id].a, { work: '2x = 8', final: '4' });
  await p.el.all().find((e) => e.attrs['aria-label'] === `Question ${s.questions.length}` && e.tag === 'button').click();
  await wait();
  await p.button('Give me a hint').click();
  await wait();
  assert.match(p.words(), /Hint[^]*Think\./);
  await p.button('Whole sheet').click();
  await wait();
  assert.ok(p.el.all().some((e) => e.classList.contains('paper')));
  await coach.finish();
  p = await show();
  assert.match(p.words(), /Question by question/);
  assert.ok(p.button('A new sheet of what I missed'));
  coach.leave();
  p = await show();
  assert.ok(p.words().includes(EVIL) && !p.tags().has('img'));
  const quiz = sheets.add({ ...example(), title: 'Quiet', kind: 'quiz', help: false });
  coach.open(quiz);
  p = await show();
  assert.match(p.words(), /This is a test/);
  assert.ok(!p.button('Check') && !p.button('Give me a hint'));
});

test('worksheets: one question, “What for?”; homework opens as it is printed, and a test has its clock', async (t) => {
  const { example } = require('../src/main/sheets/example'), { part } = require('./pretend-sheets'), b = part();
  t.after(() => b.quit());
  const s = b.api.sheets.add({ ...example(), title: 'Fractions', kind: 'worksheet' }), asked = [], view = (more = {}) => ({ ...JSON.parse(JSON.stringify(b.api.view())), ...more });
  const say = { view: () => view(), make: (d) => (asked.push(d), 'x'), paper: () => b.call('paper', { id: s.id }).then((r) => JSON.parse(JSON.stringify(r))), print: (d) => (asked.push(d), null) }, wait = () => new Promise((r) => setTimeout(r, 10));
  const p = await open(t, 'sheets', say), line = p.el.all().find((e) => e.attrs['aria-label'] === 'What do you want to practice?'), make = async () => { line.value = 'Fractions'; line.heard.input.forEach((fn) => fn()); await p.button('Make it').click(); await wait(); return asked.at(-1); };
  assert.match(p.words(), /What for\?[^]*I help in small steps/);
  assert.deepEqual([(await make()).kind, asked.at(-1).timed], ['practice', false]);
  await p.button('Test with time').click();
  assert.match(p.words(), /You have 25 minutes/);
  assert.deepEqual([(await make()).kind, asked.at(-1).timed], ['quiz', true]);
  await p.button('Homework to print').click();
  assert.equal((await make()).kind, 'worksheet');
  b.api.coach.open(s);
  p.tell(view({ making: { name: 'Fractions', kind: 'worksheet', done: 1, all: 10, id: s.id } }));
  await wait();
  assert.ok(p.el.all().some((e) => e.classList.contains('paper')), 'it is on paper from its first question on');
  assert.ok(!p.button('Print'), 'not while half of it is missing');
  p.tell(view());
  await wait();
  await p.button('Print').click();
  assert.deepEqual(asked.at(-1), { id: s.id, key: false });
  Object.assign(s, { kind: 'quiz', timed: true, minutes: 8, help: false });
  p.tell(view());
  assert.match(p.words(), /\n(?:8:00|7:59)\n/);
});

const step = (i, more = {}) => ({ id: `s${i}`, title: `Click “File ${i}”`, say: `Click “File ${i}”.`, end: false, pic: `a${i}.jpg`, w: 1280, h: 800, spot: { x: 0.2, y: 0.2 }, box: { x: 0.1, y: 0.1, w: 0.1, h: 0.05 }, seen: 0, ...more });
const TUTORIAL = { id: 't1', title: 'How to export', intro: '', made: now - D, left: 1, voice: true, page: true, film: true, pageOld: false, filmOld: true, steps: [step(1), step(2, { pic: '' }), step(3, { end: true, spot: null, box: null })] };
const TUTORIALS = { list: [TUTORIAL], filming: false, busy: '', able: true, canWatch: true, making: null, gone: '', show: '' };
test('tutorials: the list, one of them, one that is being drawn, and none', async (t) => {
  const say = { view: TUTORIALS, picture: 'data:image/jpeg;base64,AAAA', price: 0.014 };
  assert.match((await open(t, 'tutorials', say)).words(), /How to export/);
  const p = await open(t, 'tutorials', { ...say, view: { ...TUTORIALS, show: 't1' } });
  assert.match(p.words(), /You have changed something since/);
  p.tell({ ...TUTORIALS, show: 't1', making: { id: 't1', stage: 'film', part: 0.42 } });
  assert.match(p.words(), /42 percent/);
  assert.match((await open(t, 'tutorials', { ...say, view: { ...TUTORIALS, list: [] } })).words(), /No tutorial yet/);
});

const NEWS = { version: '3.9.0', fresh: false, newer: null, told: false, looked: now - H, looking: false, doing: '', part: 0, trouble: '', on: true };
test('what is new and privacy, as things stand', async (t) => {
  const p = await open(t, 'news', { view: { ...NEWS, newer: { version: '4.1.0', at: now, page: '' } }, install: null });
  assert.match(p.words(), /Bob 4\.1\.0 is ready to install/);
  p.tell({ ...NEWS, newer: { version: '4.1.0' }, doing: 'loading', part: 0.5 });
  assert.match(p.words(), /50%/);
  const v = { ear: 'name', working: false, live: false, approval: 'risky', updates: true, memory: { on: true, count: 1 }, files: { on: false }, writing: { on: true, cloud: true }, photos: { on: true, faces: false }, rewind: { on: true, days: 30 }, history: { days: 7 }, connections: { count: 0 } };
  assert.match((await open(t, 'privacy', { view: v })).words(), /Only for my name|only for my name[^]*One thing I know about you/);
  assert.match((await open(t, 'privacy', { view: v })).words(), /Previews, dates and places of your photos, on this PC\. No faces\./);
});

test('the start page with nothing at all, and with a job, a day and something that waits', async (t) => {
  const { needs, ideas } = require('../src/main/day');
  const bare = { state: 'off', shortcut: 'Control+Shift+Space', wakeWord: false, pages: ['start'], spent: { today: 0, month: 0 }, where: [], easy: false, limit: 0, jobs: [], hints: [], now: null, week: Array.from({ length: 7 }, (_, i) => ({ day: key(6 - i), usd: 0, jobs: null })), tasks: [], events: [], headline: '', needs: [], news: null, ideas: ideas({ pages: [] }) };
  const p = await open(t, 'start', { view: bare });
  assert.match(p.words(), /Nothing planned[^]*Nothing yet|Suggestions/);
  const full = { ...bare, state: 'acting', detail: 'Reading', now: { title: EVIL, plan: { steps: ['One', 'Two'], at: 2 }, since: now - 9e3, usd: 0.02, others: [{ title: 'Other', state: 'waiting' }] }, events: [{ title: 'Standup', start: now, end: now + H, allDay: false, now: true, place: 'Room 2' }], jobs: [{ id: '1', text: 'Tidy up', at: now - H, said: 'Moved 3 files', undo: true, running: false }],
    needs: needs({ hasKey: true, crew: { ask: { id: 1, question: 'Send it?' } } }), news: { kind: 'newer', version: '4.1.0', doing: '', part: 0, trouble: '' }, week: bare.week.map((x) => ({ ...x, usd: 0.1, jobs: 2 })) };
  const q = await open(t, 'start', { view: full });
  assert.match(q.words(), /Send it\?/);
  assert.match(q.words(), /Right now, step 2 of 2/);
  assert.ok(q.words().includes(EVIL) && !q.tags().has('img'));
});

/** A key on a row of a list, as the list hears it. */
const press = (row, key) => row.parent.heard.keydown.forEach((fn) => fn({ key, target: row, preventDefault() {} }));
const KNOWN = [{ id: 1, text: 'Dana is my manager', at: now, by: 'user' }, { id: 2, text: 'I fly aisle', at: now, by: 'bob' }, { id: 3, text: 'The key is in the shed', at: now, by: 'user' }];

test('a list is one stop for the Tab key, and the arrows, Enter and Delete do the rest', async (t) => {
  const p = await open(t, 'memory', { list: { on: true, items: KNOWN }, playlists: [], remove: 1 });
  const rows = () => p.el.all().filter((e) => /(?:^| )row(?: |$)/.test(e.className) && KNOWN.some((k) => e.textContent.startsWith(k.text)));
  assert.deepEqual(rows().map((r) => r.tabIndex), [0, -1, -1]);
  assert.equal(rows()[0].getAttribute('aria-label'), 'Dana is my manager');
  rows()[0].focus();
  press(rows()[0], 'ArrowDown');
  assert.equal(doc.activeElement, rows()[1]);
  assert.deepEqual(rows().map((r) => r.tabIndex), [-1, 0, -1]);
  press(rows()[1], 'End');
  assert.equal(doc.activeElement, rows()[2]);
  press(rows()[2], 'Home');
  press(rows()[0], 'Delete');
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(p.asked.find(([what]) => what === 'remove'), ['remove', 1]);
  assert.match(p.words(), /Forgotten: Dana is my manager/);
  press(rows()[0], 'Enter');
  assert.ok(p.button('Save'), 'Enter opens it for changing');
});

test('what was forgotten comes back at its place, and what could not be forgotten was never gone', async (t) => {
  let items = KNOWN;
  const tell = [];
  const p = await open(t, 'memory', { list: () => ({ on: true, items }), playlists: [], remove: (id) => { items = items.filter((k) => k.id !== id); return 1; }, undo: () => { items = KNOWN; tell.forEach((fn) => fn()); return true; } });
  tell.push(() => p.tell({ on: true, items }));
  const order = () => p.el.all().filter((e) => e.className === 'title' && KNOWN.some((k) => k.text === e.textContent)).map((e) => e.textContent);
  const forget = (text) => p.el.all().find((e) => e.tag === 'button' && e.getAttribute('aria-label') === `Forget: ${text}`).click();
  await forget('I fly aisle');
  p.tell({ on: true, items });
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(order(), ['Dana is my manager', 'The key is in the shed']);
  await p.button('Undo').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(order(), KNOWN.map((k) => k.text));
  assert.ok(!p.button('Undo'), 'the line with the way back has done its work');
  const q = await open(t, 'memory', { list: { on: true, items: KNOWN }, playlists: [], remove: () => { throw new Error('The disk is full.'); } });
  await q.el.all().find((e) => e.tag === 'button' && e.getAttribute('aria-label') === 'Forget: I fly aisle').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.match(q.words(), /I fly aisle/);
  assert.ok(!q.button('Undo'));
});

const JOB = (id, more = {}) => ({ id, at: now - id * 60e3, text: `Job ${id}`, scheduled: false, instant: false, running: false, said: '', did: ['Moved 3 files'], cost: '1¢', outcome: 'done', undone: 0, undo: true, whole: true, redo: false, ...more });
test('undo in the history is done at once, unless something would stay behind', async (t) => {
  const p = await open(t, 'history', { list: { days: 7, bytes: 0, jobs: [JOB(1), JOB(2, { whole: false })] }, preview: ({ id }) => ({ does: ['Three files go back'], stays: id === 2 ? ['The mail to Dana has been sent'] : [] }), turn: 'Taken back: three files.' });
  await p.button('Undo').click();
  assert.deepEqual(p.asked.filter(([what]) => what === 'turn').map(([, data]) => data.id), [1]);
  await p.button('Undo…').click();
  assert.equal(p.asked.filter(([what]) => what === 'turn').length, 1, 'the second one asks first');
  assert.match(p.words(), /The mail to Dana has been sent/);
  await p.button('Take it back').click();
  assert.equal(p.asked.filter(([what]) => what === 'turn').at(-1)[1].id, 2);
});

test('what is not finished yet stands at the top of the history, with a way on', async (t) => {
  const left = [{ id: 'a', title: 'Plan the trip', at: 1, done: 4, of: 6, far: 'Four of six are done', open: 'Open: book the hotel and rent the car', stop: 'You stopped it yesterday' }], said = [];
  const p = await open(t, 'history', { list: () => ({ days: 7, bytes: 0, jobs: [JOB(1)], left }), goOn: ({ id }) => (said.push(id), 'Going on with “Plan the trip”.'), leave: ({ id }) => (said.push(`not ${id}`), left.splice(0), null) });
  assert.match(p.words(), /Not finished yet.*Plan the trip.*Four of six are done\. Open: book the hotel and rent the car\. You stopped it yesterday/s);
  await p.button('Go on').click();
  await p.button('Leave it').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(said, ['a', 'not a']);
  assert.doesNotMatch(p.words(), /Not finished yet/);
});
test('the week in the history counts each day, and is not there for a single one', async () => {
  const { lately } = await import(at('home/history.js')), noon = new Date(2026, 4, 20, 12).getTime(), day = 864e5;
  assert.deepEqual(lately([{ at: noon }, { at: noon - day }, { at: noon - day }, { at: noon - 9 * day }], noon).map((d) => d.n), [0, 0, 0, 0, 0, 2, 1]);
  assert.deepEqual(lately([{ at: noon }, { at: noon }], noon), []);
});

test('a page that can’t be read says so, and tries again', async (t) => {
  let broken = true;
  const p = await open(t, 'history', { list: () => { if (broken) throw new Error('EBUSY'); return { days: 7, bytes: 0, jobs: [] }; } });
  assert.match(p.words(), /I couldn’t read your history/);
  broken = false;
  await p.button('Try again').click();
  assert.match(p.words(), /Nothing here yet/);
});

const WORK = (id, more = {}) => ({ id, kind: 'think', title: `Job ${id}`, state: 'working', step: 'Writing', steps: ['Reading', 'Writing'], can: { pause: true, tell: true }, after: [], usd: 0, ms: 9000, at: now, ...more });
const CREW = { jobs: [], past: [], ask: null, lanes: 4, going: 0, able: true, goOn: true, active: true, saved: 0, shots: {} };
const BROUGHT = (id, type, more = {}) => ({ id, kind: 'web', state: 'done', title: `Result ${id}`, line: 'Here it is.', result: 'x', undone: null, undo: false, ms: 5000, usd: 0.01, over: now - id * 60e3, wishAt: now, group: '', wish: '', show: { type, table: null, best: null, rows: 0, text: 'Hi', files: [], count: 0, folders: [], documents: [], sources: [], fields: [] }, ...more });
const seen = (e) => !e || (!e.hidden && seen(e.parent));
test('the Workshop shows one job once, several on the board, and says a step a single time', async (t) => {
  const cards = (p) => p.el.all().filter((e) => /(?:^| )cw-card(?: |$)/.test(e.className) && seen(e)).length;
  const words = (p) => p.el.all().filter(seen).map((e) => e.kids.filter((k) => typeof k === 'string').join('')).filter(Boolean);
  const one = await open(t, 'crew', { state: { ...CREW, jobs: [WORK('a')], going: 1 } });
  assert.equal(cards(one), 0, 'what stands above is not repeated below');
  assert.equal(words(one).filter((w) => w === 'Writing').length, 1);
  const two = await open(t, 'crew', { state: { ...CREW, jobs: [WORK('a'), WORK('b')], going: 2 } });
  assert.equal(cards(two), 2);
  assert.ok(words(two).includes('2 jobs'));
});

test('the question of a helper is answered where it stands, and who waits for a free place says so', async (t) => {
  const got = [], p = await open(t, 'crew', { state: { ...CREW, jobs: [WORK('a', { state: 'asking', question: 7, step: 'Send the request?' }), WORK('b', { state: 'waiting', kind: 'web', step: '' })], going: 1 }, reply: (d) => (got.push(d), { ...CREW, jobs: [WORK('a')] }) });
  assert.match(p.words(), /Send the request\?/);
  assert.match(p.words(), /Waits for a free place/);
  await p.button('Yes').click();
  assert.deepEqual(got, [{ id: 7, yes: true }]);
});

test('a small result with nothing beside it takes the whole row', async (t) => {
  const p = await open(t, 'crew', { state: { ...CREW, past: [BROUGHT(1, 'words'), BROUGHT(2, 'letter'), BROUGHT(3, 'words'), BROUGHT(4, 'words'), BROUGHT(5, 'words')] } });
  const cardsOf = () => p.el.all().filter((e) => /^rs-card /.test(e.className)), fold = p.el.all().find((e) => /cw-over/.test(e.className));
  assert.deepEqual([cardsOf().length, fold.querySelector('summary').textContent], [0, '5 finished jobs'], 'folded away until somebody wants them');
  fold.open = true;
  for (const fn of fold.heard.toggle) fn();
  const cards = cardsOf();
  assert.deepEqual(cards.map((c) => (c.classList.contains('wide') ? 'wide' : c.classList.contains('alone') ? 'alone' : 'half')), ['alone', 'wide', 'half', 'half', 'alone']);
});

/** All pages of the list that have a file of their own, from the list itself, so that a new one is here by itself. */
const EVERY = [...fs.readFileSync(path.join(__dirname, '../src/renderer/home.js'), 'utf8').matchAll(/^  \{ name: '([\w-]+)', title: '([^']+)'([^\n]*)\}/gm)].filter((m) => !/house: true|panel: true|to: '/.test(m[3]) && m[1] !== 'settings').map((m) => m[1]);
/** Mounts a page as the window does it. @param call what its part answers @returns { el, error, leave } */
async function mounted(name, call) {
  const ui = await import(at('home/kit.js')), { mount } = await import(at(`home/${name}.js`)), el = new El('div'), ears = [];
  let error = null, leave = null;
  doc.body.append(el);
  try {
    leave = await mount(el, { call, on: (fn) => ears.push(fn), ui: { ...ui, head: (title, text, act) => ui.head(title, text, null, act), toast() {}, tell() {} }, go() {}, ask: call, back() {}, detail() {}, state: {}, recent: [], appearance: async () => ({}), overview: { name, tools: () => [], pin() {} } });
  } catch (e) {
    error = e;
  }
  await new Promise((r) => setTimeout(r, 15));
  return { el, error, leave };
}
const words = (el) => el.all().filter((e) => !['script', 'style'].includes(e.tag)).map((e) => e.kids.filter((k) => typeof k === 'string').join('')).join('\n');

test('every page of his window says what is wrong when its part cannot answer, and can be left again', async () => {
  assert.ok(EVERY.length > 50 && EVERY.includes('pc-doctor') && EVERY.includes('compare-tabs'), `${EVERY.length} pages`);
  const wrong = [];
  for (const name of EVERY) {
    const { el, error, leave } = await mounted(name, async () => { throw new Error('The disk is full.'); });
    // Either the window tells it in place of the page, with these words, or the page does so itself.
    if (error ? error.message !== 'The disk is full.' : !words(el).trim()) wrong.push(`${name}: ${error?.stack.split('\n').slice(0, 2).join(' ') || 'is empty'}`);
    if (/\bundefined\b|\[object |\bNaN\b/.test(words(el))) wrong.push(`${name} shows ${words(el).match(/.{0,40}(?:\bundefined\b|\[object |\bNaN\b)/)[0]}`);
    try { leave?.(); } catch (e) { wrong.push(`${name} cannot be left: ${e.message}`); }
    el.remove();
  }
  assert.deepEqual(wrong, []);
});
