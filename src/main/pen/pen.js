'use strict';
// Types a text into the document in front letter by letter, at the pace of a person, slips and all.
// It takes minutes, so it can be told to go faster or slower, to wait, or to put the rest in at once.
// Every letter goes to the window it began in: once the user clicks or types there, or another
// window comes up, it stops, as the cursor may be anywhere by then. What is left is kept.
const EventEmitter = require('events');
const { Aborted } = require('../input');
const { toRich } = require('../markup');
const { plan, SPEEDS } = require('./slips');
const { strokes, handOf } = require('./layout');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REST_MS = 500; // after a move of the mouse, which is no reason to stop
const KEYS_MS = 260; // a shortcut takes a hand as long as a few letters
const LOST_MS = 6000; // so long another window may be in front, such as a message that goes away
const FASTEST = 6, SLOWEST = 0.35;

const same = (a, b) => String(a) === String(b);
const minutes = (ms) => (ms < 50e3 ? 'under a minute' : ms < 90e3 ? 'about a minute' : `about ${Math.round(ms / 60e3)} minutes`);

/** How long it will take, in ms, without having made a plan of it. */
const lasts = (text, speed) => (Array.from(text).length * 12000) / speed;

class Pen extends EventEmitter {
  /** @param deps { agent, input, settings, random } */
  constructor(deps) {
    super();
    Object.assign(this, { random: Math.random }, deps);
    this.now = null; // the text that is being typed
    this.left = null; // what an earlier one did not get to: { strokes, words }
  }

  get speed() {
    return SPEEDS[this.settings.get('liveSpeed')] || SPEEDS.natural;
  }

  /** @returns whether there was something to change */
  steer(how) {
    const { now } = this;
    if (!now) return false;
    if (how === 'faster') now.pace = Math.min(FASTEST, now.pace * 1.5);
    if (how === 'slower') now.pace = Math.max(SLOWEST, now.pace / 1.5);
    if (how === 'wait') now.waits = true;
    if (how === 'on') now.waits = false;
    if (how === 'rest') Object.assign(now, { atOnce: true, waits: false });
    this.tell(true);
    return true;
  }

  /** For the bar: how much longer it takes. */
  tell(force = false) {
    const { now } = this, t = Date.now();
    if (!now || (!force && t - now.told < 2500)) return;
    now.told = t;
    this.emit('state', now.waits ? 'Waiting with the typing. Say “go on”' : now.atOnce ? 'Putting the rest in' : `Typing it live, ${minutes(now.ms / now.pace)} left`);
  }

  /**
   * Types it where the cursor is.
   * @param o { signal, speed, slips, rest: go on with what was left }
   * @returns { ms, letters } what it took
   */
  async write(source, { signal, speed = this.speed, slips = this.settings.get('liveSlips'), rest = false } = {}) {
    const { input, agent } = this, english = this.english?.() ?? true, app = agent.app?.() || '';
    const list = rest ? this.left?.strokes : strokes(source, handOf(app, { english, browser: !!agent.inBrowser?.() }));
    if (!list?.length) throw new Error(rest ? 'nothing is left to type' : 'nothing to write');
    const make = (text) => plan(text, { speed, slips: slips || 'natural', random: this.random });
    const todo = list.map((s) => (s.text ? { ...s, steps: make(s.text) } : s));
    const now = (this.now = { window: input.foreground(), pace: 1, waits: false, atOnce: false, told: 0, touched: '', moved: 0, due: Date.now(), ms: todo.reduce((n, s) => n + (s.steps ? s.steps.reduce((m, x) => m + x.wait, 0) : KEYS_MS), 0) });
    this.left = null;
    const began = Date.now();
    let at = 0, shown = [], letters = 0;
    const onUser = (p) => {
      if (!p?.pressed) return void (now.moved = Date.now());
      if (this.onBob(p)) return;
      now.touched = 'user';
    };
    input.on('user', onUser);
    try {
      for (; at < todo.length; at++) {
        const s = todo[at];
        shown = [];
        if (s.keys) {
          await this.rest(KEYS_MS, signal);
          await input.combo(s.keys, signal);
        } else if (s.paste) {
          await this.rest(KEYS_MS * 2, signal);
          await agent.insert(s.paste, signal);
        } else {
          for (const step of s.steps) {
            if (now.atOnce) break;
            await this.rest(step.wait, signal);
            if (now.atOnce) break;
            if (step.back) {
              await input.combo(['backspace']);
              shown.pop();
            } else {
              await input.type(step.put);
              shown.push(step.put);
              letters++;
            }
          }
          if (now.atOnce) await this.finish(s, shown, signal);
        }
        this.tell();
      }
      return { ms: Date.now() - began, letters };
    } catch (e) {
      // Told to stop, he still puts the word right that he was in; once they are in there themselves, he touches nothing.
      if (e instanceof Aborted && e.message !== 'user' && !now.touched && same(input.foreground(), now.window)) await this.mend(todo[at], shown).catch(() => {});
      this.keep(todo, at, shown);
      throw e;
    } finally {
      input.off('user', onUser);
      this.now = null;
    }
  }

