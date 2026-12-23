'use strict';
// Which monitor is meant. Everything about the monitors of this PC is asked for here: how they
// lie, which one is the main one, what they are called, and which one "the left one", "my laptop
// screen" or "where my cursor is" stands for. All places are in real pixels, as windows are
// counted, so that monitors with different scales don't get mixed up.
const { screenOf } = require('../spaces/place');

const BOB_PX = 40; // this near to where Bob left it, the pointer is still where Bob left it
const TV = /\b(?:tv|bravia|viera|roku|hisense|tcl|vizio|webos|television|projector|epson|benq (?:th|tk|w)\d)/i;

/** The screens in real pixels, as windows are counted: [{ x, y, w, h, work, main }], in the order that Electron gives them. */
function realScreens(screen, isWin) {
  const main = screen.getPrimaryDisplay?.()?.id;
  const real = (r, s) => {
    const p = isWin && screen.dipToScreenRect ? screen.dipToScreenRect(null, r) : { x: r.x * s, y: r.y * s, width: r.width * s, height: r.height * s };
    return { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.width), h: Math.round(p.height) };
  };
  return screen.getAllDisplays().map((d, i) => ({ ...real(d.bounds, d.scaleFactor || 1), work: real(d.workArea, d.scaleFactor || 1), main: main === undefined ? i === 0 : d.id === main }));
}

const midX = (m) => m.x + m.w / 2, midY = (m) => m.y + m.h / 2;
const only = (list) => (list.length === 1 ? list[0] : null);
/** The one that is clearly the most of something, or null. */
const most = (list, of, by = 1.08) => {
  const [a, b] = [...list].sort((x, y) => of(y) - of(x));
  return a && (!b || of(a) > of(b) * by) ? a : null;
};
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const tidyName = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:my|the|a|our|this) )+/, '').replace(/ (?:one|monitor|screen|display)$/, '').trim();

/** Left, middle, right, top and bottom, as far as the monitors lie so that one can say it. */
function sides(all) {
  if (all.length < 2) return;
  const across = [...all].sort((a, b) => midX(a) - midX(b) || midY(a) - midY(b)), down = [...all].sort((a, b) => midY(a) - midY(b) || midX(a) - midX(b));
  // Beside each other when hardly any of the one is above the other.
  const beside = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) < Math.min(a.w, b.w) * 0.5;
  const above = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) < Math.min(a.h, b.h) * 0.5;
  if (beside(across[0], across[1])) across[0].side = 'left';
  if (beside(across.at(-1), across.at(-2))) across.at(-1).side = 'right';
  if (all.length === 3 && across[0].side && across[2].side) across[1].side = 'middle';
  if (above(down[0], down[1]) && !down[0].side) down[0].side = 'top';
  if (above(down.at(-1), down.at(-2)) && !down.at(-1).side) down.at(-1).side = 'bottom';
  if (above(down[0], down[1])) down[0].high = true;
  if (above(down.at(-1), down.at(-2))) down.at(-1).low = true;
}

class Monitors {
  /**
   * @param screen Electron's
   * @param settings `monitors` in it is { main: which one is theirs to work on, names: [...] }
   * @param native tells what Windows knows of the monitor at a point: { x, y, w, h, work, device }, see input/win32.js
   */
  constructor({ screen, settings, input = null, isWin = process.platform === 'win32', native = null }) {
    Object.assign(this, { screen, settings, input, isWin, native });
    this.spot = null; // where the pointer of the user was when they began to speak
    this.bobs = false; // the pointer is where Bob put it
    this.users = null; // ...and this is where the user had it before
    input?.on?.('glide', () => {
      if (!this.bobs) this.users = this.pointer();
      this.bobs = true;
    });
    input?.on?.('user', ({ pressed }) => pressed || (this.bobs = false)); // a key says nothing about the mouse
  }

  pointer() {
    try {
      return this.input?.cursor ? this.input.cursor() : null;
    } catch {
      return null;
    }
  }

  /** The user begins to speak or has just written: remembers where they are. Bob's own moves of the pointer don't count. */
  begin() {
    const now = this.pointer(), left = this.input?.expected;
    if (this.bobs && now && left && Math.hypot(now.x - left.x, now.y - left.y) > BOB_PX) this.bobs = false;
    this.spot = (this.bobs && this.users) || now;
    return this.spot;
  }

