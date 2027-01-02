'use strict';
// What Bob does in Word, through its object model. Runs in ./worker.js. Every change is one entry in
// Word's own list of things to undo, and tells enough for ../parts/office to take it back later.
const { createHash } = require('crypto');
const { ComError } = require('./com-error');
const { within } = require('./places');
const { figures } = require('./paper');

const NORMAL = -1, QUOTE = -181, TITLE = -63, BULLETS = [-49, -55, -56], NUMBERS = [-50, -59, -60]; // Word's own numbers for its styles, the same in every language
const heading = (level) => -1 - Math.min(9, level);
const BODY = 10; // the outline level of what is no heading
const BY_TABS = 1, HEADINGS = 1, TO_HEADING = 11, NEXT = 2, REPLACE_ALL = 2, NUMBER_GALLERY = 2, PDF = 17, DOCX = 16, WORDS = 0, PAGES = 2, BOTTOM = -3;
const LONGEST = 255; // letters that Find takes
const MOST_PLACES = 200, MOST_CELLS = 240; // cells that are looked at one by one
const SHADE = 0xf7f4f2, LINE = 0xd9d3cf, RIGHT = 2, BY_CONTENT = 1, BY_PAGE = 2; // colours as blue, green and red in one number

const sha = (s) => createHash('sha1').update(s).digest('hex');
/** Word's text as others write it: cells with a bar between them, one paragraph a line. */
const tidy = (t) => (t || '').replace(/\r\x07\r\x07/g, '\r').replace(/\r\x07/g, ' | ').replace(/[\x0b\x0c]/g, '\n').replace(/\r/g, '\n').replace(/[\x01\x02\x05\x07\x08\x13-\x15\x1f\ufffc]/g, '').replace(/\n{3,}/g, '\n\n').trim();
const wordsOf = (r) => r.get('Text') || '';
const whole = (doc) => doc.get('Range');
const between = (doc, from, to = from) => doc.get('Range', from, to);

/** How a piece of text looks, to tell later whether it is still like that. */
const LOOKS = ['Bold', 'Italic', 'Underline', 'HighlightColorIndex', 'Font.StrikeThrough', 'Font.Name', 'Font.Size', 'Font.Color', 'ParagraphFormat.Alignment', 'ParagraphFormat.LineSpacing', 'ParagraphFormat.OutlineLevel', 'ListFormat.ListType'];
const look = (r) => LOOKS.map((p) => r.get(p));
const face = (doc, places) => sha(`${wordsOf(whole(doc))}\n${JSON.stringify(places.slice(0, 20).map(([a, b]) => look(between(doc, a, b))))}`);

/**
 * Makes a change as one entry of Word's undo list. When it breaks off in the middle, what was done of it is taken back.
 * @param places the pieces whose look changes, when the words stay as they are
 */
function change({ com, app, doc }, name, places, work) {
  const before = face(doc, places), record = app.get('UndoRecord');
  record.get('StartCustomRecord', `Bob: ${name}`.slice(0, 64));
  let got;
  try {
    got = work();
  } catch (e) {
    com.tidy(() => record.get('EndCustomRecord'));
    com.tidy(() => face(doc, places) !== before && doc.get('Undo', 1));
    throw e;
  }
  com.tidy(() => record.get('EndCustomRecord'));
  const after = face(doc, places);
  return { ...got, ...(after === before ? {} : { undo: { places, before, after } }) };
}

/** The headings with their levels, as Word lists them. */
function headings(doc) {
  const list = doc.get('GetCrossReferenceItems', HEADINGS) || [];
  return list.map((h) => ({ level: Math.floor(/^ */.exec(h)[0].length / 2) + 1, text: h.trim() }));
}

/** The place of a heading: { from, to } of its paragraph, and `end`, where the next one begins. */
function section(doc, name) {
  for (let r = whole(doc), i = 0; i < 60; i++) {
    r.get('Find').get('ClearFormatting');
    if (!r.get('Find.Execute', escape(name.slice(0, 120)), false, false, false, false, false, true, 0)) break;
    const p = r.get('Paragraphs').get('Item', 1), at = p.get('Range');
    if (p.get('OutlineLevel') < BODY) {
      const from = at.get('Start'), to = at.get('End'), next = between(doc, to).get('GoTo', TO_HEADING, NEXT)?.get('Start') ?? to;
      const last = whole(doc).get('End');
      const headed = between(doc, to, Math.min(last, to + 1)).get('ParagraphFormat.OutlineLevel') < BODY; // the next one follows at once
      return { from, to, end: headed ? to : next > to ? next : last };
    }
    r = between(doc, r.get('End'), whole(doc).get('End'));
  }
  throw new ComError('nothing', `there is no heading “${name}”`);
}
const escape = (s) => s.replace(/\^/g, '^^');

