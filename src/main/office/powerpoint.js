'use strict';
// What Bob does in PowerPoint, through its object model. Runs in ./worker.js. A program that changes something
// can't mark it off in PowerPoint's own list of things to undo, so every change tells here how to take it back.
// Boxes, colours, charts and the check of a whole deck are in ./slides-work.js.
const { ComError } = require('./com-error');
const S = require('./slides-shapes');
const { JOBS: WORK, slideOf, on } = require('./slides-work');

const TITLE_ONLY = 1, TITLE_AND_TEXT = 2, YES = -1, NO = 0, PDF = 32, PPTX = 24;
const MOST_LINES = 8, MOST_LETTERS = 480; // what can still be read from the back of a room
const TITLES = [1, 3], TEXTS = [2, 4, 7]; // the kinds of box that a layout has for it
const tidy = (t) => (t || '').replace(/[\r\x0b]/g, '\n').trim();

const text = (shape) => (shape && shape.get('HasTextFrame') ? shape.get('TextFrame.TextRange.Text') || '' : '');
const listed = (all) => Array.from({ length: all.get('Count') }, (_, i) => all.get('Item', i + 1));
/** The box of a slide for its title, its text or its notes. */
function box(slide, part) {
  const kinds = part === 'title' ? TITLES : TEXTS, from = part === 'notes' ? slide.get('NotesPage') : slide;
  return listed(from.get('Shapes.Placeholders')).find((s) => kinds.includes(s.get('PlaceholderFormat.Type'))) || null;
}

/** Lines, each with how far it is moved in, go in as one text and then get their levels. */
function fill(shape, lines) {
  const range = shape.get('TextFrame.TextRange');
  range.set('Text', lines.map((l) => l.text).join('\r'));
  lines.forEach((l, i) => l.level > 1 && range.get('Paragraphs', i + 1, 1).set('IndentLevel', Math.min(5, l.level)));
}

/** Puts a picture on the right half, or in the middle when there is no text, without pulling it out of shape. */
function picture(doc, slide, file, beside) {
  const W = doc.get('PageSetup.SlideWidth'), H = doc.get('PageSetup.SlideHeight'), s = slide.get('Shapes').get('AddPicture', file, NO, YES, 0, 0);
  const room = beside ? { x: W * 0.53, w: W * 0.42 } : { x: W * 0.1, w: W * 0.8 }, y = H * 0.26, h = H * 0.64;
  s.set('LockAspectRatio', YES);
  const k = Math.min(room.w / s.get('Width'), h / s.get('Height'));
  s.set('Width', s.get('Width') * k);
  s.set('Left', room.x + (room.w - s.get('Width')) / 2);
  s.set('Top', y + (h - s.get('Height')) / 2);
  const body = beside && box(slide, 'text');
  if (body) body.set('Width', Math.max(100, room.x - body.get('Left') - 10));
  return s;
}

/** One slide with all that is on it: what it is, where it is and how it looks, so that nobody has to guess. */
function whole(doc, slide) {
  const s = S.readSlide(slide), notes = tidy(text(box(slide, 'notes'))), line = (t) => tidy(t).replace(/\n+/g, ' / ');
  const one = (x, no) => `#${no} ${x.kind} “${x.name}” at ${x.x},${x.y} size ${x.w}x${x.h}${x.sizes.length ? `, ${x.sizes.join('/')} pt ${x.fonts.filter(Boolean).join('/')}` : ''}${x.empty ? ', empty' : ''}${x.alt === '' ? ', no description' : ''}${x.text ? `: ${line(x.text)}` : ''}`;
  const things = S.shapesOf(slide).flatMap((t, i) => [one(s.shapes[i], i + 1), ...S.inside(t).map((g, j) => `  ${one(S.look(g, j + 1), `${i + 1}.${j + 1}`)}`)]);
  return [`Slide ${s.n} of ${doc.get('Slides.Count')}, “${s.title || 'no title'}”, layout ${s.layout}, ${Math.round(doc.get('PageSetup.SlideWidth'))}x${Math.round(doc.get('PageSetup.SlideHeight'))} pt`, ...things, ...(notes ? [`notes: ${notes.replace(/\n+/g, ' ')}`] : [])].join('\n');
}

const words = (slide) => listed(slide.get('Shapes')).map(text).concat(text(box(slide, 'notes'))).join('\n');

function state({ doc }) {
  return { name: doc.get('Name'), full: doc.get('FullName'), folder: doc.get('Path'), readonly: doc.get('ReadOnly') !== 0, saved: doc.get('Saved') !== 0, slides: doc.get('Slides.Count') };
}

