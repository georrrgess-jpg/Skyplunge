'use strict';
// A desk with windows that are only lists, for the background hand (src/main/crew). It notes all that is done to them,
// and above all whether anything came to the front.
class Desk {
  constructor(windows = []) {
    this.list = windows.map((w, i) => ({ id: i + 1, exe: 'app', items: [], notes: [], text: '', ...w }));
    this.front = this.list.find((w) => w.front)?.id || 0;
    Object.assign(this, { idle: 1e6, log: [], able: true, onPress: null, programs: {} });
  }
  of(id) { return this.list.find((w) => w.id === id); }
  windows() { return this.list.map((w) => ({ id: w.id, title: w.title, exe: w.exe, front: w.id === this.front, minimized: !!w.minimized })); }
  find(title) { return this.windows().find((w) => w.title.toLowerCase().includes(title.toLowerCase())) || null; }
  exists(id) { return !!this.of(id); }
  titleOf(id) { return this.of(id)?.title || ''; }
  isBrowser(w) { return w.exe === 'chrome'; }
  isFront(id) { return this.front === id; }
  idleFor() { return this.idle; }
  async hidden(w) { return !!this.of(w.id).hidden; }
  async show(id) { this.of(id).minimized &&= (this.log.push(`show ${id}`), false); }
  tidy() {}
  async open(name) {
    const w = this.programs[name];
    if (!w) throw new Error(`neither a program nor a document is called “${name}”`);
    this.list.push({ id: this.list.length + 1, exe: 'app', items: [], notes: [], text: '', ...w });
    this.log.push(`open ${name}`);
    return this.windows().at(-1);
  }
  async outline(id) {
    const w = this.of(id), at = (it, i) => ({ id: i + 1, x: 100, y: 40 + i * 30, w: 120, h: 24, ...it });
    return { items: w.items.map(at), notes: (w.notes || []).map((n, i) => ({ y: 10 + i, x: 10, w: 50, h: 10, ...(typeof n === 'string' ? { name: n } : n) })), headings: [] };
  }
  async press(id, item) { this.log.push(`press ${id} ${item.name}`); await this.onPress?.(id, item); return { quiet: true, sure: true }; }
  async pick(id, item) { this.log.push(`pick ${id} ${item.name}`); await this.onPress?.(id, item); return 'select'; }
  async set(id, item, text, { add } = {}) {
    const it = this.of(id).items.find((x) => x.name === item.name), was = it.value || '';
    it.value = add ? was + text : text;
    this.log.push(`set ${id} ${item.name}`);
    return { quiet: true, was, value: it.value };
  }
  async scroll() { return { quiet: true, from: 0, to: 50 }; }
  async text(id) { return this.of(id).text; }
  frame() { return { x: 0, y: 0, w: 1000, h: 500 }; }
  boxes() { return []; }
  close(id) { this.list = this.list.filter((w) => w.id !== id); }
  bring(id) { this.front = id; this.log.push(`bring ${id}`); }
  async picture(id) { return `data:image/jpeg;base64,${id}`; }
}
module.exports = { Desk };
