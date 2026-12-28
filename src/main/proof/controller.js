'use strict';
// Looks at what somebody has just written, once they have paused for a second. While they type nothing happens here but a
// glance at the time of the last key: no program is asked anything, so none of them can become slower.
//
// After the pause the text around the cursor is read once, a few hundred letters of it. A paragraph that was there before they
// began is not looked at. What was found is drawn in lines.js and offered in the card; a correction is only put in when the
// words still stand there letter by letter.
const { createHash } = require('node:crypto');
const { context } = require('../writing/context');
const { program, placesOf } = require('../writing/places');
const { version, isProtected } = require('../private-view');
const { receivers, attached } = require('./people');
const { HELLO } = require('./rules');
const cloud = require('./cloud');

const PAUSE_MS = 1000, RESTING_MS = 280, POINTER_MS = 60, HOVER_MS = 130, FINISHED_MS = 3500;
const BEFORE = 900; // as in uia-worker.js: a text that is longer begins in the middle of something
const KEYS = { take: 'Control+.', hide: 'Control+,' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => createHash('sha1').update(s).digest('base64').slice(0, 16);
const BREAK = /\r\n|[\r\n\v\f\x85\u2028\u2029]/;

/** A text as its paragraphs, each with where it begins. */
function paragraphs(text) {
  const out = [];
  let at = 0;
  for (const part of text.split(new RegExp(`(${BREAK.source})`))) {
    if (!BREAK.test(part) && part.trim()) out.push({ at, text: part, end: at + part.length });
    at += part.length;
  }
  return out;
}

/** Which places are allowed in this program: those with a switch, and programs they have named themselves. */
function placesIn(exe, prefs) {
  const named = prefs.programs.includes(exe);
  return prefs.blocked.includes(exe) ? [] : named ? [...new Set([...placesOf(exe), 'other'])] : placesOf(exe).filter((p) => p !== 'other' && prefs.places.includes(p));
}

/**
 * @param prefs { places, programs, blocked, cloud, mine: [words], never: [marks] }, looked at anew each time
 * @param on { active(), check(text, how), mine(word), never(kind, words), count(what, n), trouble(why) }
 */
function proofreader(ctx, prefs, on, { view, card, deps = {} }) {
  const { input, talk, agent } = ctx, raw = input.raw, keys = ctx.electron.globalShortcut;
  const now = deps.now || Date.now;
  let closed = false, stamp, pressed = 0, due = false, idle = true, pointer = { x: -1, y: -1 }, field = null, busy = false, epoch = 0, timer, hover = null, held = [], fixing = false;
  // A gap that has just been left open glows without waiting for another key.
  const gapOpen = () => !!ctx.parts?.templates?.watching?.();
  due = gapOpen();
  const asked = new Map(); // paragraphs that the model has seen, with what it said

  const awake = () => !closed && on.active() && !talk.compose?.on && !talk.scribe?.on && !agent.running && !agent.approval && !agent.studio?.job && !ctx.eyes?.locked && !ctx.eyes?.asleep && !input.share?.work?.();
  const read = (allowed) => (deps.context || context)(ctx, { suggest: true, position: true, whole: true, allowed, blocked: prefs.blocked });

  function letGo() { for (const k of held.splice(0)) keys.unregister(k); }
  function hide() {
    epoch++;
    hover = null;
    letGo();
    view.hide();
    if (['mark', 'list', 'dot'].includes(card.kind)) card.hide();
    if (field) field.drawn = false;
  }
  /** What they have written in this field, when it is sent or left: templates.js makes numbers of it, to notice texts that come again. */
  function wrote(gone = false) {
    const text = field?.mine;
    if (!text) return;
    field.mine = '';
    ctx.parts?.templates?.wrote?.(text, { id: field.id, gone });
  }
  /** Another field, or none: nothing of the old one is kept. */
  function forget() { wrote(); hide(); field = null; asked.clear(); }

  const marks = () => (field ? field.marks.filter((m) => !field.hidden.has(m.key)) : []);
  const keyOf = (p, m) => `${hash(p.text)}:${m.from - p.at}:${m.kind}`;

  async function look() {
    // Marks stay on the screen while this reads; they are drawn anew at the end.
    const hwnd = raw.foreground(), w = raw.frontWindow?.(), exe = w?.exe ? program(w.exe) : '', proofed = exe && !prefs.gapsOnly ? placesIn(exe, prefs) : [];
    // Where a template has left a gap open, only that gap is looked for.
    const kept = ctx.parts?.templates, allowed = exe && (kept?.watching?.(exe) || kept?.often?.(exe)) && !prefs.blocked.includes(exe) ? [...new Set([...proofed, ...placesOf(exe)])] : proofed;
    if (!allowed.length || String(w.id) !== String(hwnd)) return forget();
    let turn = epoch;
    const t = await read(allowed), checks = proofed.includes(t?.place);
    if (turn !== epoch || !awake()) return;
    if (!t || !t.caret || t.field === 'search') return forget();
    const id = [t.hwnd, t.pid, t.id, t.name].join('|');
    if (!field || field.id !== id) { wrote(); hide(); turn = epoch; field = { id, seen: new Set(), marks: [], hidden: new Set(), checked: new Map(), people: null, first: true }; }
    const whole = t.around, all = paragraphs(whole), caretAt = caretOf(whole, t);
    if (whole.length >= BEFORE && all.length > 1 && all[0].at === 0) all.shift(); // the end of something longer
    const here = all.findIndex((p) => caretAt >= p.at && caretAt <= p.end);
    // At the first look all that stands there is old, but for what the cursor is in, or has just left.
    if (field.first) {
      field.first = false;
      const mine = here >= 0 ? all[here] : all.filter((p) => p.end <= caretAt).at(-1);
      for (const p of all) if (p !== mine) field.seen.add(hash(p.text));
      const hello = all[0]; // "Hi Peter," and two breaks later the text
      if (hello && HELLO.test(hello.text) && hello.text.length < 80) field.seen.delete(hash(hello.text));
    }
    if (kept?.often?.(exe)) {
      if (field.mine && !whole.includes(field.mine.slice(0, 50).split('\n')[0])) wrote(true); // the box is empty again: sent
      field.mine = all.filter((p) => !field.seen.has(hash(p.text))).map((p) => p.text).join('\n');
    }
    Object.assign(field, { t, whole, caretAt, all, here, checks, gaps: (kept?.watching?.(exe) && kept.openGaps?.(whole)) || [] });
    if (checks && ['mail', 'chat'].includes(t.field) && all.some((p) => HELLO.test(p.text)) && !field.people) field.people = await receivers(ctx, t);
    if (turn !== epoch) return;
    const found = [];
    for (const [i, p] of checks ? all.entries() : []) {
      const key = hash(p.text);
      if (field.seen.has(key)) continue;
      const caret = i === here ? caretAt - p.at : -1, memo = `${key}:${caret === p.text.length}`;
      let list = field.checked.get(memo);
      if (!list) {
        list = await on.check(p.text, { caret, people: field.people || [], now: now() });
        if (turn !== epoch) return;
        if (!list) { on.trouble?.('check'); continue; }
        if (field.checked.size > 60) field.checked.clear();
        field.checked.set(memo, list);
        on.count('checked', 1);
      }
      const more = asked.get(key);
      for (const m of [...list, ...(Array.isArray(more) ? more.filter((x) => !list.some((y) => x.from < y.to && x.to > y.from)) : [])]) {
        const [a, b] = m.mark || [m.from, m.to];
        found.push({ ...m, from: m.from + p.at, to: m.to + p.at, a: a + p.at, b: b + p.at, words: p.text.slice(m.from, m.to), key: keyOf(p, { ...m, from: m.from + p.at }) });
      }
    }
    field.marks = found.filter((m) => !prefs.never.includes(`${m.kind}:${m.words.toLowerCase()}`));
    await draw(turn);
    if (turn !== epoch) return;
    if (checks) finished(turn);
  }
  /** Where the cursor stands in the text around it: behind `text`, in front of `after`. */
  function caretOf(whole, t) {
    const end = whole.replace(/[\r\n\v\f\x85\u2028\u2029\ufffc]+$/, '');
    // An empty last paragraph: the break belongs to the one before it.
    if (!t.text && !t.after) return whole.length;
    return end.endsWith(t.after || '') ? end.length - (t.after || '').length : end.length;
  }

  async function draw(turn = epoch) {
    if (!field) return;
    const list = marks().slice(0, 20), { t, gaps } = field;
    if (!list.length && !gaps.length) { view.hide(); letGo(); if (['mark', 'list', 'dot'].includes(card.kind)) card.hide(); return; }
    const places = [...list.map((m) => [m.a, m.b]), ...gaps.map((g) => [g.from, g.to])].slice(0, 24);
    const r = await ctx.uia.writingSpots(t.hwnd, field.whole, places, { where: t.where });
    if (turn !== epoch || !field) return;
    const known = r?.spots?.filter((x) => x?.length).length || 0;
    field.box = r?.box || t.box;
    list.forEach((m, i) => (m.rects = r?.spots?.[i] || []));
    // A program that doesn't tell where a word is gets the dot. One word that is scrolled away is no reason for it.
    if (known) view.show(field.box, [...list.filter((m) => m.rects.length), ...gaps.map((g, i) => ({ id: `gap${i}`, kind: 'gap', rects: r.spots[list.length + i] || [] })).filter((g) => g.rects.length)], hover?.key);
    else if (list.length && field.box && !card.kind) card.show({ kind: 'dot', count: list.length, serious: list.some((m) => m.serious), at: { x: field.box.x + field.box.w - 34, y: field.box.y + field.box.h - 40, h: 0 } }, fromCard);
    field.drawn = true;
    if (list.length) hold();
    on.count('shown', list.length);
  }

  // --- the second level ---------------------------------------------------------------------------------------------
  function finished(turn) {
    if (!prefs.cloud || !field?.checks) return;
    for (const [i, p] of field.all.entries()) {
      const key = hash(p.text);
      if (field.seen.has(key) || asked.has(key) || !cloud.sendable(p.text, field.all.filter((q, j) => j !== i && j >= i - 2 && j <= i + 1).map((q) => q.text))) continue;
      const done = i !== field.here || (/[.!?…:][”"’')\]]*\s*$/.test(p.text) && field.caretAt >= p.end && now() - pressed > FINISHED_MS);
      if (!done) continue;
      asked.set(key, 'waits');
      if (asked.size > 80) asked.delete(asked.keys().next().value);
      const mine = field, ctl = new AbortController();
      (deps.ask || cloud.ask)(ctx, p.text, { signal: ctl.signal, still: () => awake() && mine === field, paid: (usd) => on.count('usd', usd) }).then(async (list) => {
        if (!list) return void asked.delete(key);
        on.count('sent', 1);
        // "See attachment" is only a promise as long as nothing hangs on the mail.
        if (list.some((m) => m.kind === 'promise')) {
          const has = await attached(ctx, mine.t);
          if (has) list = list.filter((m) => m.kind !== 'promise');
        }
        asked.set(key, list);
        if (list.length && mine === field) due = true;
      }).catch(() => asked.delete(key));
    }
  }

  // --- the card at a place ------------------------------------------------------------------------------------------
  const say = (m) => ({ kind: m.kind, words: m.words.slice(0, 80), fix: m.fix.slice(0, 4), why: m.why || '', missing: m.missing, who: [m.who || []].flat().join(' and '), serious: !!m.serious });
  function open(m) {
    const r = m.rects.at(-1);
    if (!r) return;
    hover = m;
    card.show({ kind: 'mark', mark: say(m), keys: held.length === 2, at: { x: r[0], y: r[1], h: r[3] } }, (what, data) => fromCard(what, { ...data, key: m.key }));
  }
  function fromCard(what, data = {}) {
    if (what === 'open') return card.show({ kind: 'list', marks: marks().slice(0, 12).map((m) => ({ key: m.key, ...say(m) })), at: { x: field.box.x + field.box.w - 330, y: field.box.y + field.box.h - 40, h: 0 } }, fromCard);
    if (what === 'close') return card.hide(), hide();
    const m = field?.marks.find((x) => x.key === data.key);
    if (!m) return;
    if (what === 'take') return void take(m, data.fix);
    if (what === 'hide') return dismiss(m);
    if (what === 'never') return never(m);
  }
  function dismiss(m) {
    field?.hidden.add(m.key);
    on.count('hidden', 1);
    card.hide();
    hover = null;
    draw().catch(() => {});
  }
  function never(m) {
    if (m.kind === 'spelling') on.mine(m.words.toLowerCase().replace(/[‘’]/g, "'"));
    else on.never(m.kind, m.words.toLowerCase());
    field.checked.clear();
    dismiss(m);
  }

  /** Puts the correction in the place of the words, if they still stand there, and the cursor back where it was. */
  async function take(m, choice) {
    const fix = typeof choice === 'string' && m.fix.includes(choice) ? choice : m.fix[0];
    if (fixing || !field || fix == null || !awake()) return false;
    fixing = true;
    const { t, whole, caretAt } = field, since = version(), key = m.key;
    card.hide();
    hide();
    const still = () => String(raw.foreground()) === String(t.hwnd) && raw.pidOf(t.hwnd) === t.pid && !isProtected(t.hwnd, since) && !input.blocked?.(t.hwnd);
    try {
      for (let i = 0; i < 32 && raw.anyKeyDown(); i++) await sleep(18);
      if (!still() || raw.anyKeyDown()) return false;
      const r = await ctx.uia.writingSpots(t.hwnd, whole, [[m.from, m.to]], { where: t.where, select: true });
      if (r?.spots?.[0] !== true || !still()) { on.trouble?.('place'); return false; }
      if (fix) { if (!input.complete(t.hwnd, fix)) return false; } else await input.combo(['delete']);
      await sleep(deps.landed ?? 60);
      // The cursor goes back over exactly the words between here and there.
      const between = caretAt >= m.to ? whole.slice(m.to, caretAt) : caretAt <= m.from ? whole.slice(caretAt, m.from) + fix : '';
      if (between && still()) await ctx.uia.writingWalk(t.hwnd, between, { where: t.where, back: caretAt <= m.from });
      on.count('taken', 1);
      field?.hidden.add(key);
      return true;
    } catch { return false; } finally {
      fixing = false;
      stamp = raw.inputStamp();
      pressed = now() - PAUSE_MS + 120; // looks again at once
      due = true;
    }
  }
  const nearest = () => { const list = marks().filter((m) => m.fix.length); return hover || list.filter((m) => m.from <= field.caretAt).at(-1) || list[0]; };
  function hold() {
    if (held.length || !prefs.keys) return;
    for (const [what, k] of Object.entries(KEYS)) {
      const ok = keys.register(k, () => { const m = field?.drawn && nearest(); if (!m) return; if (what === 'take') take(m); else dismiss(m); });
      if (ok) held.push(k); else { letGo(); return; } // both or none: half of it would only surprise
    }
  }

  // --- the clock ----------------------------------------------------------------------------------------------------
  async function tick() {
    if (closed || fixing) return;
    if (!awake()) { if (field) forget(); stamp = undefined; due = false; return; }
    const mark = raw.inputStamp(), at = now();
    if (mark == null) return forget();
    const p = raw.cursor?.() || pointer, moved = Math.abs(p.x - pointer.x) + Math.abs(p.y - pointer.y) > 1;
    pointer = { x: p.x, y: p.y };
    // A key, a click or the wheel, not just the pointer on its way. On his own card it is no news.
    if (stamp !== undefined && mark !== stamp && (!moved || raw.buttonDown?.()) && !card.under(p)) {
      pressed = at;
      due = idle = true;
      if (field?.drawn || hover) hide();
    }
    stamp = mark;
    if (busy) return;
    if (due && at - pressed >= PAUSE_MS && card.kind !== 'mark' && card.kind !== 'list') {
      due = false;
      busy = true;
      try { await look(); } finally { busy = false; }
      return;
    }
    // Finished some time ago: now the model may look, if they have switched that on.
    if (idle && at - pressed > FINISHED_MS) { idle = false; finished(epoch); }
    if (field?.drawn) point(p, at);
  }
  /** The pointer over a marked word brings up its card. */
  function point(p, at) {
    if (card.kind === 'mark') {
      const over = hover?.rects.some(([x, y, w, h]) => p.x >= x - 4 && p.x <= x + w + 4 && p.y >= y - 4 && p.y <= y + h + 10);
      if (over || card.under(p)) hover.away = 0;
      else if (!(hover.away ||= at)) return;
      else if (at - hover.away > 350) { card.hide(); hover = null; }
      return;
    }
    if (card.kind) return;
    const m = marks().find((x) => x.rects?.some(([a, b, w, h]) => p.x >= a - 1 && p.x <= a + w + 1 && p.y >= b - 1 && p.y <= b + h + 5));
    if (!m) { point.on = null; return; }
    if (point.on !== m) { point.on = m; point.since = at; return; }
    if (at - point.since >= HOVER_MS) open(m);
  }

  if (!deps.manual) {
    const next = () => {
      if (closed) return;
      tick().catch(() => forget());
      timer = setTimeout(next, field?.drawn ? POINTER_MS : now() - pressed < 5000 ? 120 : RESTING_MS);
      timer.unref?.();
    };
    next();
  }
  return {
    tick, take, forget, dismiss, never, marks,
    /** What is serious and open in the field in front, for "Hold on" before sending. */
    open() {
      if (!field?.t || !awake() || String(raw.foreground()) !== String(field.t.hwnd)) return null;
      const { t, gaps, box } = field, list = marks().filter((m) => m.serious), r = list.find((m) => m.rects?.length)?.rects[0];
      return { kind: t.field, hwnd: t.hwnd, marks: list, gaps: gaps.length, at: r ? { x: r[0], y: r[1], h: r[3] } : box && { x: box.x + 12, y: box.y + box.h - 60, h: 0 } };
    },
    /** The same after a fresh look: what they have just put right is no reason to hold anything. */
    async again() { if (busy) await sleep(150); await look(); return this.open(); },
    change(next) { Object.assign(prefs, next); forget(); due = gapOpen(); },
    close() { closed = true; clearTimeout(timer); forget(); },
  };
}

module.exports = { proofreader, paragraphs, placesIn, KEYS, PAUSE_MS };
