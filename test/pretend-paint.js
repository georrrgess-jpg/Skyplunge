'use strict';
// A Paint to practise on, in the two makes that people have: the ribbon of Windows 10 and the newer one of Windows 11.
// It has what matters to a hand: tools, a list or a slider of sizes, a dialog for colours and one for the size of the
// sheet, undo, fills that run out through a gap, and points that get lost when a line comes too quickly.
const { SWATCHES } = require('../src/main/art/hand');

const W = 1280, H = 800, PAINT = 71, DIALOG = 72;
const SQUARE = 18, STEP = 22;
// A ribbon Paint as it came up on a real Windows of 1024 by 768, not maximised: every number is from that machine. Its
// sheet is higher than the window, so there is a scrollbar, and the arrow of that lies right under the ribbon.
const REAL = { screen: { w: 1024, h: 768 }, small: { x: 110, y: 76, w: 803, h: 606 }, large: { x: 0, y: 23, w: 1024, h: 705 }, sheet: { w: 614, h: 460 }, top: 148, foot: 24, bar: 17 };
const [BUTTON, EDIT, ITEM, RADIO, SLIDER, WORDS, SPLIT] = [50000, 50004, 50007, 50013, 50015, 50020, 50031];

class PretendPaint {
  /**
   * @param make 'ribbon' | 'new' @param cuts it loses corners when a line is drawn quickly @param offset lines land so far beside the mouse
   * @param real a window of its true size on a small screen, with scrollbars @param status false: the bar below does not say how large the sheet is @param fixed it can't be maximised
   * @param sticks its lists stay open after a press on what is in them, and have the keyboard: the next press anywhere only closes them
   * @param drops share of the lines that never arrive @param custom false: the dialog for colours does not open @param inside its dialogs are part of the window
   */
  constructor({ make = 'ribbon', cuts = false, offset = [0, 0], drops = 0, custom = true, dirty = false, zoom = 100, sheet = { w: 700, h: 420 }, tool = 'brush', named = make === 'new', inside = false, real = false, status = true, fixed = false, area = null, scale = 1, sticks = false } = {}) {
    Object.assign(this, { make, cuts, offset, drops, custom, zoom, tool, named, inside, status, fixed, scale, sticks });
    const larger = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'object' ? larger(v) : Math.round(v * scale)]));
    this.real = real && larger(REAL);
    this.screen = this.real ? this.real.screen : { w: W, h: H };
    if (this.real) sheet = arguments[0].sheet || this.real.sheet;
    this.at = this.real ? { ...(area || this.real.small) } : { x: 0, y: 0 };
    this.sizes = { brush: 5, pencil: 1, eraser: 8 };
    this.rgb = [0, 0, 0];
    this.slots = [];
    this.undo = [];
    this.open = true;
    this.list = '';
    this.dialog = null;
    this.title = 'Untitled - Paint';
    this.seen = { lines: 0, fills: 0, floods: 0, dialogs: 0, undone: 0, clicks: 0, keys: [] };
    this.paper(sheet.w, sheet.h);
    if (dirty) this.line([{ x: 20, y: 20 }, { x: 300, y: 200 }], 12, [200, 0, 0]);
  }

  paper(w, h) {
    const was = this.sheet;
    this.sheet = { w, h, data: new Uint8Array(w * h * 3).fill(255) };
    if (was) for (let y = 0; y < Math.min(h, was.h); y++) for (let x = 0; x < Math.min(w, was.w); x++) for (let c = 0; c < 3; c++) this.sheet.data[(y * w + x) * 3 + c] = was.data[(y * was.w + x) * 3 + c];
  }
  get k() { return this.zoom / 100; }
  /** Where the sheet lies on the screen. */
  get place() {
    const w = Math.round(this.sheet.w * this.k), h = Math.round(this.sheet.h * this.k);
    if (this.real) return { x: this.at.x + 6, y: this.at.y + this.real.top + 5, w, h };
    if (this.make === 'ribbon') return { x: this.at.x + 5, y: this.at.y + 146, w, h };
    return { x: this.at.x + 60 + Math.max(0, Math.round((W - 60 - w) / 2)), y: this.at.y + 134 + Math.max(0, Math.round((620 - h) / 2)), w, h };
  }

  /** What of the inside of the window the sheet can be seen in, without the scrollbars that a larger one brings. */
  get view() {
    if (!this.real) return { x: this.at.x, y: this.at.y, w: W, h: 760 };
    const { x, y } = this.at, k = this.k, wide = this.sheet.w * k + 14, high = this.sheet.h * k + 14, { top, foot, bar } = this.real, all = { w: this.at.w, h: this.at.h - top - foot };
    const down = high > all.h, across = wide > all.w - (down ? bar : 0);
    return { x, y: y + top, w: all.w - (down ? bar : 0), h: all.h - (across ? bar : 0), down, across };
  }
  maximise() { if (this.real && !this.fixed) this.at = { ...this.real.large }; }

  // ------------------------------------------------------------------ what is there ---
  tools() {
    const { x, y } = this.at, at = (name, type, u, v, w, h, more = {}) => ({ name, type, x: x + u, y: y + v, w, h, value: '', selected: null, off: false, front: false, ...more });
    if (this.real) {
      const { scale: s } = this, right = this.at.w / s, foot = this.at.h / s - 12, seen = this.view, v = { ...seen, w: seen.w / s, h: seen.h / s };
      return [
        at('File tab', BUTTON, 28, 12, 56, 24), at('Minimize the Ribbon', BUTTON, right - 40, 12, 24, 22), at('Help', BUTTON, right - 14, 12, 22, 22), at('Paste', SPLIT, 26, 92, 42, 66),
        at('Pencil', BUTTON, 176, 78, 23, 22), at('Fill with color', BUTTON, 199, 78, 24, 22), at('Eraser', BUTTON, 176, 107, 23, 22), at('Brushes', SPLIT, 267, 78, 46, 38), at('Brushes', BUTTON, 267, 110, 46, 26),
        at('Size', SPLIT, 405, 92, 42, 66), at('Color 1', BUTTON, 458, 92, 42, 66), at('Color 2', BUTTON, 500, 92, 42, 66), at('Edit colors', BUTTON, 762, 92, 42, 66),
        ...(v.down ? [at('Line up', BUTTON, right - 9, REAL.top + 9, 17, 17), at('Page down', BUTTON, right - 9, REAL.top + v.h - 60, 17, 80), at('Line down', BUTTON, right - 9, REAL.top + v.h - 9, 17, 17)] : []),
        ...(v.across ? [at('Column left', BUTTON, 9, REAL.top + v.h + 9, 17, 17), at('Column right', BUTTON, v.w - 9, REAL.top + v.h + 9, 17, 17)] : []),
        at('Zoom out', BUTTON, right - 150, foot, 16, 16), at('Zoom slider', SLIDER, right - 92, foot, 100, 22), at('Zoom in', BUTTON, right - 32, foot, 16, 16),
        ...(this.status ? [at(`${this.zoom}%`, WORDS, right - 180, foot, 36, 16), at(`${this.sheet.w} × ${this.sheet.h}px`, WORDS, 340, foot, 110, 16)] : []),
      ].map((r) => ({ ...r, x: this.at.x + (r.x - this.at.x) * s, y: this.at.y + (r.y - this.at.y) * s, w: r.w * s, h: r.h * s }));
    }
    if (this.make === 'ribbon') {
      return [
        at('File tab', BUTTON, 28, 42, 56, 24), at('Home', 50019, 86, 42, 56, 24), at('Minimize the Ribbon', BUTTON, 1230, 42, 24, 22), at('Paste', SPLIT, 26, 96, 44, 66), at('Select', SPLIT, 100, 96, 50, 66),
        at('Pencil', BUTTON, 246, 74, 24, 22), at('Fill with color', BUTTON, 270, 74, 24, 22), at('Text', BUTTON, 294, 74, 24, 22), at('Eraser', BUTTON, 246, 98, 24, 22),
        at('Brushes', SPLIT, 346, 96, 50, 66), at('Brushes', BUTTON, 346, 80, 50, 34), at('Shapes', SPLIT, 420, 96, 50, 66), at('Size', SPLIT, 520, 96, 42, 66),
        at('Color 1', BUTTON, 568, 96, 42, 66), at('Color 2', BUTTON, 612, 96, 42, 66), at('Edit colors', BUTTON, 890, 96, 50, 66),
        at('Zoom out', BUTTON, 1060, 744, 18, 18), at('Zoom slider', SLIDER, 1140, 744, 130, 18, { value: String(this.zoom) }), at('Zoom in', BUTTON, 1220, 744, 18, 18),
        at(`${this.zoom}%`, WORDS, 1030, 744, 36, 16), at(`${this.sheet.w} × ${this.sheet.h}px`, WORDS, 560, 744, 110, 16),
      ];
    }
    return [
      at('File', 50011, 30, 42, 40, 24), at('Pencil', RADIO, 260, 74, 30, 28), at('Fill', RADIO, 292, 74, 30, 28), at('Text', RADIO, 324, 74, 30, 28), at('Eraser', RADIO, 260, 106, 30, 28), at('Brushes', SPLIT, 400, 88, 46, 56),
      at('Size', SLIDER, 30, 330, 24, 190, { value: String(this.tool === 'fill' ? 0 : this.sizes[this.tool]), off: this.tool === 'fill' }), at('Color 1', RADIO, 620, 76, 26, 26), at('Color 2', RADIO, 620, 106, 26, 26), at('Edit colors', BUTTON, 900, 90, 32, 32),
      ...(this.named ? SWATCHES.map((s, i) => at(s.name, RADIO, ...this.square(i, true), SQUARE, SQUARE)) : []),
      at('Zoom', SLIDER, 1140, 744, 130, 18, { value: String(this.zoom) }), at(`${this.zoom}%`, WORDS, 1030, 744, 36, 16), at(`${this.sheet.w} × ${this.sheet.h}px`, WORDS, 560, 744, 110, 16),
    ];
  }
  /** Middle of a colour square, from the corner of the window. */
  square(i) { return this.real ? [532 + (i % 10) * STEP, 70 + Math.floor(i / 10) * STEP].map((v) => Math.round(v * this.scale)) : [660 + (i % 10) * STEP, 74 + Math.floor(i / 10) * STEP]; }

  over() {
    const at = (name, type, x, y, w, h, more = {}) => ({ name, type, x, y, w, h, value: '', selected: null, off: false, front: !this.inside, ...more });
    if (this.list === 'size') return [1, 3, 5, 8].map((n, i) => at(`${n}px`, ITEM, 560, 150 + i * 30, 120, 28));
    if (this.list === 'brushes') return ['Brush', 'Calligraphy brush 1', 'Airbrush'].map((n, i) => at(n, ITEM, 400, 150 + i * 30, 140, 28));
    if (!this.dialog) return [];
    const { kind, fields } = this.dialog, box = (name, i, x = 640) => at(name, EDIT, x, 300 + i * 34, 80, 24, { value: String(fields[name]) });
    if (kind === 'size') return [box('Width', 0), box('Height', 1), at('Pixels', RADIO, 560, 400, 60, 20, { selected: true }), at('OK', BUTTON, 600, 460, 80, 26), at('Cancel', BUTTON, 700, 460, 80, 26)];
    return [...['Red', 'Green', 'Blue'].map((n, i) => box(n, i)), ...(this.make === 'new' ? [box('Hex', 3)] : ['Hue', 'Sat', 'Lum'].map((n, i) => box(n, i, 520))), at('OK', BUTTON, 600, 460, 80, 26), at('Cancel', BUTTON, 700, 460, 80, 26)];
  }
  outline() { return [...this.tools(), ...this.over()].map((r) => ({ ...r })); }
  get front() { return this.dialog && !this.inside ? DIALOG : this.list && this.sticks ? 73 : PAINT; }

  // --------------------------------------------------------------------- the mouse ---
  hit(list, x, y) { return [...list].reverse().sort((a, b) => a.w * a.h - b.w * b.h).find((r) => Math.abs(r.x - x) <= r.w / 2 && Math.abs(r.y - y) <= r.h / 2); }
  click(x, y) {
    this.seen.clicks++;
    const top = this.hit(this.over(), x, y);
    if (this.dialog) {
      if (top?.type === EDIT) this.dialog.focus = top.name;
      if (top?.name === 'Cancel') this.dialog = null;
      if (top?.name === 'OK') this.agree();
      return;
    }
    if (this.list) {
      const { list } = this;
      if (!top || !this.sticks) this.list = '';
      if (top && list === 'size') this.sizes[this.tool] = parseInt(top.name, 10);
      if (top && list === 'brushes') this.tool = top.name === 'Brush' ? 'brush' : 'airbrush';
      return;
    }
    const r = this.hit(this.tools(), x, y), lower = r && y > r.y;
    for (let i = 0; i < 20; i++) { const [u, v] = this.square(i); if (Math.abs(u + this.at.x - x) <= SQUARE / 2 && Math.abs(v + this.at.y - y) <= SQUARE / 2) return void (this.rgb = SWATCHES[i].rgb); }
    for (const [i, rgb] of this.slots.entries()) { const [u, v] = this.square(20 + i); if (Math.abs(u + this.at.x - x) <= SQUARE / 2 && Math.abs(v + this.at.y - y) <= SQUARE / 2) return void (this.rgb = rgb); }
    if (!r) {
      const s = this.place;
      if (this.on(x, y)) this.touch((x - s.x) / this.k, (y - s.y) / this.k);
      return;
    }
    if (r.name === 'Brushes') { if (this.real ? r.type === BUTTON : r.type === SPLIT && lower) this.list = 'brushes'; else this.tool = this.other || 'brush'; }
    if (/^(pencil|eraser)$/i.test(r.name)) this.tool = r.name.toLowerCase();
    if (/^fill/i.test(r.name)) this.tool = 'fill';
    if (r.name === 'Size' && r.type === SPLIT) this.list = 'size';
    if (r.name === 'Size' && r.type === SLIDER) (this.held = 'size'), (this.sizes[this.tool] = Math.max(1, Math.min(100, Math.round(1 + ((r.y + r.h / 2 - 10 - y) / (r.h - 20)) * 99))));
    if (r.name === 'Edit colors' && this.custom) (this.seen.dialogs++), (this.dialog = { kind: 'colour', fields: { Red: 0, Green: 0, Blue: 0, Hex: '000000', Hue: 0, Sat: 0, Lum: 0 } });
  }
  /** Is this on the sheet, where it can be seen? */
  on(x, y) { const s = this.place, v = this.view; return x >= s.x && y >= s.y && x < Math.min(s.x + s.w, v.x + v.w) && y < Math.min(s.y + s.h, v.y + v.h); }
  agree() {
    const { kind, fields: f } = this.dialog;
    this.dialog = null;
    if (kind === 'size') return this.keep(), this.paper(Number(f.Width), Number(f.Height));
    this.rgb = [f.Red, f.Green, f.Blue].map(Number);
    if (this.slots.length < 10) this.slots.push(this.rgb);
    else this.slots[(this.next = ((this.next ?? -1) + 1) % 10)] = this.rgb;
  }
  touch(x, y) {
    if (this.tool !== 'fill') return this.line([{ x, y }, { x, y }], this.sizes[this.tool] || 1, this.rgb);
    this.keep();
    this.seen.fills++;
    const { w, h, data } = this.sheet, i = Math.floor(y) * w + Math.floor(x), was = data.slice(i * 3, i * 3 + 3), list = [i];
    const same = (j) => data[j * 3] === was[0] && data[j * 3 + 1] === was[1] && data[j * 3 + 2] === was[2];
    if (was.every((v, c) => v === this.rgb[c])) return;
    let n = 0;
    while (list.length) {
      const j = list.pop();
      if (!same(j)) continue;
      data.set(this.rgb, j * 3);
      n++;
      if (j % w) list.push(j - 1);
      if (j % w < w - 1) list.push(j + 1);
      if (j >= w) list.push(j - w);
      if (j < w * (h - 1)) list.push(j + w);
    }
    if (n > w * h * 0.5) this.seen.floods++;
  }
  /** A line as the mouse draws it. */
  stroke(points, pace = {}) {
    if (this.dialog) return;
    if (this.list) return void ((this.list = ''), (this.seen.closed = (this.seen.closed || 0) + 1)); // that press has only closed the list
    const s = this.place;
    this.seen.lines++;
    if (this.drops && this.seen.lines % Math.round(1 / this.drops) === 0) return;
    if (this.stop?.(this.seen.lines)) return;
    if (!this.on(points[0].x, points[0].y)) return void (this.seen.beside = (this.seen.beside || 0) + 1);
    let p = points.map((q) => ({ x: (q.x - s.x + this.offset[0]) / this.k, y: (q.y - s.y + this.offset[1]) / this.k }));
    if (this.cuts && (pace.step ?? 14) > 20 && p.length > 3) p = p.filter((_, i) => i < 2 || i === p.length - 1 || i % 3 === 0);
    if (this.tool === 'fill') return this.touch(p[0].x, p[0].y);
    this.keep();
    if (this.tool === 'airbrush') return;
    this.line(p, this.sizes[this.tool] || 1, this.tool === 'eraser' ? [255, 255, 255] : this.rgb);
  }
  line(p, size, rgb) {
    const { w, h, data } = this.sheet, R = Math.max(0.5, size / 2);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
      for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y) - R)); y <= Math.min(h - 1, Math.max(a.y, b.y) + R); y++) for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x) - R)); x <= Math.min(w - 1, Math.max(a.x, b.x) + R); x++) {
        const t = len ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
        if ((x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2 <= R * R) data.set(rgb, (y * w + x) * 3);
      }
    }
  }
  keep() { this.undo.push(this.sheet); if (this.undo.length > 40) this.undo.shift(); this.sheet = { ...this.sheet, data: this.sheet.data.slice() }; }

  // ---------------------------------------------------------------------- the keys ---
  key(keys) {
    this.seen.keys.push(keys);
    const d = this.dialog;
    if (keys === 'esc') return void ((this.dialog = null), (this.list = ''));
    if (d || this.list) return;
    if (keys === 'ctrl+z' && this.undo.length) (this.sheet = this.undo.pop()), this.seen.undone++;
    if (keys === 'ctrl+e') this.dialog = { kind: 'size', fields: { Width: this.sheet.w, Height: this.sheet.h } };
    if (keys === 'ctrl+pageup') this.zoom = [25, 50, 100, 200, 400].find((z) => z > this.zoom) || this.zoom;
    if (keys === 'ctrl+pagedown') this.zoom = [400, 200, 100, 50, 25].find((z) => z < this.zoom) || this.zoom;
    if (keys === 'ctrl+a') this.all = true;
    if (keys === 'delete' && this.all) this.keep(), this.sheet.data.fill(255), (this.all = false);
    if (this.make === 'ribbon' && /^ctrl\+num(add|sub)$/.test(keys) && this.sizes[this.tool]) this.sizes[this.tool] = Math.max(1, Math.min(50, this.sizes[this.tool] + (/add/.test(keys) ? 1 : -1)));
    if (this.make === 'new' && this.held === 'size') {
      const s = this.sizes, by = { right: 1, up: 1, left: -1, down: -1 }[keys];
      if (by) s[this.tool] = Math.max(1, Math.min(100, s[this.tool] + by));
      if (keys === 'home') s[this.tool] = 1;
      if (keys === 'end') s[this.tool] = 100;
    }
  }
  type(text) { this.typed = (this.typed || 0) + 1; if (this.dialog?.focus) this.dialog.fields[this.dialog.focus] = text; }

  // ----------------------------------------------------------------- what is seen ---
  /** @param part { x, y, w, h } of the screen @returns { width, height, data } */
  look({ x: x0, y: y0, w, h }) {
    const data = new Uint8Array(w * h * 4), s = this.place, seen = this.view, back = this.make === 'ribbon' ? [200, 209, 225] : [243, 243, 243];
    const put = (x, y, rgb) => { x -= x0; y -= y0; if (x >= 0 && y >= 0 && x < w && y < h) data.set(rgb, (y * w + x) * 4); };
    const box = (cx, cy, bw, bh, rgb) => { for (let v = Math.round(cy - bh / 2); v < cy + bh / 2; v++) for (let u = Math.round(cx - bw / 2); u < cx + bw / 2; u++) put(u, v, rgb); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x + x0 - s.x, v = y + y0 - s.y, i = (y * w + x) * 4;
      const under = x + x0 < seen.x + seen.w && y + y0 < seen.y + seen.h;
      let c = y + y0 < this.at.y + (this.real ? this.real.top : 134) || (this.real && y + y0 >= this.at.y + this.at.h - this.real.foot) ? [245, 246, 247] : under ? back : [240, 240, 240];
      if (this.real && (x + x0 < this.at.x || x + x0 >= this.at.x + this.at.w || y + y0 < this.at.y || y + y0 >= this.at.y + this.at.h)) c = [60, 90, 140];
      if (u >= 0 && v >= 0 && u < s.w && v < s.h && under) { const j = (Math.min(this.sheet.h - 1, Math.floor(v / this.k)) * this.sheet.w + Math.min(this.sheet.w - 1, Math.floor(u / this.k))) * 3; c = [this.sheet.data[j], this.sheet.data[j + 1], this.sheet.data[j + 2]]; }
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
    for (let i = 0; i < 20; i++) { const [u, v] = this.square(i); box(this.at.x + u, this.at.y + v, SQUARE, SQUARE, SWATCHES[i].rgb); }
    this.slots.forEach((rgb, i) => { const [u, v] = this.square(20 + i); box(this.at.x + u, this.at.y + v, SQUARE, SQUARE, rgb); });
    const one = this.tools().find((r) => r.name === 'Color 1');
    box(one.x, one.y - (this.make === 'ribbon' ? 14 : 0), 24, 24, this.rgb);
    return { width: w, height: h, data };
  }
  /** The sheet itself, for looking at what has come of it. */
  get picture() {
    const { w, h, data } = this.sheet, out = new Uint8Array(w * h * 4).fill(255);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = data[i * 3 + c];
    return { width: w, height: h, data: out };
  }
}

