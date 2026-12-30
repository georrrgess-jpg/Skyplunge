'use strict';
// The things on a slide, in PowerPoint's own terms: finding one, reading what it is like, changing it, and noting every
// change so that it can be taken back exactly. Whatever ./slides-work.js does to a deck goes through `Work` here.
const { ComError } = require('./com-error');
const { edits } = require('./slides-look');

const YES = -1, NO = 0;
const PH = { 1: 'title', 2: 'text', 3: 'title', 4: 'text', 5: 'title', 6: 'text', 7: 'text', 8: 'chart', 9: 'picture', 10: 'media', 12: 'table', 13: 'number', 14: 'footer', 15: 'footer', 16: 'date', 17: 'text', 18: 'picture' };
const TYPES = { 1: 'shape', 2: 'shape', 3: 'chart', 5: 'shape', 6: 'group', 7: 'object', 9: 'line', 10: 'object', 11: 'picture', 13: 'picture', 15: 'text', 16: 'media', 17: 'text', 19: 'table', 21: 'SmartArt', 24: 'SmartArt', 28: 'picture', 29: 'picture' };
const CONTENT = new Set([2, 4, 6, 7, 8, 9, 10, 12, 17, 18]); // placeholders that say "Click to add …" while nothing is in them
const COLOURS = 12;

const listed = (all) => Array.from({ length: all.get('Count') }, (_, i) => all.get('Item', i + 1));
/** Something that an older PowerPoint may not know, or that does not go for this shape. */
function maybe(fn, other = null) {
  try {
    return fn() ?? other;
  } catch (e) {
    if (!['unknown', 'failed', 'nothing'].includes(e.code)) throw e;
    return other;
  }
}
const text = (shape) => (shape && shape.get('HasTextFrame') ? shape.get('TextFrame.TextRange.Text') || '' : '');
const tenth = (n) => Math.round((Number(n) || 0) * 10) / 10;

// --- where something is --------------------------------------------------------------------------------
/**
 * Where a thing is, in a form that can be written down: { s: number of the slide (its SlideID) } or { m: a design, l: one of its layouts },
 * then n: its notes, sh: the shape's Id, c: [row, column] of a table.
 */
function find(doc, at) {
  let o = at.s ? doc.get('Slides').get('FindBySlideID', at.s) : doc.get('Designs').get('Item', at.m).get('SlideMaster');
  if (at.l) o = o.get('CustomLayouts').get('Item', at.l);
  if (at.n) o = o.get('NotesPage');
  if (at.sh) {
    const all = listed(o.get('Shapes'));
    o = all.find((s) => s.get('Id') === at.sh) || all.filter((s) => s.get('Type') === 6).flatMap((g) => listed(g.get('GroupItems'))).find((s) => s.get('Id') === at.sh);
    if (!o) throw new ComError('nothing', 'that is not there any more');
  }
  return at.c ? o.get('Table').get('Cell', ...at.c).get('Shape') : o;
}
/** Follows [['TextFrame.TextRange'], ['Characters', 1, 4], ['Font']] from a thing. */
const reach = (o, way) => way.reduce((at, [name, ...args]) => at.get(name, ...args), o);

