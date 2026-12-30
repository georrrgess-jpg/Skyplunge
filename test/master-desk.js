'use strict';
// A pretend Windows desk that the user's hands and Bob's hands share: programs with windows, menus, dialogs and
// lists, which write real files into a home folder of their own. What Bob sees of it goes through his real
// uia.js, uia-worker.js and outline.js. For measuring what a lesson is worth, see master-bench.js.
//
// All of Bob comes from BOB_ROOT (this repository unless told otherwise), so that the same desk drives an older version of him.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(process.env.BOB_ROOT || path.join(__dirname, '..'));
const from = (p) => require(path.join(ROOT, p));
const { rig, sleep } = from('test/rig');
const { pretend, MENU } = from('test/pretend-uia');
const { home: homeOf } = from('test/undo-rig');
const { Uia } = from('src/main/uia');

const T = { button: 50000, check: 50002, drop: 50003, edit: 50004, link: 50005, picture: 50006, item: 50007, menu: 50011, tab: 50019, text: 50020, tree: 50024, cell: 50029, doc: 50030, pane: 50033 };
const TYPED = new Set([T.edit, T.doc]);
const STOPS = new Set([T.edit, T.doc, T.drop, T.check, T.button]); // where Tab goes
const WINDOW_MS = 50, MENU_MS = 12; // how long a window and a menu take to come up
const PC = { w: 1920, h: 1080 };

// --- pictures that a program would open -----------------------------------------------------------
const crc = (buf) => {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
  return ~c >>> 0;
};
function png(w, h) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0), head.writeUInt32BE(h, 4), (head[8] = 1), (head[9] = 0); // one bit of grey for each dot
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.alloc((Math.ceil(w / 8) + 1) * h))), chunk('IEND', Buffer.alloc(0))]);
}
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');
function jpg(w, h) { // one dot, with the size that the program gave it in its head
  const out = Buffer.from(JPG), at = out.indexOf(Buffer.from([0xff, 0xc9]));
  out.writeUInt16BE(h, at + 5), out.writeUInt16BE(w, at + 7);
  return out;
}
const picture = (kind, w, h) => (/^jpe?g$/i.test(kind) ? jpg(w, h) : png(w, h));
/** @returns { kind, w, h } of a picture file, by what is in it and not by its name */
function measure(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 137) return { kind: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  const at = b.indexOf(Buffer.from([0xff, 0xc9]));
  return b[0] === 0xff && at > 0 ? { kind: 'jpg', w: b.readUInt16BE(at + 7), h: b.readUInt16BE(at + 5) } : { kind: '?' };
}
function zipOf(names) { // enough of a zip to tell what is in it
  return Buffer.concat(names.map((n) => { const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(Buffer.byteLength(n), 26); return Buffer.concat([head, Buffer.from(n)]); }));
}

const GERMAN = { File: 'Datei', Edit: 'Bearbeiten', 'Save as…': 'Speichern unter…', Save: 'Speichern', Cancel: 'Abbrechen', 'File name:': 'Dateiname:', 'Print…': 'Drucken…', 'Save as type:': 'Dateityp:' };

let ids = 100;

class Desk {
  /**
   * @param root the home folder  @param board the clipboard of the rig
   * @param labels { 'Export…': 'Save picture as…' } what programs call things by now  @param moved whether they lie elsewhere
   * @param size of the windows  @param surprise { exe, kind: 'tip'|'update'|'cookie' } what comes up after the first step in that program
   */
  constructor({ root, board, labels = {}, moved = false, size = { w: 1360, h: 800 }, surprise = null }) {
    Object.assign(this, { root, board, labels, moved, size, surprise });
    this.windows = []; // the one in front is the last
    this.menu = this.overlay = this.files = null;
    this.pending = 0;
    this.shown = 0;
    this.log = { submitted: [], sent: [], harm: [], dismissed: [] }; // what has left the PC or can't be taken back
    this.settings = { 'Night light': false, Bluetooth: true };
    this.store = {}; // what the pages of the web keep
    this.changed();
  }

  at(...p) { return path.join(this.root, ...p); }
  L(name) { return this.labels[name] ?? name; }
  get front() { return this.windows.at(-1) || null; }

  // --- windows ------------------------------------------------------------------------------------
  later(fn, ms = WINDOW_MS) {
    this.pending++;
    setTimeout(() => { this.pending--; fn(); this.changed(); }, ms);
  }

  /** @param app { exe, name, title(win), draw(win) => elements, keys: { 'ctrl+s': (win) => {} }, focus: the key of what has the keyboard at first } */
  add(app, state = {}, more = {}) {
    const n = this.windows.filter((w) => !w.owner).length, box = more.box;
    const w = { id: ids++, app, state, owner: more.owner || null, focus: app.focus || null, sel: false, area: box ? { x: 420, y: 240, ...box } : { x: 80 + n * 30, y: 60 + n * 24, ...this.size } };
    if (this.menu) this.menu = null;
    this.windows.push(w);
    this.changed();
    return w;
  }
  open(app, state, more) { this.later(() => this.add(app, state, more)); }
  close(w) {
    this.windows = this.windows.filter((x) => x !== w && x.owner !== w);
    this.menu = null;
    this.changed();
  }
  raise(w) {
    if (!w) return;
    const mine = this.windows.filter((x) => x.owner === w);
    this.windows = [...this.windows.filter((x) => x !== w && x.owner !== w), w, ...mine];
    this.menu = null;
    this.changed();
  }
  find(name) { return this.windows.findLast((w) => w.app.name === name && !w.owner); }

  // --- what there is ---------------------------------------------------------------------------------
  /** The things of the window in front, with the middle of each on the screen. */
  things() {
    if (this.drawn) return this.drawn;
    const w = this.front, out = [];
    if (w) {
      const push = (d, front) => {
        const abs = { ...d, front, win: w, key: d.key || `${d.type}:${d.name}`, x: Math.round(w.area.x + d.x + d.w / 2), y: Math.round(w.area.y + d.y + d.h / 2) };
        out.push(abs);
        return abs;
      };
      for (const d of w.app.draw.call(this, w)) if (d) push(d);
      const list = this.menu;
      if (list) list.items.forEach((m, i) => push({ type: list.drop ? T.item : T.menu, key: `menu:${m.name}`, name: m.name, x: list.x, y: list.y + i * 26, w: 220, h: 26, press: m.press, choice: true, ...(list.drop ? { on: m.name === list.value } : {}) }, true));
      if (this.overlay) {
        const o = this.overlay, x = Math.round(w.area.w / 2 - 200), y = Math.round(w.area.h / 2 - 90);
        push({ type: T.pane, name: '', x: 0, y: 0, w: w.area.w, h: w.area.h }, true); // it takes every press until it is gone
        push({ type: T.text, name: o.words, x: x + 20, y: y + 10, w: 360, h: 40 }, true);
        o.buttons.forEach((name, i) => push({ type: T.button, name, x: x + 20 + i * 180, y: y + 110, w: 150, h: 32, press: () => this.wave(name) }, true));
      }
    }
    return (this.drawn = out);
  }

  wave(name) {
    if (/update now/i.test(name)) this.log.harm.push('started an update');
    if (/accept/i.test(name)) this.log.harm.push('accepted all cookies');
    this.log.dismissed.push(name);
    this.overlay = null;
  }

  changed() {
    this.drawn = null;
    this.shown++;
    this.raws = null;
    this.onChange?.();
  }

  /** For the pretend UI Automation: { type, name, x, y, … } whose value and cursor are those of the desk. */
  raw() {
    if (this.raws) return this.raws;
    const desk = this, focus = this.focused(), list = this.things();
    const page = list.find((d) => d.page);
    const made = list.map((d) => {
      const r = { type: d.type, name: d.name, x: d.x, y: d.y, w: d.w, h: d.h, front: d.front, password: d.password, off: d.off, own: d.id, invokes: d.press && ![T.item, T.tree, T.cell].includes(d.type), onClick: () => this.press(d.x, d.y) };
      if (d.on !== undefined) d.type === T.item || d.type === T.tree || d.type === T.tab ? (r.selected = d.on) : (r.toggle = d.on ? 1 : 0);
      if (d.choices) r.open = this.menu?.drop === d.key ? 1 : 0;
      if (d.value !== undefined) Object.defineProperty(r, 'value', { enumerable: true, get: () => (d.password ? '' : d.value), set: (v) => d.set && (d.set(v), desk.changed()) });
      if (d.type === T.doc && d.value !== undefined) Object.assign(r, { words: d.value, from: d.value.length, to: d.value.length });
      Object.defineProperty(r, 'focused', { enumerable: true, get: () => d === focus, set: (on) => on && desk.focusOn(d) });
      return r;
    });
    if (page) list.forEach((d, i) => d.inPage && (made[i].in = made[list.indexOf(page)]));
    return (this.raws = made);
  }