  /** What belongs to a monitor for good, to know it again after a restart. */
  same(kept, m) {
    return !!kept && (kept.id === m.id || (kept.print === m.print && !this.all.some((x) => x.id === kept.id)));
  }

  get kept() {
    return { main: null, names: [], ...(this.settings?.get('monitors') || {}) };
  }

  /**
   * Every monitor, from left to right:
   * { id, n: its number, x, y, w, h, work, scale, primary: Windows' main one, main: theirs, side, name, label, laptop, tall, wide, tv }
   */
  list() {
    const real = realScreens(this.screen, this.isWin), displays = this.screen.getAllDisplays();
    const all = displays.map((d, i) => {
      const r = real[i], own = this.isWin && this.native ? this.native(midX(r), midY(r)) : null;
      const { x, y, w, h } = own || r;
      return {
        id: String(d.id), x, y, w, h, work: own?.work || r.work, scale: d.scaleFactor || 1, primary: r.main, label: d.label || '', print: `${d.label || ''}|${w}x${h}`,
        laptop: d.internal === true, tv: TV.test(d.label || ''), tall: h > w, wide: w / h > 2, device: Number(/(\d+)$/.exec(own?.device || '')?.[1]) || 0,
      };
    });
    this.all = all;
    all.sort((a, b) => midX(a) - midX(b) || midY(a) - midY(b));
    // The number that Windows shows in its settings. Its own count has gaps when monitors have come and gone.
    const counted = all.every((m) => m.device) && new Set(all.map((m) => m.device)).size === all.length;
    [...all].sort((a, b) => (counted ? a.device - b.device : 0)).forEach((m, i) => (m.n = i + 1));
    sides(all);
    const { main, names } = this.kept, own = all.find((m) => this.same(main, m));
    for (const m of all) {
      m.main = own ? m === own : m.primary;
      m.name = names.find((k) => this.same(k, m))?.name || '';
    }
    return all;
  }

  /** The monitor at a point in real pixels, or the one nearest to it. */
  at(p, all = this.list()) {
    const off = (m) => Math.hypot(Math.max(m.x - p.x, 0, p.x - (m.x + m.w - 1)), Math.max(m.y - p.y, 0, p.y - (m.y + m.h - 1)));
    return p ? all.reduce((a, b) => (off(b) < off(a) ? b : a)) : all.find((m) => m.primary) || all[0];
  }

  /** The one the user is working on: where their pointer was when they began to speak. */
  here(all = this.list()) {
    return this.at(this.spot || this.begin(), all);
  }

  /** The one that has most of this frame. */
  of(frame, all = this.list()) {
    return frame ? all[screenOf(frame, all.map((m) => ({ ...m, main: m.primary })))] : null;
  }