function slideAt(doc, n) {
  const count = doc.get('Slides.Count');
  if (!(n >= 1 && n <= count)) throw new ComError('nothing', count ? `there are only ${count} slides` : 'there are no slides yet');
  return doc.get('Slides').get('Item', n);
}
const thing = (o, at) => ({ o, at });
const shapesOf = (slide) => { const s = slide.get('SlideID'); return listed(slide.get('Shapes')).map((o) => thing(o, { s, sh: o.get('Id') })); };
const inside = (t) => (t.o.get('Type') === 6 ? listed(t.o.get('GroupItems')).map((o) => thing(o, { ...t.at, sh: o.get('Id') })) : []);
const cells = (t) => {
  if (!t.o.get('HasTable')) return [];
  const table = t.o.get('Table'), rows = table.get('Rows.Count'), columns = table.get('Columns.Count'), out = [];
  for (let r = 1; r <= rows; r++) for (let c = 1; c <= columns; c++) out.push(thing(table.get('Cell', r, c).get('Shape'), { ...t.at, c: [r, c] }));
  return out;
};
const notesOf = (slide) => {
  const s = slide.get('SlideID'), o = listed(slide.get('NotesPage.Shapes.Placeholders')).find((x) => x.get('PlaceholderFormat.Type') === 2);
  return o ? thing(o, { s, n: true, sh: o.get('Id') }) : null;
};
/** Everything of some shapes that can hold words, down to the cells of tables. */
const holders = (all) => all.flatMap((t) => [t, ...inside(t)]).flatMap((t) => { const c = cells(t); return c.length ? c : t.o.get('HasTextFrame') ? [t] : []; });

const placeholder = (o) => (o.get('Type') === 14 ? o.get('PlaceholderFormat.Type') : 0);
function kindOf(o, ph = placeholder(o)) {
  if (o.get('HasChart')) return 'chart';
  if (o.get('HasTable')) return 'table';
  if (ph && !(PH[ph] === 'text' && !o.get('HasTextFrame'))) return PH[ph] || 'text';
  if (ph) return TYPES[maybe(() => o.get('PlaceholderFormat.ContainedType'))] || 'picture';
  return TYPES[o.get('Type')] || 'shape';
}

/** One shape as ../office/slides-look.js wants it. @param z its number on the slide, counted from the back */
function look(t, z) {
  const { o } = t, ph = placeholder(o), kind = kindOf(o, ph), frame = o.get('HasTextFrame'), r = frame && o.get('TextFrame.TextRange'), words = r ? r.get('Text') || '' : '';
  const s = { id: t.at.sh, z, name: o.get('Name'), kind, ph, x: tenth(o.get('Left')), y: tenth(o.get('Top')), w: tenth(o.get('Width')), h: tenth(o.get('Height')), text: words, sizes: [], fonts: [], empty: !!frame && !words.trim() && (kind === 'title' || CONTENT.has(ph)) };
  if (words.trim()) {
    const runs = r.get('Runs'), n = runs.get('Count');
    for (let i = 1; i <= Math.min(n, 40); i++) {
      const f = r.get('Runs', i).get('Font');
      s.sizes.push(tenth(f.get('Size')));
      s.fonts.push(f.get('Name'));
    }
    const top = tenth(o.get('TextFrame.MarginTop')), foot = tenth(o.get('TextFrame.MarginBottom'));
    s.high = r.get('BoundHeight') + top + foot;
    s.ink = { x: tenth(r.get('BoundLeft')), y: tenth(r.get('BoundTop')), w: tenth(r.get('BoundWidth')), h: tenth(r.get('BoundHeight')) };
    s.grows = maybe(() => o.get('TextFrame2.AutoSize')) === 1; // the box follows its text
  }
  if (kind === 'table') {
    const all = cells(t);
    s.text = all.map((c) => text(c.o)).join('\n');
    for (const c of all.slice(0, 60)) if (text(c.o)) s.sizes.push(tenth(c.o.get('TextFrame.TextRange.Font.Size'))), s.fonts.push(c.o.get('TextFrame.TextRange.Font.Name') || '');
  }
  if (['picture', 'chart', 'table', 'media', 'SmartArt', 'group'].includes(kind)) s.alt = maybe(() => o.get('AlternativeText'), '') || maybe(() => (o.get('Decorative') ? 'decorative' : ''), '');
  s.sizes = [...new Set(s.sizes)];
  s.fonts = [...new Set(s.fonts)];
  return s;
}
const titleOf = (slide) => { const t = listed(slide.get('Shapes.Placeholders')).find((o) => PH[o.get('PlaceholderFormat.Type')] === 'title'); return text(t).replace(/[\r\x0b\s]+/g, ' ').trim(); };
const layoutOf = (slide) => maybe(() => slide.get('CustomLayout.Name'), '');
function readSlide(slide) {
  const all = shapesOf(slide);
  return { n: slide.get('SlideIndex'), id: slide.get('SlideID'), layout: layoutOf(slide), title: titleOf(slide), shapes: all.map((t, i) => look(t, i + 1)) };
}
function readDeck(doc, slides = listed(doc.get('Slides')).slice(0, 80)) {
  return { w: doc.get('PageSetup.SlideWidth'), h: doc.get('PageSetup.SlideHeight'), count: doc.get('Slides.Count'), slides: slides.map(readSlide) };
}

