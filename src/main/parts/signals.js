'use strict';
// What has a sound can be seen, and what is only to be seen can have a sound: a frame of light round every monitor for a
// timer, a question, an error and a job that is done, with words beside it, and five short sounds. It also keeps the
// see-through window on each monitor in which the numbers and the grid are drawn; see ./numbers.js and renderer/onscreen.js.
const LONG_MS = 8000; // a job that took longer than this may have been left alone
const IDLE_MS = 90e3; // with nothing to show the windows are let go

module.exports = (ctx) => {
  const { talk, agent, settings, screen, makeWindow, send, listen, FLOATING, onSettings, onQuit } = ctx;
  const wins = new Map(); // the id of a monitor -> { win, ready, queue, busy }
  let idle = 0, began = 0, asked = '';

  const look = () => ({ accent: settings.view().accent, look: settings.view().look });
  function forDisplay(d) {
    let w = wins.get(d.id);
    if (w && !w.win.isDestroyed()) return w.win.setBounds(boundsOf(d)), w;
    const win = makeWindow('onscreen', { ...FLOATING, ...boundsOf(d), title: 'Bob signs' });
    w = { win, ready: false, queue: [], up: new Set() };
    wins.set(d.id, w);
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setContentProtection(!settings.get('seen')); // he must not take his own numbers for something on the screen
    win.setIgnoreMouseEvents(true);
    listen(() => (win.isDestroyed() ? null : win), 'signs:ready', () => {
      w.ready = true;
      send(win, 'signs:look', look());
      w.queue.splice(0).forEach(([channel, data]) => send(win, channel, data));
    });
    win.once?.('closed', () => wins.get(d.id) === w && wins.delete(d.id));
    return w;
  }
  // One pixel short of the screen, or Windows takes it for a program in full screen.
  const boundsOf = ({ bounds: b }) => ({ x: b.x, y: b.y, width: b.width, height: b.height - 1 });
  function tell(w, channel, data) {
    w.ready ? send(w.win, channel, data) : w.queue.push([channel, data]);
    if (!w.win.isVisible?.()) w.win.showInactive();
    clearTimeout(idle);
    idle = setTimeout(rest, IDLE_MS);
    idle.unref?.();
  }
  function rest() {
    for (const [id, w] of wins) if (!w.up.size && !w.win.isDestroyed()) w.win.close(), wins.delete(id);
  }
  /** @param what 'numbers' | 'grid' */
  function show(d, what, data) {
    const w = forDisplay(d);
    w.up.add(what);
    tell(w, `signs:${what}`, data);
  }
  function clear(what) {
    for (const w of wins.values()) if (w.up.delete(what) || what === 'word') w.ready ? send(w.win, 'signs:clear', what) : (w.queue = w.queue.filter(([c]) => c !== `signs:${what}`));
  }
  const ring = (n) => wins.forEach((w) => w.up.has('numbers') && send(w.win, 'signs:ring', n));

  const LIT = { timer: 20000, question: 8000, error: 8000, done: 6000 };
  /** @param kind 'timer' | 'question' | 'error' | 'done' | 'heard' | 'muted' */
  function signal(kind, text = '', { force = false, only = '' } = {}) {
    const light = only !== 'sound' && (force || only || settings.get('flash')) && kind in LIT, sound = only !== 'light' && (force === 'sound' || only === 'sound' || (settings.get('signalSounds') && kind !== 'timer')) ? settings.get('voiceVolume') || 1 : 0; // a timer has bells of its own
    if (!light && !sound) return false;
    screen.getAllDisplays().forEach((d, i) => tell(forDisplay(d), 'signs:flash', { kind, text: light ? short(text) : '', ms: LIT[kind], light, sound: i ? 0 : sound })); // one of them makes the sound
    return true;
  }
  const short = (s) => (String(s).length > 140 ? `${String(s).slice(0, 138).trimEnd()}…` : String(s));

  // --- what happens ---------------------------------------------------------------
  talk.on('approval', (a) => a?.question && a.question !== asked ? signal('question', (asked = a.question)) : a || (asked = '', clear('word')));
  talk.on('caption', (c) => {
    if (c.kind === 'error') signal('error', c.text);
    else if (c.kind === 'ask') signal('question', c.text);
  });
  talk.on('state', (s) => {
    const works = ['acting', 'thinking', 'looking', 'yielding'].includes(s.state);
    if (works && !began) began = Date.now();
    if (!works) began = 0;
  });
  agent.on('finished', () => {
    const took = began ? Date.now() - began : 0;
    if (took > LONG_MS && agent.ended?.op !== 'ignore') signal('done', 'I’m done.');
  });
  let hearing = false;
  talk.on('hearing', (on) => {
    if (hearing && !on) signal('heard');
    hearing = !!on;
  });
  onSettings(() => wins.forEach((w) => w.ready && (send(w.win, 'signs:look', look()), w.win.setContentProtection(!settings.get('seen')))));
  onQuit(() => clearTimeout(idle));

  return { show, clear, ring, signal, muted: () => signal('muted'), timer: (titles) => signal('timer', titles.length ? `${titles.join(', ')}: it’s time.` : 'It’s time.'), stopped: () => clear('word'), wins };
};
