'use strict';
// "There's a quicker way." Only when they have switched it on: it counts which buttons and menu lines they press that have keys
// of their own, by our own names for them (../know/shortcuts.js), and after the fifth time in a day a small card beside the
// place shows the keys, once they have paused. At most one card a day, two for one thing in all, and none in full screen, in a
// call, in focus time, in a private window or while Bob works. Everything stays on this PC and no model is asked.
const path = require('path');
const { Counts } = require('../quicker/counts');
const { Card } = require('../quicker/card');
const { understand } = require('../quicker/ask');
const { PROGRAMS, programOf, quicker, asked } = require('../know/shortcuts');
const { glimpse, pressed } = require('../notice/press');

const PAUSE_MS = 2000, LATE_MS = 45e3; // so long they have to rest, and so long the card is still about what they did
const LATELY_MS = 10 * 60e3; // "this" is something from this long ago at most
const LOOK_MS = 45; // between two looks at the keys of a card that they have been shown, while they work in its program
const GLANCE_MS = 400, AWAY_MS = 60e3; // else only which program is in front is looked at, this often; after so long without them there is nothing to see
const HIS_MS = 150; // so long after a key of Bob's own it is his
const PRESSED = new Set([50000, 50011, 50031, 50019, 50002, 50046]); // buttons, menu lines, split buttons, tabs, ticks; never a line of a list, which may be a file
const minutes = (s) => (s < 60 ? `${s} ${s === 1 ? 'second' : 'seconds'}` : s < 5400 ? `${Math.round(s / 60)} ${Math.round(s / 60) === 1 ? 'minute' : 'minutes'}` : `${Math.round(s / 360) / 10} hours`);

