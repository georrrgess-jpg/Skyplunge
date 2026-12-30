'use strict';
// “Explain this right here.” Only the initial question can leave this PC.
// The lesson, its subject identities and all the controls expire together.
const { voice } = require('../daily/common');
const { command, explain, lesson } = require('../here/lesson');
const { source, sameArea } = require('../here/window');
const { overlay } = require('../here/overlay');

const INTERVAL = 32, EXPIRE = 10 * 60e3;
// Each tick asks only what is cheap: the frame, the title, what is in front. A reading of the window itself takes 20 to 330 ms on a real
// PC, so it is made once in a while, and at once when something may have moved.
const REST = [500, 1000]; // between two readings while nothing happens, in milliseconds: the longer a reading takes, the longer
const DOUBT = 150; // so long the marks stay after a scroll or a key, until a reading says where they belong now
const LIVE = 65; // what as quick a reading says is right even while the page scrolls
const SLOW = 700; // nobody knows what has happened during a reading as long as this
const STALE = 2500; // the program no longer answers
const KEEP = 1500; // so long he keeps the keys while he looks for the place of a step
const CALM = 100; // while the page is still moving, a second reading waits for the end of it
const OWN = 400; // the key for the next step is no sign that the page has moved, and neither is letting go of it
const KEYS = { Right: 'next', Left: 'back', Up: 'why', Down: 'simpler', 'Shift+Down': 'clear', Escape: 'clear' };
const missing = 'I couldn’t match that to a unique visible item. Point to a label or cell and try again.';
const subjects = (s) => [s.key, s.to, ...s.also].filter(Boolean);
const present = (s, found) => found.has(s.key) && (!s.to || found.has(s.to));
const wanted = (tour, steps) => [...new Set(steps.flatMap(subjects))].map((k) => tour.items.get(k));