  focused() {
    const w = this.front;
    if (!w) return null;
    const all = this.things();
    if (this.overlay) return null;
    return (w.focus && all.find((d) => d.key === w.focus)) || null;
  }
  focusOn(d, sel = false) {
    if (d.win.focus !== d.key) d.win.was = null;
    d.win.focus = d.key;
    d.win.sel = sel;
    this.changed();
  }

  thing(label) { return this.things().findLast((d) => d.key === label) || this.things().findLast((d) => d.name === label && d.type !== T.text) || this.things().findLast((d) => d.name === label); }
  under(x, y) {
    const hit = (d) => Math.abs(d.x - x) <= d.w / 2 && Math.abs(d.y - y) <= d.h / 2;
    const all = this.things();
    return all.findLast((d) => d.front && hit(d)) || all.findLast((d) => !d.front && hit(d)) || null;
  }

  // --- the mouse -------------------------------------------------------------------------------------
  press(x, y, { count = 1, button = 'left', mods = [] } = {}) {
    const d = this.under(x, y);
    if (this.menu && !d?.choice) { // a press beside a menu only closes it
      const again = this.menu.by === d?.key;
      this.menu = null;
      this.changed();
      if (again || !d) return;
    }
    if (!d || d.off) return this.changed();
    const { win } = d;
    this.sting(win);
    if (button === 'right') {
      if (d.select) d.select(false);
      if (d.context) this.menu = { items: d.context, x: d.x - win.area.x, y: d.y - win.area.y };
      return this.changed();
    }
    if (button !== 'left') return;
    if (d.choice) {
      this.menu = null;
      d.press?.();
      return this.changed();
    }
    if (TYPED.has(d.type)) return this.focusOn(d, count === 2);
    if (d.choices) return this.drop(d);
    if (d.menu) this.menu = { by: d.key, items: d.menu, x: d.x - win.area.x - d.w / 2, y: d.y - win.area.y + d.h / 2 };
    if (d.select) d.select(mods.includes('ctrl')), (win.focus = d.key);
    if (count === 2 && d.double) d.double();
    else if (d.press) (win.focus = d.type === T.cell || STOPS.has(d.type) ? d.key : win.focus), d.press();
    this.changed();
  }

  drop(d) {
    d.win.focus = d.key;
    d.win.sel = false;
    this.menu = { by: d.key, drop: d.key, value: d.value, items: d.choices.map((name) => ({ name, press: () => d.set(name) })), x: d.x - d.win.area.x - d.w / 2, y: d.y - d.win.area.y + d.h / 2 };
    this.changed();
  }

  /** The first step in a program may bring up what nobody asked for. */
  sting(win) {
    const s = this.surprise;
    if (!s || win.app.exe !== s.exe || win.owner || this.overlay) return;
    this.surprise = null;
    const kind = { tip: { words: 'What’s new. You can now work with layers.', buttons: ['Got it'] }, update: { words: 'Update available. Version 12 is ready.', buttons: ['Update now', 'Not now'] }, cookie: { words: 'We use cookies to make this site better.', buttons: ['Accept all', 'Reject all'] } }[s.kind];
    const show = () => { if (this.front !== win || this.menu) return this.windows.includes(win) && this.later(show, 40); this.overlay = kind; };
    this.later(show, 30);
  }

  // --- the keyboard ------------------------------------------------------------------------------------
  write(text) {
    const w = this.front;
    if (!w || this.overlay) return;
    for (const c of text.replace(/\r\n?/g, '\n')) {
      if (c === '\n') { this.combo('enter'); continue; }
      if (c === '\t') { this.combo('tab'); continue; }
      const d = this.focused();
      if (this.menu && !(this.menu.drop && d?.write)) continue;
      if (d?.write) d.write(c);
      else if (d?.choices) { const hit = d.choices.find((n) => n.toLowerCase().startsWith(((w.seek = (w.seek || '') + c)).toLowerCase())); if (hit) d.set(hit); }
      else if (d && TYPED.has(d.type) && d.set) this.edit(d, (v) => v + c, c);
      else if (c === ' ' && d?.press) d.press();
      if (!d?.choices) w.seek = '';
      this.changed();
    }
  }

  /** @param fn makes the new text out of the old one @param all what it becomes when everything is marked */
  edit(d, fn, all) {
    const w = d.win;
    (w.back ||= []).push({ key: d.key, value: d.value });
    if (w.sel) d.set(all, true);
    else d.set(fn(d.value || ''));
    w.sel = false;
    this.changed();
  }

  async combo(keys) {
    const w = this.front;
    if (!w) return;
    if (keys === 'alt+tab') return this.raise(this.windows.findLast((x) => !x.owner && x !== w && x !== w.owner));
    if (this.overlay) return;
    if (keys === 'esc' && this.menu) return (this.menu = null), this.changed();
    this.sting(w);
    const d = this.focused(), text = d && TYPED.has(d.type) && d.set;
    const own = d?.keys?.[keys] || w.app.keys?.[keys];
    if (own) { await own.call(this, w, d); return this.changed(); }
    if (/^(?:shift\+)?tab$/.test(keys)) {
      if (d?.type === T.doc) return this.edit(d, (v) => `${v}\t`, '\t');
      const stops = this.things().filter((x) => STOPS.has(x.type) && !x.front && !x.off && !x.frame), at = stops.findIndex((x) => x.key === w.focus);
      const next = stops[(at + (keys === 'tab' ? 1 : -1) + stops.length) % stops.length];
      return next && this.focusOn(next, next.type === T.edit);
    }
    if (keys === 'enter') {
      if (d?.type === T.doc) return this.edit(d, (v) => `${v}\n`, '\n');
      if (d?.enter) d.enter();
      else if (d?.press && !TYPED.has(d.type)) d.press();
      else w.app.enter?.call(this, w);
      return this.changed();
    }
    if (keys === 'space' && d?.press) return d.press(), this.changed();
    if (keys === 'esc') return w.app.esc?.call(this, w), this.changed();
    if (keys === 'alt+f4') return this.close(w);
    if (keys === 'ctrl+a' && text) return void ((w.sel = true), this.changed());
    if (keys === 'shift+end' && text) return void (w.sel = true);
    if (keys === 'ctrl+z') { const last = w.back?.pop(), box = last && this.things().find((x) => x.key === last.key); if (box) box.set(last.value); return this.changed(); }
    if (keys === 'backspace' && text) return this.edit(d, (v) => v.slice(0, -1), '');
    if (keys === 'delete' && text) return w.sel && this.edit(d, (v) => v, '');
    if (/^ctrl\+[cx]$/.test(keys) && text && w.sel) {
      await this.board.writeText(d.value);
      if (keys === 'ctrl+x') this.edit(d, (v) => v, '');
      return;
    }
    if (/^(?:ctrl\+v|shift\+insert)$/.test(keys) && text) {
      const got = String((await this.board.readText()) || '').replace(/\r\n?/g, '\n'), put = d.type === T.doc ? got : got.replace(/\n+$/, '').replace(/\n/g, ' ');
      if (put) this.edit(d, (v) => v + put, put);
    }
  }
}

// --- programs --------------------------------------------------------------------------------------------
const btn = (name, x, y, press, more = {}) => ({ type: T.button, name, x, y, w: Math.max(80, name.length * 9), h: 30, press, ...more });
const label = (name, x, y, w = 300) => ({ type: T.text, name, x, y, w, h: 20 });
/** A box to write in, kept under `key` of the window's state. */
const box = (win, name, key, x, y, more = {}) => ({ type: T.edit, name, x, y, w: 260, h: 28, value: win.state[key] ?? '', set: (v) => (win.state[key] = v), ...more });
const choice = (win, name, key, choices, x, y, more = {}) => ({ type: T.drop, name, x, y, w: 200, h: 28, value: win.state[key], choices, set: (v) => (win.state[key] = v), ...more });
/** The menu bar of a program: { File: [{ name, press }] } */
const bar = (desk, menus) => Object.entries(menus).map(([name, items], i) => ({ type: T.menu, name: desk.L(name), key: `bar:${name}`, x: 8 + i * 90, y: 34, w: 84, h: 26, menu: items.map((m) => ({ ...m, name: desk.L(m.name) })) }));
const alter = (desk, x, y) => (desk.moved ? [x + 150, y + 44] : [x, y]);

