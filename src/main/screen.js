'use strict';
// The live view of the desktop. A hidden window keeps a continuous capture
// stream open, so "take a screenshot" just means "copy the newest frame".
const { screen, desktopCapturer, ipcMain } = require('electron');
const { pictureSize, RULER } = require('./sight');

const REST_MS = 30e3; // nobody has looked for so long, and the live picture is closed: it costs work for as long as it is open

class Screen {
  constructor() {
    this.pending = new Map();
    this.next = 1;
    this.chosen = null;
    ipcMain.on('capture:reply', (e, { id, ok, value }) => {
      if (e.sender !== this.window?.webContents) return;
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      clearTimeout(p.timer);
      ok ? p.resolve(value) : p.reject(new Error(value));
    });
  }

  /** The page that sees went down. It is on its way back, and nobody has to wait for an answer from the old one. */
  lost() {
    this.live = null;
    for (const p of this.pending.values()) clearTimeout(p.timer), p.reject(new Error('the live picture is gone for a moment'));
    this.pending.clear();
  }

  attach(window) {
    this.window = window;
  }

  call(method, args = {}, timeout = 6000) {
    return new Promise((resolve, reject) => {
      const id = this.next++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`screen ${method} timed out`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.window.webContents.send('capture:call', { id, method, args });
    });
  }

  displays() {
    return screen.getAllDisplays().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y);
  }

  use(index) {
    const all = this.displays();
    if (!all[index - 1]) throw new Error(`there are ${all.length} monitors`);
    this.chosen = all[index - 1].id;
  }

  /** Looks at the monitor with this id. @returns false when it does already, or there is none */
  turnTo(id) {
    const to = this.displays().find((d) => String(d.id) === String(id));
    if (!to || to.id === this.current().id) return false;
    this.chosen = to.id;
    return true;
  }

  /** Called when the user starts a request: look where they are working. */
  followCursor() {
    this.chosen = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id;
  }

  current() {
    const all = this.displays();
    return all.find((d) => d.id === this.chosen) || screen.getPrimaryDisplay();
  }

  physicalBounds(display) {
    if (process.platform === 'win32') return screen.dipToScreenRect(null, display.bounds);
    const { x, y, width, height } = display.bounds, s = display.scaleFactor;
    return { x: x * s, y: y * s, width: width * s, height: height * s };
  }

  /** Closed when there is nothing to see it for. Whoever begins to speak has it open again before they are done. */
  tire() {
    clearTimeout(this.tired);
    this.tired = setTimeout(() => (this.busy?.() ? this.tire() : this.release()), REST_MS);
    this.tired.unref?.();
  }

  async ensure(display = this.current()) {
    this.tire();
    if (this.live === display.id) return;
    if (this.opening?.id === display.id) return this.opening.promise;
    const promise = (async () => {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      const source = sources.find((s) => s.display_id === String(display.id)) || sources[Math.max(0, this.displays().findIndex((d) => d.id === display.id))] || sources[0];
      if (!source) throw new Error('no screen to capture');
      const p = this.physicalBounds(display);
      await this.call('open', { sourceId: source.id, width: p.width, height: p.height });
      this.live = display.id;
    })();
    this.opening = { id: display.id, promise };
    try {
      await promise;
    } finally {
      this.opening = null;
    }
  }

  async release() {
    clearTimeout(this.tired);
    this.live = null;
    if (this.window && !this.window.isDestroyed()) await this.call('close').catch(() => {});
  }

  target(display) {
    const p = this.physicalBounds(display);
    return { ...pictureSize(p.width, p.height), bounds: p };
  }

  async grab() {
    const display = this.current();
    const { w, h, bounds } = this.target(display);
    const all = this.displays();
    const base = { w, h, bounds, displayId: display.id, index: all.findIndex((d) => d.id === display.id) + 1, screens: all.length };
    try {
      await this.ensure(display);
      const { bytes, look, plain, frame, ready } = await this.call('frame', { w, h });
      return { ...base, look, plain, frame, ready, dataUrl: `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}` };
    } catch (e) {
      console.error('Live capture failed, using a still:', e.message);
      this.live = null;
      const image = await this.still(display, w, h);
      return { ...base, dataUrl: `data:image/jpeg;base64,${image.toJPEG(82).toString('base64')}` };
    }
  }

  /** Only the small grey copy, to see whether anything changed. It goes with the `plain` of a grab(): its `look` is made in two steps and is never quite the same. Undefined when there is no live view. */
  async look({ calm = false } = {}) {
    await this.ensure().catch(() => {});
    return this.call('look', { calm }).catch(() => undefined);
  }

  async still(display = this.current(), w, h) {
    const p = this.physicalBounds(display);
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w || p.width, height: h || p.height } });
    const source = sources.find((s) => s.display_id === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty()) throw new Error('I get no picture of your screen right now. It may be locked, or another account is in front. Try again in a moment.');
    return source.thumbnail;
  }

  /** Full-resolution PNG for "take a screenshot". */
  async full() {
    try {
      await this.ensure();
      return Buffer.from(await this.call('png'));
    } catch {
      return (await this.still()).toPNG();
    }
  }

  async crop(shot, { x, y, w, h }) {
    const bytes = await this.call('crop', { x: x / shot.w, y: y / shot.h, w: w / shot.w, h: h / shot.h });
    return `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`;
  }

  /** A part of the picture that `shot` is, cut from the very same frame. */
  async part(shot, { x, y, w, h }) {
    const bytes = await this.call('part', { frame: shot.frame, x, y, w, h, ...RULER }, 1500);
    return `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`;
  }

  /** For what nobody waits for an answer to. */
  tell(method, args = {}) {
    if (this.live && this.window && !this.window.isDestroyed?.()) this.window.webContents.send('capture:call', { id: 0, method, args });
  }

  /** Something is about to be done: what it changes counts, also when that comes before anybody waits for it. @param at the point that is clicked */
  mark(at = null) {
    const b = at && this.physicalBounds(this.current()), x = at && (at.x - b.x) / b.width, y = at && (at.y - b.y) / b.height;
    this.tell('mark', { at: at && x >= 0 && y >= 0 && x < 1 && y < 1 ? { x, y } : null });
  }

  /** Nobody does anything for the next moment, so whatever moves does so by itself: a film, an advertisement. */
  watch() {
    this.tell('watch');
  }

  /** A picture is wanted in a moment. If the screen still looks the same by then, it is there at once. */
  prepare() {
    const { w, h } = this.target(this.current());
    this.tell('ready', { w, h });
  }

  /** Resolves once the picture stops changing, instead of sleeping a fixed time. */
  async settle(options) {
    await this.ensure().catch(() => {});
    const moved = await this.call('settle', options, (options.max || 1000) + 1500).catch(() => undefined);
    // Things were done and nothing at all has changed, twice in a row: it may be the picture that stands still.
    if (moved) this.frozen = 0;
    else if (options.expectChange && moved === false && (this.frozen = (this.frozen || 0) + 1) > 1) {
      this.frozen = 0;
      this.live = null;
    }
    return moved;
  }

  toPhysical(shot, x, y) {
    const b = shot.bounds;
    return {
      x: Math.min(b.x + b.width - 1, b.x + ((x + 0.5) / shot.w) * b.width),
      y: Math.min(b.y + b.height - 1, b.y + ((y + 0.5) / shot.h) * b.height),
    };
  }
}

module.exports = { Screen };
