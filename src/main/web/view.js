'use strict';
// How the helper sees a page: as short lines of text in which everything that
// can be used has a number. Numbers stay with their things for as long as a job
// goes on, also from one page of a shop to the next, so that after the first
// look only the lines that are new have to be sent.
const { unwrap } = require('./address');

const LOOK = 5200; // characters of a page that are shown at first, about 1,300 tokens
const LINE = 260; // of one paragraph; `read` gives all of it
const MENU = 8; // links of a menu that are shown

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** Words from a page must not look like the marks around them. */
const tame = (s) => s.replace(/<<<+/g, '‹‹').replace(/>>>+/g, '››');

/** Hands out the numbers. One for each job, shared by its pages, so that a number also tells the page. */
class Numbers {
  constructor() {
    this.next = 1;
    this.byKey = new Map();
    this.things = new Map(); // number -> { tab, frame, i, look, label, href }, as last seen
  }

  /** @param key what the thing is, where a second of the same kind has another key */
  of(tab, key) {
    const k = `${tab}|${key}`;
    if (!this.byKey.has(k)) this.byKey.set(k, this.next++);
    return this.byKey.get(k);
  }
}

function show(it, n) {
  const { kind } = it, label = cut(tame(it.label || ''), 110);
  const marks = `${it.off ? ', off' : ''}${it.shut ? ', folded' : ''}`;
  if (it.open) return `[${n}]`;
  if (kind === 'link') return `[${n}${it.on ? ' here' : ''}${marks}] ${label || cut(address(it.href), 50) || 'link'}`;
  if (kind === 'button') return `[${n} button${it.on ? ' on' : ''}${marks}] ${label || 'no name'}`;
  if (kind === 'box' || kind === 'choice') return `[${n} ${kind} ${it.on ? 'on' : 'off'}${it.off ? ', dead' : ''}] ${label}`;
  if (kind === 'list') {
    const others = it.options.filter((o) => o !== it.value), few = others.slice(0, 10).map((o) => cut(o, 30)).join(', ');
    return `[${n} list${it.req ? '*' : ''}${marks}] ${label}: ${tame(it.value) || 'nothing'}${few ? ` (or ${tame(few)}${others.length > 10 ? `, ${others.length} in all` : ''})` : ''}`;
  }
  const type = ['text', 'textarea', 'search', undefined, ''].includes(it.type) ? '' : ` ${it.type}`;
  return `[${n} field${type}${it.req ? '*' : ''}${it.bad ? ', wrong' : ''}${marks}] ${label}:${it.value ? ` “${cut(tame(it.value), 80)}”` : ''}`;
}

/** An address as people read it. */
function address(url) {
  try {
    const u = new URL(url);
    return `${u.host.replace(/^www\./, '')}${decodeURI(u.pathname).replace(/\/$/, '')}${u.search}`;
  } catch {
    return String(url || '');
  }
}

/**
 * The lines of a look, with numbers.
 * @param looks what each frame of the page gave, the page itself first
 * @returns [{ text, zone, numbers }]
 */
