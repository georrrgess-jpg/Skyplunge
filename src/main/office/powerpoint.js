'use strict';
// What Bob does in PowerPoint, through its object model. Runs in ./worker.js. A program that changes something
// can't mark it off in PowerPoint's own list of things to undo, so every change tells here how to take it back.
const { ComError } = require('./com-error');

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

function slideAt(doc, n) {
  const count = doc.get('Slides.Count');
  if (!(n >= 1 && n <= count)) throw new ComError('nothing', count ? `there are only ${count} slides` : 'there are no slides yet');
  return doc.get('Slides').get('Item', n);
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

const words = (slide) => listed(slide.get('Shapes')).map(text).concat(text(box(slide, 'notes'))).join('\n');

function state({ doc }) {
  return { name: doc.get('Name'), full: doc.get('FullName'), folder: doc.get('Path'), readonly: doc.get('ReadOnly') !== 0, saved: doc.get('Saved') !== 0, slides: doc.get('Slides.Count') };
}

const JOBS = {
  state,

  read({ doc }, { n = 0 }) {
    const slides = n ? [slideAt(doc, n)] : listed(doc.get('Slides')).slice(0, 80);
    const one = (s) => {
      const title = box(s, 'title'), head = tidy(text(title)), notes = tidy(text(box(s, 'notes')));
      const rest = listed(s.get('Shapes')).map(text).map(tidy).filter((t) => t && t !== head);
      return [`${s.get('SlideIndex')} ${head || '(no title)'}`, ...rest.flatMap((t) => t.split('\n')).map((l) => `  ${l}`), ...(notes ? [`  notes: ${notes.replace(/\n+/g, ' ')}`] : [])].join('\n');
    };
    return { ...state({ doc }), text: slides.map(one).join('\n') };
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
    return { n: at, crowded: lines.length > MOST_LINES || lines.reduce((sum, l) => sum + l.text.length, 0) > MOST_LETTERS, undo: { kind: 'slide', id: s.get('SlideID'), after: words(s) } };
  },

  /** @param part 'title', 'text' or 'notes' */
  set({ doc }, { n, part, lines }) {
    const s = slideAt(doc, n), shape = box(s, part);
    if (!shape) throw new ComError('nothing', `slide ${n} has no box for ${part === 'text' ? 'text' : `the ${part}`}`);
    const r = shape.get('TextFrame.TextRange'), before = listedLines(r);
    fill(shape, lines);
    return { n, undo: { kind: 'text', id: s.get('SlideID'), part, before, after: listedLines(r) } };
  },

  picture({ doc }, { n, file }) {
    const s = slideAt(doc, n), made = picture(doc, s, file, !!tidy(text(box(s, 'text'))));
    return { n, undo: { kind: 'picture', id: s.get('SlideID'), name: made.get('Name') } };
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
