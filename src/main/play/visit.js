'use strict';
const { inspect } = require('./context');
const { Playground, stage, same, gaze, floor } = require('./stage');

// Watch just the pointer and the windows he is sitting on and working in at
// this rate. A change of foreground or a lost platform wakes the full check.
const TICK_MS = 120, REST_MS = 300, CHECK_MS = 900, CLEAR_MS = 1250, READY_MS = 10000;
const changed = (a, b) => !a || !b || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h;
const works = (state) => ['thinking', 'acting', 'drawing', 'looking'].includes(state);
const valid = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y);

/** The entire life of a visit, including timers, callbacks and native resources.
 * Ending it leaves nothing polling the desktop or waiting to bring him back. */
class Visit {
  constructor(ctx, system, { now = Date.now, later = setTimeout, cancel = clearTimeout } = {}, tell, end) {
    Object.assign(this, { ctx, system, now, later, cancel, tell, end });
    this.desk = ctx.parts.desk;
    this.raw = ctx.input.raw || ctx.input;
    this.ground = new Playground();
    this.cleanups = [];
    this.visible = this.ready = this.closed = this.less = false;
    this.reason = '';
    this.state = ctx.talk.state || 'ready';
    this.hearing = !!ctx.talk.listening;
    this.approval = !!ctx.agent.approval;
    this.doing = ctx.parts.doing?.doing?.shown || null;
    this.accent = ctx.settings.get('accent');
    this.reduced = ctx.settings.get('motion') === 'less';
  }

  watch(obj, name, fn) {
    if (!obj?.on) return;
    obj.on(name, fn);
    this.cleanups.push(() => obj.off(name, fn));
  }