const JOBS = {
  state,

  /** All slides in short, or one with everything that is on it: 'here' is the one that is showing. */
  read(ctx, { n = 0 }) {
    const { doc } = ctx;
    if (n) return { ...state(ctx), text: whole(doc, slideOf(ctx, n === 'here' ? 0 : n)) };
    const slides = listed(doc.get('Slides')).slice(0, 80);
    const one = (s) => {
      const title = box(s, 'title'), head = tidy(text(title)), notes = tidy(text(box(s, 'notes')));
      const rest = S.shapesOf(s).flatMap((t) => S.holders([t])).map((t) => tidy(text(t.o))).filter((t) => t && t !== head);
      return [`${s.get('SlideIndex')} ${head || '(no title)'}`, ...rest.flatMap((t) => t.split('\n')).map((l) => `  ${l}`), ...(notes ? [`  notes: ${notes.replace(/\n+/g, ' ')}`] : [])].join('\n');
    };
    return { ...state(ctx), text: slides.map(one).join('\n') };
  },

  /** @param lines [{ text, level }] */
  add({ com, doc }, { title = '', lines = [], notes = '', file, n }) {
    // The first slide with a title and a line or two under it is the front page.
    const count = doc.get('Slides.Count'), front = !count && title && !file && lines.length < 3 && lines.every((l) => l.level < 2 && l.text.length < 90);
    const at = Math.max(1, Math.min(n || count + 1, count + 1)), s = doc.get('Slides').get('Add', at, front ? TITLE_ONLY : TITLE_AND_TEXT);
    try {
      if (title) box(s, 'title')?.set('TextFrame.TextRange.Text', title);
      const body = box(s, 'text');
      if (lines.length && !body) throw new ComError('nothing', 'this layout has no room for text');
      if (lines.length) fill(body, lines);
      else if (body) body.get('Delete'); // or it would say "Click to add text" there
      if (notes) box(s, 'notes')?.set('TextFrame.TextRange.Text', notes);
      if (file) picture(doc, s, file, lines.length > 0);
    } catch (e) {
      com.tidy(() => s.get('Delete'));
      throw e;
    }
    return { ...on(s), crowded: lines.length > MOST_LINES || lines.reduce((sum, l) => sum + l.text.length, 0) > MOST_LETTERS, undo: { kind: 'slide', id: s.get('SlideID'), after: words(s) } };
  },

  /** @param part 'title', 'text', 'notes', or a box by its number or name. Words that stay keep their looks. */
  set(ctx, { n, part, lines }) {
    const slide = slideOf(ctx, n), t = S.pick(slide, part);
    if (!t.o.get('HasTextFrame')) throw new ComError('nothing', `“${t.o.get('Name')}” on slide ${slide.get('SlideIndex')} is no box for text`);
    return S.working(ctx.com, ctx.doc, (work) => {
      const was = tidy(text(t.o));
      work.letters(t, (o) => {
        S.retext(o, lines.map((l) => l.text).join('\r'));
        const r = o.get('TextFrame.TextRange');
        if (lines.length > 1) lines.forEach((l, i) => { const p = r.get('Paragraphs', i + 1, 1), to = Math.min(5, l.level); if (p.get('IndentLevel') !== to) p.set('IndentLevel', to); });
      });
      const s = S.look(t, 0);
      return { ...on(slide), was: was.slice(0, 80), over: s.high && !s.grows ? Math.max(0, Math.round(s.high - s.h)) : 0 };
    });
  },

  picture({ doc }, { n, file }) {
    const s = S.slideAt(doc, n), made = picture(doc, s, file, !!tidy(text(box(s, 'text'))));
    return { ...on(s), undo: { kind: 'picture', id: s.get('SlideID'), name: made.get('Name') } };
  },

  ...WORK,

  copy(ctx, { n }) {
    const slide = slideOf(ctx, n), made = slide.get('Duplicate').get('Item', 1);
    return { ...on(made), undo: { kind: 'slide', id: made.get('SlideID'), after: words(made) } };
  },

  /** @param copy where the deck is kept as it was, so that the slide can be brought back  @param sure it was asked whether it may go for good */
  cut(ctx, { n, copy, sure = false }) {
    const { doc } = ctx, slide = slideOf(ctx, n), gone = on(slide), count = doc.get('Slides.Count');
    if (!copy && !sure) return { ask: `delete slide ${gone.n}, “${gone.title || 'without a title'}”, for good` };
    if (copy) doc.get('SaveCopyAs', copy, PPTX);
    slide.get('Delete');
    return { ...gone, ...(copy ? { undo: { kind: 'cut', file: copy, n: gone.n, count } } : {}) };
  },

  save({ doc }, { as }) {
    if (as) doc.get('SaveAs', as, PPTX);
    else doc.get('Save');
    return state({ doc });
  },

  pdf({ doc }, { file }) {
    doc.get('SaveCopyAs', file, PDF);
    return { file };
  },

  create({ app }) {
    return state({ doc: app.get('Presentations').get('Add') });
  },

  undo({ doc }, { step, redo }) {
    if (step.kind === 'work') return { done: true, left: S.back(doc, step.log, { redo }) };
    if (step.kind === 'cut') {
      if (redo) throw new ComError('nothing', 'that can’t be brought back');
      doc.get('Slides').get('InsertFromFile', step.file, Math.min(step.n - 1, doc.get('Slides.Count')), step.n, step.n);
      return { done: true };
    }
    const s = doc.get('Slides').get('FindBySlideID', step.id), gone = () => new ComError('nothing', `that slide of “${doc.get('Name')}” has been changed since, so I left it`);
    if (step.kind === 'text') {
      const shape = box(s, step.part), [from, to] = redo ? [step.before, step.after] : [step.after, step.before];
      if (!shape || JSON.stringify(listedLines(shape.get('TextFrame.TextRange'))) !== JSON.stringify(from)) throw gone();
      fill(shape, to);
      return { done: true };
    }
    if (redo) throw new ComError('nothing', 'that can’t be brought back');
    if (step.kind === 'slide') {
      if (words(s) !== step.after) throw gone();
      s.get('Delete');
    } else s.get('Shapes').get('Item', step.name).get('Delete');
    return { done: true };
  },
};

function listedLines(range) {
  const all = (range.get('Text') || '').split('\r');
  return all.map((t, i) => ({ text: t, level: range.get('Paragraphs', i + 1, 1).get('IndentLevel') }));
}

module.exports = { JOBS };