  /** The time before a key, with all that may come between. */
  async rest(ms, signal) {
    const { now, input } = this;
    now.ms = Math.max(0, now.ms - ms);
    now.due = Math.max(now.due, Date.now() - 60) + (now.atOnce ? 0 : ms / now.pace);
    for (let lost = 0; ; ) {
      if (signal?.aborted) throw new Aborted();
      const raw = input.raw;
      // Bob's own keys are never held down, so one that is down now is theirs. The watcher looks only between his keys.
      if (!input.share?.active && raw?.anyKeyDown?.()) {
        if (!raw.buttonDown?.() || !this.onBob(raw.cursor())) now.touched = 'user';
      }
      if (now.touched) throw new Aborted('user');
      if (!same(input.foreground(), now.window)) {
        lost ||= Date.now();
        if (Date.now() - lost > LOST_MS) throw new Error('another window came to the front, so the typing stopped');
        await sleep(60);
        continue;
      }
      if (lost) [lost, now.due] = [0, Date.now() + 700];
      if (now.waits || Date.now() - now.moved < REST_MS) {
        await sleep(40);
        now.due = Date.now() + 120;
        continue;
      }
      if (now.atOnce) return;
      const left = now.due - Date.now();
      if (left <= 0) return;
      await sleep(Math.min(left, 45));
      this.tell();
    }
  }

  /** The rest of a line, all at once, after a slip in it is put right. */
  async finish(s, shown, signal) {
    await this.mend(s, shown);
    const rest = s.text.slice(shown.join('').length);
    if (rest) await this.input.type(rest, signal);
    shown.push(rest);
  }

  /** Takes back the letters that are wrong as they stand. */
  async mend(s, shown) {
    if (!s?.text) return;
    while (shown.length && !s.text.startsWith(shown.join(''))) {
      await this.input.combo(['backspace']);
      shown.pop();
    }
  }

  /** Keeps what has not been typed, for when they want him to go on. */
  keep(todo, at, shown) {
    const s = todo[at], list = todo.slice(at + 1).map(({ steps, ...x }) => x);
    let wrong = 0, right = shown.join('');
    if (s?.text) {
      while (!s.text.startsWith(right)) {
        wrong++;
        right = shown.slice(0, shown.length - wrong).join('');
      }
      if (s.text.length > right.length) list.unshift({ text: s.text.slice(right.length) });
    } else if (s) list.unshift(s);
    const before = todo.slice(0, at).map((x) => x.text || (x.paste ? toRich(x.paste).text : x.keys?.[0] === 'enter' ? '\n' : '')).join('') + (s?.text ? right : '');
    this.left = list.length ? { strokes: list, wrong, ends: before.slice(-60), words: list.map((x) => x.text || x.paste || '').join(' ').split(/\s+/).filter(Boolean).length } : null;
  }

  /** What is left, for the model. */
  about() {
    const { left } = this;
    if (!left) return '';
    return `Typed up to “${left.ends.replace(/\s+/g, ' ').trim()}”${left.wrong ? `, and the last ${left.wrong} letters after that are a slip that still has to go` : ''}. ${left.words} words are left; \`live rest\` goes on with them at the cursor, once that stands right after what was typed.`;
  }

  /** A press on Bob's own bar is no reason to stop. */
  onBob(p) {
    const { input } = this, id = p && input.windowAt?.(p.x, p.y);
    return !!id && !!input.raw?.buttonDown?.() && input.programOf?.(id)?.pid === process.pid;
  }
}

module.exports = { Pen, lasts, minutes };