/** One shape of a slide: #3, #3.1 in a group, title, text, notes, or its name. */
function pick(slide, ref) {
  const want = String(ref).trim().replace(/^["“]|["”]$/g, ''), all = shapesOf(slide), low = want.toLowerCase(), num = /^#?(\d+)(?:\.(\d+))?$/.exec(want);
  let t = null;
  if (low === 'notes') t = notesOf(slide);
  else if (low === 'title' || low === 'text') t = all.find((x) => kindOf(x.o) === low && placeholder(x.o)) || (low === 'text' && all.find((x) => kindOf(x.o) === 'text'));
  else if (num) (t = all[num[1] - 1]), num[2] && t && (t = inside(t)[num[2] - 1]);
  if (!t && !num) {
    const every = all.flatMap((x) => [x, ...inside(x)]), name = (x) => x.o.get('Name').toLowerCase();
    const hits = every.filter((x) => name(x) === low), near = hits.length ? hits : every.filter((x) => name(x).includes(low) || text(x.o).toLowerCase().trim() === low);
    if (near.length > 1) throw new ComError('nothing', `“${want}” could be several on slide ${slide.get('SlideIndex')}: ${near.slice(0, 5).map((x) => `“${x.o.get('Name')}”`).join(', ')}`);
    [t] = near;
  }
  if (!t) throw new ComError('nothing', `slide ${slide.get('SlideIndex')}, “${titleOf(slide)}”, has no ${num ? `shape ${want}` : `“${want}”`}; there is ${all.slice(0, 12).map((x, i) => `#${i + 1} ${x.o.get('Name')}`).join(', ') || 'nothing on it'}`);
  return t;
}

// --- how letters look ------------------------------------------------------------------------------------
const LETTERS = ['Name', 'Size', 'Bold', 'Italic', 'Underline'];
const shade = (c) => ({ rgb: c.get('RGB'), theme: maybe(() => c.get('ObjectThemeColor'), 0), light: maybe(() => c.get('Brightness'), 0) });
const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.6 : a === b);
function paint(c, s) {
  if (s.theme > 0) {
    c.set('ObjectThemeColor', s.theme);
    if (s.light) maybe(() => c.set('Brightness', s.light));
  } else c.set('RGB', s.rgb);
}
/** A text with the looks of all its letters. */
function snap(o) {
  const r = o.get('TextFrame.TextRange'), t = r.get('Text') || '', out = { text: t, runs: [], levels: [] };
  if (!t) return out;
  for (let i = 1, n = r.get('Runs').get('Count'); i <= n; i++) {
    const run = r.get('Runs', i), f = run.get('Font');
    out.runs.push({ at: run.get('Start'), n: run.get('Length'), f: LETTERS.map((k) => f.get(k)), c: shade(f.get('Color')) });
  }
  t.split('\r').forEach((_, i) => { const p = r.get('Paragraphs', i + 1, 1); out.levels.push([p.get('IndentLevel'), p.get('ParagraphFormat.Alignment')]); });
  return out;
}
/** Puts other words in, so that those that stay keep their looks and new ones look like their neighbours. */
function retext(o, to) {
  const r = o.get('TextFrame.TextRange'), was = r.get('Text') || '';
  if (!was) return void r.set('Text', to);
  for (const e of edits(was, to)) {
    if (!e.n) e.at ? r.get('Characters', e.at, 1).get('InsertAfter', e.by) : r.get('Characters', 1, 1).get('InsertBefore', e.by);
    else if (e.by) r.get('Characters', e.at + 1, e.n).set('Text', e.by);
    else r.get('Characters', e.at + 1, e.n).get('Delete');
  }
  const now = o.get('TextFrame.TextRange'); // the old one still ends where it ended
  if ((now.get('Text') || '') !== to) now.set('Text', to); // what cannot be done piece by piece
}
function restore(o, s) {
  if (text(o) !== s.text) retext(o, s.text);
  const r = o.get('TextFrame.TextRange');
  s.levels.forEach(([level, align], i) => {
    const p = r.get('Paragraphs', i + 1, 1);
    if (p.get('IndentLevel') !== level) p.set('IndentLevel', level);
    if (align > 0 && p.get('ParagraphFormat.Alignment') !== align) p.set('ParagraphFormat.Alignment', align);
  });
  for (const run of s.runs) {
    const f = r.get('Characters', run.at, run.n).get('Font'), c = f.get('Color'), now = shade(c);
    LETTERS.forEach((k, i) => { if (!same(f.get(k), run.f[i])) f.set(k, run.f[i]); });
    if (now.rgb !== run.c.rgb || now.theme !== run.c.theme) paint(c, run.c);
  }
}