  open() {
    const { ctx } = this, { screen, talk, input, electron } = ctx;
    const reason = this.check();
    if (reason) return reason; // no deferred invitation when a game or meeting ends
    const room = this.roomFor();
    if (!room) return 'unknown';
    this.room = room;
    const win = this.win = ctx.makeWindow('play', { ...ctx.FLOATING, ...room.bounds, title: 'Bob at play', show: false });
    win.setIgnoreMouseEvents(true);
    win.setContentProtection(true);
    if (win.isContentProtected?.() === false) return 'protection';
    win.setAlwaysOnTop(true, 'floating');
    const lost = () => this.end('lost');
    this.watch(win, 'closed', lost);
    this.watch(win.webContents, 'render-process-gone', lost);
    this.watch(win.webContents, 'unresponsive', lost);
    this.timer = this.later(lost, READY_MS);
    this.timer.unref?.();
    for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) this.watch(screen, name, () => {
      this.monitors = null;
      this.hide('display');
      this.schedule(200);
    });
    this.watch(talk, 'stopped', () => {
      if (!this.trick) return;
      this.trick = null;
      this.last = null;
      this.schedule(0);
    });
    for (const name of ['lock-screen', 'suspend']) this.watch(electron?.powerMonitor, name, () => this.end());
    this.watch(input, 'glide', (p) => this.target(p));
    this.watch(input, 'click', (p) => this.target(p));
    this.watch(talk, 'draw', (d) => {
      if (!valid(d) || !d.shot?.w || !d.shot.h) return;
      const m = this.monitors?.find((m) => same(m.id, d.shot.displayId));
      if (m) this.target({ x: m.x + d.x * m.w / d.shot.w, y: m.y + d.y * m.h / d.shot.h });
    });
    this.watch(talk, 'state', ({ state }) => {
      if (state === 'off') return this.end();
      this.state = state;
      if (!works(state)) this.focus = null;
      if (works(state)) this.feeling = null;
      this.schedule(20);
    });
    this.watch(talk, 'jobs', (j) => { this.parallel = j?.items?.some((v) => v.state === 'background' && !v.phase); });
    this.watch(talk, 'hearing', (on) => { this.hearing = on; this.schedule(20); });
    this.watch(talk, 'approval', (a) => { this.approval = !!a; this.schedule(20); });
    this.watch(talk, 'caption', (c) => {
      if (c.aside || !['done', 'error'].includes(c.kind) || !c.text) return;
      this.feeling = { state: c.kind === 'error' ? 'error' : c.mood || 'happy', until: this.now() + 1800 };
    });
    this.watch(ctx.parts.doing?.doing, 'show', (what) => { this.doing = what; this.schedule(20); });
    return '';
  }

  loaded(less) {
    this.last = null; // a renderer reload needs the complete current scene too
    this.ready = true;
    this.rendererReduced = less === true;
    this.tick(true); // another safety check before the first visible frame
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

  perform(action) {
    if (!this.visible || this.reason || this.closed) return 'I’ll wait until the desktop is clear.';
    if (this.less || this.reduced || this.rendererReduced) return 'Less motion is on, so I’ll stay still.';
    if (this.working || this.approval || works(this.state)) return 'I’ll finish helping you first.';
    if (action === 'park' || action === 'roam') {
      this.parked = action === 'park';
      this.ground.next = 0;
      this.trick = null;
      this.tick(true);
      if (!this.visible) return 'I’ll wait until the desktop is clear.';
      return this.parked ? 'I’ll stay on the taskbar.' : 'I’ll hop around when there’s room.';
    }
    this.trick = { name: action, id: (this.serial = (this.serial || 0) + 1), until: this.now() + 2200 };
    this.ground.next = this.trick.until;
    this.tick(true);
    return this.visible && this.trick ? 'Here goes!' : 'I’ll wait until the desktop is clear.';
  }

  target(p) {
    if (!this.visible || this.less || !valid(p)) return;
    this.focus = { x: p.x, y: p.y, until: this.now() + 2200 };
    this.schedule(20);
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

  check() {
    if (this.win?.isContentProtected?.() === false) return 'protection';
    if (!this.monitors) {
      this.monitors = this.desk.monitors.list();
      this.displays = this.ctx.screen.getAllDisplays();
    }
    this.survey = inspect(this.ctx, this.system, this.monitors);
    this.checked = this.now();
    return this.survey.reason;
  }

  /** Follow the actual target of Bob's work. The user's own mouse simply
   * turns his eyes, even if it goes to an entirely different monitor. */
  roomFor() {
    const { monitors, displays, desk, ground, survey, room } = this;
    const here = monitors.find((m) => same(m.id, room?.id));
    if (room && this.less && !here) return null;
    let m = here;
    if (!this.less) {
      const window = this.working ? survey.frames.find((w) => w.front) : survey.frames.find((w) => same(w.id, ground.seat?.id));
      if (this.focus) m = desk.monitors.at(this.focus, monitors);
      else if (window) m = desk.monitors.of(window.frame, monitors);
    }
    m ||= desk.monitors.at(this.raw.cursor(), monitors);
    if (this.layout === monitors && same(m.id, room?.id)) return room;
    this.layout = monitors;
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
      const now = this.now(), reason = this.refresh(now, force);
      if (reason) {
        if (!this.shown || reason === 'protection') return this.end(reason);
        this.clearAfter = now + CLEAR_MS;
        this.hide(reason);
        return this.schedule(CHECK_MS);
      }
      if (now < this.clearAfter) return this.schedule(this.clearAfter - now);
      this.update(now);
      const resting = !this.working && !this.ground.seat?.id && now - this.movedAt >= 1500;
      this.schedule(this.less ? CHECK_MS : resting ? REST_MS : TICK_MS);
    } catch {
      this.end('unknown');
    }
  }

  update(now) {
    const { ctx, win, survey } = this;
    const reduced = !!(survey.less || this.reduced || this.rendererReduced);
    if (reduced || this.focus?.until < now) this.focus = null;
    this.working = !reduced && (!!this.focus || works(this.state));
    this.less = reduced;
    const room = this.roomFor();
    if (!room) return this.end('display');
    const moved = room !== this.room;
    if (moved) {
      if (reduced && this.shown) return this.end('display');
      win.setBounds(room.bounds);
      this.last = null;
    }
    this.room = room;
    const on = this.ground.seat?.id, windows = survey.frames;
    const closed = on != null && !windows.some((w) => same(w.id, on)) && this.raw.exists?.(on) === false;
    if (reduced || this.working || this.approval || moved || this.trick?.until <= now) this.trick = null;
    let seat = this.ground.place({ room, windows, working: this.working, focus: this.focus, closed, less: reduced, now });
    if (!reduced && this.parked && !this.working) {
      seat = { ...floor(room), move: this.last ? 'hop' : 'place' };
      this.ground.seat = seat;
    }
    const state = this.approval ? 'asking' : this.hearing ? 'hearing' :
      this.state === 'ready' && this.feeling?.until > now ? this.feeling.state : this.state;
    const pointer = reduced ? null : this.focus || this.raw.cursor();
    if (pointer && (pointer.x !== this.previous?.x || pointer.y !== this.previous?.y)) {
      this.movedAt = now;
      this.previous = { x: pointer.x, y: pointer.y };
    }
    const scene = {
      x: seat.x, y: seat.y, room: room.id, floating: seat.kind === 'work', less: reduced, accent: this.accent,
      ...(this.trick && { trick: { name: this.trick.name, id: this.trick.id, left: room.left + 42, right: room.right - 42, bottom: room.bottom } }),
      look: reduced ? null : gaze(room, seat, pointer),
      state, doing: this.doing, parallel: !!this.parallel, speaking: !!ctx.speaker?.talking?.(),
    };
    const key = JSON.stringify(scene);
    const changedScene = this.last !== key;
    if (changedScene) {
      const bar = !this.shown && !reduced && ctx.windows().island?.getBounds?.();
      const launch = bar && { x: bar.x + bar.width / 2 - room.bounds.x, y: bar.y - room.bounds.y + 64 };
      const inside = launch && launch.x >= room.left && launch.x <= room.right && launch.y > 0 && launch.y < room.bottom;
      ctx.send(win, 'play:scene', { ...scene, move: this.last ? seat.move : 'place', ...(inside && { launch }) });
      this.last = key;
    }
    if (!this.visible) {
      win.showInactive();
      this.shown = this.visible = true;
      this.reason = '';
    }
    if (changedScene) this.tell();
  }

  hide(reason) {
    this.reason = reason;
    this.last = this.focus = this.trick = null;
    if (this.visible) {
      this.visible = false;
      this.win.hide();
      this.ctx.send(this.win, 'play:scene', null);
    }
    this.tell();
  }

  dispose() {
    this.closed = true;
    this.visible = false;
    this.cancel(this.timer);
    for (const off of this.cleanups) off();
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.system.dispose?.();
  }
}

module.exports = { Visit, TICK_MS, CHECK_MS, CLEAR_MS, READY_MS };