/** What is selected in the window that is meant, which need not be the one in front. */
const cursor = ({ app, win }) => (win || app).get('Selection.Range');
function selected(ctx) {
  const s = cursor(ctx);
  if (s.get('Start') === s.get('End')) throw new ComError('nothing', 'nothing is selected there');
  return s;
}

/** Every place where these words stand. */
function places(doc, words, most = MOST_PLACES) {
  if (words.length > LONGEST) throw new ComError('nothing', `Word finds at most ${LONGEST} letters at once; use the first few words`);
  const out = [];
  let r = whole(doc);
  for (let end = -1; out.length < most && r.get('Find.Execute', escape(words), false, false, false, false, false, true, 0); ) {
    const at = [r.get('Start'), r.get('End')];
    if (at[1] <= end) break;
    out.push(at);
    end = at[1];
    r = between(doc, end, whole(doc).get('End'));
  }
  return out;
}

function state({ doc }) {
  return { name: doc.get('Name'), full: doc.get('FullName'), folder: doc.get('Path'), readonly: !!doc.get('ReadOnly'), saved: !!doc.get('Saved') };
}

/** Puts paragraphs and tables in at one place, and then gives them their look from the last to the first, so that no place moves. */
function insert(doc, at, blocks, { lead = '', tail = '\r', plain = true }) {
  const texts = blocks.map((b) => (b.kind === 'table' ? b.rows.map((r) => pad(r, b).join('\t')).join('\r') : b.text));
  const all = lead + texts.join('\r') + tail;
  between(doc, at).get('InsertAfter', all);
  let from = at + lead.length;
  const spots = texts.map((t) => {
    const spot = { from, to: from + t.length };
    from += t.length + 1;
    return spot;
  });
  // What was a paragraph's end before still has its look, so the rest starts from plain text.
  if (plain) {
    const fresh = between(doc, at + lead.length, at + all.length);
    fresh.set('Style', NORMAL);
    fresh.get('Font.Reset');
    fresh.get('ParagraphFormat.Reset');
  }
  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i], { from: a, to: z } = spots[i], r = between(doc, a, z);
    if (b.kind === 'h') r.set('Style', heading(b.level));
    if (b.kind === 'quote') r.set('Style', QUOTE);
    if (b.kind === 'hr') r.get('ParagraphFormat.Borders').get('Item', BOTTOM).set('LineStyle', 1);
    if (b.kind === 'li') r.set('Style', (b.tag === 'ul' ? BULLETS : NUMBERS)[Math.min(b.level, 3) - 1]);
    if (b.kind === 'li' && b.tag === 'ol' && b.first) renumber(doc, blocks, spots, i);
    if (b.kind === 'table') grid(doc, between(doc, a, z), b);
    else dress(doc, a, b.marks);
  }
  return { from: at + lead.length, to: at + all.length };
}
const pad = (row, { rows }) => Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => row[i] ?? '');

/** What only makes a table nicer must not keep it from being there. */
function nicely(fn) {
  try {
    fn();
  } catch (e) {
    if (e.code !== 'unknown' && e.code !== 'failed') throw e;
  }
}