// --- changing, with a note of each change ---------------------------------------------------------------------
class Work {
  constructor(com, doc) {
    Object.assign(this, { com, doc, log: [] });
  }

  /** @param way where the property is, from the thing on; its last part is the name of the property */
  set(t, way, value) {
    const path = way.slice(0, -1), name = way[way.length - 1], o = reach(t.o, path), was = o.get(name);
    if (same(was, value)) return false;
    o.set(name, value);
    this.log.push({ k: 'set', at: t.at, way, was, is: o.get(name) });
    return true;
  }

  /** @param way leads to one of PowerPoint's colours */
  colour(t, way, rgb) {
    const c = reach(t.o, way), was = shade(c);
    c.set('RGB', rgb);
    this.log.push({ k: 'colour', at: t.at, way, was, is: shade(c) });
  }

  /** Whatever happens to the text of a box. @param change (shape) => … */
  letters(t, change) {
    const was = snap(t.o), entry = { k: 'text', at: t.at, was, is: null };
    this.log.push(entry); // before anything happens, or a stop in the middle would leave half of it
    try { change(t.o, was); } finally { entry.is = this.com.tidy(() => snap(t.o)) || was; }
    if (JSON.stringify(entry.is) === JSON.stringify(was)) this.log.splice(this.log.indexOf(entry), 1);
    else return true;
    return false;
  }

  place(t, to) {
    const { o } = t, now = { x: o.get('Left'), y: o.get('Top'), w: o.get('Width'), h: o.get('Height') };
    const other = (k) => to[k] !== undefined && Math.abs(to[k] - now[k]) > 0.05, lock = other('w') && other('h') && o.get('LockAspectRatio');
    if (!['x', 'y', 'w', 'h'].some(other)) return false;
    if (lock) o.set('LockAspectRatio', NO); // or the second of them would undo the first
    for (const [k, name] of [['w', 'Width'], ['h', 'Height'], ['x', 'Left'], ['y', 'Top']]) if (other(k)) o.set(name, to[k]);
    const is = { x: o.get('Left'), y: o.get('Top'), w: o.get('Width'), h: o.get('Height') };
    if (lock) o.set('LockAspectRatio', YES);
    this.log.push({ k: 'place', at: t.at, was: now, is });
    return true;
  }

  made(slide, o) { this.log.push({ k: 'made', at: { s: slide.get('SlideID'), sh: o.get('Id') } }); }

  /** Takes an empty placeholder away; PowerPoint can bring one back by its kind. */
  clear(t) {
    const { o } = t, ph = placeholder(o), box = ['Left', 'Top', 'Width', 'Height'].map((k) => o.get(k));
    o.get('Delete');
    this.log.push({ k: 'gone', at: { s: t.at.s }, ph, box });
  }

