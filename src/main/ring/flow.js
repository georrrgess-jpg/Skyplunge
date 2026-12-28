'use strict';
// One use of the ring, from the press to what comes of it. The window is there before anybody presses, so a press only has to
// show it; what is under the pointer is looked at meanwhile and fills the places, which never move under the hand.
//   held:   the ring follows the pointer and the mouse goes through it; letting go on a place chooses it
//   stays:  after a quick tap it stays open and has the keyboard; a click, an arrow key and Enter, or a number chooses
const { SIZE, stand, Press } = require('./turn');
const { ACTS, PLACES, setOf, label, price, tag } = require('./places');
const { NAMES } = require('./kinds');

const LOOK_MS = 8; // between two looks at the pointer and the key
const WAIT_MS = 600; // so long after letting go it may still find out what it is about
const LONGEST_MS = 20000; // a key that Windows never reports as up
const WORD_MS = 900;
const REPEAT_MS = 120; // between two presses that are the same one, held down
const CLOSED = { password: 'A password field, so I didn’t look', private: 'Private, so I didn’t look', game: 'A game, so I didn’t look', mine: 'That’s me' };
/** What cannot be done where nothing may be looked at. */
const BLIND = new Set(['shot', 'ask', 'screen']);

class Ring {
  /**
   * @param deps
   *   cursor() in dots of the screen, warp(x, y), held(how) => whether the key is still down, or undefined when nobody can tell
   *   place(p) => { area, at: { x, y }, scale, dots(point) }: the screen there, the pointer and the ring in the pixels of windows
   *   eye { window(p), see(p, win) }, acts { run(id, thing) }, counts { used(kind, id) }, prices() for places.price
   *   view { open(data), kind(data), at(place), stay(), working(text), word(text), card(data), close(), keys(on) }
   *   settings(): { sets, signs }, key(): whether there is a key for OpenAI, screens(): how many, now, later
   */
  constructor(deps) {
    Object.assign(this, { now: () => performance.now(), later: setTimeout, every: setInterval, ...deps });
    this.turn = 0;
    this.on = null;
  }

  /** @param how what holds it: 'key' or 'button'; '' when it was asked for in words, and stays at once */
  press(how = 'key', data = {}) {
    // The keyboard may say again and again that a key is down. Pressed anew, it closes a ring that is still waiting; what is
    // only being told after one makes room for the next.
    const last = this.pressed, again = (this.pressed = this.now()) - last < REPEAT_MS;
    if (this.on) {
      const { phase } = this.on;
      if (phase === 'held' || again) return false;
      this.close({ counted: phase !== 'stays' });
      if (phase === 'stays') return false;
    }
    const at = this.cursor(), spot = this.place(at), win = this.eye.window(at), from = this.now();
    const seen = Promise.resolve(this.eye.see(at, win)); // asked before anything else, it takes the longest
    const box = stand(spot.at, spot.area, spot.size || SIZE), middle = spot.dots(box.middle);
    const on = (this.on = { id: ++this.turn, how, at, win, middle, from, phase: 'held', thing: null, place: -1, press: new Press({ at, middle, scale: spot.scale, now: from }) });
    this.view.open({ box, signs: !!this.settings().signs, ...data, no: on.id });
    on.shown = this.now() - from;
    if (box.moved && how) this.warp(middle.x, middle.y), (on.warped = true);
    seen.then((thing) => this.know(on, thing), () => this.know(on, { kind: 'empty', win }));
    if (how) this.follow(on);
    else this.stay(on);
    return true;
  }

  follow(on) {
    on.timer = this.every(() => {
      if (this.on !== on || on.phase !== 'held') return clearInterval(on.timer);
      const place = on.press.move(this.cursor());
      if (place !== on.place) this.view.at((on.place = place));
      const down = this.held(on.how);
      if (down === undefined || this.now() - on.from > LONGEST_MS) return clearInterval(on.timer), this.stay(on);
      if (!down) this.up();
    }, LOOK_MS);
  }

  /** The key or the button is up. */
  up() {
    const { on } = this;
    if (on?.phase !== 'held') return;
    clearInterval(on.timer);
    const place = on.press.move(this.cursor());
    if (place !== on.place) this.view.at((on.place = place));
    const told = on.press.up(this.now());
    if (told === 'stay') return this.stay(on);
    if (told === 'leave') return this.close();
    this.choose(on.place, { flick: true });
  }

  stay(on = this.on) {
    if (!on || this.on !== on) return;
    clearInterval(on.timer);
    on.phase = 'stays';
    this.view.stay(on.place);
  }

  /** What it is about has come. */
  know(on, thing) {
    if (this.on !== on || on.thing) return;
    on.thing = thing;
    on.knew = this.now() - on.from;
    this.view.kind(this.told(on));
    on.wait?.();
  }