module.exports = (ctx, { open = source, ask = explain, view = overlay(ctx), now = Date.now, every = setInterval } = {}) => {
  const { talk, agent } = ctx, keys = ctx.electron?.globalShortcut;
  const tell = (text, read = true) => talk.emit('local-caption', { kind: 'say', text, read });
  let active;
  function release(t) {
    for (const key of t.bound.splice(0)) keys.unregister(key);
  }
  function clear() {
    const old = active;
    if (!old) return;
    active = null;
    clearInterval(old.clock);
    old.stop.abort();
    release(old);
    view.hide();
  }
  function hold(tour) {
    if (!keys || tour.bound.length) return;
    for (const [k, action] of Object.entries(KEYS)) {
      try {
        if (keys.register(k, () => { if (active === tour) { tour.own = now(); void run(action); } })) tour.bound.push(k);
      } catch {}
    }
  }
  function words(t) {
    const s = t.steps[t.i];
    return { n: t.i + 1, total: t.steps.length, text: s[t.mode], mode: t.mode, keys: [...t.bound] };
  }
  function paint(t, found, area) {
    t.found = found;
    t.area = area;
    const step = t.steps[t.i];
    if (present(step, found)) hold(t);
    if (view.show(step, words(t), found, area)) {
      t.missing = null;
      return true;
    }
    t.missing ??= now();
    release(t);
  }

  // A scroll, a click or a key may have moved what the marks stand on. A mouse
  // that is only moved has not. Where nobody can tell, he reads more often.
  function notice(t) {
    const raw = ctx.input?.raw, stamp = raw?.inputStamp?.();
    if (stamp == null) return;
    const p = raw.cursor?.();
    if (t.stamp !== undefined && stamp !== t.stamp && ((p?.x === t.at?.x && p?.y === t.at?.y) || raw.buttonDown?.())) {
      if (now() - (t.own ?? -OWN) < OWN) t.dirty = true;
      else stirs(t), t.doubt ??= now();
    }
    [t.stamp, t.at] = [stamp, p];
  }
  const stirs = (t) => (t.stirred = now());
  const stirredIn = (t, since) => t.stirred > since;
  function off(t) {
    view.hide(true);
    t.off ??= now();
    if (now() - t.off > KEEP) release(t);
  }
  /** Whether it is time to read again. */
  function due(t) {
    const age = now() - t.read;
    if (t.dirty || t.off != null || t.doubt != null) return (!t.tried || now() - t.stirred >= CALM) && age >= (t.took > SLOW ? t.took : 0);
    if (t.missing != null || t.stamp === undefined) return age >= Math.max(150, t.took);
    return age >= Math.min(REST[1], Math.max(REST[0], 2 * t.took));
  }
  /** A reading that counts: from here on the marks stand where they belong. */
  function settled(t) {
    t.checked = now();
    t.dirty = t.tried = false;
    t.off = t.doubt = null;
  }

  // One read in flight. Expire stale geometry even when the native provider
  // hangs. A window drag can be translated between reads; a resize cannot.
  async function tick(t) {
    if (t !== active) return;
    try {
      const target = t.source.current(), area = target.area;
      if (now() - t.used > EXPIRE || (t.missing != null && now() - t.missing > 30000)) return clear();
      if (!t.steps) return;
      notice(t);
      const moved = !sameArea(t.area, area);
      if (moved) {
        // Whatever they do with the mouse just now, it is this.
        if (t.area.w === area.w && t.area.h === area.h) t.doubt = null;
        if (!sameArea(t.last || t.area, area)) stirs(t);
        t.dirty = true;
      }
      t.last = area;
      if (now() - t.checked > STALE || (t.doubt != null && now() - t.doubt > DOUBT)) off(t);
      else if (moved) {
        if (t.off == null && t.area.w === area.w && t.area.h === area.h) {
          const boxes = new Map();
          for (const [key, r] of t.found) {
            const box = { ...r, x: r.x + area.x - t.area.x, y: r.y + area.y - t.area.y };
            if (t.source.visible(box)) boxes.set(key, box);
          }
          paint(t, boxes, area);
        } else off(t);
      }
      if (t.reading || t.saving || t.asking || !due(t)) return;
      t.reading = t.tried = true;
      const i = t.i, since = now();
      try {
        const found = await t.source.find(wanted(t, [t.steps[i]]), target);
        if (active !== t || t.i !== i || !sameArea(area, t.source.current().area)) return;
        notice(t);
        // The page may have moved while he was reading: then he reads once more.
        const late = now() - since, stirred = stirredIn(t, since);
        if (late > (stirred ? LIVE : SLOW)) return;
        settled(t);
        t.dirty = stirred;
        paint(t, found, area);
      } finally {
        [t.took, t.read, t.reading] = [now() - since, now(), false];
      }
    } catch { if (active === t) clear(); }
  }

  // A provider can take a long time to wake up. Read again after a slow
  // response. The model is never called again, and old boxes stay hidden.
  async function fresh(t, items) {
    t.asking = (t.asking || 0) + 1;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        notice(t);
        const target = t.source.current(), since = now();
        const found = await t.source.find(items, target);
        t.stop.signal.throwIfAborted();
        notice(t);
        [t.took, t.read] = [now() - since, now()];
        if (t.took <= (stirredIn(t, since) ? LIVE : SLOW) && sameArea(target.area, t.source.current().area)) return { target, found };
      }
      return { target: t.source.current(), found: new Map() };
    } finally { t.asking--; }
  }

  async function start(text) {
    clear();
    if (agent.running || agent.approval || talk.busy || agent.assistPrivate?.()) return tell('Finish the current task first.');
    const stop = new AbortController(), { signal } = stop;
    const t = active = { stop, bound: [], i: 0, mode: 'say', used: now(), took: 0, read: 0, stirred: -1, off: null, doubt: null };
    try {
      t.source = open(ctx, signal, text);
      if (!t.source.pointer && /pointing|under (?:my |the )?(?:pointer|cursor)/i.test(text)) {
        clear();
        return tell('Bring that window to the front and point inside it.');
      }
      t.clock = every(() => tick(t), INTERVAL);
      t.clock?.unref?.();
      tell('Looking for the parts I can point to…', false);
      const first = await t.source.begin();
      signal.throwIfAborted();
      if (!first.offered.length) { clear(); return tell(missing); }
      const reply = await ask(ctx, text, first.offered, first.image, signal, first.pointer);
      signal.throwIfAborted();
      const steps = lesson(reply, first.offered);
      t.items = new Map(first.offered.map((r) => [r.key, r]));
      const used = wanted(t, steps);
      await t.source.bind(first, used);
      const { target, found } = await fresh(t, used);
      signal.throwIfAborted();
      t.steps = steps.filter((s) => present(s, found));
      if (!t.steps.length) { clear(); return tell(missing); }
      ctx.parts.marks?.over?.close('here');
      t.used = now();
      settled(t);
      if (!paint(t, found, target.area)) { clear(); return tell(missing); }
      tell(words(t).text);
    } catch (e) {
      if (active !== t) return;
      clear();
      tell(e.translation ? e.message : 'I couldn’t check this window or get an explanation. Try again with it in front.');
    }
  }

  async function save(t) {
    if (t.saving) return;
    t.saving = true;
    const target = t.source.current(), step = t.steps[t.i], text = words(t), used = wanted(t, [step]);
    const validate = () => {
      if (active !== t || !sameArea(t.source.current().area, target.area) || t.steps[t.i] !== step || t.mode !== text.mode) throw Error('Changed');
    };
    try {
      // Compare both sides of the shutter. A scroll can leave the window
      // frame unchanged while replacing everything behind the marks.
      const before = await t.source.find(used, target);
      const shot = await t.source.capture(target);
      const after = await t.source.find(used, target, shot.frame);
      validate();
      if (!present(step, after) || JSON.stringify([...before]) !== JSON.stringify([...after])) throw Error('Moved');
      const file = await view.save(step, text, after, target.area, shot, t.stop.signal, validate);
      if (active === t) {
        talk.emit('made', { file });
        tell('Saved the marked picture in Pictures, in the Bob folder.');
      }
    } catch {
      if (active === t) tell('I couldn’t save a verified picture. Keep the step in view and try again.');
    } finally { t.saving = false; }
  }
  async function run(action, text) {
    if (action === 'start') return start(text);
    const t = active;
    if (!t || action === 'clear') return clear();
    if (!t.steps) return tell('I’m still checking the window.', false);
    try {
      t.source.current();
      t.used = now();
      if (action === 'save') return await save(t);
      if (['why', 'simpler'].includes(action) && !t.steps[t.i][action]) return tell('I don’t have another explanation for this step.');
      const direction = action === 'next' ? 1 : action === 'back' ? -1 : 0;
      const next = t.i + direction;
      if (!t.steps[next]) return tell(direction > 0 ? 'That’s the last step.' : 'This is the first step.');
      const turn = t.turn = (t.turn || 0) + 1;
      const candidates = direction < 0 ? t.steps.slice(0, next + 1).reverse() : direction ? t.steps.slice(next) : [t.steps[next]];
      const { target, found } = await fresh(t, wanted(t, candidates));
      if (t !== active || turn !== t.turn) return;
      const step = candidates.find((s) => present(s, found));
      if (!step) return tell('I can’t see that part now. Scroll back to it or say clear.');
      t.i = t.steps.indexOf(step);
      t.mode = ['why', 'simpler'].includes(action) ? action : 'say';
      settled(t);
      if (paint(t, found, target.area)) tell(words(t).text);
    } catch { if (active === t) clear(); }
  }

  voice(talk, 'here', { order: 5.8, brief: 'explain this right here', match(text, info = {}) {
    if (info.practice || info.wasAsked || agent.approval) return null;
    const action = command(text, !!active);
    if (!action) return null;
    return { care: 'certain', run: async () => {
      if (!['typed', 'spoken'].includes(info.direct)) return { answer: 'Ask me directly with the window in front.' };
      await run(action, text);
      return true;
    } };
  } });
  for (const event of ['clear', 'stopped', 'account-changed', 'asked']) talk.on(event, clear);
  agent.on?.('begin', clear);
  const power = ctx.electron?.powerMonitor;
  for (const event of ['lock-screen', 'suspend']) power?.on?.(event, clear);
  ctx.onQuit?.(() => {
    clear();
    for (const event of ['lock-screen', 'suspend']) power?.removeListener?.(event, clear);
  });
  return { clear, get up() { return !!active; } };
};
