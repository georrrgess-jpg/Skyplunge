'use strict';
// The live view of the desktop. A hidden window keeps a continuous capture
// stream open, so "take a screenshot" just means "copy the newest frame".
const { screen, desktopCapturer, ipcMain, powerMonitor } = require('electron');
const { pictureSize, RULER } = require('./sight');

const REST_MS = 30e3; // nobody has looked for so long, and the live picture is closed: it costs work for as long as it is open
const paused = () => Object.assign(new Error('Desktop capture paused. Bring the window you want me to see to the front.'), { code: 'SCREEN_PAUSED' });
const dataUrl = (bytes) => {
  if (!bytes?.byteLength) throw new Error('empty screen image');
  const buffer = ArrayBuffer.isView(bytes) ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength) : Buffer.from(bytes);
  return `data:image/jpeg;base64,${buffer.toString('base64')}`;
};

class Screen {
  constructor() {
    this.pending = new Map();
    this.shots = new WeakMap();
    this.generation = 0;
    this.stream = 0;
    this.model = null;
    this.next = 1;
    this.chosen = null;
    ipcMain.on('capture:reply', (e, { id, ok, value }) => {
      if (!this.window || this.window.isDestroyed?.() || e.sender !== this.window.webContents) return; // the last picture may come while he closes
      const p = this.pending.get(id);
      if (!p) return;
      ok ? p.resolve(value) : p.reject(new Error(value));
    });
    // Even a brief lock invalidates an outstanding image, including after unlock.
    for (const [stop, start, flag] of [['lock-screen', 'unlock-screen', 'locked'], ['suspend', 'resume', 'asleep']]) {
      powerMonitor?.on?.(stop, () => { this[flag] = true; void this.release(); });
      powerMonitor?.on?.(start, () => { this[flag] = false; });
    }
  }

  /** The page that sees went down. It is on its way back, and nobody has to wait for an answer from the old one. */
  lost() {
    this.generation++;
    this.shots = new WeakMap();
    this.model = null;
    clearTimeout(this.tired);
    this.opening = this.live = null;
    for (const p of this.pending.values()) p.reject(paused());
    this.pending.clear();
  }

  attach(window) {
    if (this.window && this.window !== window) {
      this.lost();
      if (!this.window.isDestroyed?.()) this.window.webContents.send('capture:call', { id: 0, method: 'close', args: {} });
    }
    this.window = window;
  }

  // Sidekick uses a separate, explicitly requested single window picture.
  // A game gaining focus must also retire a previously warmed stream. Mark
  // in-flight replies stale even if focus has returned by the time they arrive.
  restricted(display, fresh = false) {
    if (this.locked || this.asleep || this.blocked?.()) return true;
    if (!this.covered) return false;
    if (display === null) return this.covered(null, fresh);
    const id = this.opening?.id ?? this.live;
    const target = display || (id == null ? this.current() : screen.getAllDisplays().find((d) => d.id === id));
    return !target || this.covered(this.physicalBounds(target), fresh);
  }

  check(generation = this.generation, display, fresh) {
    if (generation === this.generation && !this.restricted(display, fresh)) return;
    if (generation === this.generation) {
      if (this.live != null || this.opening) void this.release();
      else if (this.model) this.lost(); // a thumbnail can still be waiting for its first use
    }
    throw paused();
  }