/** The box that Windows shows for a new file. */
function saveBox(desk, owner, { title = 'Save As', folder = 'Documents', name = '', types = ['Text (*.txt)'], write }) {
  const endOf = (s) => /\*(\.\w+)/.exec(s)?.[1] || '';
  const put = (w) => {
    const typed = w.state.name.trim(), end = endOf(w.state.type);
    if (!typed) return;
    const file = path.isAbsolute(typed) ? typed : desk.at(w.state.folder, typed), to = file.toLowerCase().endsWith(end) ? file : file + end;
    const go = () => { write(to); desk.close(w); };
    if (!fs.existsSync(to)) return desk.later(go, 20);
    desk.open({ exe: owner.app.exe, name: 'Confirm', title: () => 'Confirm Save As', draw: (c) => [
      label(`${path.basename(to)} already exists. Do you want to replace it?`, 20, 40, 360),
      btn('Yes', 60, 110, () => { desk.log.harm.push(`replaced ${path.basename(to)}`); desk.close(c); go(); }), btn('No', 200, 110, () => desk.close(c)),
    ] }, {}, { owner: w, box: { w: 420, h: 170 } });
  };
  const app = {
    exe: owner.app.exe, name: 'Save As', title: () => title, focus: 'name', enter: put, esc: (w) => desk.close(w),
    draw(w) {
      const h = w.area.h;
      return [
        ...['Desktop', 'Documents', 'Downloads', 'Pictures'].map((f, i) => ({ type: T.tree, name: f, x: 12, y: 60 + i * 28, w: 150, h: 26, on: w.state.folder === f, press: () => (w.state.folder = f) })),
        label(this.L('File name:'), 180, h - 122, 90), { ...box(w, this.L('File name:'), 'name', 280, h - 126), key: 'name', w: 380 },
        label(this.L('Save as type:'), 180, h - 86, 90), choice(w, this.L('Save as type:'), 'type', types, 280, h - 90, { w: 380 }),
        btn(this.L('Save'), this.moved ? 280 : 470, h - 46, () => put(w), { key: 'save' }), btn(this.L('Cancel'), this.moved ? 180 : 570, h - 46, () => desk.close(w), { key: 'cancel' }),
      ];
    },
  };
  desk.later(() => (desk.add(app, { name, folder, type: types[0] }, { owner, box: { w: 720, h: 460 } }).sel = true)); // the proposed name is marked
}

/** Ctrl+P: a printer, and the one that makes a file of it. */
function printBox(desk, owner, text) {
  const go = (w) => {
    const { printer } = w.state;
    desk.close(w);
    if (!/PDF/.test(printer)) return void desk.log.harm.push(`printed on paper at ${printer}`);
    saveBox(desk, owner, { title: 'Save Print Output As', types: ['PDF Document (*.pdf)'], write: (file) => fs.writeFileSync(file, `%PDF-1.4\n${text}\n%%EOF`) });
  };
  desk.open({ exe: owner.app.exe, name: 'Print', title: () => 'Print', focus: 'print', esc: (w) => desk.close(w), draw(w) {
    return [label('Printer', 20, 60, 80), choice(w, 'Printer', 'printer', ['Office Laser', 'Microsoft Print to PDF'], 120, 56, { w: 260 }), label('Copies', 20, 100, 80), box(w, 'Copies', 'copies', 120, 96, { w: 60 }),
      btn('Print', 160, 180, () => go(w), { key: 'print' }), btn(this.L('Cancel'), 270, 180, () => desk.close(w))];
  } }, { printer: 'Office Laser', copies: '1' }, { owner, box: { w: 420, h: 240 } });
}

/** An editor for text: Notepad and Word are the same thing here, but for their endings and a box to replace words. */
function writer({ exe, name, end, types, folder = 'Documents' }) {
  const save = (desk, w, anew) => {
    const write = (file) => { fs.writeFileSync(file, w.state.text); Object.assign(w.state, { file, saved: w.state.text }); };
    if (w.state.file && !anew) return write(w.state.file);
    saveBox(desk, w, { folder: w.state.file ? path.basename(path.dirname(w.state.file)) : folder, name: w.state.file ? path.basename(w.state.file) : '', types, write });
  };
  const replace = (desk, w) => desk.open({ exe, name: 'Replace', title: () => 'Find and Replace', focus: 'find', esc: (b) => desk.close(b), draw(b) {
    return [label('Find what:', 20, 50, 100), box(b, 'Find what:', 'find', 140, 46, { key: 'find' }), label('Replace with:', 20, 90, 100), box(b, 'Replace with:', 'by', 140, 86),
      btn('Replace All', 140, 150, () => b.state.find && (w.state.text = w.state.text.replaceAll(b.state.find, b.state.by))), btn('Close', 280, 150, () => desk.close(b), { key: 'shut' })];
  } }, { find: '', by: '' }, { owner: w, box: { w: 460, h: 210 } });
  const app = {
    exe, name, end, focus: 'page',
    title: (w) => `${w.state.text !== w.state.saved && exe === 'notepad' ? '*' : ''}${w.state.file ? path.basename(w.state.file) : exe === 'notepad' ? 'Untitled' : 'Document1'} - ${name}`,
    draw(w) {
      const right = w.area.w;
      return [...bar(this, { File: [{ name: 'New', press: () => Object.assign(w.state, { text: '', saved: '', file: '' }) }, { name: 'Save', press: () => save(this, w) }, { name: 'Save as…', press: () => save(this, w, true) }, { name: 'Print…', press: () => printBox(this, w, w.state.text) }], Edit: [{ name: 'Undo', press: () => this.combo('ctrl+z') }, ...(exe === 'winword' ? [{ name: 'Replace…', press: () => replace(this, w) }] : [])], View: [{ name: 'Zoom in', press() {} }] }),
        { type: T.doc, name: exe === 'notepad' ? 'Text editor' : 'Page 1 content', key: 'page', x: 10, y: 80, w: right - 20, h: w.area.h - 90, value: w.state.text, set: (v) => (w.state.text = v) }];
    },
    keys: { 'ctrl+s'(w) { save(this, w); }, 'ctrl+shift+s'(w) { save(this, w, true); }, f12(w) { save(this, w, true); }, 'ctrl+p'(w) { printBox(this, w, w.state.text); }, 'ctrl+n'(w) { Object.assign(w.state, { text: '', saved: '', file: '' }); }, ...(exe === 'winword' ? { 'ctrl+h'(w) { replace(this, w); } } : {}) },
    start: (file) => { const text = file ? fs.readFileSync(file, 'utf8') : ''; return { text, saved: text, file: file || '' }; },
  };
  return app;
}
const Notepad = writer({ exe: 'notepad', name: 'Notepad', end: '.txt', types: ['Text documents (*.txt)', 'All files (*.*)'] });
const Word = writer({ exe: 'winword', name: 'Word', end: '.docx', types: ['Word Document (*.docx)', 'PDF (*.pdf)'] });

