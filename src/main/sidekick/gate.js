'use strict';
// Bind every check to the actual foreground window. Background automation can
// give Bob a virtual foreground, which is never a permissible game target.
const { randomUUID } = require('node:crypto');
const { canRegister, known, gameId, competitive, matchGame, engine, hidden, online, identity, fullMonitor, borderless, equal } = require('./games');
const { field } = require('./memory');
const { Pause } = require('./advice');

const DISPLAY = 'I can only see the game when it runs in a borderless window that fills one monitor. You can change that in the game’s video settings.';
const UNKNOWN = 'I don’t recognize this game yet. Say “open Play” and add it there, then ask me again.';
const CONFIRM = 'This game can also be played online. Say “open Play”, choose this window there and confirm solo play.';
const PLAYED = 'I saw a match in this game since you started it, so I stay quiet until you start it again.';
const STALE = 'That window changed. Refresh the list and choose it again.';

class Gate {
  constructor(ctx, journal, checkMode = borderless) {
    this.ctx = ctx;
    this.input = ctx.input;
    this.journal = journal;
    this.checkMode = checkMode;
    this.confirmed = new Map();
    this.matches = new Map();
    this.launches = new Map();
  }
  front() {
    try {
      if (this.input.raw?.frontWindow) return this.input.raw.frontWindow();
      return this.input.front ? this.input.front() : this.input.listWindows?.().find((w) => w.front);
    } catch {}
  }
  saved(w) {
    return w && this.journal.games.size ? this.journal.games.get(gameId(w)) : null;
  }
  // A menu can change its title as the match opens. Continue to guard that
  // launch, but NEVER use a launch entry to authorize a picture or read notes.
  launched(w) {
    const entry = this.launches.get(String(w.id));
    if (!entry) return null;
    const pid = this.input.raw?.pidOf?.(w.id) ?? this.input.programOf?.(w.id)?.pid;
    return (!pid || entry.pid === pid) ? this.journal.games.get(entry.id) : null;
  }
  isGame(w = this.front()) {
    return !!w && !!(known(w) || engine(w) || this.saved(w) || this.launched(w) || matchGame(w));
  }
  holdScreen(w = this.front()) {
    try {
      return w ? !!(hidden(w) || this.isGame(w) || fullMonitor(this.input, w)) : !!this.ctx.isWin;
    } catch {
      return true;
    }
  }
  competitive(w = this.front()) {
    if (!w) return false;
    const saved = this.saved(w), launch = this.launched(w);
    if (saved?.mode === 'competitive' || launch?.mode === 'competitive' || matchGame(w) ||
        ((saved || launch || known(w) || engine(w)) && competitive(w))) return true;
    return this.inMatch(w);
  }
  /** A match was seen in this very launch. That holds until the game is started again, whatever is chosen on the page. */
  inMatch(w) {
    const blocked = this.matches.get(String(w.id));
    return !!blocked && blocked === this.input.programOf?.(w.id)?.pid;
  }
  block(target) {
    // A different match may have come to the front while a solo clue was loading.
    const w = this.front();
    if (!target || !w || String(w.id) !== String(target.w.id) || this.input.programOf?.(w.id)?.pid !== target.pid) return;
    this.confirmed.delete(target.game.id);
    this.matches.set(String(target.w.id), target.pid);
  }
  forget(id) {
    this.confirmed.delete(id);
    for (const [hwnd, launch] of this.launches) if (launch.id === id) this.launches.delete(hwnd);
  }

  // Re-check identity, privacy, geometry and mode after each asynchronous step,
  // including immediately before speaking. No desktop fallback on uncertainty.
  target(previous) {
    const w = this.front(), { input, ctx, journal } = this;
    if (!w) throw new Pause(previous ? 'changed' : UNKNOWN);
    if (hidden(w)) throw new Pause('private');
    if (this.competitive(w)) throw new Pause('competitive');
    const game = known(w) || this.saved(w);
    if (!game || !canRegister(w)) throw new Pause(UNKNOWN);
    if (!ctx.isWin || input.share?.work?.() || w.minimized || w.front === false ||
        String(input.raw?.foreground?.() ?? input.foreground?.()) !== String(w.id)) throw new Pause('changed');
    if (input.blocked?.(w.id) || input.popupsOver?.(w.id)?.length) throw new Pause('private');
    const program = input.programOf?.(w.id);
    const stamp = identity(input, w, program);
    if (!stamp || (previous && (previous.stamp !== stamp || previous.game.id !== game.id))) throw new Pause('changed');
    if ((game.mixed || !known(w)) && this.confirmed.get(game.id) !== stamp) throw new Pause(CONFIRM);
    const area = fullMonitor(input, w);
    if (!area || !this.checkMode(w.id) || (previous && !equal(previous.area, area))) throw new Pause(DISPLAY);
    return { w, stamp, area, game, pid: program.pid, notes: journal.games.get(game.id) };
  }
  async checkFocus(target) {
    const focus = await this.ctx.uia.focused({ value: false });
    if (!focus || focus.error || focus.password !== false || !Number.isInteger(focus.type) ||
        focus.type < 50000 || [50004, 50030].includes(focus.type)) throw new Pause('private');
    if (focus.name && hidden({ ...target.w, title: focus.name })) throw new Pause('private');
    if (focus.name && online(focus.name)) throw new Pause('competitive');
    this.target(target);
  }

  // The page can select a freshly listed program, never supply a window handle or a path.
  choices(tokens) {
    tokens.clear();
    const out = [];
    for (const w of this.input.listWindows()) {
      if (!canRegister(w)) continue;
      const stamp = identity(this.input, w);
      if (!stamp) continue;
      const game = known(w), saved = this.saved(w), token = randomUUID();
      tokens.set(token, { stamp, id: String(w.id) });
      out.push({ token, title: w.title.slice(0, 120), name: game?.name || saved?.name || '',
        known: !!game, locked: competitive(w), mode: saved?.mode, listed: !!saved });
    }
    return out.sort((a, b) => Number(b.known || b.listed) - Number(a.known || a.listed));
  }
  attach(tokens, { token, name, mode, confirmed }) {
    const picked = tokens.get(token);
    tokens.delete(token);
    const w = picked && this.input.listWindows().find((x) => String(x.id) === picked.id);
    const program = w && this.input.programOf?.(w.id);
    if (!w || !canRegister(w) || !program || identity(this.input, w, program) !== picked.stamp) throw new Error(STALE);
    const game = known(w), id = gameId(w);
    const title = game?.name || this.saved(w)?.name || field('name', name);
    if (!['solo', 'competitive'].includes(mode)) throw new Error('Choose the play mode.');
    if (mode === 'solo') {
      if (competitive(w) || online(title)) throw new Pause('competitive');
      // Their own "competitive" from before can be taken back, what Bob saw of a match cannot.
      if (this.inMatch(w)) throw new Pause(PLAYED);
      if (confirmed !== true) throw new Error('Confirm this is a borderless solo game first.');
    }
    const row = this.journal.save({ id, name: title }, { mode });
    this.launches.set(String(w.id), { id, pid: program.pid });
    if (mode === 'solo') {
      this.matches.delete(String(w.id)); // only one of an earlier launch can be left here
      this.confirmed.set(id, picked.stamp);
    } else this.confirmed.delete(id);
    return row;
  }
}

module.exports = { Gate };
