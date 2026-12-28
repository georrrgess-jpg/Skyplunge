'use strict';
// Paint itself, as Bob's hand meets it: which one it is (the ribbon of Windows 10 or the newer one of Windows 11), where
// its tools are, and how to take a brush of exactly this size and exactly this colour. Everything is looked for by name
// through UI Automation first, then by eye, and what was set is read back. It never closes, saves or clears anything.
const { SWATCHES } = require('./hand');
const { palette } = require('./palette');
const { sheet, alone, framed, apart, breadth, colourAt } = require('./paint-eye');
const { Aborted } = require('../input');
const { untilStopped } = require('./pending');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BUTTON = 50000, EDIT = 50004, ITEM = 50007, MENU = 50011, RADIO = 50013, SLIDER = 50015, SPINNER = 50016, WORDS = 50020, SPLIT = 50031;
const PRESSED = new Set([BUTTON, SPLIT, MENU, RADIO, ITEM, 50019, 50003]);
const NAMES = {
  brush: /^brush(?:es)?$/i, pencil: /^pencil$/i, fill: /^(?:fill(?: with colou?r)?|bucket|paint bucket)$/i,
  first: /^(?:colou?r 1|(?:primary|foreground) colou?r|colou?r 1 .*)$/i, second: /^(?:colou?r 2|(?:secondary|background) colou?r|colou?r 2 .*)$/i,
  edit: /^(?:edit|more|custom) colou?rs?(?: palette)?$/i, size: /^(?:size|brush size|line size|thickness|stroke (?:size|width)|width)$/i,
};
const PLAIN_BRUSH = /^(?:brush|round brush|standard brush)$/i;
const OLD = /^(?:file tab|minimi[sz]e the ribbon|expand the ribbon|customi[sz]e quick access(?: toolbar)?)$/i;
const LIST = { brush: [1, 3, 5, 8], pencil: [1, 2, 3, 4] }; // what the ribbon offers, from the top down, where it does not say so itself
const SHARE = 25; // a colour may come out so far from what it should be: screens are a shade off
const FAST = [{ step: 24, wait: 2, down: 10, up: 10, hop: 90 }, { step: 14, wait: 3, down: 24, up: 20, hop: 60 }, { step: 9, wait: 5, down: 45, up: 35, hop: 0 }];
// The arrows of a scrollbar lie right under the ribbon and beside the sheet, and are buttons as well.
const SCROLLS = /^(?:(?:line|page|column) (?:up|down|left|right)|(?:vertical|horizontal) (?:small|large) (?:increase|decrease))$/i;
const PERCENT = /^\d+(?:[.,]\d+)?\s?%$/;
const POINTER_DOTS = 1600; // an arrow on a large screen has no more
const LEAST = { w: 200, h: 150 }; // smaller than that there is no room to try out a brush, let alone for a picture
const isSize = (r) => r.type === SLIDER && /\b(?:size|thickness)\b/i.test(r.name) && !/zoom|opacity/i.test(r.name);
/** What belongs to a dialog. In the newer Paint it is a part of the window itself, and only its OK gives it away. */
const isOk = (r) => r.type === BUTTON && /^ok$/i.test(r.name) && !r.off;
const isPaint = (w) => w?.exe ? /^mspaint(?:\.exe)?$/i.test(w.exe) : /(?:^|[-–—] )Paint$/.test(w?.title || '') && !/paint\.net|3D/i.test(w?.title || '');
/** Nothing has been saved or opened in it yet, as far as its title says. */
const cleanTitle = (title) => String(title || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim();
const documentName = (title) => cleanTitle(title).replace(/^[*●•]\s*/, '');
const isNew = (w) => /^untitled(?: [-–—] (?:microsoft )?paint)?$/i.test(cleanTitle(w?.title));

// Do not send more input into a stalled window. This also protects the simpler
// drawing path used when the palette or the brush could not be identified.
async function waitForCanvas(input, id, signal, pause = sleep, onWait) {
  if (signal?.aborted) throw new Aborted();
  if (!input.raw?.responsive || input.raw.responsive(id)) return false;
  onWait?.();
  const before = input.foreground();
  for (const delay of [100, 200, 400, 700, 1000, 1400]) {
    await untilStopped(signal, () => pause(delay));
    if (signal?.aborted) throw new Aborted();
    if (!input.area(id)) throw Object.assign(new Error('the drawing window was closed'), { closed: true });
    if (String(input.foreground()) !== String(before)) throw Object.assign(new Error('the window changed while I was waiting for the drawing'), { closed: true });
    if (input.raw.responsive(id)) return true;
  }
  throw Object.assign(new Error('the drawing window stopped responding. I left the drawing in place'), { dead: true });
}

class PaintApp {
  /**
   * @param deps agent (its input and uia), look(area) the dots of that part of the screen, signal, mine() throws once the user has the mouse
   */
  constructor({ agent, look, signal, mine = () => {}, pause = sleep }) {
    Object.assign(this, { agent, input: agent.input, uia: agent.uia, look, signal, mine, pause });
    this.has = {};
    this.sizes = {}; // of each tool, as Paint counts them
    this.tool = '';
    this.busy = false; // a dialog that he has opened himself is there
    this.rgb = null;
    this.mixed = 0; // colours of his own so far
    this.squares = new Map(); // a colour to where it can be picked
    this.scale = 1; // dots of the screen for one of Paint's
    this.pace = 0;
    this.cost = {}; // what a move, a new colour and another size have really taken, in ms
    this.lasting = new Set(); // what lies over Paint and does not go away for the escape key: no list
    this.tried = []; // how broad lines came out, for whoever looks into it
    this.grows = false; // whether ctrl and + on the number pad makes a line broader
  }

  get speed() { return FAST[this.pace]; }

  // A switch during a colour or size dialog used to put an unrelated window
  // in the list of candidates and could send Ctrl+A and numbers to that app.
  checkWindow() {
    this.signal?.throwIfAborted();
    if (!this.input.area(this.id)) throw Object.assign(new Error('Paint was closed before the drawing was finished'), { closed: true });
    const front = this.input.foreground();
    if (String(front) !== String(this.id) && !this.open().includes(String(front))) {
      throw Object.assign(new Error('another window came in front of Paint'), { closed: true });
    }
    // A new file can replace the canvas without changing the window handle.
    if (this.document && String(front) === String(this.id)) {
      const title = this.input.raw?.titleOf?.(this.id) ?? this.input.front?.()?.title;
      if (title !== undefined && documentName(title) !== this.document) throw Object.assign(new Error('the picture in Paint changed'), { closed: true });
    }
    return front;
  }

  // Run again after the glide. Two overlapping Paint windows can share a PID.
  checkPoint(x, y, canvas = false) {
    const front = this.checkWindow(), hit = this.input.windowAt?.(x, y);
    if ((canvas && String(front) !== String(this.id)) ||
      (hit !== undefined && String(hit) !== String(this.id) && (canvas || !this.open().includes(String(hit))))) {
      throw Object.assign(new Error('another window covers that part of Paint'), { closed: true });
    }
  }

  async ready() {
    if (await waitForCanvas(this.input, this.id, this.signal, this.pause, this.onWait)) {
      this.pace = Math.min(FAST.length - 1, this.pace + 1);
      this.note?.('Paint was slow to answer. Slowing the brush down.');
    }
    this.mine();
    this.checkWindow();
  }

  /** All that Windows knows of this window and of what lies on top of it, with places. */
  async things() {
    // Inspecting controls can itself block inside a slow app. Check before
    // asking UI Automation, including the very first look after startup.
    await waitForCanvas(this.input, this.id, this.signal, this.pause, this.onWait);
    const { id } = this, popups = this.open().map(Number);
    const raw = await untilStopped(this.signal, () => this.uia.scout?.ask?.({ kind: 'outline', hwnd: id, popups, words: true, rows: true }, 1800).catch(() => null));
    return Array.isArray(raw) ? raw.filter((r) => r.w > 0 && r.h > 0).map((r) => ({ ...r, name: String(r.name || '').replace(/[&\u200b-\u200f\u202a-\u202e\ue000-\uf8ff]/g, '').trim() })) : [];
  }

  /** @returns whether this window is a Paint with tools that he can find */
  async recognise(id, title) {
    this.id = id;
    this.document = documentName(title);
    return this.know(await this.things());
  }
  /** Keeps where everything is. Of a moment in which nothing can be told he takes no notice. */
  know(all) {
    const called = (re, types = PRESSED) => all.filter((r) => re.test(r.name) && types.has(r.type) && !r.off);
    if (!called(NAMES.brush).length && !called(NAMES.pencil).length) return false;
    // Of two of the same name the button is the smaller one, and the one that opens a list comes first.
    const best = (list) => [...list].sort((a, b) => (b.type === SPLIT) - (a.type === SPLIT) || a.w * a.h - b.w * b.h)[0] || null;
    for (const name of ['brush', 'pencil', 'fill', 'first', 'second', 'edit']) this.has[name] = best(called(NAMES[name]));
    // On a narrow ribbon the half that opens the list is a button of its own, right under the other.
    this.has.brushes = this.has.brush && all.find((r) => r !== this.has.brush && r.type === BUTTON && NAMES.brush.test(r.name) && !r.off && Math.abs(r.x - this.has.brush.x) < 12 && r.y > this.has.brush.y + 8) || null;
    this.has.size = all.find(isSize) || best(called(NAMES.size));
    this.has.zoom = all.find((r) => r.type === SLIDER && /zoom/i.test(r.name)) || null;
    this.version = all.some((r) => OLD.test(r.name)) || (this.has.size && this.has.size.type !== SLIDER) ? 'ribbon' : 'new';
    this.known = all;
    return !!(this.has.brush || this.has.pencil);
  }

  async press(r, { list = false } = {}) {
    await this.ready();
    const tall = r.type === SPLIT && r.h > 40; // the lower half of a split button opens its list
    const y = Math.round(r.y + (tall ? (list ? r.h / 4 : -r.h / 4) : 0));
    await this.input.click(r.x, y, { signal: this.signal, sure: () => this.checkPoint(r.x, y) });
    await this.pause(70);
  }

  async key(...keys) {
    await this.ready();
    await this.input.combo(keys, this.signal);
  }

  /** Waits until something is there. */
  async until(test, ms = 1500) {
    for (const end = Date.now() + ms; ; await this.pause(60)) {
      const r = await test();
      if (r || Date.now() > end || this.signal?.aborted) return r || null;
    }
  }

  /** What of Paint's own lies over its window now: a list that has dropped down, a menu, a box. */
  open() {
    const { input, id } = this, all = (input.popupsOver?.(id) || []).map(String), front = input.foreground(), pid = (h) => input.programOf?.(h)?.pid;
    // A list may have the keyboard and not be counted among them.
    if (front && String(front) !== String(id) && !all.includes(String(front)) && pid(front) && pid(front) === pid(id) && !input.listWindows().some((w) => String(w.id) === String(front))) all.push(String(front));
    return all.filter((h) => !this.lasting.has(h));
  }

  /**
   * Sees to it that nothing of Paint's own is open any more: he waits a moment, presses escape, and looks again.
   * Only for what he has opened himself, or while nobody else has touched anything. @returns whether it is so
   */
  async shut(ms = 350) {
    for (let i = 0; ; i++) {
      if (await this.until(() => !this.open().length, i ? 250 : ms)) return (this.busy = false), true;
      if (i > 2 || this.signal?.aborted) break;
      this.note?.(`closes what is still open in Paint: ${this.open().join()}`);
      await this.key('esc');
    }
    if (this.inFront) for (const h of this.open()) this.lasting.add(h);
    this.busy = false;
    return this.inFront;
  }

  /** Takes something from a list that has dropped down, and does not go on before that list has gone. */
  async choose(r) {
    await this.press(r);
    // A press on a list that was still dropping down goes nowhere.
    if (!(await this.until(() => !this.open().length, 350))) {
      this.note?.(`the list is still open after a press on ${r.name}`);
      await this.ready();
      // Has it gone while the pointer was on its way, that press would go to the sheet.
      const late = new Error('gone');
      await this.input.click(r.x, r.y, { signal: this.signal, sure: () => { if (!this.open().length) throw late; this.checkPoint(r.x, r.y); } }).catch((e) => { if (e !== late) throw e; });
    }
    return this.shut();
  }

  /** What there is of a dialog, wherever this Paint has put it. */
  within(all) {
    const over = all.filter((r) => r.front);
    return !this.inFront ? all : over.some(isOk) ? over : all.some(isOk) ? all : [];
  }
  /** Until the dialog has closed: a press before that would go nowhere. */
  gone() {
    return this.until(async () => this.inFront && !(this.input.popupsOver?.(this.id) || []).length && (this.version === 'ribbon' || !(await this.things()).some(isOk)), 1200);
  }

  get inFront() { return String(this.input.foreground()) === String(this.id); }

  // --------------------------------------------------------------- the sheet ---
  /** Where the tools end and the sheet can begin: { x, y, w, h } on the screen. */
  room() {
    const a = this.input.area(this.id), { has } = this, info = this.input.windowInfo(this.id) || {}, s = info.scale || 1;
    const above = this.known.filter((r) => !r.front && ![WORDS].includes(r.type) && PRESSED.has(r.type) && r.y < a.y + a.h * 0.4 && r.h < 160 * s && Object.values(has).some((b) => b && b !== has.zoom && b !== has.size && Math.abs(b.y - r.y) < 90 * s));
    const bars = this.scrollbars(a, s), top = Math.max(a.y, ...above.filter((r) => !bars.all.includes(r)).map((r) => r.y + r.h / 2)) + 2;
    const low = Math.min(bars.low, a.y + a.h, has.zoom ? has.zoom.y - has.zoom.h / 2 - 8 * s : a.y + a.h - 26 * s);
    const side = has.size?.type === SLIDER && has.size.h > has.size.w * 2 && has.size.x < a.x + a.w / 3 ? has.size.x + has.size.w / 2 + 8 * s : a.x;
    return { x: Math.round(side), y: Math.round(top), w: Math.round(Math.min(bars.right, a.x + a.w) - side), h: Math.round(low - top), scale: s };
  }

  /** The scrollbars of a sheet that is larger than the window: what belongs to them, and where the view ends because of them, a few dots before that. */
  scrollbars(a, s) {
    const all = this.known.filter((r) => r.type === BUTTON && !r.front && SCROLLS.test(r.name)), edge = 26 * s;
    const down = all.filter((r) => r.x > a.x + a.w - edge && r.w <= edge), across = all.filter((r) => r.y > a.y + a.h - 3 * edge && r.h <= edge && !down.includes(r));
    return { all, right: Math.min(Infinity, ...down.map((r) => r.x - r.w / 2 - 3)), low: Math.min(Infinity, ...across.map((r) => r.y - r.h / 2 - 3)) };
  }

  /**
   * The sheet as it lies there now, on the screen, or null. The window may have changed its size and the scrollbars may
   * have come or gone since he last looked, so he looks at all of it again.
   * @returns { x, y, w, h, ink, cut, doubt } `doubt`: it may as well be a white spot in a drawing
   */
  async paper() {
    const place = () => JSON.stringify(this.input.area(this.id));
    for (let i = 0, aside = false; ; i++) {
      if (!this.inFront) return null;
      this.checkWindow();
      const was = place(), all = await this.things();
      this.know(all);
      if (!this.inFront || !this.input.area(this.id)) return null;
      this.checkWindow();
      const room = this.room();
      if (room.w < 100 || room.h < 80) return null;
      const px = await this.look(room);
      if (!this.inFront) return null;
      this.checkWindow();
      if (was !== place() && i < 3) { await this.pause(150); continue; } // it is still growing
      const found = this.whole(px, sheet(px, undefined, { small: 90 }), this.dots(all), this.percent(all), room.scale);
      const paper = found && { ...found, x: room.x + found.x, y: room.y + found.y };
      // The pointer is in the picture as well, and over an empty sheet its cross looks like a small drawing.
      if (!aside && paper && this.underPointer(paper)) {
        aside = true;
        if (await this.stepAside()) continue;
      }
      return paper;
    }
  }

  /** Whether the few dots on this sheet may be nothing but the pointer. */
  underPointer(paper) {
    const p = this.input.cursor?.(), dots = paper.ink * paper.w * paper.h;
    return !!p && dots > 0 && dots <= POINTER_DOTS && p.x > paper.x - 40 && p.x < paper.x + paper.w + 40 && p.y > paper.y - 40 && p.y < paper.y + paper.h + 40;
  }

  /** Lays the pointer on the title of the window. @returns whether it is there */
  async stepAside() {
    const a = this.input.area(this.id);
    if (!a || !this.input.glide) return false;
    const x = Math.round(a.x + a.w * 0.6), y = Math.round(a.y + Math.min(20, a.h / 20));
    this.checkPoint(x, y);
    try {
      await this.input.glide(x, y, this.signal);
    } catch (e) {
      if (this.signal?.aborted || !(e instanceof Aborted)) throw e;
      return false; // they are moving it themselves
    }
    await this.pause(80);
    return true;
  }

  /**
   * Holds the white area that he sees against what Paint itself says of its sheet. A drawing may have a white spot with
   * straight edges, and to take that for an empty sheet would be to draw all over somebody's picture.
   * @param said { w, h } the dots of the picture, or null @param percent how large it is shown, or null
   */
  whole(px, found, said, percent, scale) {
    if (!said) return found && { ...found, ...(alone(px, found) ? {} : { doubt: true }) };
    const zooms = percent ? [...new Set([1, scale, 1 / scale])].map((k) => (k * percent) / 100) : null;
    if (found) {
      const side = found.cut.some((c) => /left|right/.test(c)), end = found.cut.some((c) => /top|bottom/.test(c)), kw = found.w / said.w, kh = found.h / said.h;
      const like = (k) => !zooms || zooms.some((z) => Math.abs(z / k - 1) < 0.03 || Math.abs(z - k) * Math.max(said.w, said.h) < 4), reaches = (k) => said.w * k >= found.w - 4 && said.h * k >= found.h - 4;
      const fits = !side && !end ? Math.abs(found.w - said.w * kh) < 5 + found.w * 0.01 || Math.abs(found.h - said.h * kw) < 5 + found.h * 0.01
        : side && end ? !zooms || zooms.some(reaches) : like(side ? kh : kw) && reaches(side ? kh : kw);
      if (fits) return zooms || alone(px, found) ? found : { ...found, doubt: true };
    }
    // Something is drawn over its edges: they are where a sheet of that size has them.
    for (const k of zooms || [1]) {
      const there = framed(px, { w: Math.round(said.w * k), h: Math.round(said.h * k) });
      if (there) return there;
    }
    return found && { ...found, doubt: true };
  }

  /** Is there too little room on the sheet, or in the window, for a picture? */
  cramped(paper) {
    const room = this.room(), s = room.scale;
    return !paper || !!paper.cut.length || room.w < 420 * s || room.h < 300 * s;
  }

  /** As large as the screen allows. @returns whether that has changed anything */
  async enlarge() {
    const { input, id } = this, size = () => { const a = input.area(id); return a ? a.w * a.h : 0; }, was = size();
    if (input.placement?.(id)?.state === 'max') return false;
    await this.ready();
    input.showForeground?.('maximize', id);
    let last = was;
    for (let i = 0; i < 12; i++) {
      await untilStopped(this.signal, () => this.pause(120));
      const now = size();
      if (now !== was && now === last) break;
      last = now;
    }
    return size() !== was;
  }

  /** Steps back until all of the sheet is in view: whatever is drawn on it far down is somebody's, too. */
  async fromAfar(paper) {
    for (let i = 0; i < 5 && paper?.cut.length; i++) {
      await this.key('ctrl', 'pagedown');
      await this.pause(180);
      const next = await this.paper();
      if (!next || (next.w === paper.w && next.h === paper.h && next.cut.length === paper.cut.length && i)) return next || paper;
      paper = next;
    }
    return paper;
  }

  /** 100 percent, so that a dot of the picture is a dot. */
  async atFullSize() {
    const read = async () => this.percent(await this.things());
    let now = await read();
    for (let i = 0; now && Math.abs(now - 100) > 0.5 && i < 9; i++) {
      await this.key('ctrl', now < 100 ? 'pageup' : 'pagedown');
      await this.pause(120);
      const next = await read();
      if (next === now || (next - 100) * (now - 100) < 0) { now = next; break; }
      now = next;
    }
    return now;
  }

  /** How large it is shown, as the bar below says: 100, or null. */
  percent(all) {
    const t = all.find((r) => PERCENT.test(r.name) && r.type !== ITEM) || all.find((r) => PERCENT.test(r.value || ''));
    return t ? parseFloat((PERCENT.test(t.name) ? t.name : t.value).replace(',', '.')) : null;
  }

  /** How many dots the picture has, as the bar below says: "1152 × 648px". What is selected is told there in the same way, and is smaller. */
  dots(all) {
    let most = null;
    for (const r of all) {
      const m = /^(\d{2,5})\s*[x×]\s*(\d{2,5})\s*(?:px|pixels?)?$/i.exec(r.name), one = m && { w: Number(m[1]), h: Number(m[2]) };
      if (one && (!most || one.w * one.h > most.w * most.h)) most = one;
    }
    return most;
  }

  /**
   * Makes the empty sheet as large as the window has room for, in the shape of the picture.
   * @param ratio width by height of the picture @returns where it is then
   */
  async spread(ratio, now) {
    const then = await this.spreading(ratio, now);
    this.busy = false;
    return then;
  }
  async spreading(ratio, now) {
    const room = this.room(), said = this.dots(await this.things()), margin = 26 * room.scale;
    const s = said && !now.cut.length ? now.w / said.w : 1, k = s > 0.4 && s < 5 ? s : 1;
    const most = { w: room.x + room.w - (this.version === 'ribbon' ? now.x : room.x) - margin * 1.4, h: room.y + room.h - (this.version === 'ribbon' ? now.y : room.y) - margin * 1.4 };
    const w = Math.min(most.w, most.h * ratio, 1500 * k), h = w / ratio, want = { w: Math.floor(w / k), h: Math.floor(h / k) };
    if (want.w < 200 || want.h < 150) return now;
    if (!now.cut.length && Math.abs(now.w - want.w * k) < 6 && Math.abs(now.h - want.h * k) < 6) return (this.scale = k), now;
    this.busy = true;
    await this.key('ctrl', 'e');
    const box = await this.until(async () => {
      const all = this.within(await this.things()), edit = (re) => all.find((r) => [EDIT, SPINNER].includes(r.type) && re.test(r.name));
      const wide = edit(/^width\b/i), high = edit(/^height\b/i), ok = all.find(isOk);
      return wide && high && ok && { wide, high, ok, dots: all.find((r) => r.type === RADIO && /^pixels$/i.test(r.name)) };
    }, 1600);
    if (!box) {
      if (!this.inFront || (await this.things()).some(isOk)) await this.key('esc');
      return now;
    }
    if (box.dots && box.dots.selected === false) await this.press(box.dots);
    const took = (await this.write(box.wide, want.w)) && (await this.write(box.high, want.h));
    if (!took) {
      await this.key('esc');
      return now;
    }
    await this.press(box.ok);
    await this.gone();
    await this.pause(220);
    if (this.version === 'new') await this.atFullSize();
    const then = (await this.paper()) || now;
    this.scale = then.cut.length ? k : then.w / want.w;
    if (!(this.scale > 0.4 && this.scale < 5)) this.scale = 1;
    return then;
  }

  /** Puts a number into a box of a dialog and reads it back. */
  async write(field, value) {
    await this.ready();
    const target = this.checkWindow();
    const sameDialog = () => {
      if (String(target) !== String(this.checkWindow())) throw Object.assign(new Error('the Paint dialog changed'), { closed: true });
    };
    const same = (v) => String(v ?? '').replace(/^#/, '').toLowerCase() === String(value).toLowerCase();
    const r = this.types ? null : await untilStopped(this.signal, () => this.uia.setIn?.(target, field, String(value)).catch?.(() => null));
    sameDialog();
    if (r?.quiet) return true;
    await this.input.click(field.x, field.y, { signal: this.signal, count: 2, sure: () => { sameDialog(); this.checkPoint(field.x, field.y); } });
    sameDialog();
    await this.key('ctrl', 'a');
    sameDialog();
    await this.input.type(String(value), this.signal);
    await this.pause(40);
    const now = (await this.things()).find((f) => f.type === field.type && f.name === field.name && Math.abs(f.y - field.y) < 12);
    return now ? same(now.value) : true;
  }

  // --------------------------------------------------------------- the tools ---
  /** @param name brush | pencil | fill */
  async take(name, { sure = false } = {}) {
    if (this.tool === name && !sure) return true;
    const hit = this.has[name] || (name === 'brush' ? this.has.pencil : null);
    if (!hit) return false;
    await this.press(hit);
    await this.pause(90);
    if (this.open().length) {
      this.busy = true;
      const plain = name === 'brush' && (await this.things()).find((r) => r.front && PLAIN_BRUSH.test(r.name) && [ITEM, MENU, BUTTON, RADIO].includes(r.type));
      if (plain) await this.choose(plain);
      else await this.shut(0); // its list has opened, and what he wants is in his hand already
    }
    this.tool = name;
    return true;
  }

  /** The first of the brushes: some other one was in Paint's hand, such as the airbrush. */
  async plainBrush() {
    const { brush } = this.has;
    if (!brush) return false;
    this.busy = true;
    await this.press(this.has.brushes || brush, { list: true });
    const hit = await this.until(async () => (await this.things()).find((r) => r.front && PLAIN_BRUSH.test(r.name) && [ITEM, MENU, BUTTON, RADIO].includes(r.type)), 700);
    if (hit) await this.choose(hit);
    else await this.key('esc');
    await this.shut(0);
    this.tool = 'brush';
    return !!hit;
  }

  /** What the list of sizes offers: [{ size, x, y }]. It stays open. */
  async openSizes() {
    this.busy = true;
    await this.press(this.has.size, { list: true });
    return (await this.until(async () => {
      const all = (await this.things()).filter((r) => r.front && [ITEM, MENU, BUTTON, RADIO].includes(r.type));
      const told = all.map((r) => ({ ...r, size: Number(/\b(\d+)\s?(?:px|pixels?)\b/i.exec(r.name)?.[1]) })).filter((r) => r.size);
      if (told.length) return told;
      const near = all.filter((r) => r.y > this.has.size.y && Math.abs(r.x - this.has.size.x) < 260).sort((a, b) => a.y - b.y);
      return near.length === 4 ? near.map((r, i) => ({ ...r, size: (LIST[this.tool] || LIST.brush)[i] })) : null;
    }, 700)) || [];
  }

  /**
   * @param want the size as Paint counts it @returns the size that it is then, as near as this Paint goes
   */
  async size(want) {
    want = Math.max(1, Math.round(want));
    const now = this.sizes[this.tool];
    if (now === want || !this.has.size) return now ?? want;
    if (this.has.size.type === SLIDER) return (this.sizes[this.tool] = await this.slide(want));
    let at = now;
    if (this.grows && at === undefined) {
      // Down to the least there is and up from there: quicker than the list, and nothing drops down that could stay open.
      await this.grow(-60);
      at = 1;
    } else if (!this.grows) {
      const list = await this.openSizes(), hit = [...list].sort((a, b) => Math.abs(a.size - want) - Math.abs(b.size - want))[0];
      if (hit) await this.choose(hit), (at = hit.size), (this.listed = list.map((l) => l.size));
      else await this.key('esc');
      await this.shut(0);
    }
    if (at !== undefined && this.grows && at !== want) {
      await this.grow(want - at);
      at = want;
    }
    return (this.sizes[this.tool] = at ?? want);
  }

  /** ctrl and + or - on the number pad: one dot broader or narrower each time. */
  async grow(by) {
    await this.ready();
    const go = () => {
      this.checkWindow();
      return this.input.taps(by > 0 ? 'numadd' : 'numsub', Math.abs(by), this.signal);
    };
    await (this.input.withMods ? this.input.withMods(['ctrl'], go) : go());
    await this.pause(30);
  }

  async sliderNow() {
    const r = (await this.things()).find(isSize);
    if (r) this.has.size = r;
    const n = parseFloat(String(r?.value ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  /** Newer Paint: a slider. A click takes it near, the arrow keys to the very number. */
  async slide(want) {
    let now = await this.sliderNow();
    if (now === null) return this.sizes[this.tool] ?? want;
    if (!this.range) {
      await this.press(this.has.size);
      await this.key('home');
      const least = await this.sliderNow();
      await this.key('end');
      const most = await this.sliderNow();
      this.range = least !== null && most > least ? [least, most] : [1, 100];
      now = most ?? now;
    }
    const [least, most] = this.range, goal = Math.max(least, Math.min(most, want));
    const s = this.has.size, upright = s.h > s.w, f = (goal - least) / (most - least || 1), long = (upright ? s.h : s.w) - 16;
    if (Math.abs(now - goal) > 6) {
      await this.ready();
      const x = Math.round(upright ? s.x : s.x - long / 2 + long * f), y = Math.round(upright ? s.y + long / 2 - long * f : s.y);
      await this.input.click(x, y, { signal: this.signal, sure: () => this.checkPoint(x, y) });
      await this.pause(60);
      now = await this.sliderNow();
    }
    for (let i = 0; i < 3 && now !== null && Math.abs(now - goal) >= 0.5; i++) {
      await this.ready();
      await this.input.taps(now < goal ? 'right' : 'left', Math.min(100, Math.round(Math.abs(goal - now))), this.signal);
      await this.pause(50);
      now = await this.sliderNow();
    }
    return now ?? goal;
  }

  // -------------------------------------------------------------- the colours ---
  /**
   * Has this very colour in hand.
   * @param often it is needed again, so it pays to remember where it lies
   * @returns the colour that he then holds, or null when there was no way to it
   */
  async colour(rgb, { often = false } = {}) {
    if (this.rgb && apart(this.rgb, rgb) < 2) return this.rgb;
    // One that nobody can tell from this has been mixed already.
    const like = [...this.squares].find(([k, p]) => p.mixed !== undefined && apart(k.split(',').map(Number), rgb) < 3);
    if (like) rgb = like[0].split(',').map(Number);
    const key = rgb.join(), basic = SWATCHES.find((s) => apart(s.rgb, rgb) < 5);
    let hit = this.squares.get(key);
    if (!hit && basic && !this.squares.looked) await this.findSquares();
    hit ||= basic && this.squares.get(basic.rgb.join());
    // There are only so many places for mixed colours: each new one may have pushed this one on, or out.
    if (hit && hit.mixed !== undefined && hit.mixed !== this.mixed) hit = (this.squares.delete(key), await this.remember(rgb)) ? this.squares.get(key) : null;
    if (hit) {
      await this.press({ ...hit, type: BUTTON });
      return (this.rgb = basic ? basic.rgb : rgb);
    }
    if (this.has.edit && this.exact !== false) {
      const began = Date.now();
      if (await this.mix(rgb)) {
        if (!this.exact && !this.types && !(await this.shows(rgb))) {
          // The boxes had the numbers, but Paint has not taken notice of them. Typed ones it can't miss.
          this.types = true;
          await this.mix(rgb);
        }
        this.cost.colour = Math.max(400, Date.now() - began + (often ? 250 : 0));
        [this.exact, this.failed] = [true, 0];
        this.mixed++;
        if (often) await this.remember(rgb);
        return (this.rgb = rgb);
      }
      if ((this.failed = (this.failed || 0) + 1) > 1) this.exact = false; // once may be a slip
    }
    // No way to the very colour: the nearest that lies there.
    if (!this.squares.looked) await this.findSquares();
    const near = [...this.squares].map(([k, p]) => ({ rgb: k.split(',').map(Number), ...p })).sort((a, b) => apart(a.rgb, rgb) - apart(b.rgb, rgb))[0];
    if (!near) return null;
    await this.press({ ...near, type: BUTTON });
    return (this.rgb = near.rgb);
  }

  /** Is this what lies in "Color 1" now? True as well when that button is nowhere to be seen. */
  async shows(rgb) {
    const r = this.has.first;
    if (!r) return true;
    await this.pause(80);
    const px = await this.look({ x: Math.round(r.x - r.w / 2), y: Math.round(r.y - r.h / 2), w: Math.round(r.w), h: Math.round(r.h) });
    let n = 0;
    for (let i = 0; i < px.data.length; i += 4) if (Math.abs(px.data[i] - rgb[0]) + Math.abs(px.data[i + 1] - rgb[1]) + Math.abs(px.data[i + 2] - rgb[2]) < 14) n++;
    return n > 30;
  }

  /** The two rows of colours, by name or else by eye. */
  async findSquares() {
    this.squares.looked = true;
    const all = (await this.things()).filter((r) => [BUTTON, ITEM, RADIO].includes(r.type) && !r.front);
    for (const s of SWATCHES) {
      const r = all.find((x) => x.name.toLowerCase() === s.name.toLowerCase() || x.name.toLowerCase() === s.name.toLowerCase().replace('gray', 'grey'));
      if (r) this.squares.set(s.rgb.join(), { x: r.x, y: r.y });
    }
    if (this.squares.size >= 10) return;
    const a = this.input.area(this.id), top = { x: a.x, y: a.y, w: a.w, h: Math.max(20, this.room().y - a.y) }, px = await this.look(top), k = px.width / top.w;
    for (const [name, p] of palette(px)) this.squares.set(SWATCHES.find((s) => s.name === name).rgb.join(), { x: Math.round(top.x + p.x / k), y: Math.round(top.y + p.y / k) });
  }

  /** The dialog for a colour of one's own: red, green and blue as numbers. */
  async mix(rgb) {
    this.busy = true; // stays so when he is interrupted: then the dialog that is still open is his own
    const did = await this.mixing(rgb);
    this.busy = false;
    return did;
  }
  async mixing(rgb) {
    await this.press(this.has.edit);
    // Whether a box has come up is told sooner than what is in it.
    if (this.version === 'ribbon') for (let i = 0; i < 25 && this.inFront; i++) await this.pause(20);
    const [r, g, b] = rgb;
    const box = await this.until(async () => {
      const over = this.within(await this.things()), edits = over.filter((t) => [EDIT, SPINNER].includes(t.type)), named = (re) => edits.find((t) => re.test(t.name));
      const ok = over.find(isOk), hex = named(/hex/i);
      let three = [named(/^red\b/i), named(/^green\b/i), named(/^blue\b/i)];
      // In another language the old dialog has the same six boxes: hue, saturation, brightness on the left, red, green, blue on the right.
      if (!three.every(Boolean) && edits.length === 6) three = [...edits].sort((p, q) => q.x - p.x).slice(0, 3).sort((p, q) => p.y - q.y);
      if (ok && (three.every(Boolean) || hex)) return { ok, three: three.every(Boolean) ? three : null, hex };
      const more = over.find((t) => t.type === BUTTON && /^define custom colou?rs/i.test(t.name) && !t.off);
      if (more && !three.some(Boolean)) await this.press(more);
      return null;
    }, 1800);
    const leave = async () => { if (!this.inFront || (await this.things()).some((t) => t.front || isOk(t))) await this.key('esc'); return false; };
    if (!box) return leave();
    let took = false;
    if (box.three) {
      took = true;
      for (const [i, v] of [r, g, b].entries()) took = (await this.write(box.three[i], v)) && took;
    }
    if (!took && box.hex) took = await this.write(box.hex, rgb.map((v) => v.toString(16).padStart(2, '0')).join(''));
    if (!took) return leave();
    await this.press(box.ok);
    return (await this.gone()) || leave();
  }

  /** Paint puts a colour that was mixed next to the others. Where, is seen: then it takes one press the next time. */
  async remember(rgb) {
    const a = this.input.area(this.id), top = { x: a.x, y: a.y, w: a.w, h: Math.max(20, this.room().y - a.y) }, px = await this.look(top), k = px.width / top.w;
    const big = ['first', 'second', 'edit'].map((n) => this.has[n]).filter(Boolean), mine = [];
    for (let y = 4; y < px.height - 4; y += 3) for (let x = 4; x < px.width - 4; x += 3) {
      const at = { x: top.x + x / k, y: top.y + y / k };
      if (big.some((b) => Math.abs(b.x - at.x) <= b.w / 2 && Math.abs(b.y - at.y) <= b.h / 2)) continue;
      if ([[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]].every(([u, v]) => apart(colourAt(px, x + u, y + v), rgb) < 7)) mine.push({ x, y });
    }
    if (!mine.length) return false;
    const one = mine.filter((p) => Math.hypot(p.x - mine[0].x, p.y - mine[0].y) < 40);
    this.squares.set(rgb.join(), { x: Math.round(top.x + one.reduce((n, p) => n + p.x, 0) / one.length / k), y: Math.round(top.y + one.reduce((n, p) => n + p.y, 0) / one.length / k), mixed: this.mixed });
    return true;
  }

  // ------------------------------------------------------------- trying it out ---
  /**
   * A small zigzag in a corner of the empty sheet: does this brush draw, how broad is its line, how fast can he go
   * before corners are lost? It is taken back at once.
   * @returns { ok, sizes: what he can offer, as dots on the screen }
   */
  async tryOut(paper) {
    const area = () => JSON.stringify(this.input.area(this.id)), original = area();
    await this.take('brush', { sure: true });
    if (!(await this.colour([0, 0, 0]))) this.rgb = null;
    const s = this.scale, ox = paper.x + 40, oy = paper.y + 50, draws = async (size) => {
      const long = Math.min(150, paper.w * 0.35), points = [{ x: ox, y: oy }, { x: ox + long, y: oy }];
      for (let i = 1; i <= 6; i++) points.push({ x: Math.round(ox + long - (i % 2) * 34), y: oy + 8 + i * 9 + Math.round(size * s) });
      const began = Date.now(), { step } = this.speed, moves = points.slice(1).reduce((n, p, i) => n + Math.max(1, Math.ceil(Math.hypot(p.x - points[i].x, p.y - points[i].y) / step)), 0);
      await this.ready();
      const sure = () => {
        if (area() !== original) throw Object.assign(new Error('the Paint window moved before the test stroke'), { closed: true });
        this.checkPoint(ox, oy, true);
      };
      sure();
      await this.input.stroke(points, this.signal, { ...this.speed, sure });
      this.cost.step = Math.max(1.2, Math.min(24, (Date.now() - began - this.speed.down - this.speed.up - 60) / moves));
      await this.pause(130);
      sure();
      const px = await this.look(paper), at = (p) => ({ x: ((p.x - paper.x) * px.width) / paper.w, y: ((p.y - paper.y) * px.height) / paper.h });
      // Taken back only when there is something: else that would take back what was before it, such as the size of the sheet.
      let ink = 0;
      for (let v = Math.max(0, Math.floor(at({ x: 0, y: oy - 20 }).y)), end = Math.min(px.height - 2, at({ x: 0, y: oy + 110 }).y); v < end; v++) for (let u = Math.max(2, Math.floor(at({ x: ox - 20, y: 0 }).x)), far = Math.min(px.width - 2, at({ x: ox + long + 20, y: 0 }).x); u < far; u++) { const i = (v * px.width + u) * 4; if (px.data[i] + px.data[i + 1] + px.data[i + 2] < 720) ink++; }
      const bent = points.slice(2, -1).filter((p) => { const q = at(p), c = colourAt(px, q.x, q.y); return !c || c[0] + c[1] + c[2] > 420; }).length;
      if (ink > 3) await this.key('ctrl', 'z');
      await this.pause(60);
      const broad = breadth(px, at(points[0]), at(points[1]));
      this.tried.push({ size, broad, bent, ink });
      return { broad, bent };
    };
    let size = await this.size(8);
    await this.shut();
    let got = await draws(size);
    if (!got.broad) got = await draws(size); // the first press may only have closed something
    if (!got.broad) {
      // Another tool was in its hand, or a brush that only breathes on the paper.
      await this.take('brush', { sure: true });
      await this.plainBrush();
      got = await draws((size = await this.size(8)));
    }
    if (!got.broad && this.has.pencil) {
      await this.take('pencil', { sure: true });
      got = await draws((size = await this.size(4)));
    }
    if (!got.broad) return { ok: false };
    while (got.bent > 1 && this.pace < FAST.length - 1) {
      this.pace++;
      got = await draws(size);
    }
    if (this.has.size) {
      // A brush of so many dots draws a line of so many: else it did not take, and only what the list has can be had.
      const factor = got.broad / size;
      if (Math.abs(factor - s) > 0.35 * s && factor > 0.4 && factor < 4) this.scale = factor;
    } else this.fixed = got.broad;
    if (this.has.size && this.has.size.type !== SLIDER) {
      this.grows = true;
      await this.grow(6);
      const more = await draws(size + 6);
      if (more.broad > got.broad + 3) this.sizes[this.tool] = size + 6;
      else (this.grows = false), (this.sizes[this.tool] = size);
    }
    if (this.has.edit) await this.colour([96, 104, 116]); // does the dialog work, and how long does it take?
    return { ok: true, sizes: this.offers() };
  }

  /** Widths of a line that can be had here, in dots of the screen. */
  offers() {
    if (!this.has.size) return [Math.max(1, Math.round(this.fixed || 5))];
    const most = this.has.size.type === SLIDER ? this.range?.[1] || 50 : this.grows ? 50 : 8;
    const all = this.has.size.type === SLIDER || this.grows ? [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 32, 40, 50] : this.listed || LIST.brush;
    return all.filter((n) => n <= most).map((n) => Math.round(n * this.scale * 10) / 10);
  }

  /** What the planner is told about this Paint. */
  tools() {
    const { step, down, up } = this.speed, { cost } = this;
    return { pace: { stride: step, lift: down + up + 60, ...(cost.step ? { step: cost.step } : {}), ...(cost.colour ? { colour: cost.colour } : {}) }, sizes: this.offers(), brushes: ['brush', ...(this.has.pencil ? ['pencil'] : [])], fill: !!this.has.fill, custom: !!this.has.edit && this.exact !== false, colours: SWATCHES.map((s) => ({ name: s.name, rgb: s.rgb })) };
  }
}

module.exports = { PaintApp, LEAST, isPaint, isNew, documentName, FAST, SHARE, waitForCanvas };