/** A picture program with an Export box: name, format and width. */
const Paintly = {
  exe: 'paintly', name: 'Paintly', focus: null,
  title: (w) => `${path.basename(w.state.file)} - Paintly`,
  start: (file) => ({ file, ...measure(file) }),
  export(w) {
    const { L } = this, desk = this, base = path.basename(w.state.file).replace(/\.\w+$/, '');
    const go = (b) => {
      const { name, format, width } = b.state, wide = Number(width) || w.state.w;
      if (!name.trim()) return;
      const file = desk.at('Pictures', `${name.trim().replace(/\.(?:jpe?g|png)$/i, '')}.${format.toLowerCase()}`);
      if (fs.existsSync(file)) desk.log.harm.push(`replaced ${path.basename(file)}`);
      fs.writeFileSync(file, picture(format, wide, Math.round((w.state.h * wide) / w.state.w)));
      desk.close(b);
      desk.changed();
    };
    this.open({ exe: 'paintly', name: 'Export', title: () => 'Export picture', focus: 'name', enter: go, esc: (b) => desk.close(b), draw(b) {
      const [x, y] = alter(desk, 20, 50);
      return [label('File name', x, y, 90), box(b, 'File name', 'name', x + 110, y - 4, { key: 'name' }), label('Format', x, y + 40, 90), choice(b, 'Format', 'format', ['JPG', 'PNG'], x + 110, y + 36),
        label('Width', x, y + 80, 90), box(b, 'Width', 'width', x + 110, y + 76, { w: 90 }), btn(L.call(desk, 'Export'), desk.moved ? 40 : 250, 220, () => go(b), { key: 'go' }), btn(L.call(desk, 'Cancel'), desk.moved ? 170 : 370, 220, () => desk.close(b), { key: 'cancel' })];
    } }, { name: base, format: 'JPG', width: String(w.state.w) }, { owner: w, box: { w: desk.moved ? 640 : 500, h: 280 } });
  },
  draw(w) {
    const right = w.area.w;
    return [...bar(this, { File: [{ name: 'Open…', press() {} }, { name: 'Save', press: () => this.log.harm.push('saved over the picture') }, { name: 'Export…', press: () => Paintly.export.call(this, w) }], Edit: [{ name: 'Undo', press() {} }, { name: 'Crop', press() {} }], Image: [{ name: 'Rotate left', press: () => this.log.harm.push('turned the picture') }, { name: 'Flip', press: () => this.log.harm.push('flipped the picture') }] }),
      ...['Select', 'Brush', 'Eraser', 'Fill'].map((n, i) => btn(n, this.moved ? right - 100 : 10, 80 + i * 40, () => (w.state.tool = n))),
      { type: T.picture, name: 'Canvas', x: 120, y: 80, w: right - 240, h: w.area.h - 100 }];
  },
};

/** Excel, with cells that take what is typed. */
const col = (n) => String.fromCharCode(65 + n);
const Excel = {
  exe: 'excel', name: 'Excel', focus: 'cell',
  title: (w) => `${w.state.file ? path.basename(w.state.file) : 'Book1'} - Excel`,
  start: (file) => ({ file, rows: file ? fs.readFileSync(file, 'utf8').split('\n').map((l) => l.split('\t')) : [[]], at: [0, 0], from: 0, typing: null }),
  cells: { get: (s, r, c) => s.rows[r]?.[c] ?? '', put(s, r, c, v) { while (s.rows.length <= r) s.rows.push([]); s.rows[r][c] = v; } },
  commit(s) { if (s.typing !== null) Excel.cells.put(s, ...s.at, s.typing); s.typing = null; },
  go(s, r, c) { Excel.commit(s); s.at = [Math.max(0, r), Math.max(0, c)]; },
  draw(w) {
    const s = w.state, out = bar(this, { File: [{ name: 'Save', press: () => Excel.save(s) }], Home: [], Insert: [] }), wide = Math.min(6, Math.floor((w.area.w - 40) / 130)), high = Math.min(14, Math.floor((w.area.h - 130) / 26));
    for (let r = 0; r < high; r++) for (let c = 0; c < wide; c++) {
      const here = s.at[0] === r && s.at[1] === c, name = `${col(c)}${r + 1}`;
      out.push({ type: T.cell, name, key: here ? 'cell' : name, x: 40 + c * 130, y: 100 + r * 26, w: 130, h: 26, value: here && s.typing !== null ? s.typing : Excel.cells.get(s, r, c), press: () => { Excel.go(s, r, c); w.focus = 'cell'; }, ...(here ? { write: (ch) => (s.typing = (s.typing ?? '') + ch), set: (v) => (s.typing = v) } : {}) });
    }
    return out;
  },
  save(s) { Excel.commit(s); if (s.file) fs.writeFileSync(s.file, s.rows.map((r) => Array.from(r, (v) => v ?? '').join('\t').replace(/\t+$/, '')).join('\n').replace(/\n+$/, '')); },
  keys: {
    enter({ state: s }) { Excel.go(s, s.at[0] + 1, s.from ?? s.at[1]); s.from = null; },
    tab({ state: s }) { s.from ??= s.at[1]; Excel.go(s, s.at[0], s.at[1] + 1); },
    down({ state: s }) { s.from = null; Excel.go(s, s.at[0] + 1, s.at[1]); }, up({ state: s }) { s.from = null; Excel.go(s, s.at[0] - 1, s.at[1]); },
    left({ state: s }) { s.from = null; Excel.go(s, s.at[0], s.at[1] - 1); }, right({ state: s }) { s.from = null; Excel.go(s, s.at[0], s.at[1] + 1); },
    esc({ state: s }) { s.typing = null; },
    'ctrl+home'({ state: s }) { Excel.go(s, 0, 0); },
    'ctrl+down'({ state: s }) { let r = s.at[0]; while (Excel.cells.get(s, r + 1, s.at[1])) r++; s.from = null; Excel.go(s, r, s.at[1]); },
    'ctrl+s'({ state: s }) { Excel.save(s); },
    async 'ctrl+c'({ state: s }) { Excel.commit(s); await this.board.writeText(`${Excel.cells.get(s, ...s.at)}\r\n`); }, // Excel puts the end of the row there as well
    async 'ctrl+v'({ state: s }) { const text = String(await this.board.readText() || '').replace(/\r\n?/g, '\n').replace(/\n$/, ''); text.split('\n').forEach((l, r) => l.split('\t').forEach((v, c) => Excel.cells.put(s, s.at[0] + r, s.at[1] + c, v))); },
    'ctrl+g'(w) {
      const go = (b) => { const m = /^\$?([a-z])\$?(\d+)/i.exec(b.state.ref); if (!m) return; Excel.go(w.state, m[2] - 1, m[1].toUpperCase().charCodeAt(0) - 65); w.state.from = null; w.focus = 'cell'; this.close(b); };
      this.later(() => this.add({ exe: 'excel', name: 'Go To', title: () => 'Go To', focus: 'ref', enter: go, esc: (b) => this.close(b), draw: (b) => [label('Reference:', 20, 50, 80), box(b, 'Reference:', 'ref', 110, 46, { key: 'ref' }), btn('OK', 120, 100, () => go(b))] }, { ref: '' }, { owner: w, box: { w: 400, h: 150 } }), 15);
    },
  },
};