/** A table with a quiet head, room around its words, figures on the right, and as wide as the page. */
function grid(doc, r, b) {
  const h = b.rows.length, w = Math.max(...b.rows.map((x) => x.length)), t = r.get('ConvertToTable', BY_TABS, h, w);
  t.set('Borders.Enable', true);
  nicely(() => {
    t.set('Borders.InsideColor', LINE);
    t.set('Borders.OutsideColor', LINE);
  });
  nicely(() => {
    for (const side of ['TopPadding', 'BottomPadding']) t.set(side, 3);
    t.get('Rows').set('AllowBreakAcrossPages', false);
    t.set('Range.ParagraphFormat.SpaceAfter', 0);
  });
  if (h * w <= MOST_CELLS) for (let j = 1; j < w; j++) if (figures(b.rows.slice(b.head ? 1 : 0).map((x) => x[j] || ''))) for (let i = 1; i <= h; i++) nicely(() => t.get('Cell', i, j + 1).set('Range.ParagraphFormat.Alignment', RIGHT));
  if (b.head) {
    const first = t.get('Rows').get('Item', 1);
    first.set('Range.Bold', true);
    first.set('HeadingFormat', true); // it comes again on every page
    nicely(() => first.set('Shading.BackgroundPatternColor', SHADE));
  }
  // From the last to the first, as a link takes more room than its words.
  for (let i = h; i >= 1; i--) for (let j = w; j >= 1; j--) if (b.marks?.[i - 1]?.[j - 1]?.length) dress(doc, t.get('Cell', i, j).get('Range.Start'), b.marks[i - 1][j - 1]);
  // First as wide as the words need, then all of it as wide as the page.
  nicely(() => [BY_CONTENT, BY_PAGE].forEach((how) => t.get('AutoFitBehavior', how)));
}

/** A new list starts at one, whatever list came before it. */
function renumber(doc, blocks, spots, i) {
  let last = i;
  while (blocks[last + 1]?.kind === 'li' && !(blocks[last + 1].tag === 'ol' && blocks[last + 1].first)) last++;
  const format = between(doc, spots[i].from, spots[last].to).get('ListFormat'), template = format.get('ListTemplate');
  if (template) format.get('ApplyListTemplate', template, false);
}

/** Looks first and then the links, from the last to the first: Word puts the address of a link into the text, which moves all that comes after. */
function dress(doc, at, marks) {
  const place = (m) => between(doc, at + m.from, at + m.to);
  for (const m of marks) {
    if (m.b) place(m).set('Bold', true);
    if (m.i) place(m).set('Italic', true);
    if (m.code) place(m).set('Font.Name', 'Consolas');
  }
  for (const m of marks.filter((x) => x.href).sort((a, b) => b.from - a.from)) doc.get('Hyperlinks').get('Add', place(m), m.href);
}

const PAGE_FIELD = 33, MAIN = 1, IN_THE_MIDDLE = 1;
/** Whether a part of the document has page numbers, however they got there. */
function numbered(part) {
  return ['Headers', 'Footers'].some((where) => {
    const fields = part.get(where).get('Item', MAIN).get('Range.Fields');
    for (let i = Math.min(fields.get('Count'), 20); i > 0; i--) if (fields.get('Item', i).get('Type') === PAGE_FIELD) return true;
    return false;
  });
}
const CONTENTS = { 9: 'Contents', 7: 'Inhalt', 12: 'Sommaire', 10: 'Contenido', 16: 'Sommario', 22: 'Sumário', 19: 'Inhoud' }; // by Word's number of the language

