'use strict';
const { context, sensitive, paragraph, MAX } = require('./context');
const { verify: fieldMatches } = require('./compose-field');
const { wordAt } = require('./suggest-cloud');
const { version, isProtected } = require('../private-view');
const { suggestions } = require('./suggest');
const { overlay } = require('./overlay');
const { program, wanted } = require('./places');

const same = (a, b) => a && b && ['hwnd', 'pid', 'id', 'exe', 'app', 'field', 'name', 'type', 'line'].every((k) => a[k] === b[k]);
const verify = (a, b) => fieldMatches(a, b) && same(a, b) && a.after === b.after && a.title === b.title;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// The switch stays on, so most of the day this runs beside something else. Only where words are wanted and while
// somebody writes does it look as often as fingers move.
const WRITING_MS = 55, RESTING_MS = 280, RESTS_AFTER = 4000, AGAIN_MS = 1500;

// The user has switched this on. Read only in an authorized editor. Establish
// a baseline on focus so opening a document sends nothing.
function controller(ctx, options, { active, count, refuse, remember }, deps = {}) {
  const { input, talk, agent } = ctx, raw = input.raw;
  const read = () => (deps.context || context)(ctx, { suggest: true, position: true, allowed: options.allowed, blocked: options.blocked });
  const engine = (deps.suggestions || suggestions)(ctx);
  const view = (deps.overlay || overlay)(ctx, { take, dismiss, painted, refused: refuse }); // its window is made where it is first needed
  let closed = false, shown, last, checking = false, inserting = false, generation = 0;
  let stamp, lastWindow, timer, checked = 0, typed = '', tentative;
  const occurrences = new Map();
  // He may be resting: that he does not listen has nothing to do with what they write.
  const awake = () => !closed && active() && !talk.compose?.on && !talk.scribe?.on &&
    !agent.running && !agent.approval && !agent.studio?.job && !ctx.eyes?.locked && !ctx.eyes?.asleep && !input.share?.work?.();
  function clear() {
    generation++;
    last = stamp = lastWindow = tentative = null;
    typed = '';
    engine.reset(!closed);
    hide();
  }
  function hide() {
    shown = null;
    view.hide();
  }
  function dismiss() {
    engine.dismiss();
    hide();
  }
  function painted() {
    if (shown && !shown.visible) {
      shown.visible = true;
      engine.painted();
      count('shown', Math.max(0, Date.now() - shown.since), shown.source);
    }
  }
  function here(t, epoch) {
    return awake() && epoch === version() && !isProtected(t.hwnd, epoch) && raw.foreground() === t.hwnd &&
      raw.pidOf(t.hwnd) === t.pid && (!t.title || raw.titleOf(t.hwnd) === t.title) && !input.blocked?.(t.hwnd) && !input.protectedGame?.(t.hwnd);
  }
  function show(t, words, source, since, valid) {
    if (!valid() || !words?.trim() || !t.caret || words.length > 600 || /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(words) ||
        sensitive(t.text + words)) return false;
    shown = { field: t, words, source, since, visible: false };
    view.show(t, words, valid);
    return true;
  }

  // Build phrases only from text typed after focus, never from the baseline
  // or a large paste. A one-off sentence lives in RAM only for this session.
  function learn(prev, next) {
    if (!options.learn || !same(prev, next)) return;
    if (!next.text.startsWith(prev.text)) { typed = ''; return; }
    const add = next.text.slice(prev.text.length);
    if (add.length > 12) { typed = ''; return; }
    typed = (typed + add).slice(-280);
    const split = typed.match(/^(.{12,240}?[.!?])(?:\s|$)(.*)$/u);
    if (!split) return;
    typed = split[2];
    const s = split[1].trim();
    if (s.split(/\s+/).length < 4 || sensitive(s) || /[@\d:/\\]/.test(s)) return;
    const n = (occurrences.get(s) || 0) + 1;
    occurrences.set(s, n);
    if (occurrences.size > 80) occurrences.delete(occurrences.keys().next().value);
    if (n === 2 && !options.frequent.includes(s) && remember(s)) options.frequent = [s, ...options.frequent].slice(0, 40);
  }
  function update(t, mark, since) {
    const prev = last;
    last = t;
    if (!same(prev, t)) {
      engine.reset(true);
      hide();
      typed = '';
      return;
    }
    if (prev.text === t.text && !verify(prev, t)) {
      engine.cancel();
      hide();
      return;
    }
    if (!t.text || !t.caret) { typed = ''; engine.reset(true); hide(); return; }
    // UIA reports the prefix on cursor moves, too. Only text appended to
    // the same prefix, with the same local suffix, is evidence of an edit.
    // Changing the paragraph or walking over existing text re-baselines it.
    if (t.text !== prev.text && (!t.text.startsWith(prev.text) || t.after !== prev.after || t.after == null || t.line == null)) {
      engine.cancel();
      hide();
      typed = '';
      tentative = null;
      return;
    }
    const g = generation, epoch = version();
    const current = () => generation === g && !inserting && here(t, epoch) && raw.inputStamp() === mark && verify(t, last);
    const callbacks = {
      current, waitForPaint: true,
      verify: async () => current() && verify(t, await read()) && current(),
      charge: (usd) => count('charge', usd),
      show: (words, meta) => show(t, words, meta.source, since, current),
      hide,
    };
    if (tentative) {
      const part = tentative;
      tentative = null;
      if (same(part.field, t) && t.text === part.after) {
        if (part.rest) show(t, part.rest, part.source, since, current);
        return;
      }
    }
    if (shown && !verify(shown.field, t)) hide();
    // An unchanged baseline, a moved cursor or a click cannot initiate a call.
    if (prev.text === t.text && !prev.requested) return;
    if (prev.text !== t.text) {
      const letters = t.text.length - prev.text.length;
      if (letters <= 12) count('typed', letters); // what is pasted was not written
      learn(prev, t);
    }
    t.requested = true;
    engine.update(t, options, callbacks);
  }

  // Whether the window in front is one where words are wanted, asked once for each window and now and then again.
  let front, wants = false, asked = 0;
  function wantedIn(hwnd) {
    if (hwnd !== front || Date.now() - asked > AGAIN_MS) {
      front = hwnd;
      asked = Date.now();
      const w = raw.frontWindow();
      wants = !!w?.exe && wanted(program(w.exe), options.allowed, options.blocked).length > 0;
      if (wants && !deps.manual) view.warm();
    }
    return wants;
  }
  let moved = Date.now(), seen;
  async function tick() {
    if (closed || inserting) return;
    if (!awake()) { if (last || checking) clear(); return; }
    const mark = raw.inputStamp(), hwnd = raw.foreground();
    if (mark == null || !hwnd) { clear(); return; }
    if (mark !== seen) { seen = mark; moved = Date.now(); }
    if (!wantedIn(hwnd)) { if (last || checking) clear(); lastWindow = hwnd; return; }
    if (lastWindow && lastWindow !== hwnd) clear();
    if (checking) return;
    if (mark === stamp && hwnd === lastWindow && (!shown || Date.now() - checked < 240)) return;
    const g = generation, since = Date.now() - Math.min(raw.inputAge?.(mark) || 0, 60000);
    checking = true;
    try {
      const t = await read();
      if (g !== generation || !awake() || inserting) return;
      if (raw.inputStamp() !== mark || hwnd !== raw.foreground()) {
        if (shown) hide();
        return;
      }
      if (!t || t.hwnd !== hwnd || !t.caret) clear();
      else update(t, mark, since);
      stamp = mark;
      lastWindow = hwnd;
      checked = Date.now();
    } finally { checking = false; }
  }
  async function take(one) {
    if (!shown?.visible || inserting || !awake()) return;
    const { field, words, source } = shown, epoch = version();
    const nextWord = one ? wordAt(words, 2) : -1;
    const addition = nextWord < 0 ? words : words.slice(0, nextWord).trimEnd();
    const g = ++generation;
    inserting = true;
    hide();
    engine.cancel();
    try {
      for (let i = 0; i < 32 && raw.anyKeyDown(); i++) await sleep(18);
      if (!addition || g !== generation || !here(field, epoch) || raw.anyKeyDown()) return;
      const before = raw.inputStamp();
      if (before == null || !verify(field, await read()) || g !== generation || !here(field, epoch) ||
          before !== raw.inputStamp() || !input.complete(field.hwnd, addition)) return;
      engine.accepted();
      count('taken', 1);
      tentative = { field, after: paragraph(field.text + addition, MAX), rest: words.slice(addition.length), source };
      typed = '';
    } catch { /* A lost or elevated target is never retried. */ }
    finally { stamp = null; inserting = false; }
  }
  function close() {
    closed = true;
    clearTimeout(timer);
    clear();
    occurrences.clear();
    view.close();
  }
  if (!deps.manual) {
    const next = () => {
      if (closed) return;
      // Not awaited: a look at the text may take longer than the next key.
      tick().catch(clear);
      timer = setTimeout(next, wants && (shown || Date.now() - moved < RESTS_AFTER) ? WRITING_MS : RESTING_MS);
      timer.unref?.();
    };
    next();
  }
  /** Other wishes from now on. What is on the screen goes, and the next letter starts anew. */
  function change(next) {
    Object.assign(options, next);
    asked = 0;
    clear();
  }
  return { tick, dismiss, close, take, clear, change };
}
module.exports = { controller };