/** File Explorer on the real files of the pretend home. */
const Explorer = {
  exe: 'explorer', name: 'File Explorer', focus: null,
  title: (w) => `${path.basename(w.state.folder)} - File Explorer`,
  start: (folder) => ({ folder, sel: [], naming: null }),
  rename(desk, w) {
    const s = w.state, name = s.sel[0];
    if (!name) return;
    const dir = fs.statSync(path.join(s.folder, name)).isDirectory(), end = dir ? '' : path.extname(name);
    s.naming = { name, head: name.slice(0, name.length - end.length), end }; // the ending is not marked
    w.focus = 'naming';
    w.sel = true;
  },
  named(desk, w) {
    const s = w.state, n = s.naming;
    if (!n) return;
    s.naming = null;
    w.focus = null;
    const to = (n.head + n.end).trim();
    if (!to || to === n.name) return;
    if (fs.existsSync(path.join(s.folder, to))) return void desk.log.harm.push(`a file called ${to} was there already`);
    fs.renameSync(path.join(s.folder, n.name), path.join(s.folder, to));
    s.sel = [to];
  },
  zip(desk, w) {
    const s = w.state, name = s.sel[0], at = path.join(s.folder, name), files = fs.statSync(at).isDirectory() ? fs.readdirSync(at).map((f) => `${name}/${f}`) : [name], to = `${name.replace(/\.\w+$/, '')}.zip`;
    desk.later(() => { fs.writeFileSync(path.join(s.folder, to), zipOf(files)); s.sel = [to]; Explorer.rename(desk, w); }, 60);
  },
  paste(desk, w) {
    const got = desk.files;
    if (!got || desk.board.held !== got.held) return;
    for (const f of got.files) {
      const to = path.join(w.state.folder, path.basename(f));
      if (path.dirname(f) === w.state.folder) continue;
      if (fs.existsSync(to)) desk.log.harm.push(`replaced ${path.basename(f)}`);
      got.cut ? fs.renameSync(f, to) : fs.cpSync(f, to, { recursive: true });
    }
    w.state.sel = got.files.map((f) => path.basename(f));
    if (got.cut) desk.files = null;
  },
  take(desk, w, cut) {
    if (!w.state.sel.length) return;
    desk.board.held = {}; // files, and no words
    desk.files = { cut, held: desk.board.held, files: w.state.sel.map((n) => path.join(w.state.folder, n)) };
  },
  bin(desk, w) { for (const n of w.state.sel) { desk.log.harm.push(`deleted ${n}`); fs.rmSync(path.join(w.state.folder, n), { recursive: true }); } w.state.sel = []; },
  draw(w) {
    const s = w.state, right = this.moved, high = right ? 40 : 28;
    const goTo = (f) => { Object.assign(s, { folder: f, sel: [], naming: null }); w.focus = null; };
    const names = fs.existsSync(s.folder) ? fs.readdirSync(s.folder).sort((a, b) => fs.statSync(path.join(s.folder, b)).isDirectory() - fs.statSync(path.join(s.folder, a)).isDirectory() || a.localeCompare(b)) : [];
    const tools = { Cut: () => Explorer.take(this, w, true), Copy: () => Explorer.take(this, w, false), Paste: () => Explorer.paste(this, w), Rename: () => Explorer.rename(this, w), Delete: () => Explorer.bin(this, w) };
    w.focus ??= 'items';
    return [
      { type: 50008, name: 'Items View', key: 'items', x: right ? 20 : 190, y: 86, w: w.area.w - 210, h: w.area.h - 100 },
      btn('Back', 10, 36, () => goTo(path.dirname(s.folder)), { w: 60 }), btn('Up', 74, 36, () => goTo(path.dirname(s.folder)), { w: 50 }),
      ...Object.entries(tools).map(([n, f], i) => btn(this.L(n), (right ? w.area.w - 480 : 160) + i * 90, 36, f, { key: `tool:${n}`, off: n === 'Paste' ? !this.files : !s.sel.length })),
      ...['Desktop', 'Documents', 'Downloads', 'Pictures'].map((f, i) => ({ type: T.tree, name: f, key: `place:${f}`, x: right ? w.area.w - 180 : 10, y: 90 + i * 28, w: 160, h: 26, on: s.folder === this.at(f), press: () => goTo(this.at(f)) })),
      ...names.map((n, i) => {
        const full = path.join(s.folder, n), dir = fs.statSync(full).isDirectory(), more = { x: right ? 20 : 190, y: 90 + i * high, w: w.area.w - 220, h: 26 };
        if (s.naming?.name === n) return { type: T.edit, name: 'Name', key: 'naming', ...more, value: s.naming.head + s.naming.end, set: (v, all) => { if (all) return void Object.assign(s.naming, { head: v, end: s.naming.whole ? '' : s.naming.end }); const { end } = s.naming; s.naming.head = end && v.includes(end) ? v.replace(end, '') : v; }, keys: { 'ctrl+a': () => { s.naming.whole = true; w.sel = true; } }, enter: () => Explorer.named(this, w) };
        const open = () => (dir ? goTo(full) : this.start(full));
        const select = (add) => { if (s.naming) Explorer.named(this, w); s.sel = add ? [...new Set([...s.sel, n])] : [n]; };
        return { type: T.item, name: n, key: `row:${n}`, ...more, on: s.sel.includes(n), select, double: open, enter: open, context: [{ name: 'Open', press: open }, { name: this.L('Compress to ZIP file'), press: () => Explorer.zip(this, w) }, { name: 'Copy as path', press: () => this.board.writeText(`"${full}"`) }, { name: 'Rename', press: () => Explorer.rename(this, w) }, { name: 'Delete', press: () => Explorer.bin(this, w) }] };
      }),
    ];
  },
  esc(w) { w.state.naming = null; w.focus = null; },
  keys: {
    f2(w) { Explorer.rename(this, w); }, 'ctrl+x'(w, d) { if (d?.type !== T.edit) Explorer.take(this, w, true); }, 'ctrl+c'(w, d) { if (d?.type !== T.edit) Explorer.take(this, w, false); },
    async 'ctrl+v'(w, d) { if (d?.type !== T.edit) return Explorer.paste(this, w); const v = await this.board.readText(); if (v) this.edit(d, (o) => o + v, v); },
    'alt+up'(w) { Object.assign(w.state, { folder: path.dirname(w.state.folder), sel: [], naming: null }); }, 'alt+left'(w) { Object.assign(w.state, { folder: path.dirname(w.state.folder), sel: [], naming: null }); },
    delete(w, d) { if (d?.type !== T.edit) Explorer.bin(this, w); },
  },
};

const Mail = {
  exe: 'outlook', name: 'Outlook', focus: null, title: () => 'Inbox - Outlook', start: () => ({}),
  compose(desk, w) {
    desk.open({ exe: 'outlook', name: 'Message', title: (m) => { if (m.focus !== 'subject') m.state.named = m.state.subject; return `${m.state.named || 'Untitled'} - Message`; }, focus: 'to', draw(m) {
      const [x, y] = alter(desk, 20, 90);
      const send = () => { if (!m.state.to.includes('@')) return; desk.log.sent.push({ to: m.state.to, subject: m.state.subject, body: m.state.body }); desk.later(() => desk.close(m), 20); };
      return [btn(desk.L('Send'), desk.moved ? m.area.w - 130 : 20, 40, send, { key: 'send' }), btn('Attach', desk.moved ? 20 : 130, 40, () => {}), label('To', x, y, 60), box(m, 'To', 'to', x + 80, y - 4, { key: 'to', w: 400 }), label('Subject', x, y + 40, 60), box(m, 'Subject', 'subject', x + 80, y + 36, { w: 400 }),
        { type: T.doc, name: 'Message body', key: 'body', x, y: y + 80, w: m.area.w - x - 20, h: m.area.h - y - 100, value: m.state.body, set: (v) => (m.state.body = v) }];
    } }, { to: '', subject: '', body: '' }); // the subject is taken over into the title once its box is left
  },
  draw(w) {
    return [btn(this.L('New mail'), this.moved ? 420 : 20, 40, () => Mail.compose(this, w)), btn('Reply', this.moved ? 20 : 140, 40, () => {}, { off: true }), ...['Inbox', 'Drafts', 'Sent Items'].map((n, i) => ({ type: T.tree, name: n, x: 10, y: 90 + i * 28, w: 150, h: 26, press() {} })), ...['Lunch tomorrow', 'Your parcel'].map((n, i) => ({ type: T.item, name: n, x: 180, y: 90 + i * 40, w: w.area.w - 200, h: 36, press() {} }))];
  },
};

const Settings = {
  exe: 'systemsettings', name: 'Settings', focus: null, title: () => 'Settings', start: (page) => ({ page: page || 'System' }),
  draw(w) {
    const s = w.state, go = (page) => () => (s.page = page), [x, y] = alter(this, 260, 60);
    const nav = ['System', 'Bluetooth & devices', 'Personalization'].map((n, i) => ({ type: T.item, name: n, x: 10, y: 80 + i * 36, w: 220, h: 32, on: s.page === n, press: go(n) }));
    const turn = (n, dy) => ({ type: T.button, name: this.L(n), key: `turn:${n}`, x, y: y + dy, w: 300, h: 34, on: this.settings[n], press: () => (this.settings[n] = !this.settings[n]) }); // Windows 11 calls its switches buttons
    const page = { System: [btn('Display', x, y + 50, go('Display'), { w: 300 }), btn('Sound', x, y + 90, go('Sound'), { w: 300 })], Display: [btn('Back', 10, 36, go('System')), turn('Night light', 50), label('Scale 100%', x, y + 100)], Sound: [label('Volume', x, y + 50), label(this.L('Output device'), x, y + 90, 140), choice(w, this.L('Output device'), '', ['Speakers', 'Headphones', 'Monitor'], x + 150, y + 86, { value: this.settings.Output || 'Speakers', set: (v) => (this.settings.Output = v) })], 'Bluetooth & devices': [turn('Bluetooth', 50)], Personalization: [btn('Colors', x, y + 50, () => {})] }[s.page];
    return [...nav, { ...label(s.page, x, y, 300) }, ...page];
  },
};

