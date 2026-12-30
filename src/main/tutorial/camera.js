'use strict';
// The pictures for a tutorial: the screen at the very moment a button goes down. What is nobody's business is
// not in them: a private window or a password manager in front takes no picture at all, and one that can be seen
// beside other windows is covered before the picture goes anywhere.
const { offLimits } = require('../text/selected');
const { isBrowser } = require('../apps');
const { bare } = require('../spaces/history');

const WIDTH = 1920, QUALITY = 88; // of what is kept

/** What is left of rectangle `a` once `b` lies on it: up to four pieces. */
function without(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x1 >= x2 || y1 >= y2) return [a];
  return [
    { x: a.x, y: a.y, w: a.w, h: y1 - a.y }, { x: a.x, y: y2, w: a.w, h: a.y + a.h - y2 },
    { x: a.x, y: y1, w: x1 - a.x, h: y2 - y1 }, { x: x2, y: y1, w: a.x + a.w - x2, h: y2 - y1 },
  ].filter((r) => r.w > 0 && r.h > 0);
}

/** A rectangle on the screen as parts of a picture of `bounds`, or null when it is not on it. */
function part(r, b) {
  const x1 = Math.max(0, (r.x - b.x) / b.width), y1 = Math.max(0, (r.y - b.y) / b.height);
  const x2 = Math.min(1, (r.x + r.w - b.x) / b.width), y2 = Math.min(1, (r.y + r.h - b.y) / b.height);
  return x2 > x1 && y2 > y1 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null;
}

/** Paints over a part of a picture, four bytes to a pixel, in the colour of what is around it. Nothing of what was there is left. */
function cover(bits, w, h, { x, y, w: rw, h: rh }) {
  const x1 = Math.max(0, Math.floor(x * w)), y1 = Math.max(0, Math.floor(y * h)), x2 = Math.min(w, Math.ceil((x + rw) * w)), y2 = Math.min(h, Math.ceil((y + rh) * h));
  if (x2 <= x1 || y2 <= y1) return bits;
  const sum = [0, 0, 0];
  let n = 0;
  const count = (px, py) => {
    if (px < 0 || py < 0 || px >= w || py >= h) return;
    const i = (py * w + px) * 4;
    for (let c = 0; c < 3; c++) sum[c] += bits[i + c];
    n++;
  };
  for (let px = x1; px < x2; px += 3) count(px, y1 - 2), count(px, y2 + 1);
  for (let py = y1; py < y2; py += 3) count(x1 - 2, py), count(x2 + 1, py);
  // A shade off, so that one sees that something is covered there.
  const tone = sum.map((s) => (n ? s / n : 128)), shade = (tone[0] + tone[1] + tone[2]) / 3 > 110 ? 0.86 : 1.5;
  const line = Buffer.alloc((x2 - x1) * 4, Buffer.from([...tone.map((v) => Math.min(255, Math.round(v * shade + (shade > 1 ? 14 : 0)))), 255]));
  for (let py = y1; py < y2; py++) line.copy(bits, (py * w + x1) * 4);
  return bits;
}

class Camera {
  /** @param deps { eyes, input, uia, nativeImage } */
  constructor(deps) {
    Object.assign(this, deps);
    this.reset();
  }

  reset() {
    this.hidden = new Set(); // private windows of a browser whose title does not say so
    this.asked = new Map(); // window to { title, open, done: the answer that is still to come }
  }

  /** A browser says it only when it is asked, and is asked again with each other page: one that has only just opened may not have had its sign yet. */
  meet(w) {
    if (!w || !isBrowser(w) || this.hidden.has(w.id) || !this.uia.address) return;
    const title = bare(w.title || ''), was = this.asked.get(w.id);
    if (was?.title === title) return;
    const { hidden, asked } = this, now = { title, open: false };
    const ask = () => Promise.resolve().then(() => this.uia.address(w.id, this.input.windowInfo(w.id))).catch(() => null);
    now.done = Promise.resolve(was?.done).then(async () => {
      now.open = !!was?.open;
      if (asked.get(w.id) !== now || hidden.has(w.id)) return; // the page is another one by now, and that one is asked about
      const r = (await ask()) || (await ask());
      // One that does not answer, twice, counts as private, unless it has said before that it is not.
      if (r ? r.hidden !== false : !now.open) hidden.add(w.id);
      else if (r) now.open = true;
    });
    asked.set(w.id, now);
  }
  known() {
    return Promise.all([...this.asked.values()].map((a) => a.done));
  }
  isShut(w) {
    return !!w && (offLimits(w) || this.hidden.has(w.id));
  }

  display(x, y) {
    if (!Number.isFinite(x)) return this.eyes.current();
    return this.eyes.displays().find((d) => {
      const b = this.eyes.physicalBounds(d);
      return x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height;
    }) || this.eyes.current();
  }

  /** The pointer has stopped here, so the next press is likely to be on this screen. */
  ready(x, y) {
    this.eyes.turnTo(this.display(x, y).id);
    this.eyes.ensure().catch(() => {});
  }

  /** Looks now, and is developed later. @returns { front, bounds, windows, png: a promise }, or null when it is nobody's business */
  take(x, y) {
    const windows = this.input.listWindows().filter((w) => !w.minimized), front = windows.find((w) => w.front) || this.input.front();
    if (this.isShut(front)) return null;
    for (const w of windows) this.meet(w); // a private window beside it says so only when asked, and is painted over then
    this.ready(x, y);
    const png = this.eyes.full().catch(() => null); // first of all: it must be the screen of this moment
    const area = (w) => this.input.frame?.(w.id) || this.input.area(w.id);
    return {
      png, front: front?.id, title: front?.title || '',
      bounds: this.eyes.physicalBounds(this.eyes.current()), windows: windows.map((w) => ({ id: w.id, title: w.title, exe: w.exe, area: area(w) })),
    };
  }

  /** The parts of private windows that can be seen in it, as they lie on the screen: the one in front comes first. */
  seen({ windows }) {
    const out = [];
    windows.forEach((w, i) => {
      if (!w.area || !this.isShut(w)) return;
      let left = [w.area];
      for (const over of windows.slice(0, i)) if (over.area) left = left.flatMap((r) => without(r, over.area));
      out.push(...left);
    });
    return out;
  }

  /** @param covers rectangles on the screen that must not be seen  @returns { jpeg, w, h } or null */
  async develop(shot, covers = []) {
    const png = shot && !this.hidden.has(shot.front) && (await shot.png);
    if (!png) return null;
    const parts = [...this.seen(shot), ...covers].map((r) => part(r, shot.bounds)).filter(Boolean);
    return this.painted(this.nativeImage.createFromBuffer(png), parts);
  }

  painted(image, parts) {
    if (image.isEmpty()) return null;
    const small = image.getSize().width > WIDTH ? image.resize({ width: WIDTH, quality: 'best' }) : image, { width: w, height: h } = small.getSize();
    if (!parts.length) return { jpeg: small.toJPEG(QUALITY), w, h };
    const bits = small.toBitmap();
    for (const p of parts) cover(bits, w, h, p);
    return { jpeg: this.nativeImage.createFromBitmap(bits, { width: w, height: h }).toJPEG(QUALITY), w, h };
  }
}

module.exports = { Camera, cover, part, without };