  get undo() { return this.log.length ? { kind: 'work', log: this.log } : undefined; }
}

/** Does something to a deck. When it breaks off in the middle, what was done of it is taken back. */
function working(com, doc, fn) {
  const work = new Work(com, doc);
  try {
    maybe(() => com.tidy(() => doc.get('Application').get('StartNewUndoEntry'))); // Ctrl+Z then takes this back by itself
    const got = fn(work) || {};
    return { ...got, ...(work.undo ? { undo: work.undo } : {}) };
  } catch (e) {
    com.tidy(() => back(doc, work.log, { redo: false }));
    throw e;
  }
}

const AGAIN = new Set(['set', 'colour', 'text', 'place', 'layout', 'move']);
/** Takes back what `Work` noted. What somebody has changed since is left as it is. @returns how many were left */
function back(doc, log, { redo }) {
  if (redo && !log.every((e) => AGAIN.has(e.k))) throw new ComError('nothing', 'that can’t be brought back');
  const seen = new Map();
  let done = 0, left = 0;
  for (const e of redo ? log : [...log].reverse()) {
    const [from, to] = redo ? [e.was, e.is] : [e.is, e.was];
    try {
      const key = JSON.stringify(e.at), o = seen.get(key) || find(doc, e.at);
      if (undoOne(doc, e, o, from, to, seen, key)) done++;
      else left++;
    } catch (x) {
      if (['stopped', 'gone', 'busy'].includes(x.code)) throw x;
      left++;
    }
  }
  if (!done && left) throw new ComError('nothing', `“${doc.get('Name')}” has been changed there since, so I left it`);
  return left;
}

function undoOne(doc, e, o, from, to, seen, key) {
  if (!['made', 'gone', 'cut'].includes(e.k)) seen.set(key, o);
  if (e.k === 'set') {
    const at = reach(o, e.way.slice(0, -1)), name = e.way[e.way.length - 1];
    return same(at.get(name), from) && (at.set(name, to), true);
  }
  if (e.k === 'colour') { const c = reach(o, e.way); return c.get('RGB') === from.rgb && (paint(c, to), true); }
  if (e.k === 'text') return (o.get('TextFrame.TextRange.Text') || '') === from.text && (restore(o, to), true);
  if (e.k === 'place') {
    const names = { x: 'Left', y: 'Top', w: 'Width', h: 'Height' };
    if (Object.entries(names).some(([k, n]) => Math.abs(o.get(n) - from[k]) > 1.5)) return false;
    const lock = o.get('LockAspectRatio');
    if (lock) o.set('LockAspectRatio', NO);
    for (const k of ['w', 'h', 'x', 'y']) o.set(names[k], to[k]);
    if (lock) o.set('LockAspectRatio', YES);
    return true;
  }
  if (e.k === 'made') return o.get('Delete'), true;
  if (e.k === 'gone') return o.get('Shapes').get('AddPlaceholder', e.ph, ...e.box), true;
  if (e.k === 'layout') return o.get('CustomLayout.Index') === from && (o.set('CustomLayout', o.get('Master.CustomLayouts').get('Item', to)), true);
  if (e.k === 'move') return o.get('SlideIndex') === from && (o.get('MoveTo', to), true);
  if (e.k === 'motion') {
    const all = o.get('TimeLine.MainSequence');
    for (let i = all.get('Count'); i > 0; i--) if (e.ids.includes(all.get('Item', i).get('Shape.Id'))) all.get('Item', i).get('Delete');
    return true;
  }
  return false;
}

module.exports = { YES, NO, COLOURS, CONTENT, listed, maybe, text, tenth, find, reach, slideAt, thing, shapesOf, inside, cells, holders, notesOf, placeholder, kindOf, look, titleOf, layoutOf, readSlide, readDeck, pick, shade, snap, retext, restore, Work, working, back };