  async call(method, args = {}, timeout = 6000, signal) {
    const generation = this.generation, stream = this.stream;
    const pixels = ['frame', 'jpeg', 'png', 'part', 'crop'].includes(method);
    signal?.throwIfAborted();
    if (method !== 'close') this.check(generation, undefined, pixels);
    const id = this.next++;
    let timer, abort;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`screen ${method} timed out`)), timeout);
        this.pending.set(id, { resolve, reject });
        if (signal) signal.addEventListener('abort', (abort = () => reject(signal.reason)), { once: true });
        this.window.webContents.send('capture:call', { id, method, args });
      });
    } finally {
      clearTimeout(timer);
      this.pending.delete(id);
      signal?.removeEventListener('abort', abort);
      if (method !== 'close') {
        this.check(generation, undefined, pixels);
        if (stream !== this.stream) throw paused();
      }
      signal?.throwIfAborted();
    }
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
    // Looking up one id needs no numbering, sorting or native monitor names.
    return (this.chosen != null && screen.getAllDisplays().find((d) => d.id === this.chosen)) || screen.getPrimaryDisplay();
  }

  physicalBounds(display) {
    if (process.platform === 'win32') return screen.dipToScreenRect(null, display.bounds);
    const { x, y, width, height } = display.bounds, s = display.scaleFactor;
    return { x: x * s, y: y * s, width: width * s, height: height * s };
  }

  // Some platforms omit display ids. Never take the picture of a display
  // positively identified as another one if the requested source went away.
  sourceFor(sources, display) {
    const exact = sources.find((s) => String(s.display_id) === String(display.id));
    if (exact) return exact;
    const fallback = sources[this.displays().findIndex((d) => d.id === display.id)];
    if (fallback?.display_id) throw paused();
    return fallback;
  }

  /** Closed when there is nothing to see it for. Whoever begins to speak has it open again before they are done. */
  tire() {
    clearTimeout(this.tired);
    this.tired = setTimeout(() => (this.busy?.() ? this.tire() : this.release()), REST_MS);
    this.tired.unref?.();
  }

  async ensure(display = this.current()) {
    this.check(this.generation, display);
    this.tire();
    if (this.live === display.id) return;
    if (this.opening?.id === display.id) return this.opening.promise;
    const generation = this.generation, stream = ++this.stream;
    this.live = null;
    const promise = (async () => {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      this.check(generation, display, true);
      if (stream !== this.stream) throw paused();
      const source = this.sourceFor(sources, display);
      if (!source) throw new Error('no screen to capture');
      const p = this.physicalBounds(display);
      await this.call('open', { sourceId: source.id, width: p.width, height: p.height });
      this.check(generation);
      if (stream !== this.stream) throw paused();
      this.live = display.id;
    })();
    this.opening = { id: display.id, promise };
    try {
      await promise;
    } finally {
      if (this.opening?.promise === promise) this.opening = null;
    }
  }

  async release() {
    this.lost();
    if (this.window && !this.window.isDestroyed()) await this.call('close').catch(() => {});
  }

  target(display) {
    const p = this.physicalBounds(display);
    return { ...pictureSize(p.width, p.height), bounds: p };
  }

  /** Ordinary callers get a JPEG as always. The agent first compares the two grey copies. */
  async grab({ defer = false, signal } = {}) {
    signal?.throwIfAborted();
    const generation = this.generation;
    const display = this.current();
    const { w, h, bounds } = this.target(display);
    const all = this.displays();
    const shot = { w, h, bounds, displayId: display.id, index: all.findIndex((d) => d.id === display.id) + 1, screens: all.length };
    const source = { generation, defer, sender: this.window?.webContents, displayId: display.id };
    if (defer) {
      // Bound native-image storage even if a caller keeps older shot metadata.
      if (this.model) this.model.still = null;
      this.model = source;
    }
    try {
      await this.ensure(display);
      this.check(generation);
      if (this.live !== display.id || this.current().id !== display.id || (defer && source !== this.model)) throw paused();
      source.stream = this.stream;
      const { bytes, look, plain, frame, ready } = await this.call('frame', { w, h, defer }, 6000, signal);
      if (defer && !bytes && !(Number.isSafeInteger(frame) && frame > 0)) throw new Error('missing screen frame');
      if (!defer || bytes) shot.dataUrl = dataUrl(bytes);
      source.frame = frame;
      Object.assign(shot, { look, plain, frame, ready });
    } catch (e) {
      signal?.throwIfAborted();
      this.check(generation);
      if (e.code === 'SCREEN_PAUSED' || this.current().id !== display.id || (defer && source !== this.model) ||
          (source.stream && (source.stream !== this.stream || this.live !== display.id))) throw paused();
      console.error('Live capture failed, using a still:', e.message);
      this.live = null;
      const image = await this.still(display, w, h);
      signal?.throwIfAborted();
      source.stream = null;
      if (defer) source.still = image;
      else shot.dataUrl = dataUrl(image.toJPEG(82));
    }
    this.shots.set(shot, source);
    this.checkShot(shot);
    return shot;
  }

  // Renderer frame numbers can start over on a reload. They are meaningful only
  // for the very shot, stream, display and capture page that supplied them.
  checkShot(shot, fresh = false) {
    const source = this.shots.get(shot);
    const display = this.current();
    this.check(source?.generation, display, fresh);
    if (!source || this.window?.isDestroyed?.() || source.sender !== this.window?.webContents ||
        source.displayId !== shot.displayId || source.displayId !== display.id ||
        (source.stream && (source.stream !== this.stream || this.live !== source.displayId))) throw paused();
    if (source.frame !== shot.frame || (source.defer && source !== this.model)) throw new Error('that frame is gone');
    return source;
  }

  /** Encode only the original frame. Never repair a missing frame with a different screenshot. */
  async image(shot, signal) {
    signal?.throwIfAborted();
    const source = this.checkShot(shot, !!shot.dataUrl || !shot.frame);
    if (shot.dataUrl) return shot.dataUrl;
    if (source.still) {
      shot.dataUrl = dataUrl(source.still.toJPEG(82));
      source.still = null;
      return shot.dataUrl;
    }
    try {
      const bytes = await (source.encoding ||= this.call('jpeg', { frame: source.frame }, 6000, signal));
      signal?.throwIfAborted();
      this.checkShot(shot);
      return (shot.dataUrl ||= dataUrl(bytes));
    } finally {
      source.encoding = null;
    }
  }

  /** Only the small grey copy, to see whether anything changed. It goes with the `plain` of a grab(): its `look` is made in two steps and is never quite the same. Undefined when there is no live view. */
  async look({ calm = false } = {}) {
    try {
      await this.ensure();
      return await this.call('look', { calm });
    } catch {
      return undefined;
    }
  }

  async still(display = this.current(), w, h) {
    const generation = this.generation;
    this.check(generation, null, true);
    const p = this.physicalBounds(display);
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: w || p.width, height: h || p.height } });
    this.check(generation, null, true);
    const source = this.sourceFor(sources, display);
    if (!source || source.thumbnail.isEmpty()) throw new Error('I get no picture of your screen right now. It may be locked, or another account is in front. Try again in a moment.');
    return source.thumbnail;
  }

  /** Full-resolution PNG for "take a screenshot". */
  async full() {
    const generation = this.generation;
    try {
      await this.ensure();
      this.check(generation);
      return Buffer.from(await this.call('png'));
    } catch (e) {
      this.check(generation);
      if (e.code === 'SCREEN_PAUSED') throw e;
      return (await this.still()).toPNG();
    }
  }

  async crop(shot, { x, y, w, h }) {
    const bytes = await this.call('crop', { x: x / shot.w, y: y / shot.h, w: w / shot.w, h: h / shot.h });
    return dataUrl(bytes);
  }

  /** A part of the picture that `shot` is, cut from the very same frame. */
  async part(shot, { x, y, w, h }, signal) {
    const { frame } = this.checkShot(shot);
    const bytes = await this.call('part', { frame, x, y, w, h, ...RULER }, 1500, signal);
    signal?.throwIfAborted();
    this.checkShot(shot);
    return dataUrl(bytes);
  }

  /** For what nobody waits for an answer to. */
  tell(method, args = {}) {
    if (this.live && this.restricted()) return;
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

  /** A grey sample now may save another wait for the screen to settle. */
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