/** Puts it in front of a studio on the rig (art-bench.js). `there: false`: it opens only when Bob opens it. */
function install(b, paint, { there = true } = {}) {
  const { input, uia, agent, studio, apps } = b, win = (front) => ({ id: PAINT, title: paint.title, exe: 'mspaint', front });
  const others = input.windows;
  paint.shown = there;
  paint.behind = false; // another window lies in front of it
  input.listWindows = () => [...(paint.shown ? [win(!paint.behind)] : []), ...others.map((w) => ({ ...w, front: !paint.shown || paint.behind }))];
  input.front = () => input.listWindows().find((w) => w.front);
  input.foreground = () => (paint.shown && !paint.behind ? paint.front : 1);
  input.focusWindow = (id) => void (paint.behind = id !== PAINT);
  input.showForeground = (how) => { if (how === 'maximize') paint.maximise(); };
  input.area = (id) => (id === 73 ? { x: 560, y: 136, w: 120, h: 120 } : [PAINT, DIALOG].includes(id) ? (paint.shown ? { x: paint.at.x, y: paint.at.y, w: paint.at.w || W, h: paint.at.h || 760 } : null) : { x: 0, y: 0, w: W, h: 760 });
  input.windowInfo = () => ({ y: 0, scale: paint.scale || 1 });
  input.popupsOver = () => (paint.list ? [73] : paint.dialog && !paint.inside ? [DIALOG] : []);
  Object.assign(input, { at: { x: 600, y: 700 }, expected: { x: 600, y: 700 }, cursor: () => input.at, noteUser: () => (input.idle = 0) });
  const mouse = (x, y) => (input.at = input.expected = { x, y });
  input.click = async (x, y) => { mouse(x, y); paint.click(x, y); };
  input.stroke = async (points, signal, pace) => {
    if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'Aborted' });
    paint.stroke(points, pace);
    mouse(points.at(-1).x, points.at(-1).y);
    if (paint.seen.lines % 16 === 0) await new Promise((r) => setImmediate(r));
    await paint.after?.(paint.seen.lines);
  };
  input.combo = async (keys) => paint.key(keys.join('+'));
  input.taps = async (key, n) => { for (let i = 0; i < n; i++) paint.key([...(input.mods || []), key].join('+')); };
  input.withMods = async (mods, fn) => { input.mods = mods; try { return await fn(); } finally { input.mods = null; } };
  input.type = async (text) => paint.type(text);
  uia.scout = { ask: async (q) => (q.kind === 'outline' && paint.shown ? paint.outline() : null) };
  uia.setIn = async (_w, field, text) => { if (!paint.dialog || !(field.name in paint.dialog.fields) || paint.stiff) return null; if (paint.deaf && paint.dialog.kind === 'colour') return { quiet: true }; paint.dialog.fields[field.name] = text; return { quiet: true, value: text }; };
  apps.find = (name) => (/paint/i.test(name) ? { name: 'Paint' } : null);
  apps.launch = async () => { paint.opened = (paint.opened || 0) + 1; if (paint.shown && paint.renew) paint.renew(); paint.shown = true; paint.behind = false; };
  const read = studio.easel.read;
  studio.easel.read = async (o) => (o.part ? paint.look(o.part) : o.src === 'data:screen' ? paint.look({ x: 0, y: 0, ...paint.screen }) : read(o));
  studio.wide = async () => ({ src: 'data:screen', bounds: { x: 0, y: 0, width: paint.screen.w, height: paint.screen.h } });
  studio.patience = { pause: (ms) => new Promise((r) => setTimeout(r, Math.min(3, ms / 40))), restMs: 60, patienceMs: 4000, ...studio.patience };
  agent.emit ||= () => {};
  return paint;
}