  /** What the page shows: the six places with their words, signs and prices. */
  told({ thing }) {
    const { sets } = this.settings(), set = setOf(thing.kind, sets), text = thing.kind === 'text' ? thing.text : thing.value || thing.text || '', prices = this.prices();
    const closed = CLOSED[thing.closed] || '';
    return {
      kind: thing.kind, name: closed ? 'Window' : NAMES[thing.kind][0], about: closed || short(thing),
      places: set.map((id) => ({ id, icon: ACTS[id].icon, t: label(thing.kind, id), long: ACTS[id].long, price: tag(price(id, { text, deps: prices }), id), off: this.off(id, thing) })),
    };
  }

  /** Why a place can do nothing here, or ''. It keeps its place and only goes pale. */
  off(id, thing) {
    if (thing.closed && BLIND.has(id)) return CLOSED[thing.closed];
    if (id === 'other' && this.screens?.() === 1) return 'There’s only one screen';
    return '';
  }

  /** @param how.flick whether it was chosen by letting go, maybe before the places were filled */
  async choose(place, { flick = false } = {}) {
    const { on } = this;
    if (!on || !(place >= 0 && place < PLACES) || !['held', 'stays'].includes(on.phase)) return;
    on.phase = 'chosen';
    if (!on.thing) {
      await new Promise((go) => ((on.wait = go), this.later(go, WAIT_MS)));
      if (this.on !== on) return;
      if (!on.thing) return (on.phase = 'stays'), this.view.stay(place);
      // They let go without having seen what this place does. What costs, asks or opens something waits for a second look.
      const id = setOf(on.thing.kind, this.settings().sets)[place], a = ACTS[id];
      if (flick && a.pay) return (on.phase = 'stays'), this.view.stay(place);
    }
    const id = setOf(on.thing.kind, this.settings().sets)[place], off = this.off(id, on.thing);
    if (off) return this.view.word(off), (on.phase = 'over'), this.fade(on, WORD_MS * 2);
    return this.run(on, id);
  }

  async run(on, id) {
    const { thing } = on, a = ACTS[id], late = this.later(() => this.on === on && this.view.working(a.pay ? 'One moment' : 'Working'), 160);
    this.counts?.used(thing.kind, id);
    this.view.close({ soft: true, back: on.phase }); // out of the way, and the keyboard goes back to where it was
    if (on.warped && on.how) this.warp(on.at.x, on.at.y);
    on.phase = 'running';
    let got;
    try {
      got = await this.acts.run(id, { ...thing, win: thing.win || on.win, at: on.at });
    } catch (e) {
      if (!e.said) console.error('The ring:', id, e.message);
      got = { answer: e.said ? `${String(e.message).replace(/[.!?]$/, '')}.` : 'That didn’t work, and nothing was changed.', wrong: true };
    }
    clearTimeout(late);
    on.done = this.now() - on.from;
    this.did?.({ kind: thing.kind, id, took: on.done, shown: on.shown, knew: on.knew });
    if (this.on !== on) return got; // another one has been opened meanwhile, or this one was closed
    if (got.answer) {
      on.phase = 'card';
      on.acts = got.acts || [];
      this.view.card({ text: got.answer, wrong: !!got.wrong, title: a.t, acts: on.acts.map((x) => x.label) });
    } else if (got.word) this.view.word(got.word), (on.phase = 'over'), this.fade(on, WORD_MS);
    else this.close({ counted: true });
    return got;
  }

  /** A button of the card. */
  async act(i) {
    const { on } = this, one = on?.phase === 'card' && on.acts[i];
    if (!one) return;
    const word = await Promise.resolve(one.run()).catch((e) => (console.error('The ring:', e.message), 'That didn’t work'));
    if (this.on !== on) return;
    if (word) this.view.word(word), (on.phase = 'over'), this.fade(on, WORD_MS);
    else this.close({ counted: true });
  }

  fade(on, ms) {
    this.later(() => this.on === on && this.close({ counted: true }), ms);
  }

  close({ counted = false } = {}) {
    const { on } = this;
    if (!on) return;
    clearInterval(on.timer);
    this.on = null;
    on.wait?.();
    if (!counted && on.thing && ['held', 'stays'].includes(on.phase)) this.counts?.used(on.thing.kind);
    if (on.warped && on.how && on.phase === 'held') this.warp(on.at.x, on.at.y);
    this.view.close({ back: on.phase });
  }
}

/** What stands in the middle under the name of the kind. */
function short({ kind, text = '', value = '', name = '', selected }) {
  const s = (kind === 'text' ? text : value || name || text).replace(/^(?:https?:\/\/(?:www\.)?|mailto:)/i, '').replace(/\s+/g, ' ').trim();
  if (kind === 'text' && selected) { const n = (s.match(/[\p{L}\p{N}]+/gu) || []).length; if (n > 6) return `${n} words selected`; }
  return s.length > 60 ? `${s.slice(0, 59)}…` : s;
}

module.exports = { Ring, short, LOOK_MS, WAIT_MS };