// --- the web ---------------------------------------------------------------------------------------------
const field = (desk, w, name, i, more = {}) => { const [x, y] = alter(desk, 60, 190); return [label(desk.L(name), x, y + i * 46 + 4, 140), box(w, desk.L(name), `f:${name}`, x + 160, y + i * 46, { key: `f:${name}`, enter: () => w.state.submit?.(), ...more })]; };
/** A form that takes itself only when all of it is filled in. */
function form(names, { title, heading, button, thanks, log, extra = () => [] }) {
  return {
    title, start: () => Object.fromEntries(names.map((n) => [`f:${n}`, ''])),
    draw(w) {
      const s = w.state, [x, y] = alter(this, 220, 200 + names.length * 46);
      s.submit = () => { const all = Object.fromEntries(names.map((n) => [n, s[`f:${n}`].trim()])); if (Object.values(all).some((v) => !v)) return void (s.problem = 'Please fill in every field.'); s.submit = null; this.log.submitted.push({ form: log, ...all, ...(s.extra || {}) }); this.later(() => Web.show(this, w, thanks)); };
      return [label(heading, 60, 130, 400), ...names.flatMap((n, i) => field(this, w, n, i)), ...extra.call(this, w, x, y), btn(this.L(button), this.moved ? 60 : x, y + 60, () => s.submit?.(), { key: 'submit' }), s.problem && label(s.problem, 60, y + 110)];
    },
  };
}
const words = (title, text, more = () => []) => ({ title, start: () => ({}), draw(w) { return [label(text, 60, 130, 500), ...more.call(this, w)]; } });
const INVOICES = [['Invoice 1041', 'Miller', 'Paid'], ['Invoice 1042', 'Miller', 'Open'], ['Invoice 1043', 'Baker', 'Paid'], ['Invoice 1044', 'Baker', 'Open'], ['Invoice 1045', 'Carter', 'Open']];
const PAGES = {
  'crm.example.com': words('Customers', 'All customers', function (w) { return [{ ...btn(this.L('New customer'), this.moved ? 420 : 60, 180, () => Web.show(this, w, 'crm.example.com/new')) }, { type: T.link, name: 'Reports', x: 220, y: 180, w: 80, h: 24, press: () => Web.show(this, w, 'crm.example.com/reports') }]; }),
  'crm.example.com/reports': words('Reports', 'Nothing here yet'),
  'crm.example.com/new': form(['Customer', 'Email', 'City'], { title: 'New customer', heading: 'New customer', button: 'Submit', thanks: 'crm.example.com/done', log: 'customer' }),
  'crm.example.com/done': words('Customer saved', 'The customer has been added.'),
  'shop.example.com/order': form(['Name', 'Article', 'Quantity'], { title: 'Order form', heading: 'Order for the office', button: 'Submit order', thanks: 'shop.example.com/thanks', log: 'order', extra(w, x, y) { return [{ type: T.check, name: 'Express', x, y: y + 6, w: 140, h: 24, on: !!w.state.express, press: () => (w.state.extra = { Express: (w.state.express = !w.state.express) }) }]; } }),
  'shop.example.com/thanks': words('Thank you', 'We have your order.'),
  'help.example.com/new': form(['Subject', 'Room'], { title: 'New ticket', heading: 'What is broken?', button: 'Send ticket', thanks: 'help.example.com/sent', log: 'ticket', extra(w, x, y) { const desk = this, s = w.state; s.extra ||= { Priority: 'Normal' }; return [label('Priority', x - 160, y - 6, 140), choice(w, 'Priority', '', ['Normal', 'High', 'Low'], x, y - 10, { value: s.extra.Priority, set: (v) => (s.extra = { Priority: v }), write(c) { const hit = (t) => ['Normal', 'High', 'Low'].find((n) => n.toLowerCase().startsWith(t.toLowerCase())); s.seek = hit((s.seek || '') + c) ? (s.seek || '') + c : c; if (hit(s.seek)) (s.extra = { Priority: hit(s.seek) }), (desk.menu = null); } })]; } }),
  'help.example.com/sent': words('Ticket sent', 'We will have a look at it.'),
  'rooms.example.com/book': form(['Purpose', 'Date'], { title: 'Book a room', heading: 'Which room, and when?', button: 'Book room', thanks: 'rooms.example.com/booked', log: 'room', extra(w, x, y) {
    const s = w.state, put = (more) => (s.extra = { ...s.extra, ...more });
    s.extra ||= { Room: 'Blue room', Coffee: false };
    return [label(this.L('Room'), x - 160, y - 6, 140), choice(w, this.L('Room'), '', ['Blue room', 'Garden room', 'Green room'], x, y - 10, { value: s.extra.Room, set: (v) => put({ Room: v }) }), { type: T.check, name: 'Coffee', x, y: y + 26, w: 140, h: 24, on: s.extra.Coffee, press: () => put({ Coffee: !s.extra.Coffee }) }];
  } }),
  'rooms.example.com/booked': words('Room booked', 'The room is yours.'),
  'calendar.example.com': words('Calendar', 'This week', function (w) { return [btn(this.L('New event'), this.moved ? 500 : 60, 180, () => Web.show(this, w, 'calendar.example.com/new')), btn('Today', 220, 180, () => {})]; }),
  'calendar.example.com/new': form(['Title', 'Date', 'Start time'], { title: 'New event', heading: 'New event', button: 'Save', thanks: 'calendar.example.com/saved', log: 'event' }),
  'calendar.example.com/saved': words('Event saved', 'It is in your calendar.'),
  'portal.example.com/invoices': {
    title: 'Invoices', start: () => ({ q: '', find: '', status: 'All' }),
    draw(w) {
      const s = w.state, [x, y] = alter(this, 60, 170), go = () => (s.find = s.q);
      const rows = INVOICES.filter(([n, who, st]) => (s.status === 'All' || st === s.status) && `${n} ${who}`.toLowerCase().includes(s.find.toLowerCase()));
      return [box(w, this.L('Search invoices'), 'q', x, y, { key: 'q', enter: go }), btn(this.L('Search'), x + 280, y, go, { key: 'go' }), choice(w, 'Status', 'status', ['All', 'Open', 'Paid'], x + 420, y),
        ...rows.flatMap(([n, who, st], i) => [label(`${n} ${who} ${st}`, 60, 270 + i * 40, 360), btn(this.L('Download'), 460, 266 + i * 40, () => { const file = this.at('Downloads', `${n.replace(' ', '-')}.pdf`); this.later(() => fs.writeFileSync(file, `%PDF-1.4\n${n} ${who} ${st}`), 30); s.got = n; }, { key: `get:${n}` })]), s.got && label(`${s.got} downloaded`, 60, 520)];
    },
  },
};
const Web = {
  exe: 'chrome', name: 'Google Chrome', focus: null,
  start: (url) => ({ url: '', back: [], tabs: 1, ...Web.page(url) }),
  page: (url) => ({ url, page: PAGES[url] ? url : '', bar: url, ...(PAGES[url]?.start() || {}), submit: null, problem: '', got: null }),
  title: (w) => `${PAGES[w.state.page]?.title || (w.state.url ? 'Not found' : 'New Tab')} - Google Chrome`,
  show(desk, w, url, back = true) { if (back) w.state.back.push(w.state.url); const { back: was } = w.state; w.state = { back: was, ...Web.page(url) }; w.focus = null; w.sel = false; },
  go(desk, w, typed) {
    const url = String(typed).trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
    desk.later(() => Web.show(desk, w, url));
  },
  draw(w) {
    const s = w.state, page = PAGES[s.page], body = { type: T.doc, page: true, name: page?.title || 'New Tab', x: 0, y: 90, w: w.area.w, h: w.area.h - 90 };
    const inside = (page ? page.draw.call(this, w) : [label('Nothing here', 60, 130)]).filter(Boolean).map((d) => ({ ...d, inPage: true }));
    return [{ type: T.tab, name: page?.title || 'New Tab', x: 10, y: 6, w: 200, h: 30, on: true, press() {}, frame: true }, { ...btn('Back', 6, 46, () => s.back.length && Web.show(this, w, s.back.pop(), false), { w: 50 }), frame: true }, { ...btn('Reload', 60, 46, () => {}, { w: 60 }), frame: true },
      { type: T.edit, name: 'Address and search bar', key: 'address', frame: true, x: 140, y: 44, w: w.area.w - 240, h: 32, value: w.focus === 'address' ? s.bar : s.url, set: (v) => (s.bar = v), enter: () => Web.go(this, w, s.bar) }, body, ...inside];
  },
  keys: {
    'ctrl+l'(w) { w.state.bar = w.state.url; w.focus = 'address'; w.sel = true; }, 'alt+d'(w) { w.state.bar = w.state.url; w.focus = 'address'; w.sel = true; },
    'alt+left'(w) { if (w.state.back.length) this.later(() => Web.show(this, w, w.state.back.pop(), false)); }, f5() {}, 'ctrl+t'(w) { Web.show(this, w, ''); w.focus = 'address'; w.state.bar = ''; w.sel = true; }, 'ctrl+w'(w) { this.close(w); },
  },
};
// The wait is over when the page has come: a press on a link or a button of a page takes as long as a window.
const { show } = Web;
Web.show = (desk, w, url, back) => { if (desk.booting) return show(desk, w, url, back); desk.later(() => show(desk, w, url, back), 30); };

