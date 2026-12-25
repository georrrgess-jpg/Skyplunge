'use strict';
// The real page of the bar on a stand-in for the browser, which presses keys the way Chromium does and has a clock that
// moves when it is told. For ui-keys.test.js and bar.test.js.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const at = (f) => path.join(__dirname, '../src/renderer', f);
const ALONE = new Set(['meta', 'link', 'input', 'path', 'circle', 'rect', 'br']);
const KEYED = new Set(['button', 'input', 'textarea']);
const real = { setTimeout, clearTimeout, performance };

let doc;
class El {
  constructor(tag) {
    const set = new Set();
    Object.assign(this, { tag, inside: [], parent: null, id: '', hidden: false, value: '', dataset: {}, offsetWidth: 400, offsetHeight: 100, scrollHeight: 0, scrollTop: 0 });
    this.style = { setProperty() {} };
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on = !set.has(c)) => (on ? set.add(c) : set.delete(c), on) };
  }
  set className(v) { v.split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
  get kids() { return this.inside.filter((k) => typeof k !== 'string'); }
  get children() { return this.kids; }
  get firstChild() { return this.kids[0]; }
  get textContent() { return this.inside.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); }
  set textContent(v) { this.inside = String(v) ? [String(v)] : []; }
  set innerHTML(v) { this.textContent = ''; for (const [, tag] of v.matchAll(/<(\w+)/g)) this.append(new El(tag)); }
  append(...list) { for (const k of list) this.inside.push(k), typeof k === 'string' || (k.parent = this); }
  replaceChildren(...list) { this.textContent = ''; this.append(...list); }
  setAttribute(k, v) { this[k] = v; }
  removeAttribute(k) { delete this[k]; }
  contains(el) { return !!el && (el === this || this.contains(el.parent)); }
  /** For lists of tags, each with an id that is left out: 'button:not(#face), input'. */
  closest(list) {
    const fits = list.split(', ').some((one) => {
      const [, tag, not] = /^(\w*)(?::not\(#(\w+)\))?/.exec(one);
      return tag && tag === this.tag && this.id !== not;
    });
    return fits ? this : this.parent?.closest?.(list) || null;
  }
  get shown() { return !this.hidden && !this.classList.contains('gone') && (!this.parent || this.parent.shown); }
  get offsetParent() { return this === doc.body || !this.shown ? null : doc.body; }
  focus() { if (this.shown && KEYED.has(this.tag)) doc.at = this; }
  blur() { if (doc.at === this) doc.at = null; }
  select() { this.marked = true; }
  getContext() {
    const ctx = new Proxy({ measureText: (w) => ({ width: w.length * 7 }) }, { get: (t, k) => t[k] ?? (/^create/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    return ctx;
  }
}

/** Opens island.html. `tell` is what the main process sends, `sent` what the page answers. */
let pages = 0;
async function open(t) {
  let now = 1000, timers = [], ids = 0;
  const root = new El('html'), byId = {}, heard = {}, onKey = [], sent = [], own = {};
  let into = root;
  for (const [, close, tag, rest] of fs.readFileSync(at('island.html'), 'utf8').matchAll(/<(\/?)(\w+)([^>]*)>/g)) {
    if (close) { into = into.parent; continue; }
    const el = new El(tag);
    for (const [, k, v] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      if (k === 'hidden') el.hidden = true;
      else if (k === 'class') el.className = v || '';
      else if (['id', 'type', 'placeholder'].includes(k)) el[k] = v;
    }
    if (el.id) byId[el.id] = el;
    into.append(el);
    if (!ALONE.has(tag) && !rest.endsWith('/')) into = el;
  }
  const all = (el = root) => [el, ...el.kids.flatMap((k) => all(k))];
  doc = {
    at: null, body: all().find((e) => e.tag === 'body'), documentElement: root, fonts: { ready: Promise.resolve() },
    getElementById: (id) => byId[id], createElement: (tag) => new El(tag),
    get activeElement() { return this.at || this.body; },
  };
  Object.assign(globalThis, {
    document: doc, window: { devicePixelRatio: 1 }, innerWidth: 620, innerHeight: 560, matchMedia: () => ({ matches: true }), speechSynthesis: { cancel() {} },
    OffscreenCanvas: class extends El { constructor() { super('canvas'); } }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    addEventListener: (type, f) => (type === 'keydown' ? onKey.push(f) : (own.on ||= {}, (own.on[type] ||= []).push(f))),
    bobApi: { on: (ch, f) => (heard[ch] = f), send: (ch, data) => (ch === 'island:shows' ? (own.last = data) : sent.push(data === undefined ? [ch] : [ch, data])) },
    setTimeout: (f, ms = 0) => (timers.push({ f, at: now + ms, id: ++ids }), ids), clearTimeout: (id) => (timers = timers.filter((x) => x.id !== id)),
  });
  Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true, writable: true });
  t.after(() => {
    Object.assign(globalThis, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout });
    Object.defineProperty(globalThis, 'performance', { value: real.performance, configurable: true, writable: true });
  });
  own.on = {};
  await import(`${pathToFileURL(at('island.js'))}?page=${++pages}`);
  await Promise.resolve();

  /** Time goes by: timers run, and what is no longer shown loses the keyboard. */
  const wait = (ms) => {
    for (const end = now + ms; ;) {
      if (doc.at && !doc.at.shown) doc.at = null;
      const next = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) return void (now = end);
      timers = timers.filter((x) => x !== next);
      now = Math.max(now, next.at);
      next.f();
    }
  };
  const click = (el, detail) => {
    if (!el.shown) return;
    const e = { target: el, detail, preventDefault() {} };
    el.onclick?.(e);
    if (el.type === 'submit') byId.composer.onsubmit(e);
    doc.onclick?.(e);
  };
  let pressed = null;
  const down = (key, { repeat = false, ctrlKey = false } = {}) => {
    let stopped = false;
    for (const f of onKey) f({ key, repeat, ctrlKey, altKey: false, metaKey: false, shiftKey: false, preventDefault: () => (stopped = true) });
    const el = doc.activeElement;
    if (stopped || ctrlKey) return;
    if (key === 'Tab') {
      const stops = all().filter((e) => KEYED.has(e.tag) && e.shown);
      stops[(stops.indexOf(el) + 1) % stops.length].focus();
    } else if (el.tag === 'button') {
      if (key === 'Enter') click(el, 0);
      else if (key === ' ') pressed = el;
    } else if (el === byId.text) {
      if (key === 'Enter') byId.composer.onsubmit({ preventDefault() {} });
      else if (key.length === 1) {
        el.value = (el.marked ? '' : el.value) + key;
        el.marked = false;
        el.oninput({ data: key });
      }
    }
  };
  const up = (key) => {
    if (key === ' ' && pressed && pressed === doc.activeElement) click(pressed, 0);
    if (key === ' ') pressed = null;
  };
  const type = (words, ms = 70) => {
    for (const key of Array.isArray(words) ? words : [...words]) {
      down(key);
      wait(ms / 2);
      up(key);
      wait(ms / 2);
    }
  };
  const tell = (ch, data) => heard[ch](data);
  const mouse = (id) => {
    let kept = false;
    byId[id].onmousedown?.({ preventDefault: () => (kept = true) });
    if (!kept) byId[id].focus();
    click(byId[id], 1);
  };
  return {
    byId, wait, down, up, type, tell, mouse, text: byId.text,
    fire: (type, target) => (own.on[type] || []).forEach((f) => f({ target, type })),
    get answers() { return sent.filter(([ch]) => ch === 'island:answer').map(([, a]) => a); },
    get messages() { return sent.filter(([ch]) => ch === 'island:submit').map(([, a]) => a); },
    sent, own, shown: (id) => byId[id].shown, words: (id) => byId[id].textContent, press: (el) => click(el, 1),
    get focus() { return doc.activeElement.id || doc.activeElement.tag; },
    keyboard: (on = true) => (tell('mode', { typing: on, voice: true, muted: false }), wait(80)),
    ask: (id = 7, question = 'Delete old-report.docx?') => (tell('state', { state: 'asking', detail: '' }), tell('approval', { id, question })),
    settled: () => (tell('approval', null), tell('state', { state: 'acting', detail: 'Opening the report' })),
  };
}


/** Bob is working, and the keyboard is open. */
async function working(t) {
  const p = await open(t);
  p.tell('state', { state: 'acting', detail: 'Opening the report' });
  p.keyboard();
  return p;
}

module.exports = { open, working };