module.exports = (ctx, { times = {}, now = Date.now } = {}) => {
  const { agent, talk, settings, input, home, app } = ctx, ms = { pause: PAUSE_MS, late: LATE_MS, look: LOOK_MS, glance: GLANCE_MS, poll: 200, ...times };
  const on = () => settings.get('quicker') === true, notice = () => ctx.parts?.notice;
  let counts = null, card = null, release = null, last = null, waiting = null, watch = null, waits = null, off = false, shownLast = '';
  const kept = () => (counts ||= new Counts({ file: (() => { try { return path.join(app.getPath('userData'), 'quicker.json'); } catch { return ''; } })(), now }));
  const tell = () => home?.tell?.('quicker', view());

  // --- when it may show itself ------------------------------------------------------------------------------------------
  const focused = () => (ctx.parts?.widgets?.inside?.store?.items || []).some((w) => w.kind === 'focus' && w.open && w.data?.phase === 'work' && w.data.ends > now());
  /** A window that fills all of a monitor, the taskbar too, and is no ordinary maximized one. */
  function fullScreen(id) {
    const f = input.frame?.(id), state = input.placement?.(id)?.state;
    if (!f || state === 'maximized') return false;
    return (ctx.screen?.getAllDisplays?.() || []).some((d) => {
      const b = ctx.eyes?.physicalBounds?.(d) || d.bounds;
      return f.x <= b.x && f.y <= b.y && f.x + f.w >= b.x + b.width && f.y + f.h >= b.y + b.height;
    });
  }
  function calm(program) {
    const { eyes } = notice() || {}, front = eyes?.now?.(), w = front && eyes.window(front.id);
    if (!w || eyes.private(w) || programOf(w.exe) !== program || fullScreen(w.id)) return false;
    return !agent.running && !agent.approval && !talk.speaking && !talk.jobs?.inCall?.() && !focused();
  }

  // --- counting ------------------------------------------------------------------------------------------------------------
  async function onPress(p) {
    if (!on() || !p.mouse || agent.running) return;
    card?.visible && card.hide(); // they go on, so it is in the way
    waiting = null;
    const { eyes } = notice() || {};
    if (!eyes) return;
    // His own card or bubble lies over their program without being in front.
    const under = input.windowAt?.(p.x, p.y);
    if (under && input.raw?.ownWindow?.(under)) return;
    const one = glimpse(eyes, p), w = eyes.window(one.now.id);
    if (!w || eyes.private(w)) return void (last = null);
    const it = pressed(await one.hit, one);
    if (!it || !PRESSED.has(it.type)) return;
    const program = programOf(w.exe), what = program && quicker(program, it.real);
    // Every window has a Close: only when the window is still there it was the one of a tab.
    if (what && /^close$/i.test(it.real)) {
      await new Promise((r) => setTimeout(r, ms.closes ?? 500));
      if (!eyes.window(one.now.id)) return;
    }
    if (!on()) return; // switched off meanwhile
    last = { program: program || '', app: PROGRAMS[program]?.name || '', name: it.real, what, at: p.at };
    if (!what) return;
    if (kept().pressed(what.id)) {
      waiting = { what, p, until: now() + ms.late };
      wait();
    }
    tell();
  }
  function wait() {
    clearInterval(waits);
    waits = setInterval(() => {
      if (!waiting || now() > waiting.until || !on()) return clearInterval(waits), void (waiting = null);
      if (input.userIdleFor() < ms.pause) return;
      const { what, p } = waiting;
      clearInterval(waits);
      waiting = null;
      if (!calm(what.program) || !kept().due(what.id)) return; // another time will do
      kept().shown(what.id);
      shownLast = what.id;
      (card ||= new Card(ctx, { times: ms.card })).show({ kind: 'card', keys: what.keys, does: what.does, saves: what.saves }, p);
      look();
      tell();
    }, ms.poll);
    waits.unref?.();
  }

  // --- whether they use the keys: only those of a card that they have seen, and only in its program ----------------------
  const KEY = { '>': '.', '<': ',' }, down = new Set();
  function usedNow(what) {
    if (!on()) return;
    if (kept().used(what.id) && calm(what.program)) (card ||= new Card(ctx, { times: ms.card })).show({ kind: 'nod', keys: what.keys }, input.raw?.cursor?.() || { x: 0, y: 0 });
    tell();
  }
  function look() {
    if (watch || !on() || !kept().taught().length) return;
    let program = '', askedAt = 0, close = true;
    /** @returns whether the keys have to be watched closely just now */
    const round = () => {
      const at = now();
      if (!close || at - askedAt > ms.glance) {
        askedAt = at;
        program = programOf(input.foregroundExe?.() || '');
      }
      const taught = program ? kept().taught(program) : [];
      if (!taught.length || agent.running || (input.userIdleFor?.() ?? 0) > AWAY_MS) return false;
      if (at - (input.injectedAt || 0) < HIS_MS) return true;
      for (const what of taught) {
        const keys = what.keys.replace(/\+\+$/, '+plus').split('+').map((k) => KEY[k] || k.toLowerCase()), others = ['ctrl', 'shift', 'alt', 'win'].filter((k) => !keys.includes(k));
        const held = !!input.holding?.(keys) && !others.some((k) => input.holding([k]));
        if (!held) down.delete(what.id);
        else if (!down.has(what.id)) {
          down.add(what.id);
          if (keys.length > 1 || /^f\d+$/.test(keys[0])) usedNow(what);
          // Delete and Backspace are for writing as well: they count only where nothing can be written. A bare letter, as
          // Photoshop has for its tools, can't be told from writing at all, so nothing is claimed about it.
          else if (keys[0].length > 1) Promise.resolve(notice()?.eyes?.uia?.focusedIsEditable?.()).then((writes) => writes === false && usedNow(what)).catch(() => {});
        }
      }
      return true;
    };
    const next = () => {
      const mine = (watch = setTimeout(() => {
        try { close = round(); } catch (e) { close = false; console.error('Quicker ways:', e.message); }
        if (watch === mine) next(); // not when it was switched off meanwhile
      }, close ? ms.look : ms.glance));
      mine.unref?.();
    };
    next();
  }

  // --- on and off ------------------------------------------------------------------------------------------------------------
  const listens = (p) => onPress(p).catch((e) => console.error('Quicker ways:', e.message));
  function sync() {
    if (off) return;
    const { hub } = notice() || {};
    if (on() && !release && hub) {
      release = hub.hold();
      hub.on('press', listens);
      look();
    } else if (!on() && release) {
      release();
      release = null;
      hub?.off('press', listens);
      clearTimeout(watch);
      clearInterval(waits);
      watch = waiting = last = null;
      card?.close();
      card = null;
    }
  }
  let was = on();
  ctx.onSettings?.(() => { sync(); if (was !== (was = on())) tell(); });
  if (on()) setTimeout(sync, ms.start ?? 5000).unref?.(); // not while he starts
  ctx.onQuit?.(() => { off = true; clearTimeout(watch); watch = null; clearInterval(waits); });

  // --- what is said about it -----------------------------------------------------------------------------------------------
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const sentence = (it, name = '') => `${name ? `In ${name}, press` : 'Press'} ${it.keys} to ${it.does}. That saves about ${it.saves} ${it.saves === 1 ? 'second' : 'seconds'} each time.`;
  function offer(question, request) {
    agent.offered = { question, request, at: Date.now() };
    return { answer: question };
  }
  function about(words, program) {
    const { eyes } = notice() || {}, front = programOf(input.foregroundExe?.() || eyes?.window?.(eyes.now?.().id)?.exe || '');
    for (const key of program ? [program] : [...new Set([front, 'word', 'excel', 'outlook', 'chrome', 'explorer', 'powerpoint', 'vscode', 'photoshop'].filter(Boolean))]) {
      const it = asked(key, words);
      if (it) return sentence(it, key === front && !program ? '' : PROGRAMS[key].name);
    }
    return '';
  }
  function lastThing() {
    if (!on()) return offer('I can’t tell what you did last, because “Quicker ways” is off. Shall I turn it on? Then I count on this PC which buttons you press, never what you write.', 'turn on quicker ways');
    if (!last || now() - last.at > LATELY_MS) return { answer: 'I haven’t seen you press anything just now. Do it once more and ask again, or tell me what you want to do and in which program.' };
    if (last.what) return { answer: sentence(last.what) };
    const name = last.name.length > 40 ? `${last.name.slice(0, 39)}…` : last.name;
    return offer(`I know no keys for “${name}”${last.app ? ` in ${last.app}` : ''}. Shall I turn it into a routine? You show me once, and then I do it for you.`, 'let me teach you a skill');
  }
  function sum() {
    const v = kept().view(), learned = v.items.filter((i) => i.state === 'learned');
    if (!learned.length) return on() ? 'None yet. I show you the keys when you press the same thing five times in a day.' : 'None, “Quicker ways” is off.';
    const names = learned.slice(0, 3).map((i) => `${i.keys} in ${PROGRAMS[i.program].name}`);
    return `${cap(learned.length === 1 ? 'one' : String(learned.length))}: ${names.join(', ')}${learned.length > 3 ? ' and more' : ''}. By my count that has saved you about ${minutes(v.saved)}.`;
  }
  talk.use?.({
    order: 10.6,
    match(text, { running, wasAsked } = {}) {
      if (wasAsked) return null;
      const it = understand(text);
      if (!it) return null;
      const does = (fn) => ({ care: 'soon', run: async () => { const a = await fn(); return typeof a === 'string' ? { answer: a } : a; } });
      if (it.act === 'last') return running ? null : does(lastThing);
      if (it.act === 'about') { const found = about(it.words, it.program); return found ? does(() => found) : null; }
      if (it.act === 'never') return shownLast ? does(() => (kept().never(shownLast), card?.hide(), (shownLast = ''), tell(), 'Okay, I won’t show that one again.')) : null;
      if (it.act === 'sum') return does(sum);
      return does(() => (kept().any ? (kept().forget(), (last = null), tell(), 'Done. I’ve forgotten which buttons you press.') : 'I’ve kept nothing about that.'));
    },
  });

  // --- the page ----------------------------------------------------------------------------------------------------------------
  let gone = null; // what went last, for the way back
  const view = () => ({ on: on(), ...kept().view(), names: Object.fromEntries(Object.values(PROGRAMS).map((p) => [p.key, p.name])) });
  home?.page?.('quicker', {
    list: view,
    switch: (next) => (talk.emit('prefer', { quicker: next === true }), sync(), tell()),
    drop: (id) => {
      gone = { id: String(id), was: kept().drop(String(id)) };
      tell();
    },
    undo: () => {
      if (!gone?.was) throw new Error('That can’t be brought back any more.');
      kept().back(gone.id, gone.was);
      gone = null;
      tell();
    },
    never: ({ id, next } = {}) => {
      if (kept().uses[id]) (kept().uses[id].off = next === true), kept().save();
      tell();
    },
    clear: () => (kept().forget(), tell()),
  });
  return {
    get counts() { return kept(); },
    list: () => kept().view().items.map((i) => ({ id: i.id, name: `${i.keys} in ${PROGRAMS[i.program].name}` })),
    drop: (id) => { const u = kept().drop(id); tell(); return u; },
    back: (x) => (kept().back(x.id, x.raw), tell()),
    inside: { sync, view, last: () => last, card: () => card, press: onPress },
  };
};