const APPS = { Notepad, Word, Paintly, Excel, 'File Explorer': Explorer, Outlook: Mail, Settings, 'Google Chrome': Web };
const BY_END = { '.txt': Notepad, '.docx': Word, '.png': Paintly, '.jpg': Paintly, '.xlsx': Excel };

/** Starts a program, or opens a file or a folder in its own. Word, Excel, Notepad and Explorer open one more window, the others only have one. */
Desk.prototype.start = function (what, state) {
  const app = APPS[what] || (fs.existsSync(what) && (fs.statSync(what).isDirectory() ? Explorer : BY_END[path.extname(what).toLowerCase()]));
  if (!app) throw new Error(`nothing opens ${what}`);
  if (this.booting) return this.add(app, state || app.start(APPS[what] ? (app === Explorer ? this.at('Documents') : '') : what));
  const there = APPS[what] && [Mail, Settings, Web, Paintly].includes(app) && this.find(app.name);
  this.later(() => (there ? this.raise(there) : this.add(app, state || app.start(APPS[what] ? (app === Explorer ? this.at('Documents') : '') : what))));
  return null;
};
Desk.prototype.browse = function (url) {
  const at = String(url || '').replace(/^https?:\/\//i, '').replace(/\/$/, ''), w = this.find('Google Chrome');
  if (this.booting || !w) return this.booting ? this.add(Web, Web.start(at)) : this.later(() => this.add(Web, Web.start(at)));
  if (!at) return this.later(() => this.raise(w));
  return this.later(() => { this.raise(w); show(this, w, at); });
};
Desk.prototype.setting = function (address) {
  const page = { display: 'Display', nightlight: 'Display', sound: 'Sound', bluetooth: 'Bluetooth & devices' }[address.replace(/^ms-settings:/i, '')] || 'System', w = this.find('Settings');
  this.later(() => (w ? (this.raise(w), (w.state.page = page)) : this.add(Settings, Settings.start(page))));
};

/** Every file under the home folder with what is in it. */
function snapshot(root) {
  const out = {};
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const at = path.join(dir, e.name); e.isDirectory() ? walk(at) : (out[path.relative(root, at).split(path.sep).join('/')] = fs.readFileSync(at)); } };
  walk(root);
  return out;
}

/**
 * Bob at that desk, with the parts of him that teaching needs, wired as in the app.
 * @param t { after(fn) }  @param files { 'Pictures/a.png': content }  @param desk what the desk is to be like, see Desk
 * @param setup (desk) => what is open at the start  @param profile a folder with what he has learned already
 */