  /**
   * The monitor that a word stands for.
   * @param ref what ./places.js has made of it: { by: 'main' | 'cursor' | 'other' | 'left' | 'number' | 'name' ..., n, name }
   * @param from the monitor that it starts from, for "the other one" and "one further to the left"
   * @returns the monitor, or { problem: what to tell them }
   */
  resolve(ref, { from = null, all = this.list() } = {}) {
    const base = from || this.here(all), i = all.indexOf(all.find((m) => m.id === base.id)), few = all.length === 2;
    const no = (problem) => ({ problem });
    if (ref.by === 'cursor') return this.here(all);
    if (ref.by === 'id') return all.find((m) => m.id === ref.id) || no('That monitor is not there any more.');
    if (all.length === 1) return ref.by === 'main' || ref.by === 'same' || (ref.by === 'number' && ref.n === 1) || (ref.by === 'laptop' && all[0].laptop) ? all[0] : no('I see only one monitor here.');
    const main = all.find((m) => m.main), rest = all.filter((m) => m !== main);
    const those = (list, what) => only(list) || no(list.length ? `${list.length} of your monitors are ${what}. Tell me which: ${this.choice(all)}.` : `None of your monitors ${what === 'TVs' ? 'says that it is a TV' : `is ${what}`}. You have ${this.choice(all)}.`);
    switch (ref.by) {
      case 'main': return main;
      case 'same': return base;
      case 'other': return few ? all[1 - i] : all[(i + 1) % all.length];
      case 'second': return few ? rest[0] : all.find((m) => m.n === 2);
      case 'first': return few ? main : all.find((m) => m.n === 1);
      case 'last': return all.at(-1);
      case 'number': return all.find((m) => m.n === ref.n) || no(`There is no monitor ${ref.n}. You have ${this.choice(all)}.`);
      case 'left': case 'right': case 'middle': {
        const hit = all.find((m) => m.side === ref.by);
        if (hit) return hit;
        // Four in a row: "the middle one" is none of them. Two on top of each other have no left.
        return no(`None of your monitors is clearly the ${ref.by} one. You have ${this.choice(all)}.`);
      }
      case 'top': case 'bottom': return all.find((m) => (ref.by === 'top' ? m.high : m.low)) || no(`None of your monitors is ${ref.by === 'top' ? 'above' : 'below'} the others. You have ${this.choice(all)}.`);
      case 'toleft': return all[i - 1] || no('There is no monitor further to the left.');
      case 'toright': return all[i + 1] || no('There is no monitor further to the right.');
      case 'laptop': return those(all.filter((m) => m.laptop), 'the screen of a laptop');
      case 'external': return few && rest.length && all.some((m) => m.laptop) ? all.find((m) => !m.laptop) : those(all.filter((m) => !m.laptop), 'external');
      case 'tv': return those(all.filter((m) => m.tv), 'TVs');
      case 'tall': return those(all.filter((m) => m.tall), 'upright');
      case 'wide': return only(all.filter((m) => m.wide)) || most(all, (m) => m.w / m.h, 1.2) || no(`None of your monitors is wider than the others. You have ${this.choice(all)}.`);
      // By what fits on it, so a sharp little laptop screen is not "the big one".
      case 'big': return most(all, (m) => (m.w * m.h) / m.scale ** 2) || no(`They are all about the same size. You have ${this.choice(all)}.`);
      case 'small': return most(all, (m) => -(m.w * m.h) / m.scale ** 2, 0.93) || no(`They are all about the same size. You have ${this.choice(all)}.`);
      case 'name': {
        const q = tidyName(ref.name), words = (s) => ` ${tidyName(s)} `;
        const hit = all.find((m) => m.name && tidyName(m.name) === q) || only(all.filter((m) => m.label && words(m.label).includes(` ${q} `)));
        return hit || no(`I don’t know a monitor called ${ref.name}. Put your mouse on it and say “call this monitor ${ref.name}”.`);
      }
      default: return no('I don’t know which monitor that is.');
    }
  }

  /** Whether a name was given to a monitor, or stands on it. */
  knows(name, all = this.list()) {
    return !!tidyName(name) && !this.resolve({ by: 'name', name }, { all }).problem;
  }

  /** "your main monitor", "the left monitor": how Bob speaks of one. */
  call(m, all = this.list()) {
    m = all.find((x) => x.id === m.id) || m;
    if (all.length === 1) return 'your monitor';
    if (m.name) return `the ${m.name} monitor`;
    if (m.main) return 'your main monitor';
    if (m.side) return `the ${m.side} monitor`;
    return m.laptop ? 'your laptop screen' : `monitor ${m.n}`;
  }

  /** What there is to say about one, in a few words. */
  about(m) {
    return [m.name && `“${m.name}”`, m.main && 'main', m.side, m.laptop ? 'laptop' : m.tv ? 'TV' : m.tall ? 'upright' : m.wide ? 'ultrawide' : ''].filter(Boolean).join(', ');
  }

  choice(all = this.list()) {
    return and(all.map((m) => `${m.n}${this.about(m) ? ` (${this.about(m)})` : ''}`));
  }

  /** For the model: how they lie and where the user is, as short as it can be said. */
  forModel(all = this.list()) {
    const here = this.here(all);
    return `Monitors: ${all.map((m) => [String(m.n), this.about(m), m === here ? 'their pointer' : ''].filter(Boolean).join(' ').replace(/ their pointer$/, ', their pointer')).join('; ')}`;
  }

  /** @param patch what changes in the kept things: main or names */
  keep(patch) {
    this.settings.set({ monitors: { ...this.kept, ...patch } });
  }

  setMain(m) {
    this.keep({ main: m.primary ? null : { id: m.id, print: m.print } });
  }

  /** Gives a monitor a name, or takes it away. A name is for one of them only. */
  setName(m, name) {
    const q = tidyName(name);
    const names = this.kept.names.filter((k) => !this.same(k, m) && tidyName(k.name) !== q);
    this.keep({ names: q ? [...names, { id: m.id, print: m.print, name: q }] : names });
    return q;
  }
}

module.exports = { Monitors, realScreens, tidyName, and };
