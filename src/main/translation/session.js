'use strict';
// No polling at rest. Keep the last grey motion sample and translated strings
// in memory, never the picture or a file. A second read cannot overtake one
// already in progress, including a slow or cancelled reply.
const { current, still, snapshot, read, verify, refused, MOVED } = require('./target');
const { Composer } = require('./composer');
const { linesOf, sentences, compare, unchanged } = require('./layout');
const { LANGUAGES, prepare, translate, cacheKey } = require('./request');
const { Surface } = require('./windows');

const STOPPED = 'Window translation stopped.';
const reason = (e) => e?.translation ? e.message : 'I couldn’t check or read the window. I stopped translating.';
const number = (n) => n + (n === 1 ? ' line' : ' lines');
const PRICE_MS = 60000;

function putBack(rows, cache, language) {
  const drawn = [];
  let count = 0, missing = 0;
  for (const { text, rtl, ...style } of rows) {
    const label = cache.get(cacheKey(language, text));
    if (label) {
      count++;
      if (label !== text) drawn.push({ ...style, label });
    } else missing++;
  }
  return { drawn, count, missing };
}

class Translation {
  constructor(ctx) {
    this.ctx = ctx;
    this.cache = new Map();
    this.language = LANGUAGES[0];
    this.source = '';
    this.surface = new Surface(ctx, {
      stop: (error) => this.stop(error),
      follow: (yes) => this.follow(yes),
    });
  }

  state() {
    const live = this.live;
    let usd = 0;
    if (live) {
      const end = Date.now() - PRICE_MS;
      while (live.charges.length && live.charges[0].at <= end) live.charges.shift();
      for (const c of live.charges) usd += c.usd;
    }
    return {
      language: this.language, source: this.source, active: !!live, following: !!live?.following, usd,
      stage: live?.stage || '', status: live?.status || this.message || '', cached: this.cache.size,
    };
  }

  update(cleared = false) {
    const state = this.state();
    if (state.active) this.surface.status(state);
    this.ctx.home.tell('translation', { ...state, cleared });
  }

  // Only the trusted composer can suspend a translation through a focus
  // change. Kill the windows and any pending read immediately, then keep
  // only the identity and billing information needed for an explicit resume.
  composer(on, win) {
    if (!on) {
      if (this.held) this.held.leave(win);
      // Typing can outlast the identity timeout. Retain no window, but let
      // this submission learn that the old target is no longer available.
      else if (this.interrupted) this.interrupted.until = Date.now() + 5000;
      return;
    }
    const live = this.live;
    if (!live) { this.release(); return; }
    live.composing = true;
    this.stop();
    try {
      this.held = new Composer(this.ctx, win, live, (held) => {
        if (this.held === held) this.release(held.request);
      });
    } catch { this.release(live.request); }
  }

  release(interrupted) {
    this.held?.close();
    this.held = null;
    // No identity is retained after a loss. A just-submitted “keep going”
    // must not turn into a request to restart an unrelated desktop job.
    this.interrupted = interrupted === undefined ? null : { request: interrupted, until: Date.now() + 5000 };
  }

  ownsFollowUp() {
    const interrupted = this.interrupted?.until > Date.now() ? this.interrupted.request : undefined;
    return (this.ctx.talk.request || 0) === (this.live?.request ?? this.held?.request ?? interrupted);
  }