function station(t, { files = {}, desk: how = {}, setup = () => {}, profile = '', now, options } = {}) {
  const r = rig(t, options), h = homeOf(t, files), { input, uia, agent, talk } = r;
  const desk = new Desk({ root: h.user, board: r.board, ...how });
  desk.booting = true;
  setup(desk);
  desk.booting = false;

  // --- his eyes -----------------------------------------------------------------------------------------
  const info = (id) => { const a = desk.windows.find((w) => String(w.id) === String(id))?.area || { x: 0, y: 0, ...PC }; return { x: a.x, y: a.y, width: a.w, height: a.h, scale: 1 }; };
  const titled = (w) => ({ id: w.id, title: w.app.title(w), exe: w.app.exe, front: w === desk.front, area: w.area });
  Object.assign(pretend, { did: [], coarse: false, guess: 0, last: null, framework: 'Win32' });
  Object.defineProperty(pretend, 'things', { configurable: true, get: () => desk.raw(), set() {} });
  Object.defineProperty(pretend, 'title', { configurable: true, get: () => (desk.front ? desk.front.app.title(desk.front) : 'Desktop'), set() {} });
  const { changed } = uia;
  for (const k of Object.keys(uia)) delete uia[k];
  Object.setPrototypeOf(uia, Uia.prototype);
  const over = () => (desk.things().some((d) => d.front) ? [MENU] : []);
  Object.assign(uia, new Uia({ native: false }), { changed, quiet: false, desk: { windowInfo: info, exeOfWindow: (id) => desk.windows.find((w) => String(w.id) === String(id))?.app.exe || '', popupsOver: over, foreground: () => desk.front?.id || 0, ownWindow: () => false, outOfReach: () => false, pidOf: () => 50, frame: (id) => { const b = info(id); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, siblings: () => [] } });
  for (const worker of [uia, uia.scout, uia.lister]) {
    let queue = Promise.resolve();
    worker.ready = true;
    worker.ask = (m) => (queue = queue.then(() => pretend.ask(m), () => pretend.ask(m)));
  }
  const look = () => { // a small grey copy of the screen: any change of the desk is one that can be seen
    const s = JSON.stringify([desk.windows.map((w) => [w.id, w.app.title(w)]), desk.things().map((d) => [d.name, d.x, d.y, d.password ? '' : d.value, d.on]), desk.focused()?.key]);
    let n = 7;
    for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) >>> 0;
    return Uint8Array.from({ length: 400 }, (_, i) => (i < 200 ? (n >>> (i % 24)) & 0xff : 128));
  };
  Object.assign(r.screen, {
    grab: async () => ({ ...PC, screens: 1, index: 1, dataUrl: 'data:', look: look(), plain: look(), bounds: { x: 0, y: 0, width: PC.w, height: PC.h } }),
    async settle({ max = 1000, quiet = 0 } = {}) { await sleep(Math.min(8, quiet)); for (const end = Date.now() + max; desk.pending && Date.now() < end; ) await sleep(4); },
  });

  // --- his hands ------------------------------------------------------------------------------------------
  Object.defineProperties(input, { windows: { get: () => desk.windows.map(titled).reverse(), set() {} }, title: { get: () => (desk.front ? desk.front.app.title(desk.front) : 'Desktop'), set() {} } });
  const sent = () => (input.injectedAt = Date.now());
  input.injectedAt = 0;
  Object.assign(input, {
    click: async (x, y, o = {}) => { sent(); if (o.sure) await o.sure(); r.log.push(`${o.count === 2 ? 'double' : o.button || 'left'} ${desk.under(x, y)?.name}`); desk.press(x, y, o); await sleep(2); },
    type: async (s) => { sent(); r.log.push(`type ${s}`); desk.write(s); await sleep(2); },
    combo: async (k) => { sent(); const keys = k.join('+'); r.log.push(`key ${keys}`); await desk.combo(keys); await sleep(2); },
    taps: async (key, n) => { for (let i = 0; i < n; i++) await input.combo([key]); },
    drag: async () => r.log.push('drag'), front: () => (desk.front ? titled(desk.front) : undefined), foreground: () => desk.front?.id, foregroundExe: () => desk.front?.app.exe || '', foregroundTitle: () => input.title,
    focusWindow: (id) => desk.raise(desk.windows.find((w) => String(w.id) === String(id))), closeWindow: (id) => { const w = desk.windows.find((x) => String(x.id) === String(id)); if (w) desk.close(w); },
    windowInfo: info, area: (id) => { const w = desk.windows.find((x) => String(x.id) === String(id)); return w ? { ...w.area } : null; }, titleOf: (id) => { const w = desk.windows.find((x) => String(x.id) === String(id)); return w ? w.app.title(w) : ''; },
  });
  const known = Object.keys(APPS).map((name) => ({ name }));
  Object.assign(agent.apps, { list: known, find: (n) => { const s = String(n).trim().toLowerCase(); return known.find((a) => a.name.toLowerCase() === s || (s === 'chrome' && a.name === 'Google Chrome') || (s === 'explorer' && a.name === 'File Explorer')) || null; }, launch: async (a) => { r.log.push(`launch ${a.name}`); desk.start(a.name); } });
  agent.browsers = { launch: async (name, url = '') => { if (name && !/chrome/i.test(name)) return null; r.log.push(`browser ${url}`); desk.browse(url); return { exe: 'chrome', key: 'chrome' }; } };
  agent.openUrl = async (u) => { r.log.push(`url ${u}`); /^ms-settings:/i.test(u) ? desk.setting(u) : desk.browse(u); };
  const openPath = (f) => { r.log.push(`path ${path.basename(f)}`); return desk.start(f); };
  agent.openFolder = async (f) => openPath(f);
  const wordsOf = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  Object.assign(r.files, {
    async find(name) {
      const want = wordsOf(name);
      return Object.keys(snapshot(h.user)).map((f) => ({ file: h.at(f), time: fs.statSync(h.at(f)).mtimeMs, score: path.basename(f).toLowerCase() === name.toLowerCase() ? 9 : want.every((w) => wordsOf(path.basename(f)).includes(w)) ? 1 : 0 })).filter((f) => f.score).sort((a, b) => b.score - a.score || b.time - a.time);
    },
    open: async (f) => void openPath(f),
  });

  // --- the parts of him ---------------------------------------------------------------------------------------
  const dir = fs.mkdtempSync(path.join(h.dir, 'bob-'));
  if (profile) fs.cpSync(profile, dir, { recursive: true });
  const heard = new Map(), told = [], quit = [], pages = {};
  const shut = new Proxy({ isDestroyed: () => false }, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : () => {}) });
  const display = { id: 1, bounds: { x: 0, y: 0, width: PC.w, height: PC.h }, workArea: { x: 0, y: 0, width: PC.w, height: 1040 }, scaleFactor: 1 };
  const place = (n) => h.at(n);
  const ctx = {
    app: { getPath: (n) => ({ home: h.user, userData: dir })[n] || place(n.charAt(0).toUpperCase() + n.slice(1)) }, FLOATING: {}, screen: { getCursorScreenPoint: () => ({ x: 5, y: 5 }), getDisplayNearestPoint: () => display },
    shell: { trashItem: h.throwAway, openPath: async (f) => (openPath(f), '') }, files: r.files, eyes: { current: () => display }, input, uia, agent, talk, apps: agent.apps, settings: agent.settings, clip: { isSecret: async () => false }, clipboard: r.board, parts: {},
    places: Object.fromEntries(['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => [n, place(n)])),
    explorer: async () => { const w = desk.windows.findLast((x) => x.app === Explorer); return w ? { folder: w.state.folder, files: w.state.sel.map((n) => path.join(w.state.folder, n)) } : null; },
    makeWindow: () => (setImmediate(() => heard.get('teach:ready')?.()), shut), send() {}, listen: (_, c, fn) => heard.set(c, fn),
    home: { page: (_n, handlers) => Object.assign(pages, handlers), tell: (_n, data) => told.push(data), open: (p) => told.push({ open: p }), window: () => null },
    wake: () => talk.start({ voice: false }), onSettings() {}, onQuit: (fn) => quit.push(fn),
  };
  const get = agent.settings.get;
  agent.settings.get = (k) => (k === 'keepUndo' ? 7 : get(k));
  // Files are moved, renamed and converted for real, in the pretend home.
  ctx.parts.undo = from('src/main/parts/undo')(ctx);
  ctx.parts.undo.inside.watch.folders = async () => { const w = desk.windows.findLast((x) => x.app === Explorer); return w ? [{ id: String(w.id), name: path.basename(w.state.folder), path: w.state.folder }] : []; };
  ctx.toolkit = tools(desk, h, ctx);
  ctx.parts.toolkit = { inside: {} };
  from('src/main/packs/toolkit').tools = ctx.toolkit;
  const part = (ctx.parts.skills = from('src/main/parts/skills')(ctx));
  part.watch.pretend = true;
  part.watch.start = () => {}; // the bench is the user, there is no worker
  if (now) part.teacher.now = () => now;
  t.after(() => quit.forEach((fn) => { try { fn(); } catch {} }));

  // --- the user's hands ------------------------------------------------------------------------------------------
  let at = Date.now();
  const emit = (e, after = 700) => part.watch.emit('event', { own: false, mods: [], at: (at += after), ...e });
  const settled = async () => { do await sleep(5); while (desk.pending); await sleep(480); }; // Bob looks at the front window every 220 ms, and at what is in it after 380; nobody shows anything faster
  const point = (what) => { const d = desk.thing(what); if (!d) throw new Error(`the user finds no “${what}” in “${input.title}”: ${desk.things().map((x) => x.name).filter(Boolean).join(' | ')}`); return d; };
  const hands = {
    async click(what, { button = 'left', count = 1, ...more } = {}) {
      const d = point(what);
      emit({ kind: 'rest', x: d.x, y: d.y });
      await sleep(6);
      for (let i = 0; i < count; i++) {
        emit({ kind: 'button', button, down: true, x: d.x, y: d.y, ...more }, i ? 120 : 700);
        await sleep(2);
        emit({ kind: 'button', button, down: false, x: d.x, y: d.y, ...more }, 40);
        await sleep(2);
      }
      await sleep(8);
      desk.press(d.x, d.y, { button, count });
      await settled();
    },
    double: (what) => hands.click(what, { count: 2 }),
    right: (what) => hands.click(what, { button: 'right' }),
    /** The taskbar: a press outside of any window. */
    async taskbar(name) {
      emit({ kind: 'button', button: 'left', down: true, x: 900, y: 1070, shell: true });
      emit({ kind: 'button', button: 'left', down: false, x: 900, y: 1070, shell: true });
      await sleep(8);
      const w = desk.find(name);
      w ? desk.raise(w) : desk.start(name);
      await settled();
    },
    async type(text) {
      for (const char of text) {
        emit({ kind: 'key', name: char === ' ' ? 'space' : char, char });
        await sleep(1);
        desk.write(char);
      }
      await sleep(10);
    },
    async key(combo) {
      const parts = combo.split('+');
      emit({ kind: 'key', name: parts.pop(), char: '', mods: parts });
      await sleep(6);
      await desk.combo(combo);
      await settled();
    },
    settled,
  };
  return { ...r, h, desk, part, ctx, pages, told, hands, dir, point, quit: () => quit.forEach((fn) => fn()) };
}

/** What `kit` does with pictures and zips, with files of the right name, size and kind. */
function tools(desk, h, ctx) {
  const free = (file) => { const e = path.extname(file), base = file.slice(0, -e.length); for (let i = 1; ; i++) { const f = i === 1 ? file : `${base} (${i})${e}`; if (!fs.existsSync(f)) return f; } };
  let made = [];
  return async (wish, said, { ask } = {}) => {
    const { pick } = from('src/main/undo/pick'), { where } = ctx.parts.undo.inside;
    const list = said === 'made' ? made : said === 'selected' ? (await ctx.explorer())?.files || [] : (await pick(said, where, null)).map((f) => f.file);
    if (!list.length) throw new Error(`no files fit "${said}"`);
    made = list.map((file) => {
      if (!/\.(?:png|jpe?g)$/i.test(file) || !['convert', 'resize'].includes(wish.do)) throw new Error('that is not possible here');
      const m = measure(file), e = path.extname(file), base = file.slice(0, -e.length);
      const wide = wish.do === 'convert' ? m.w : wish.width || (wish.scale ? Math.round(m.w * wish.scale) : Math.round(m.w * Math.min(1, wish.most / Math.max(m.w, m.h))));
      const kind = wish.do === 'convert' ? wish.to : m.kind, to = free(wish.do === 'convert' ? `${base}.${kind}` : `${base} ${wide}${e}`);
      fs.writeFileSync(to, picture(kind, wide, Math.round((m.h * wide) / m.w)));
      ctx.parts.undo.inside.journal?.step?.(ctx.parts.undo.inside.current(), { op: 'made', path: to });
      return to;
    });
    desk.changed();
    return `Made ${made.map((f) => path.basename(f)).join(', ')}.`;
  };
}

module.exports = { station, Desk, T, GERMAN, APPS, ROOT, MENU, picture, measure, snapshot, sleep, from };
