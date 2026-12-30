'use strict';
// One visit to the desktop, from the invitation to the way home: his window, where he is, what he is up to, and what may
// come in between. It decides, and the page (src/renderer/play.js) moves him. Ending it leaves nothing polling the desktop or
// waiting to bring him back.
const { inspect } = require('./context');
const { R, clamp, Playground, stage, same, gaze, floor, platforms, corners, onWords } = require('./stage');
const show = require('./show');

// Watch just the pointer and the windows he is sitting on and working in at this rate. A change of foreground or a lost
// platform wakes the full check. Only with the pointer near him it goes faster: he has to be there when he is touched.
const TICK_MS = 120, NEAR_MS = 40, REST_MS = 300, NAP_MS = 600, CHECK_MS = 900, CLEAR_MS = 1250;
const READY_MS = 8000, SHOWN_MS = 2500; // for the page to load, and for him to be seen once the window is open
const NEAR = 240, TOUCH = 38; // pixels round him
const TIRED_MS = 4 * 60e3, FOLLOW_MS = 4000, NEXT_MS = 25e3; // alone for so long he naps; they work elsewhere for so long; "again" counts for so long
const AWAKE = ['ready', 'muted', 'happy'];
const changed = (a, b) => !a || !b || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h;
const works = (state) => ['thinking', 'acting', 'drawing', 'looking'].includes(state), hands = (state) => works(state) && state !== 'thinking'; // he thinks where he sits
const valid = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const between = (low, high, dice) => low + (high - low) * dice;

class Visit {
  /**
   * @param tell something about him has changed @param end he has to go, and why @param say he has something to say
   * @param bar () => his place in the bar in pixels of the desktop, or null
   */
  constructor(ctx, system, { now = Date.now, later = setTimeout, cancel = clearTimeout, random = Math.random } = {}, { tell, end, say = () => {}, bar = () => null }) {
    Object.assign(this, { ctx, system, now, later, cancel, random, tell, end, say, bar });
    this.desk = ctx.parts.desk;
    this.raw = ctx.input.raw || ctx.input;
    this.ground = new Playground();
    this.cleanups = [];
    this.windowed = [];
    this.visible = this.ready = this.closed = this.less = this.calm = this.proved = false;
    this.reason = '';
    this.state = ctx.talk.state || 'ready';
    this.hearing = !!ctx.talk.listening;
    this.approval = !!ctx.agent.approval;
    this.doing = ctx.parts.doing?.doing?.shown || null;
    this.accent = ctx.settings.get('accent');
    this.reduced = ctx.settings.get('motion') === 'less';
    this.queue = []; // what he was asked to do next
    this.cared = this.now(); // when somebody last had to do with him
    this.serial = 0;
  }

  watch(obj, name, fn, list = this.cleanups) {
    if (!obj?.on) return;
    obj.on(name, fn);
    list.push(() => obj.off(name, fn));
  }