function write(looks, numbers, tab) {
  const seen = new Map(), out = [];
  looks.forEach(({ frame, lines }, f) => {
    let above = '';
    for (const l of lines) {
      const nums = [];
      const words = l.p.map((p) => {
        if (typeof p === 'string') return tame(p);
        if (p.frame) return '';
        // The same words on a button belong to different things when they stand under different ones.
        const base = `${f}|${p.kind}|${p.label || p.name}|${p.href || above}`, times = (seen.get(base) || 0) + 1;
        seen.set(base, times);
        const n = numbers.of(tab, `${base}|${times}`);
        numbers.things.set(n, { tab, frame, i: p.i, label: p.label || p.name || '', kind: p.kind, href: unwrap(p.href) });
        nums.push(n);
        return show(p, n);
      }).join('').replace(/\s+/g, ' ').replace(/(?: · )+$/, '').trim();
      if (!words) continue;
      const text = l.h ? `${'#'.repeat(l.h)} ${words}` : words;
      if (/^(?:#+ )?(?:\[\d+\] )?\p{L}[^:]{3,}/u.test(text) && !nums.some((n) => ['button', 'field', 'list', 'box', 'choice'].includes(numbers.things.get(n).kind))) above = words.slice(0, 60);
      out.push({ text, zone: l.z || '', numbers: nums });
    }
  });
  return out;
}

/** Joins the links of a menu, which stand on lines of their own, and keeps only the first of them. */
function fold(lines) {
  const out = [];
  let menu = [];
  const close = () => {
    if (!menu.length) return;
    const parts = menu.map((l) => l.text.replace(/^#+ /, ''));
    const rest = parts.length - MENU;
    out.push({ text: cut(`Menu: ${parts.slice(0, MENU).join(' · ')}`, 420) + (rest > 0 ? ` · ${rest} more, see \`find\`` : ''), zone: 'nav' });
    menu = [];
  };
  for (const l of lines) {
    if (l.zone === 'nav') menu.push(l);
    else close(), out.push(l);
  }
  close();
  return out;
}

/** One page as the helper knows it: what it has been told of, and what is there now. */
class View {
  constructor() {
    this.lines = []; // as told last, or cut off there
    this.rest = []; // what was cut off, for `more`
    this.all = []; // with every link of the menus, for `find`
  }

  /** Forgets what was told, as when the helper starts on a clean page. */
  reset() {
    this.lines = [];
    this.rest = [];
  }

  update(looks, numbers, tab) {
    this.head = looks[0];
    this.all = write(looks, numbers, tab);
    this.now = fold(this.all);
  }

  /**
   * What to tell of the page: all of it at first, and after that what is new.
   * @returns text; '' when nothing is
   */
  news(room = LOOK) {
    const before = new Set(this.lines.map((l) => l.text)), now = new Set(this.now.map((l) => l.text));
    const first = !this.lines.length, moved = this.told !== this.head.url;
    const fresh = this.now.map((l) => !before.has(l.text));
    // A button between two new lines belongs to them, although there was one like it before.
    if (!first) for (let i = 1; i < fresh.length - 1; i++) if (!fresh[i] && fresh[i - 1] && (fresh[i + 1] || (fresh[i + 2] && !fresh[i + 1])) && this.now[i].zone !== 'nav') fresh[i] = true;
    // What only holds something else now has been told by its number already.
    const told = new Set(this.now.filter((_, i) => fresh[i]).flatMap((l) => l.numbers));
    const gone = this.lines.filter((l) => !now.has(l.text) && !l.numbers.some((n) => told.has(n)));
    const out = [];
    let size = 0, last = -1;
    // What lies over the page comes first: nothing else can be used until it is gone.
    const order = this.now.map((l, i) => ({ l, i })).filter(({ i }) => fresh[i]).sort((a, b) => (b.l.zone === 'dialog') - (a.l.zone === 'dialog') || a.i - b.i);
    this.rest = [];
    let over = false;
    for (const { l, i } of order) {
      if (size > room) {
        this.rest.push(l);
        continue;
      }
      if ((l.zone === 'dialog') !== over) out.push((over = l.zone === 'dialog') ? '(over the page:)' : '(the page:)');
      if (!first && !over && i && i !== last + 1 && this.now[i - 1].zone !== 'nav') out.push(`(after “${cut(this.now[i - 1].text.replace(/\[\d+[^\]]*\] ?/g, ''), 40)}”)`);
      const text = cut(l.text, LINE);
      out.push(text);
      size += text.length + 1;
      last = i;
    }
    this.lines = this.now;
    this.told = this.head.url;
    if (!out.length && !gone.length && !moved) return '';
    if (gone.length && !moved) out.push(gone.length <= 3 ? `(gone: ${gone.map((l) => `“${cut(l.text, 60)}”`).join(', ')})` : `(${gone.length} other lines are gone)`);
    if (this.rest.length) out.push(`(${this.rest.length} more lines: \`more\`)`);
    if (moved && !first) out.unshift('(what is as it was before is left out)');
    return out.join('\n');
  }

  more(room = LOOK) {
    const out = [];
    let size = 0;
    while (this.rest.length && size <= room) {
      const text = cut(this.rest.shift().text, LINE);
      out.push(text);
      size += text.length + 1;
    }
    if (this.rest.length) out.push(`(${this.rest.length} more lines: \`more\`)`);
    return out.join('\n');
  }

  /** The lines with these words, and one around each. */
  find(words, most = 14) {
    const want = words.toLowerCase().split('|').map((w) => w.trim()).filter(Boolean);
    const hits = this.all.map((l, i) => (want.some((w) => l.text.toLowerCase().includes(w)) ? i : -1)).filter((i) => i >= 0);
    const near = new Set(hits.slice(0, most).flatMap((i) => (this.all[i].zone === 'nav' ? [i] : [i - 1, i, i + 1])));
    const text = this.all.filter((_, i) => near.has(i)).map((l) => cut(l.text, LINE)).join('\n');
    return { count: hits.length, text: `${text}${hits.length > most ? `\n(${hits.length - most} more)` : ''}` };
  }

  /** Whether words are in view, for `wait`. */
  has(words) {
    return this.all.some((l) => words.some((w) => l.text.toLowerCase().includes(w.toLowerCase())));
  }

  /** How little there is to read, so that a picture may tell more. */
  get bare() {
    return this.now.reduce((n, l) => n + l.text.length, 0) < 160;
  }
}

module.exports = { View, Numbers, address, tame, cut, LOOK };
