'use strict';
// Only simulated signals. This uses Desk's real coordinate and window helpers,
// but supplies every physical coordinate, app and camera/sharing indicator.
const EventEmitter = require('node:events');
const { Monitors } = require('../src/main/desk/monitors');
const { Mover } = require('../src/main/desk/mover');
const install = require('../src/main/parts/play');

const display = (id, x, y, width, height, scaleFactor = 1) => ({
  id, scaleFactor, bounds: { x, y, width, height }, workArea: { x, y, width, height: height - 40 },
});
const word = (props) => ({
  id: 7, exe: 'winword', title: 'Private note - Word', front: true, minimized: false,
  frame: { x: 140, y: 160, w: 680, h: 460 }, ...props,
});
function timer() {
  let time = 100000, id = 0;
  const pending = new Map();
  return {
    now: () => time, count: () => pending.size,
    later(fn, delay) { pending.set(++id, { fn, at: time + delay }); return id; },
    cancel(handle) { pending.delete(handle); },
    pass(ms) {
      const end = time + ms;
      for (;;) {
        const next = [...pending].sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next || next[1].at > end) break;
        pending.delete(next[0]);
        time = next[1].at;
        next[1].fn();
      }
      time = end;
    },
  };
}

/** @param dice what chance says, 0 to 1 @param sees the page tells that he was painted as soon as his window is shown */
function rig({ realTime = false, desktop = {}, creating, sending, dice = 0.1, sees = true } = {}) {
  const clock = timer(), calls = [], sends = [], ipc = {}, pages = {}, events = [], quit = [];
  const desk = {
    windows: [word()], pointer: { x: 430, y: 265 }, displays: [display(1, 0, 0, 1440, 900)], extra: [],
    scans: 0, looks: 0, reads: 0, disposed: 0, less: false, presenting: false, screen: [], talking: [], ...desktop,
  };
  const winBy = (id) => desk.windows.find((w) => w.id === id);
  const raw = {
    foreground: () => desk.foreground ?? desk.windows.find((w) => w.front)?.id ?? 0,
    listWindows: () => (++desk.reads, desk.windows.map(({ frame, ...w }) => w)),
    frame: (id) => (winBy(id) || desk.extra.find((w) => w.id === id))?.frame, exists: (id) => !!winBy(id) || !!desk.alive,
    area: (id) => winBy(id)?.area || winBy(id)?.frame,
    cursor: () => (++desk.looks, desk.pointer),
    inputStamp: () => 1, inputAge: () => desk.idle ?? 60000,
  };
  const input = Object.assign(new EventEmitter(), { raw }, raw);
  const system = () => ({
    status() {
      desk.scans++;
      if (desk.error) throw Error('failed to read desktop');
      return { presenting: desk.presenting, exclusive: !!desk.exclusive, controlled: !!desk.controlled, screen: desk.screen, talking: desk.talking, less: desk.less };
    },
    info: (id) => ({ className: winBy(id)?.className, caption: winBy(id)?.caption ?? true, maximized: !!winBy(id)?.maximized, over: !!winBy(id)?.over }),
    extra: () => desk.extra, caret: () => desk.caret || null,
    dispose: () => desk.disposed++,
  });
  const screen = Object.assign(new EventEmitter(), {
    getAllDisplays: () => desk.displays, getPrimaryDisplay: () => desk.displays[0],
    dipToScreenRect: (_, r) => {
      const d = desk.displays.find((m) => m.bounds === r || m.workArea === r);
      const s = d.scaleFactor;
      return { x: d.realX ?? r.x * s, y: d.realY ?? r.y * s, width: r.width * s, height: r.height * s };
    },
  });
  const agent = new EventEmitter(), doing = new EventEmitter(), power = new EventEmitter();
  const talk = Object.assign(new EventEmitter(), { active: true, state: 'ready', agent, use(skill) { this.skill = skill; } });
  const settings = { get: (k) => ({ accent: '#FFB020', motion: desk.setting || 'auto', seen: !!desk.seen })[k] };
  const monitors = new Monitors({ screen, input, settings, isWin: true });
  const island = {}, captions = []; // his bar has no place of its own unless a test gives it one

  talk.on('caption', (c) => captions.push(c));
  const made = [];
  let updated;
  const ctx = {
    home: { page: (name, handlers) => (pages[name] = handlers), tell: (name, state) => events.push(state) },
    talk, agent, speaker: { talking: () => !!desk.speaking }, settings, screen, input, electron: { powerMonitor: power },
    parts: { desk: { monitors, mover: new Mover({ input, monitors }) }, doing: { doing }, sidekick: { isGame: (w) => w.exe === 'example-game' } },
    isWin: true, FLOATING: { transparent: true, focusable: false, skipTaskbar: true, frame: false },
    makeWindow(name, options) {
      const win = Object.assign(new EventEmitter(), {
        name, options, webContents: new EventEmitter(), visible: false, bounds: options, protected: true,
        setIgnoreMouseEvents(v) { calls.push(['pass', v]); },
        setContentProtection(v) { if (desk.unprotected) throw Error('not on this version of Windows'); calls.push(['protected', v]); },
        setAlwaysOnTop(v, ...level) { calls.push(['top', v, ...level]); },
        showInactive() { calls.push(['showInactive']); this.visible = !desk.unseen; if (sees) later(() => this.destroyed || ipc['play:shown']?.(true)); },
        isVisible() { return this.visible; },
        setBounds(b) { calls.push(['bounds', b]); this.bounds = b; },
        hide() { calls.push(['hide']); this.visible = false; },
        destroy() { calls.push(['destroy']); this.destroyed = true; this.visible = false; this.emit('closed'); },
        isDestroyed() { return !!this.destroyed; },
      });
      made.push(win);
      creating?.(win);
      return win;
    },
    windows: () => ({ island }),
    send: (win, channel, data) => { sends.push([channel, data]); sending?.(win, channel, data); },
    listen: (which, name, fn) => { ipc[name] = (data) => which() && fn(data); },
    onSettings: (fn) => (updated = fn), onQuit: (fn) => quit.push(fn),
  };
  const later = (fn) => (realTime ? setImmediate(fn) : clock.later(fn, 1));
  const api = install(ctx, { system, clock: realTime ? { random: () => dice } : { ...clock, random: () => dice } });
  const scene = () => sends.findLast(([ch]) => ch === 'play:scene')?.[1];
  return {
    api, ctx, made, calls, desk, sends, captions, ipc, events, page: pages.play, clock, talk, input, power, screen, doing,
    settings: (v) => updated(v), quit: () => quit.forEach((fn) => fn()),
    receive: (name) => sends.filter(([ch]) => ch === name).map(([, data]) => data),
    scene, touch: (kind, more) => (ipc['play:touch']({ kind, ...more }), clock.pass(1)), said: () => captions.at(-1)?.text,
    request: (text = 'come out and play', source = 'typed') => talk.play.match(text)?.run(source),
    ready: (less = false) => ipc['play:ready'](less),
    /** Out, seen, and the show at the beginning is over. */
    settled(text = 'come out and play', source = 'typed') {
      talk.play.match(text).run(source);
      ipc['play:ready'](false);
      for (let i = 0; i < 200 && scene()?.trick; i++) clock.pass(100);
    },
  };
}

module.exports = { rig, display, word };