  /** @param where the monitor, when they named one: a word of theirs, or itself @param anyway whatever is in full screen there, he is to come
   * @returns '' or why not: { reason, who, free: another monitor that he could go to } */
  open({ where = '', anyway = false } = {}) {
    const { ctx } = this, { screen, talk, input, electron } = ctx;
    this.anyway = anyway;
    this.check();
    const { survey, monitors } = this;
    if (survey.sharing) return { reason: 'sharing', who: survey.who };
    const here = this.desk.monitors.at(this.raw.cursor(), monitors), m = !where ? here : typeof where === 'string' ? this.monitorFor(where, here) : monitors.find((x) => same(x.id, where.id)) || here;
    if (!m) return { reason: 'display' };
    if (m.problem) return { reason: 'where', says: m.problem };
    if (this.kept(m)) return { reason: survey.full[m.id], free: monitors.find((x) => !this.kept(x)) || null };
    this.room = stage(m, this.displays);
    this.layout = monitors;
    if (!this.room) return { reason: 'display' };
    this.makeWindow();
    for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) this.watch(screen, name, () => {
      this.monitors = null;
      this.hide('display');
      this.schedule(200);
    });
    this.watch(talk, 'stopped', () => {
      this.queue = [];
      this.play = null;
      if (this.trick) this.halt();
      this.schedule(0);
    });
    for (const name of ['lock-screen', 'suspend']) this.watch(electron?.powerMonitor, name, () => this.end());
    this.watch(input, 'glide', (p) => this.target(p));
    this.watch(input, 'click', (p) => this.target(p));
    this.watch(talk, 'draw', (d) => {
      if (!valid(d) || !d.shot?.w || !d.shot.h) return;
      const at = this.monitors?.find((x) => same(x.id, d.shot.displayId));
      if (at) this.target({ x: at.x + d.x * at.w / d.shot.w, y: at.y + d.y * at.h / d.shot.h });
    });
    this.watch(talk, 'state', ({ state }) => {
      if (state === 'off') return this.end();
      this.state = state;
      if (!works(state)) this.focus = null;
      else this.feeling = null, this.wake();
      this.schedule(20);
    });
    this.watch(talk, 'jobs', (j) => { this.parallel = j?.items?.some((v) => v.state === 'background' && !v.phase); });
    this.watch(talk, 'hearing', (on) => { this.hearing = on; if (on) this.wake(); this.schedule(20); });
    this.watch(talk, 'approval', (a) => {
      this.approval = !!a;
      if (a) this.bubble('I need a yes or a no from you. The question is in my bar.', 'ask'); // the question itself stays there
      this.schedule(20);
    });
    this.watch(talk, 'caption', (c) => {
      if (c.aside || !c.text) return;
      if (['say', 'done', 'ask', 'error'].includes(c.kind)) this.bubble(c.text, c.kind, this.trick?.name === 'seek' ? 1500 : undefined); // it would tell where he hides
      if (['done', 'error'].includes(c.kind)) this.feeling = { state: c.kind === 'error' ? 'error' : c.mood || 'happy', until: this.now() + 1800 };
      this.schedule(20);
    });
    this.watch(talk, 'asked', () => { this.movedBy = -Infinity; }); // "again" is about that now
    this.watch(ctx.parts.doing?.doing, 'show', (what) => { this.doing = what; this.schedule(20); });
    return '';
  }

  /** @param simple the second attempt: without what a graphics driver may stumble over */
  makeWindow(simple = false) {
    const { ctx } = this, win = this.win = ctx.makeWindow('play', { ...ctx.FLOATING, ...this.room.bounds, title: 'Bob at play', show: false });
    this.simple = simple;
    this.takes = false;
    win.setIgnoreMouseEvents(true);
    // Recordings and other people do not see him, unless Bob's windows are to be seen. Where Windows cannot do that he comes all the same.
    if (!simple) this.protect();
    this.above = null;
    this.raise(false);
    const lost = () => this.failed('lost');
    this.watch(win, 'closed', lost, this.windowed);
    this.watch(win.webContents, 'render-process-gone', lost, this.windowed);
    this.watch(win.webContents, 'unresponsive', lost, this.windowed);
    this.cancel(this.timer);
    this.timer = this.later(lost, READY_MS);
    this.timer.unref?.();
  }

  protect() {
    try {
      this.win.setContentProtection(!this.ctx.settings.get('seen'));
    } catch {}
  }

  /** Coming out of his bar and going back into it he is in front of it. Otherwise he lies behind the taskbar and his own cards. */
  raise(above) {
    if (this.above === above) return;
    this.above = above;
    this.win.setAlwaysOnTop(true, ...(above ? ['screen-saver', 3] : ['floating']));
  }

  /** Before he was ever seen, everything is tried once more in a simpler way. After that he says so. */
  failed(why) {
    if (this.closed) return;
    if (this.proved || this.simple) return this.end(why);
    this.stumbled = why;
    this.closeWindow();
    this.visible = this.ready = this.shown = false;
    this.last = null;
    this.due = 0;
    try {
      this.makeWindow(true);
    } catch {
      this.end(why);
    }
  }

  closeWindow() {
    this.cancel(this.showing);
    for (const off of this.windowed) off();
    this.windowed = [];
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
  }

  loaded(less) {
    this.last = null; // a renderer reload needs the complete current scene too
    this.ready = true;
    this.rendererReduced = less === true;
    this.tick(true); // another safety check before the first visible frame
  }

  /** The page has drawn him, or tried to. "Here I come" is said only now. */
  painted(there) {
    if (this.proved || !this.visible || this.closed) return;
    this.cancel(this.showing);
    if (!there || this.win.isVisible?.() === false) return this.failed('unseen');
    this.proved = true;
    // The second window came without the protection, to be seen at all. Now that it stands there it gets it too, unless not being seen was the trouble.
    if (this.simple && this.stumbled !== 'unseen') this.protect();
    this.tell();
    this.say('arrived', this.less);
  }

  motion(less) {
    this.rendererReduced = less === true;
    this.schedule(0);
  }
  settings(s) {
    this.accent = s.accent || this.accent;
    if (s.motion) this.reduced = s.motion === 'less';
    this.schedule(0);
  }

  bubble(text, kind = 'say', ms = 12e3) {
    // The bar has all of it. Here it is what one reads in passing.
    const line = String(text).replace(/\s+/g, ' ').trim(), short = line.length <= 190 ? line : /^.{50,180}?[.!?](?= )/.exec(line)?.[0] || `${line.slice(0, 180).replace(/\s+\S*$/, '')} …`;
    this.speech = { id: ++this.serial, text: short, kind, until: this.now() + Math.min(60e3, this.ctx.stays?.(ms) || ms) };
  }

  // --- what he is asked to do --------------------------------------------------------------------------------------------
  /** Somebody has to do with him: he is not alone, and not asleep. */
  wake() {
    this.cared = this.now();
    if (!this.napping) return false;
    this.napping = false;
    this.schedule(0);
    return true;
  }

  get busy() {
    return this.working || this.approval || works(this.state);
  }
  /** Whether "again" and "higher" are about him */
  get near() {
    return this.now() - (this.movedBy ?? -Infinity) < NEXT_MS && !this.busy;
  }

  /** … and it was about where he is to be: then "left" is as well */
  get sent() {
    return this.near && !!this.went;
  }

  /**
   * What they want of him while he is out. @param moves see wishes.js
   * @returns what he says to it, or '' when what he does says enough
   */
  perform(moves) {
    if (!this.visible || this.reason || this.closed) return 'I’ll wait until the desktop is clear.';
    if (this.less) return 'You chose less motion in my settings, so I’ll stay still.';
    this.tick(true); // where everything is right now
    if (!this.visible || this.closed) return 'I’ll wait until the desktop is clear.';
    this.wake();
    this.movedBy = this.now();
    this.went = moves.some((m) => ['side', 'monitor', 'perch', 'park', 'here', 'aside'].includes(m.what));
    if (this.held) return 'Let go of me first!';
    const quiet = ['sit', 'park', 'calm', 'aside', 'sleep', 'monitor'], [first, ...rest] = moves;
    if (this.busy && !quiet.includes(first.what)) return 'I’ll finish helping you first.';
    // "Backflip, and then dance": the one after the other. What he was doing before that is over.
    this.queue = rest;
    this.play = null;
    const line = this.begin(first);
    if (!this.trick && this.queue.length) this.next();
    this.tick(true);
    return line;
  }

  next() {
    while (this.queue.length && !this.trick && !this.closed) this.begin(this.queue.shift());
  }

  begin({ what, where = '', name = '' }) {
    const { room, ground, survey } = this, seat = this.seat, rails = this.rails();
    const go = (to, extra) => this.start('go', show.travel({ room, seat: this.at(), to, calm: this.calm }), to, extra);
    if (!['more', 'high'].includes(what)) this.height = 0;
    if (!['more', 'here', 'sit', 'calm', 'aside', 'sleep', 'wake'].includes(what)) this.lastMove = { what, where, name };
    if (!['sit', 'park', 'perch', 'side', 'more', 'flip', 'spin', 'jump', 'high', 'dance', 'wave', 'bow'].includes(what)) this.parked = false;
    switch (what) {
      case 'more': return this.lastMove ? this.begin(this.lastMove) : this.begin({ what: 'wild' });
      case 'wild':
        this.quiet = false;
        this.play = { name: 'wild', until: this.now() + 14e3 };
        this.begin({ what: 'bounce' });
        return 'Wheee!';
      case 'roam':
        this.quiet = false;
        ground.next = 0;
        this.nextAntic = 0;
        return 'I’ll hop around.';
      case 'calm':
        this.halt();
        this.quiet = true;
        this.parked = 'here';
        if (seat.y !== room.bottom && seat.kind !== 'title') go(floor(room, seat.x));
        return 'Okay, I’ll take it easy.';
      case 'park':
        this.parked = 'floor';
        if (seat.kind !== 'floor') go(floor(room, clamp(seat.x, room.left + R + 5, room.right - R - 5)));
        return 'I’ll stay on the taskbar.';
      case 'sit':
        this.halt();
        this.parked = 'here';
        if (!['floor', 'title'].includes(this.seat.kind)) go(floor(room, this.seat.x));
        return 'I’ll stay right here.';
      case 'perch': {
        const id = name ? this.windowCalled(name) : survey.frames.find((w) => w.front)?.id;
        const rail = rails.find((r) => same(r.id, id)) || (!name && !id && rails[0]);
        if (!rail) return name && id == null ? `I don’t see a window called ${name} here.` : 'There’s no room for me on top of that window. Make it a little smaller and ask again.';
        this.parked = 'here';
        go({ ...rail, own: true });
        return '';
      }
      case 'side': return this.side(where, go);
      case 'here': {
        // Beneath the pointer, or on the window that it is over: he keeps his feet on something.
        const p = room.point(this.raw.cursor()), x = clamp(p.x + (p.x > seat.x ? -48 : 48), room.left + R + 5, room.right - R - 5);
        const rail = rails.filter((r) => x >= r.from && x <= r.to).sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0];
        go(rail && Math.abs(rail.y - p.y) < Math.abs(room.bottom - p.y) ? { ...rail, x, own: true } : floor(room, x));
        ground.next = this.now() + 9000;
        return 'Here I am!';
      }
      case 'monitor': return this.over(where);
      case 'aside': {
        // Into the corner that is farthest from where they are at work
        const p = room.point(this.raw.cursor()), x = p.x > (room.left + room.right) / 2 ? room.left + R + 12 : room.right - R - 12;
        this.halt();
        this.parked = 'here';
        this.outOfWay = true;
        go(floor(room, x));
        return 'Sorry! Is this better?';
      }
      case 'sleep':
        this.halt();
        if (!['floor', 'title'].includes(this.seat.kind)) go(floor(room, this.seat.x));
        this.napping = true;
        return 'Good night. Poke me when you need me.';
      case 'wake': return 'I’m up!';
      case 'seek': {
        const spots = corners(room, survey.frames), pick = Math.floor(this.random() * (spots.length + 1)), spot = spots[pick], x = Math.round(between(room.left + 80, room.right - 80, this.random()));
        if (spot) this.start('seek', [...this.leaves(), ...show.peek({ room, seat: this.at(), spot, stays: true })], { ...spot, x: show.peeks(spot), clip: { hide: spot.hide, at: spot.at } });
        else this.start('seek', [...this.leaves(), ...show.duck({ room, seat: this.at(), x, stays: true })], { kind: 'corner', x, y: room.bottom + R + 4, clip: { hide: 'below', at: room.bottom } });
        this.play = { name: 'seek', until: this.now() + show.total(this.trick.steps) + 60e3 };
        return 'Count to five, then find me!';
      }
      case 'peek': {
        const spots = corners(room, survey.frames), spot = spots[Math.floor(this.random() * spots.length)];
        if (spot) this.start('peek', [...this.leaves(), ...show.peek({ room, seat: this.at(), spot }), ...show.travel({ room, seat: spot, to: floor(room, spot.x), quick: true })], floor(room, spot.x));
        else this.start('peek', show.duck({ room, seat: this.at(), x: this.seat.x }), floor(room, this.seat.x));
        return '';
      }
      case 'chase':
        this.play = { name: 'chase', until: this.now() + 15e3, hops: 0 };
        return 'I’ll get that pointer!';
      default: {
        const did = show.move(what, { room, seat: this.at(), rails, calm: this.calm, dice: this.random(), height: this.height });
        if (!did) return '';
        this.height = did.height;
        this.start(what, [...this.leaves(), ...did.steps], did.seat);
        return { funny: 'Watch this!', wave: 'Hi!' }[what] ?? 'Here goes!';
      }
    }
  }

  side(where, go) {
    const { room } = this, w = room.right - room.left, x = /left/.test(where) ? room.left + R + 14 : /right|corner/.test(where) ? room.right - R - 14 : Math.round(room.left + w / 2);
    this.parked = 'here';
    if (/top/.test(where)) go({ kind: 'air', x: where === 'top' ? clamp(this.seat.x, room.left + R + 14, room.right - R - 14) : x, y: room.top + 2 * R + 26, floating: true });
    else go(floor(room, x));
    return '';
  }

  /** Off to another monitor. @param where a word of theirs, or the monitor itself */
  over(where) {
    const { monitors } = this.desk, all = this.monitors, from = all.find((m) => same(m.id, this.room.id));
    const m = typeof where === 'object' ? where : this.monitorFor(where, from);
    if (m.problem) return m.problem;
    if (same(m.id, this.room.id)) return 'I’m already there.';
    if (this.kept(m)) return `${this.kept(m) === 'game' ? 'A game' : this.kept(m) === 'film' ? 'A film' : 'Something'} is in full screen over there, so I’ll stay here.`;
    const right = m.x + m.w / 2 > from.x + from.w / 2, { room } = this;
    this.want = m.id;
    this.parked = false;
    // Off the edge that lies on its side, and in at the edge of the other one
    this.start('go', [...show.travel({ room, seat: this.at(), to: { x: right ? room.right - R - 5 : room.left + R + 5, y: room.bottom }, calm: this.calm })], floor(room, right ? room.right : room.left));
    this.trick.leaving = true;
    this.enter = right ? 'left' : 'right';
    return all.length > 1 && monitors.call ? `Off to ${monitors.call(m, all)}!` : '';
  }

  monitorFor(word, from) {
    const by = { 'left hand': 'left', 'right hand': 'right', next: 'other', upper: 'top', lower: 'bottom', primary: 'main', bigger: 'big', smaller: 'small' }[word] || word;
    return this.desk.monitors.resolve(by === 'third' ? { by: 'number', n: 3 } : { by }, { from, all: this.monitors });
  }

  /** The window that they mean by a name: its program or a word of its title. The name goes no further than this. */
  windowCalled(name) {
    const q = name.toLowerCase().replace(/^(?:google|microsoft|the) /, ''), list = this.raw.listWindows() || [];
    return list.find((w) => !w.minimized && (String(w.exe).toLowerCase().includes(q.replace(/ /g, '')) || String(w.title).toLowerCase().includes(q)))?.id ?? null;
  }

  rails() {
    const { survey, room } = this;
    if (this.railsOf !== survey.frames || this.railsIn !== room) [this.railsOf, this.railsIn, this.railed] = [survey.frames, room, platforms(room, survey.frames)];
    return this.railed;
  }

  get seat() {
    return this.ground.seat || floor(this.room);
  }
  /** Where he is just now, also in the middle of something: his page tells it each time that he touches ground. */
  at() {
    const { seat } = this;
    return this.trick && this.spot ? { ...seat, ...this.spot } : seat;
  }
  /** From behind an edge he first comes out. */
  leaves() {
    const { clip, x, y } = this.seat;
    if (!clip) return [];
    return clip.hide === 'below' ? [{ x, y: this.room.bottom, how: 'hop', high: 40, ms: 460 }] : [{ x: clip.at + (clip.hide === 'left' ? R + 6 : -R - 6), y, how: 'slide', ms: 220, clip }];
  }

  /** @param more { leaving: to another monitor, self: nobody asked for it } */
  start(name, steps, seat, more = {}) {
    if (!steps.length) return;
    const ms = show.total(steps), { room } = this;
    this.trick = { name, id: ++this.serial, steps, seat, until: this.now() + ms + 90, left: room.left + 42, right: room.right - 42, bottom: room.bottom, ...more };
    this.spot = null;
    this.ground.next = this.trick.until;
  }

  /** What he was doing is over. He is where he was seen last. */
  halt() {
    const { trick, room } = this;
    if (!trick) return;
    const at = this.spot || this.ground.seat || floor(room), rail = this.rails().find((r) => Math.abs(r.y - at.y) < 6 && at.x >= r.from - 4 && at.x <= r.to + 4);
    this.trick = this.spot = null;
    this.ground.seat = rail ? { ...rail, x: clamp(at.x, rail.from, rail.to), own: true } : { ...floor(room, at.x) };
    this.last = null;
  }

  // --- what happens to him -------------------------------------------------------------------------------------------------
  target(p) {
    if (!this.visible || this.less || !valid(p)) return;
    this.focus = { x: p.x, y: p.y, until: this.now() + 2200 };
    this.schedule(20);
  }

  /** What his page tells: he has touched ground, he is stroked, poked, picked up, let go, and has landed. */
  touch(t) {
    if (this.closed || !this.visible || this.less || !t) return;
    const { room, ground } = this, x = clamp(Number(t.x) || 0, room.left, room.right), y = clamp(Number(t.y) || 0, 0, room.bottom);
    if (t.kind === 'at') return void (this.trick && (this.spot = { x, y }));
    if (t.kind === 'left') return this.reach(false);
    const napped = this.wake();
    this.movedBy = this.now();
    if (t.kind === 'poke') {
      this.held = 0;
      if (this.was) ground.seat = this.was; // only touched
      this.pokes = this.now() - (this.pokedAt || 0) < 2500 ? (this.pokes || 0) + 1 : 1;
      this.pokedAt = this.now();
      if (this.sought) this.found();
      else if (napped) this.bubble('Huh? I’m awake!');
      else if (this.pokes === 4) this.bubble('Okay, okay! What can I do for you?');
    } else if (t.kind === 'pet' && !this.busy) {
      this.feeling = { state: 'happy', until: this.now() + 1600 };
      if (napped) this.bubble('That feels nice.');
    } else if (t.kind === 'grab') {
      this.was = this.trick ? null : ground.seat;
      this.sought = this.play?.name === 'seek';
      this.trick = this.play = null;
      this.queue = [];
      this.held = this.now() + 60e3;
      ground.seat = { kind: 'air', x: this.seat.x, y: this.seat.y };
    } else if (t.kind === 'drop') {
      this.held = this.now() + 8000; // at the latest he has landed by then
      if (this.sought) this.bubble('You found me!');
      const at = this.monitors && this.desk.monitors.at(this.raw.cursor(), this.monitors);
      if (at && !same(at.id, room.id) && !this.kept(at)) { // carried over to another monitor
        this.held = 0;
        this.want = at.id;
        this.enter = 'hand';
      }
    } else if (t.kind === 'landed') {
      this.held = 0;
      const rail = this.rails().find((r) => Math.abs(r.y - y) < 8 && x >= r.from - R && x <= r.to + R);
      ground.seat = rail ? { ...rail, x: clamp(x, rail.from, rail.to), own: true } : floor(room, x);
      ground.next = this.now() + 10e3; // where they put him he stays for a while
      this.nextAntic = this.now() + 8000;
      if (this.parked) this.parked = 'here';
    }
    this.schedule(0);
  }

  found(words = 'You found me!') {
    this.bubble(words);
    const did = show.move('flip', { room: this.room, seat: { ...floor(this.room, this.seat.x) }, calm: this.calm });
    this.start('found', [...this.leaves(), ...(this.seat.y === this.room.bottom || this.seat.clip?.hide === 'below' ? [] : [{ x: did.seat.x, y: this.room.bottom, how: 'hop', high: 40, ms: show.hopMs(this.seat, floor(this.room), { high: 40 }) }]), ...did.steps], did.seat);
  }

  /** The window takes the mouse only while the user's own pointer is on him. */
  reach(on) {
    if (on === this.takes || !this.win || this.win.isDestroyed()) return;
    this.win.setIgnoreMouseEvents(!(this.takes = on));
  }

  schedule(ms) {
    if (this.closed || !this.ready) return;
    const due = this.now() + ms;
    if (this.due && this.due <= due) return;
    this.cancel(this.timer);
    this.due = due;
    this.timer = this.later(() => this.tick(), ms);
    this.timer.unref?.();
  }

  // --- the desktop -------------------------------------------------------------------------------------------------------
  /** What has this monitor to itself: 'game', 'film', 'full', or '' */
  kept(m) {
    return (!this.anyway && this.survey.full[m?.id]) || '';
  }

  check() {
    if (!this.monitors) {
      this.monitors = this.desk.monitors.list();
      this.displays = this.ctx.screen.getAllDisplays();
    }
    try {
      this.survey = inspect(this.ctx, this.system, this.monitors);
    } catch {
      // Without a look at the windows he still has a floor to stand on. Nothing speaks for a share or a game then.
      let front = 0;
      try { front = this.raw.foreground(); } catch {}
      this.survey = { sharing: false, full: {}, call: false, less: false, front, frames: [] };
    }
    this.checked = this.now();
    return this.survey.sharing ? 'sharing' : '';
  }

  /** Where he belongs: where he was sent, where his work is, and where they have been working for a while. Their pointer alone
   * only turns his eyes, even if it goes to an entirely different monitor. */
  roomFor(now) {
    const { monitors, displays, desk, ground, survey, room } = this;
    const here = monitors.find((m) => same(m.id, room?.id)), free = (m) => m && !this.kept(m);
    let m = here;
    if (this.want != null) {
      const to = monitors.find((x) => same(x.id, this.want));
      if (this.trick?.leaving) m = here;
      else this.want = null, m = free(to) ? to : here;
    } else if (!this.less && !this.held && !this.trick) {
      const front = survey.frames.find((w) => w.front), window = this.working ? front : survey.frames.find((w) => same(w.id, ground.seat?.id));
      if (this.focus) m = desk.monitors.at(this.focus, monitors);
      else if (window) m = desk.monitors.of(window.frame, monitors);
      if (front && here && !this.working && !this.parked && !this.play && this.visible) {
        const there = desk.monitors.of(front.frame, monitors), at = desk.monitors.at(this.raw.cursor(), monitors);
        if (same(there?.id, here.id) || !same(there?.id, at?.id) || same(front.id, window?.id)) this.elsewhere = 0;
        else if ((this.elsewhere ||= now) + FOLLOW_MS <= now) m = there, this.enter = there.x > here.x ? 'left' : 'right';
      }
    }
    if (!free(m)) m = [here, ...(monitors.length > 1 ? [desk.monitors.at(this.raw.cursor(), monitors), ...monitors] : monitors)].find(free) || null;
    if (!m) return null;
    if (here && this.shown && this.kept(here)) this.enter ||= m.x > here.x ? 'left' : 'right';
    if (this.layout === monitors && same(m.id, room?.id)) return room;
    this.layout = monitors;
    this.elsewhere = 0;
    return stage(m, displays);
  }

  refresh(now, force) {
    if (force || this.reason || !this.monitors || now - this.checked >= CHECK_MS || !same(this.raw.foreground(), this.survey.front)) return this.check();
    const seat = this.ground.seat;
    for (const w of this.survey.frames) {
      if (!w.front && !same(w.id, seat?.id)) continue;
      if (changed(this.raw.frame(w.id), w.frame)) return this.check();
    }
    return '';
  }

  tick(force = false) {
    if (this.closed) return;
    this.cancel(this.timer);
    this.due = 0;
    try {
      const now = this.now();
      let reason = this.refresh(now, force);
      if (!reason) this.judge(now);
      const room = reason ? null : this.roomFor(now);
      if (!reason && !room) reason = Object.values(this.survey.full)[0] || 'display';
      if (reason) {
        if (!this.shown) return this.end(reason, this.survey?.who);
        this.clearAfter = now + CLEAR_MS;
        this.hide(reason);
        return this.schedule(CHECK_MS);
      }
      if (now < this.clearAfter) return this.schedule(this.clearAfter - now);
      this.update(now, room);
      this.schedule(this.pace(now));
    } catch (e) {
      if (process.env.BOB_DEBUG) console.error('play:', e);
      // Once is a hiccup. If it goes on, he says that he cannot stay.
      if ((this.trouble = (this.trouble || 0) + 1) > 3) return this.end('unknown');
      this.schedule(CHECK_MS);
    }
  }

  /** As seldom as nobody would notice */
  pace(now) {
    if (this.less) return CHECK_MS;
    if (this.held || this.takes || this.close) return NEAR_MS;
    if (this.napping) return NAP_MS;
    if (this.trick || this.play || this.working || this.ground.seat?.id || now - this.movedAt < 1500) return TICK_MS;
    return REST_MS;
  }

  /** Is he to be still, calm, or at work? That has a say in where he is. */
  judge(now) {
    const still = !!(this.reduced || this.rendererReduced);
    if (this.less !== still) this.trick = this.play = null, this.queue = [], this.last = null;
    this.less = still;
    this.calm = !still && !!this.survey.less;
    if (still || this.focus?.until < now) this.focus = null;
    if (!this.busy && this.state === 'ready') this.outOfWay = false;
    this.working = !still && !this.outOfWay && (!!this.focus || hands(this.state));
    if (this.trick && this.busy) this.halt();
  }

  update(now, room) {
    const { ctx, win } = this, still = this.less;
    const moved = room !== this.room, first = !this.shown, came = moved && this.enter;
    if (moved) {
      win.setBounds(room.bounds);
      this.reach(false);
      this.last = null;
      this.trick = null;
      this.held = 0;
      if (came || !this.working) this.ground.next = now + 1500;
    }
    this.room = room;
    if (this.trick && now >= this.trick.until) {
      this.ground.seat = this.trick.seat;
      this.ground.next = now + this.pause(now) * between(0.7, 1.3, this.random());
      this.nextAntic = Math.max(this.nextAntic || 0, now + 4000);
      this.trick = this.spot = null;
    }
    if (moved) this.nextAt = now + 900; // first he has to be there
    if (!this.trick && !this.held && !this.busy && this.shown && this.want == null && now >= (this.nextAt || 0)) this.next();
    if (this.held && now > this.held) this.held = 0, this.ground.seat = floor(room, this.seat.x);
    const pointer = still ? null : this.focus || this.raw.cursor(), move = this.settle(now, { still, moved, first });
    // The first time he is seen he comes out of his bar, and what he does then he does at once.
    let launch = null;
    if (first && !this.working && !this.approval) launch = this.enters(now, still);
    this.raise(this.trick?.name === 'entrance');
    if (pointer && (pointer.x !== this.previous?.x || pointer.y !== this.previous?.y)) {
      this.movedAt = now;
      this.previous = { x: pointer.x, y: pointer.y };
    }
    if (!still) this.watchPointer(now, room);
    const seat = this.trick?.seat || this.ground.seat;
    const happy = this.feeling?.until > now ? this.feeling.state : '';
    const state = this.approval ? 'asking' : this.hearing ? 'hearing' : this.napping ? 'off' : this.state === 'ready' && happy ? happy : this.state;
    const { trick } = this;
    const scene = {
      x: seat.x, y: seat.y, room: room.id, floating: seat.kind === 'work' || !!seat.floating || !!seat.clip, less: still, calm: this.calm, accent: this.accent, skin: ctx.settings.get('look') || 'auto',
      ...(seat.clip && { clip: seat.clip }),
      ...(trick && { trick: { name: trick.name, id: trick.id, left: trick.left, right: trick.right, bottom: trick.bottom, steps: trick.steps } }),
      ...(this.held && { held: true, box: { left: room.left, right: room.right, top: room.top, bottom: room.bottom }, rails: this.rails().map(({ from, to, y }) => ({ from, to, y })) }),
      look: still || this.napping ? null : gaze(room, trick && this.spot ? this.spot : seat, pointer),
      state, doing: this.doing, parallel: !!this.parallel, speaking: !!ctx.speaker?.talking?.(),
      ...(this.speech?.until > now && { say: { id: this.speech.id, text: this.speech.text, kind: this.speech.kind } }),
    };
    const key = JSON.stringify(scene), changedScene = this.last !== key;
    if (changedScene) {
      if (came === 'hand') launch = { ...room.point(this.raw.cursor()) };
      else if (came) launch = { x: came === 'left' ? room.left - 40 : room.right + 40, y: room.bottom - 120 };
      ctx.send(win, 'play:scene', { ...scene, move: this.last ? move : 'place', ...(launch && { launch }), ...(came && { enter: came === 'hand' ? 'fall' : 'hop' }) });
      this.last = key;
    }
    if (moved || this.want == null) this.enter = '';
    if (!this.visible) {
      this.visible = true;
      this.reason = '';
      if (first) {
        this.shown = true;
        this.showing = this.later(() => this.painted(false), SHOWN_MS);
        this.showing.unref?.();
      }
      win.showInactive();
    }
    this.trouble = 0;
    if (changedScene) this.tell();
  }

  /** The first moments: out of the bar when that is on this monitor, or in from above. */
  enters(now, still) {
    const { room } = this, bar = this.bar();
    const from = bar && { x: Math.round(bar.x - room.bounds.x), y: Math.round(bar.y - room.bounds.y) };
    const inside = from && from.x >= room.left && from.x <= room.right && from.y > 0 && from.y < room.bounds.height ? from : null;
    const front = this.survey.frames.find((w) => w.front), rails = this.rails(), own = rails.find((r) => same(r.id, front?.id));
    const end = this.parked === 'floor' || !own ? floor(room) : own;
    if (still) {
      this.queue = [];
      this.ground.seat = floor(room);
      return null;
    }
    if (this.simple) { // the second attempt goes without tricks
      this.start('entrance', [...show.travel({ room, seat: floor(room), to: floor(room, floor(room).x - 90), calm: true }), ...show.move('wave', { room, seat: floor(room, floor(room).x - 90) }).steps], floor(room, floor(room).x - 90));
      return null;
    }
    // Asked to go somewhere or into a game, he does that at once: the long show can wait for another time.
    this.start('entrance', show.entrance({ room, rails, from: inside, end, calm: this.calm }), end);
    if (this.queue.length && ['seek', 'perch', 'park', 'side', 'sleep', 'chase', 'here'].includes(this.queue[0].what)) this.short(inside, end);
    return inside || { x: end.x, y: room.top - 40 };
  }
  short(from, end) {
    const { room } = this, start = from || { x: end.x, y: room.top - 40 }, down = floor(room, clamp(start.x, room.left + R + 5, room.right - R - 5));
    const land = { how: start.y > room.bottom - 220 ? 'hop' : 'fall', high: this.calm ? 22 : 260, heavy: !this.calm };
    this.start('entrance', [...(from ? [{ ...from, how: 'squeeze', ms: this.calm ? 420 : 820 }] : []), { x: down.x, y: down.y, ...land, ms: show.hopMs(start, down, land) }], down);
  }

  /** Is the pointer near him, on him? And has he been left alone? */
  watchPointer(now, room) {
    const at = this.raw.cursor(), p = room.point(at), spot = this.at(), away = Math.hypot(p.x - spot.x, p.y - (spot.y - R));
    const mine = this.ctx.input.bobMovedLast && !this.approval; // Bob put the pointer there: nobody reaches for him
    this.close = away < NEAR && !mine && now - this.movedAt < 1500;
    this.reach(!!this.held || (away < TOUCH && !mine && !this.working));
    if (away < NEAR / 2 && !mine && (at.x !== this.wasAt?.x || at.y !== this.wasAt?.y)) this.wake(), this.cared = now;
    this.wasAt = { x: at.x, y: at.y };
    if (this.play?.name === 'seek' && !this.trick && away < TOUCH + 14) this.play = null, this.found();
    if (this.busy || this.hearing || (this.trick && !this.trick.self)) this.cared = now;
    if (now - this.cared > TIRED_MS && !this.napping && ['floor', 'title'].includes(this.seat.kind)) this.napping = true;
  }

  // --- where he sits, and what he does by himself --------------------------------------------------------------------------
  /** @returns how he gets to where he is now */
  settle(now, { still, moved, first }) {
    const { room, ground, survey } = this, windows = survey.frames, on = ground.seat?.id;
    const closed = on != null && !windows.some((w) => same(w.id, on)) && this.raw.exists?.(on) === false;
    if (this.trick) return 'still';
    if (this.held && !moved) return 'still';
    if (still) return ground.place({ room, windows, less: true, now }).move;
    if (this.working) {
      this.play = null;
      return ground.place({ room, windows, working: true, focus: this.focus, closed, now }).move;
    }
    if (ground.seat?.kind === 'work' && !moved && !first) { // done: down from the thing he worked at
      ground.seat = { ...floor(room, ground.seat.x) };
      ground.next = now + 1800;
      return 'hop';
    }
    if (this.play) return this.playing(now);
    const seat = ground.seat, stays = !moved && seat && (this.parked || this.napping || this.quietNow(now));
    if (seat && !moved && ['air', 'corner'].includes(seat.kind) && (seat.clip || !this.parked)) {
      if (now < ground.next) return 'still';
      ground.seat = floor(room, seat.x);
      return 'hop';
    }
    if (stays) {
      if (this.parked === 'floor' && seat.kind !== 'floor') return (ground.seat = floor(room, seat.x)), 'hop';
      if (seat.kind === 'air') return 'still';
      if (this.typesUnder(now, seat)) return 'hop';
      ground.next = Math.max(ground.next || 0, now + 1); // he keeps his seat, and rides or falls with it
      return ground.place({ room, windows, closed, now }).move;
    }
    if (seat && !moved && this.typesUnder(now, seat)) return 'hop';
    const pause = this.pause(now);
    const { move } = ground.place({ room, windows, closed, now, stay: pause * between(0.8, 1.5, this.random()) });
    if (['still', 'ride'].includes(move) && now >= (this.nextAntic ??= now + 4000)) {
      this.nextAntic = now + pause * between(0.7, 1.4, this.random());
      this.antic();
    }
    return move;
  }

  /** Livelier at first, and less so the longer he is out */
  pause(now) {
    const age = now - (this.since ??= now);
    return age < 60e3 ? 9000 : age < 5 * 60e3 ? 18e3 : 35e3;
  }

  /** While they write, talk to somebody or are being asked, he does not begin anything by himself. */
  quietNow(now) {
    const { input } = this.ctx, typed = input.raw?.inputAge && input.raw.inputStamp ? input.raw.inputAge(input.raw.inputStamp()) : Infinity;
    const types = typed < 4000 && now - (this.movedAt ?? 0) > Math.min(typed + 400, 4000);
    this.types = types;
    return types || this.hearing || this.approval || !AWAKE.includes(this.state) || (this.survey.call && now - (this.movedBy ?? -Infinity) > NEXT_MS) || !!this.ctx.speaker?.talking?.();
  }

  /** He stands where the words go: a hop to the side. Where the text cursor is unknown, nobody can tell. */
  typesUnder(now, seat) {
    if (!this.types || this.system.caret == null || now < (this.asideAt || 0)) return false;
    let at = null;
    try { at = this.system.caret(); } catch {}
    const { room, ground } = this;
    if (!onWords(room, seat, at)) return false;
    const c = room.rect(at), left = c.x - 170, right = c.x + 300; // ahead of the words there is more to come, so farther to that side
    this.asideAt = now + 1500;
    ground.seat = floor(room, left > room.left + R + 5 ? left : right);
    ground.next = now + 12e3;
    return true;
  }

  /** Something small, now and then, that nobody asked for */
  antic() {
    const { room, seat } = this, rails = this.rails(), dice = this.random(), calm = this.calm || this.quiet;
    const own = (name, steps, to) => this.start(name, steps, to, { self: true });
    const spots = corners(room, this.survey.frames), spot = spots[0], onFloor = seat.kind === 'floor';
    if (calm || dice < 0.2) return void own('look', show.move('look', { room, seat }).steps, seat);
    if (dice < 0.34) return void own('spin', show.move('spin', { room, seat }).steps.map((s) => ({ ...s, ms: 760, turns: 1 })), seat);
    if (dice < 0.5 && spot && onFloor) return void own('peek', [...show.peek({ room, seat, spot }), ...show.travel({ room, seat: spot, to: floor(room, spot.x), quick: true })], floor(room, spot.x));
    if (dice < 0.62) return void own('jump', show.move('jump', { room, seat }).steps.slice(0, 2), seat);
    if (!onFloor && dice < 0.8) return void own('go', show.travel({ room, seat, to: floor(room, clamp(seat.x + (dice < 0.71 ? 260 : -260), room.left + 60, room.right - 60)) }), floor(room, clamp(seat.x + (dice < 0.71 ? 260 : -260), room.left + 60, room.right - 60)));
    // Across to somewhere else on the floor, or up on a window
    const rail = rails.length && dice > 0.8 ? rails[Math.floor(this.random() * rails.length)] : null, to = rail && !same(rail.id, seat.id) ? rail : floor(room, Math.round(between(room.left + 70, room.right - 70, this.random())));
    if (Math.abs(to.x - seat.x) > 120) own('go', show.travel({ room, seat, to }), to);
    else own('look', show.move('look', { room, seat }).steps, seat);
  }

  /** A game that lasts: after the pointer, or in hiding until he is found. */
  playing(now) {
    const { play, room, ground } = this, over = now > play.until;
    if (play.name === 'wild') {
      if (over) return (this.play = null), 'still';
      const next = ['race', 'flip', 'roll', 'high', 'bounce', 'spin'][Math.floor(this.random() * 6)];
      this.height = 0;
      const did = show.move(next, { room, seat: this.seat, rails: this.rails(), calm: this.calm, dice: this.random() });
      this.start(next, did.steps, did.seat);
      return 'still';
    }
    if (play.name === 'seek') {
      if (!over) return 'still';
      this.play = null;
      this.found('Here I am! I win.');
      return 'still';
    }
    // After the pointer: beneath it, then up at it. What he can reach he has caught.
    const p = room.point(this.raw.cursor()), { seat } = this, x = clamp(p.x, room.left + R + 5, room.right - R - 5), far = Math.abs(x - seat.x);
    if (over) {
      this.play = null;
      this.bubble(play.hops ? 'Phew! That was fun.' : 'You win this time.');
      return 'still';
    }
    if (seat.y !== room.bottom) return (ground.seat = floor(room, seat.x)), 'hop';
    if (now < (play.next || 0)) return 'still';
    const to = floor(room, x), high = clamp(room.bottom - p.y - 10, 0, room.bottom - room.top - show.HEAD);
    const steps = far > 90 ? [...show.travel({ room, seat, to, calm: this.calm, quick: true })] : [];
    if (high > 40) {
      const up = { how: 'hop', high: Math.round(this.calm ? Math.min(high, 60) : high), heavy: high > 300 };
      steps.push({ ...to, ...up, ms: show.hopMs(to, to, up) });
    }
    if (!steps.length) {
      this.play = null;
      this.bubble('Got you!');
      this.feeling = { state: 'happy', until: now + 1800 };
      return 'still';
    }
    play.hops++;
    this.start('chase', steps, to);
    play.next = this.trick.until + 120;
    if (play.hops >= 7) play.until = now;
    return 'still';
  }

  hide(reason) {
    this.reason = reason;
    this.last = this.focus = this.trick = this.play = null;
    this.held = 0;
    this.queue = [];
    if (this.visible) {
      this.visible = false;
      this.reach(false);
      this.win.hide();
      this.ctx.send(this.win, 'play:scene', null);
    }
    this.tell();
  }

  /** The way home, when there is time for one: he waves and leaps back into his bar. @returns how long that takes, or 0 */
  farewell() {
    if (this.closed || !this.visible || !this.proved || this.less || this.reason) return 0;
    const { room, ctx, win } = this, bar = this.bar(), to = bar && { x: bar.x - room.bounds.x, y: bar.y - room.bounds.y };
    const near = to && to.x >= room.left && to.x <= room.right && to.y > 0 && to.y < room.bounds.height ? to : null, seat = this.at();
    this.reach(false);
    this.trick = null;
    const steps = [...this.leaves(), ...show.farewell({ room, seat, to: near, calm: this.calm })];
    this.leave(); // nothing else moves him now
    this.raise(true);
    ctx.send(win, 'play:scene', { x: steps.at(-1).x, y: steps.at(-1).y, room: room.id, floating: false, less: false, calm: this.calm, accent: this.accent, skin: ctx.settings.get('look') || 'auto', look: null, state: 'ready', doing: null, parallel: false, speaking: false, move: 'still', trick: { name: 'farewell', id: ++this.serial, left: room.left, right: room.right, bottom: room.bottom, steps } });
    return show.total(steps) + 40;
  }

  /** Listens to nothing and looks at nothing any more. */
  leave() {
    if (this.closed) return;
    this.closed = true;
    this.cancel(this.timer);
    this.cancel(this.showing);
    for (const off of this.cleanups) off();
    this.cleanups = [];
    this.system.dispose?.();
  }

  dispose() {
    this.leave();
    this.visible = false;
    this.closeWindow();
  }
}

module.exports = { Visit, TICK_MS, CHECK_MS, CLEAR_MS, READY_MS, SHOWN_MS, TIRED_MS };