  async resume() {
    const held = this.held;
    if (!held) return this.interrupted?.until > Date.now() ? MOVED : this.follow(true);
    if (!held.leaving) return 'Finish typing first, then ask me to keep translating.';
    // Windows may finish handing back the keyboard a moment after submit.
    // Do not refocus the app ourselves or read while the bar holds focus.
    const request = this.ctx.talk.request;
    for (let i = 0; i < 16 && this.held === held && request === this.ctx.talk.request; i++) {
      if (held.check()) return this.start(held.language, held.target, held);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (this.held === held) this.release(held.request);
    return MOVED;
  }

  async start(language, selected, resumed) {
    this.stop();
    if (!LANGUAGES.includes(language)) return 'Choose a language on the page Translate a window.';
    const target = current(this.ctx);
    if (selected && (String(selected.id) !== String(target.id) || selected.pid !== target.pid || selected.title !== target.title)) {
      throw refused('The selected window changed. Please select it again.');
    }
    if (resumed) {
      still(this.ctx, selected);
      if (selected.exe !== target.exe || selected.browser !== target.browser) throw refused(MOVED);
      target.since = selected.since;
      // inspect() will require the exact same address, in addition to its
      // usual full privacy check, before a single picture can be taken.
      target.address = selected.address;
    }
    this.language = language;
    // Lines that came back without a translation are not sent again by themselves. Asking anew is a yes to that.
    if (!resumed) for (const [key, label] of this.cache) if (label === null) this.cache.delete(key);
    const live = this.live = {
      target, language, source: resumed?.source ?? this.source, following: !!resumed, paused: false, opening: true, request: this.ctx.talk.request || 0,
      stage: 'Opening', status: '', charges: resumed?.charges || [], idle: 0, shown: [],
    };
    try {
      // Begin only once the user has a visible way to stop.
      await this.surface.open(target);
      if (this.live !== live) return live.composing ? '' : STOPPED;
      live.opening = false;
      if (!this.surface.visible()) throw refused('I couldn’t show the translation controls, so I stopped.');
      still(this.ctx, target);
      live.guard = setInterval(() => {
        if (this.live !== live) return;
        try {
          still(this.ctx, target);
          if (!this.surface.visible()) this.stop();
          else if (live.following && live.charges.length && live.charges[0].at <= Date.now() - PRICE_MS) this.update();
        } catch { this.stop(); }
      }, 150);
      live.guard.unref?.();
      if (live.paused) {
        this.update();
        return 'Translation is paused.';
      }
      await this.tick(live);
      if (this.live !== live) return live.composing ? '' : STOPPED;
      this.schedule(live);
      if (resumed && live.following) return 'I’ll translate new text in this window.';
      return live.status + (live.count ? '. Point to a line for the original.' : '.');
    } catch (e) {
      if (this.live !== live) return live.composing ? '' : STOPPED;
      const message = reason(e);
      this.stop(message, false);
      return message;
    }
  }

  async tick(live) {
    if (live !== this.live || live.controller || live.paused || live.opening) return;
    const controller = live.controller = new AbortController();
    const { signal } = controller, { target, language } = live;
    const timeout = setTimeout(() => {
      if (live.controller === controller && this.live === live) this.stop('The window took too long to translate. I stopped.');
    }, 50000);
    try {
      if (!live.gray) { live.stage = 'Checking privacy'; this.update(); }
      const { frame, masks, redactions } = await snapshot(this.ctx, target, signal);
      still(this.ctx, target, signal);
      const { gray, areas } = compare(live.gray, frame);
      if (!areas.length && !live.catchingUp) { live.idle++; return; }
      live.idle = 0;
      live.stage = 'Reading on this PC';
      this.update();
      // Do not leave a translated control over a new, unrelated button.
      if (live.shown.length) {
        const same = unchanged(live.shown, areas, frame);
        if (same.length < live.shown.length) this.surface.draw({ w: frame.w, h: frame.h, rows: same });
      }
      // Read complete lines locally even for a small change. Cropping a word
      // out can lose a “password” label or half a sentence.
      const words = await read(this.ctx, frame, signal, live.source);
      still(this.ctx, target, signal);
      const rows = linesOf(words, frame, redactions);
      frame.bits = null;
      // OCR can spell a stationary line differently from one pass to the
      // next. Never pay for that noise unless its pixels actually changed.
      const fixed = new Set(live.gray ? unchanged(rows, areas, frame) : []);
      const packet = prepare(sentences(rows.filter((row) => !fixed.has(row))), language, this.cache);
      let drift = [];
      await verify(this.ctx, target, masks, signal);
      if (packet.keys.length) {
        still(this.ctx, target, signal);
        live.stage = 'Translating ' + number(packet.keys.length);
        this.update();
        await translate(this.ctx, packet, this.cache, signal, (usd) => {
          live.charges.push({ usd, at: Date.now() });
          // Also after an interruption: what goes on then keeps the same account.
          if (this.live?.charges === live.charges) this.update();
        }, () => {
          // The socket may have waited to connect since the privacy check.
          still(this.ctx, target, signal);
          if (this.live !== live || !this.surface.visible()) throw refused(MOVED);
        });
        if (live.following) {
          // A scroll during the round trip must not put the previous page's
          // answer over different controls. Only Keep going permits this look.
          const latest = await snapshot(this.ctx, target, signal);
          drift = compare(gray, latest.frame).areas;
        } else await verify(this.ctx, target, masks, signal);
      }
      still(this.ctx, target, signal);
      const { drawn, count, missing } = putBack(rows, this.cache, language);
      live.gray = gray;
      live.shown = drift.length ? unchanged(drawn, drift, frame) : drawn;
      live.catchingUp = live.shown.length < drawn.length;
      live.count = count;
      live.stage = '';
      live.status = !rows.length ? 'No readable text' : !count ? 'I couldn’t translate this' :
        drawn.length ? number(count) + ' in ' + language : 'Already in ' + language;
      if (missing && count) live.status += ' · ' + missing + ' skipped';
      if (live.catchingUp) live.status = 'Updating changed lines';
      this.surface.draw({ w: frame.w, h: frame.h, rows: live.shown });
      this.update();
    } catch (error) {
      if (!signal.aborted || live !== this.live) throw error;
      // Pause is immediate, including a read that has not reached OpenAI yet.
      // Never put an old label back over the area that just changed.
      live.stage = '';
      live.status = 'Paused';
      live.gray = null;
      live.shown = [];
      this.surface.draw(null);
      this.update();
    } finally {
      clearTimeout(timeout);
      live.controller = null;
    }
  }

  // Only a successful pass can arm the next read.
  schedule(live) {
    if (this.live !== live || !live.following || live.controller || live.timer || live.opening) return;
    live.timer = setTimeout(async () => {
      live.timer = null;
      if (live !== this.live || !live.following) return;
      try {
        await this.tick(live);
        this.schedule(live);
      } catch (e) {
        if (live === this.live) this.stop(reason(e));
      }
    }, live.catchingUp ? 350 : live.idle > 3 ? 2400 : 1200);
    live.timer.unref?.();
  }

  follow(yes) {
    const live = this.live;
    if (!yes && this.held) { this.release(); return 'I’ve paused translation.'; }
    if (!live) return 'Ask me to translate this window first.';
    live.request = this.ctx.talk.request || 0;
    live.following = yes;
    live.paused = !yes;
    if (yes) this.schedule(live);
    else {
      clearTimeout(live.timer);
      live.timer = null;
      live.stage = '';
      live.status = 'Paused';
      live.controller?.abort();
    }
    this.update();
    return yes ? 'I’ll translate new text in this window.' : 'I’ve paused translation.';
  }

  stop(message, notify = true) {
    this.release();
    const live = this.live;
    if (!live) return;
    this.live = null;
    clearInterval(live.guard);
    clearTimeout(live.timer);
    live.controller?.abort();
    this.surface.close();
    this.message = message || '';
    this.update();
    if (message && notify) this.ctx.talk.emit('caption', { kind: 'error', text: message, voice: '' });
  }

  clear() {
    this.stop();
    this.cache.clear();
    this.message = '';
    this.update(true);
  }
}

module.exports = { Translation, putBack, reason };