/** Stands in for the planner: the colours of the picture, row by row, broad ones first. */
function plan(image, box, { tools, gap = 1 } = {}) {
  const at = (x, y) => { const i = (Math.min(image.height - 1, Math.floor((y / box.h) * image.height)) * image.width + Math.min(image.width - 1, Math.floor((x / box.w) * image.width))) * 4; return [image.data[i], image.data[i + 1], image.data[i + 2]]; };
  const size = [...tools.sizes].sort((a, b) => Math.abs(a - 10) - Math.abs(b - 10))[0], by = new Map(), half = size / 2;
  for (let y = half; y < box.h; y += size * 0.8 * gap) {
    let run = null;
    for (let x = half; x < box.w; x += 3) {
      const rgb = at(x, y).map((v) => Math.min(255, Math.round(v / 16) * 16)), key = rgb.join();
      if (run && run.key === key) { run.to = x; continue; }
      if (run && run.key !== '255,255,255') by.get(run.key) || by.set(run.key, []), by.get(run.key).push(run);
      run = { key, y, from: x, to: x };
    }
    if (run && run.key !== '255,255,255') by.get(run.key) || by.set(run.key, []), by.get(run.key).push(run);
  }
  const steps = [...by].filter(([, r]) => r.length > 3).slice(0, 12).map(([key, runs], layer) => ({
    tool: 'brush', size, rgb: key.split(',').map(Number), swatch: 'Black', layer: Math.min(2, layer), ms: runs.length * 90,
    strokes: runs.map((r) => [{ x: Math.round(box.x + r.from), y: Math.round(box.y + r.y) }, { x: Math.round(box.x + (r.from + r.to) / 2), y: Math.round(box.y + r.y) }, { x: Math.round(box.x + r.to), y: Math.round(box.y + r.y) }]),
  }));
  return { steps, ms: steps.reduce((n, s) => n + s.ms, 0), expected: image, score: 0.9 };
}

module.exports = { PretendPaint, install, plan, PAINT, DIALOG, W, H };