const JOBS = {
  state,

  /** A table of contents from the headings, above the first of them; one that is there is brought up to date. */
  contents(ctx) {
    const { doc } = ctx, all = doc.get('TablesOfContents'), heads = headings(doc);
    if (all.get('Count')) return { ...change(ctx, 'table of contents', [], () => void all.get('Item', 1).get('Update')), updated: true, headings: heads.length };
    if (heads.length < 2) throw new ComError('nothing', heads.length ? 'there is only one heading, so there is nothing to list yet' : 'there are no headings to list yet; they need one of Word’s heading styles');
    const first = section(doc, heads[0].text), top = Math.min(...heads.map((h) => h.level)), titled = first.from === 0 && heads.filter((h) => h.level === top).length === 1; // then that one is the title
    const at = titled ? first.to : first.from, label = CONTENTS[between(doc, first.from, first.to).get('LanguageID') & 0x3ff] || '';
    return { headings: heads.length - (titled ? 1 : 0), ...change(ctx, 'table of contents', [], () => {
      const { from } = insert(doc, at, [...(label ? [{ kind: 'p', text: label, marks: [] }] : []), { kind: 'p', text: '', marks: [] }], {});
      if (label) {
        const r = between(doc, from, from + label.length);
        r.set('Bold', true);
        r.set('Font.Size', 14);
      }
      all.get('Add', between(doc, from + (label ? label.length + 1 : 0)), true, top + (titled ? 1 : 0), Math.min(9, top + (titled ? 3 : 2)));
    }) };
  },

  /** Page numbers at the bottom, in the middle. */
  numbers({ doc }) {
    const all = doc.get('Sections'), parts = Array.from({ length: Math.min(all.get('Count'), 60) }, (_, i) => all.get('Item', i + 1)), made = [];
    if (parts.some(numbered)) throw new ComError('nothing', 'there are page numbers already');
    parts.forEach((p, i) => {
      const foot = p.get('Footers').get('Item', MAIN);
      if (i && foot.get('LinkToPrevious')) return; // it shows what the one before has
      foot.get('PageNumbers').get('Add', IN_THE_MIDDLE, true);
      made.push(i + 1);
    });
    return { undo: { numbers: made } };
  },

  /** @param part 'all', 'selection', 'outline' or 'comments' */
  read(ctx, { part = 'all' }) {
    const { doc } = ctx;
    const about = state({ doc });
    if (part === 'selection') return { ...about, text: tidy(wordsOf(selected(ctx))) };
    const heads = headings(doc);
    if (part === 'outline') return { ...about, words: doc.get('ComputeStatistics', WORDS), pages: doc.get('ComputeStatistics', PAGES), text: heads.map((h) => `${'#'.repeat(h.level)} ${h.text}`).join('\n') };
    if (part === 'comments') {
      const all = doc.get('Comments'), n = Math.min(all.get('Count'), 60);
      return { ...about, text: Array.from({ length: n }, (_, i) => all.get('Item', i + 1)).map((c) => `${c.get('Author')} on “${tidy(c.get('Scope.Text')).slice(0, 80)}”: ${tidy(c.get('Range.Text'))}`).join('\n') };
    }
    // The headings come in the order in which they stand in the text.
    let k = 0;
    const lines = tidy(wordsOf(whole(doc))).split('\n').map((l) => (k < heads.length && l.trim() && heads[k].text.endsWith(l.trim()) ? `${'#'.repeat(heads[k++].level)} ${l}` : l));
    return { ...about, words: doc.get('ComputeStatistics', WORDS), text: lines.join('\n') };
  },

  /** @param where 'end', 'start', 'cursor', 'selection' or { under: the words of a heading } */
  write(ctx, { blocks, where = 'end' }) {
    const { doc } = ctx;
    if (!blocks.length) throw new ComError('nothing', 'there is nothing to write');
    const under = where.under && section(doc, where.under);
    return change(ctx, 'writing', [], () => {
      let at, old = null;
      const end = whole(doc).get('End') - 1; // before the last paragraph's end, which every document has
      if (where === 'end' || under?.end > end) at = end;
      else if (under) return { spot: insert(doc, under.end, blocks, {}) };
      else if (where === 'start') return { spot: insert(doc, 0, blocks, {}) };
      else {
        const s = where === 'selection' ? selected(ctx) : cursor(ctx);
        at = s.get('End');
        if (where === 'selection') {
          if (wordsOf(s).endsWith('\r')) at--;
          old = [s.get('Start'), at];
        }
      }
      const alone = blocks.length === 1 && blocks[0].kind === 'p';
      if (old || where === 'cursor') {
        const first = old ? old[0] : at;
        const opens = first === 0 || /[\r\x07\x0c]$/.test(wordsOf(between(doc, first - 1, first))), closes = /^(?:\r|$)/.test(wordsOf(between(doc, at, at + 1)));
        const spot = insert(doc, at, blocks, alone ? { tail: '', plain: false } : { lead: opens && !old ? '' : '\r', tail: closes ? '' : '\r' });
        // The new words are in before the old ones go, so that they stand where those stood also while changes are tracked.
        if (old && old[1] > old[0]) between(doc, old[0], old[1] + (alone || !opens ? 0 : 1)).get('Delete');
        return { spot: null, words: spot.to - spot.from };
      }
      const empty = end === 0 || /\r$/.test(wordsOf(between(doc, end - 1, end)));
      return { spot: insert(doc, at, blocks, { lead: empty ? '' : '\r', tail: '' }) };
    });
  },

  /** Changes words everywhere, however they are formatted. */
  replace(ctx, { find, by }) {
    const { doc } = ctx, all = places(doc, find, 5000), end = whole(doc).get('End'), near = (a, z) => (z > a ? wordsOf(between(doc, a, z)) : '');
    const there = /\d/.test(find) ? all.filter(([a, z]) => !within(find, near(Math.max(0, a - 2), a), near(z, Math.min(end, z + 2)))) : all, apart = all.length - there.length;
    if (!there.length && apart) throw new ComError('nothing', `“${find.slice(0, 60)}” is only part of other numbers there`);
    if (!there.length) throw new ComError('nothing', `“${find.slice(0, 60)}” is not in there`);
    return change(ctx, 'replacing', [], () => {
      if (!apart && by.length <= LONGEST && !/[\r\n]/.test(by)) whole(doc).get('Find.Execute', escape(find), false, false, false, false, false, true, 0, false, escape(by), REPLACE_ALL);
      else for (const [a, z] of there.reverse()) between(doc, a, z).set('Text', by.replace(/\r?\n/g, '\r'));
      return { count: there.length, apart };
    });
  },

  /** @param on 'selection', 'all', { words } or { under }  @param looks { 'Font.Size': 14, Bold: true, style: 'title' } from ./looks */
  format(ctx, { on, looks }) {
    const { doc } = ctx;
    const spots = on === 'all' ? [[0, whole(doc).get('End')]] : on === 'selection' ? [selected(ctx)].map((r) => [r.get('Start'), r.get('End')]) : on.under ? [section(doc, on.under)].map((s) => [s.from, s.to]) : places(doc, on.words);
    if (!spots.length) throw new ComError('nothing', `“${on.words}” is not in there`);
    const { style, ...rest } = looks;
    return change(ctx, 'formatting', spots, () => {
      for (const [a, z] of spots) {
        const r = between(doc, a, z);
        if (style !== undefined) r.set('Style', { normal: NORMAL, title: TITLE, quote: QUOTE, bullets: BULLETS[0], numbers: NUMBERS[0] }[style] ?? heading(style));
        for (const [name, value] of Object.entries(rest)) r.set(name, value);
      }
      return { count: spots.length };
    });
  },

  comment(ctx, { words, text }) {
    const { doc } = ctx, at = words ? places(doc, words, 1)[0] : null;
    if (words && !at) throw new ComError('nothing', `“${words}” is not in there`);
    const r = at ? between(doc, ...at) : selected(ctx), n = doc.get('Comments.Count');
    doc.get('Comments').get('Add', r, text);
    return { undo: { comment: text, n: n + 1 } };
  },

  save({ doc }, { as }) {
    if (as) doc.get('SaveAs2', as, DOCX);
    else doc.get('Save');
    return state({ doc });
  },

  pdf({ doc }, { file }) {
    doc.get('ExportAsFixedFormat', file, PDF);
    return { file };
  },

  create({ app }) {
    return state({ doc: app.get('Documents').get('Add') });
  },

  /** Only as long as everything is as Bob left it: Word's undo takes back whatever came last. @param step what `change` told */
  undo({ com, doc }, { step, redo }) {
    if (step.numbers) {
      if (redo) return JOBS.numbers({ doc }), { done: true };
      for (const i of step.numbers) {
        const all = doc.get('Sections').get('Item', i).get('Footers').get('Item', MAIN).get('PageNumbers'), n = all.get('Count');
        if (n) all.get('Item', n).get('Delete');
      }
      return { done: true };
    }
    if (step.comment) {
      if (redo) throw new ComError('nothing', 'that comment is gone');
      const all = doc.get('Comments');
      for (let i = all.get('Count'); i > 0; i--) if (tidy(all.get('Item', i).get('Range.Text')) === tidy(step.comment)) return all.get('Item', i).get('Delete'), { done: true };
      return { done: true };
    }
    const [from, to] = redo ? [step.before, step.after] : [step.after, step.before], [go, back] = redo ? ['Redo', 'Undo'] : ['Undo', 'Redo'];
    if (face(doc, step.places) !== from) throw new ComError('nothing', `“${doc.get('Name')}” has been changed since, so I left it`);
    doc.get(go, 1);
    if (face(doc, step.places) === to) return { done: true };
    com.tidy(() => doc.get(back, 1));
    throw new ComError('nothing', `something else was done in “${doc.get('Name')}” since, so I left it`);
  },
};

module.exports = { JOBS, tidy };
