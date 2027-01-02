'use strict';
// Expert work in a deck that is open: boxes in line, one look for all slides, charts and tables of PowerPoint's own, and a
// check that finds and mends what is wrong. Each job gives back how it can be undone; see Work in ./slides-shapes.js.
const { ComError } = require('./com-error');
const L = require('./slides-look');
const S = require('./slides-shapes');
const { placesIn } = require('./places');
const { YES, listed, maybe, slideAt, shapesOf, holders, notesOf, pick, kindOf, placeholder, look, titleOf, readSlide, readDeck, working } = S;

const TEXT = [['TextFrame.TextRange']], FADE_ALL = 3849, FADE = 10, BY_POINT = 2, WHOLE = 0, ON_CLICK = 1; // ppEffectFadeSmoothly, msoAnimEffectFade, msoAnimateTextByFirstLevel
const CHARTS = { column: 51, bar: 57, line: 65, pie: 5, area: 1, scatter: -4169, doughnut: -4120, stacked: 52 }, BY_COLUMNS = 2;
const FRONT = 1, SHAPES = 2, LETTERS = 3; // ppLayoutTitle; what is selected
const on = (slide) => ({ n: slide.get('SlideIndex'), title: titleOf(slide) });
const page = (doc) => ({ w: doc.get('PageSetup.SlideWidth'), h: doc.get('PageSetup.SlideHeight') });
const windowOf = ({ app, win }) => win || app.get('ActiveWindow');

/** The slide with a number, or for 0 the one that is showing. */
function slideOf(ctx, n) {
  if (n) return slideAt(ctx.doc, n);
  return maybe(() => windowOf(ctx).get('View.Slide')) || slideAt(ctx.doc, 1);
}
/** The shapes that are meant: by name or number, what is selected, or all that carry something. */
function chosen(ctx, slide, refs) {
  if (refs === 'selection') {
    const sel = windowOf(ctx).get('Selection');
    if (![SHAPES, LETTERS].includes(sel.get('Type'))) throw new ComError('nothing', 'nothing is selected on the slide');
    const s = slide.get('SlideID');
    return listed(sel.get('ShapeRange')).map((o) => S.thing(o, { s, sh: o.get('Id') }));
  }
  if (refs?.length) return refs.map((r) => pick(slide, r));
  return shapesOf(slide).filter((t) => !['title', 'line', 'number', 'footer', 'date'].includes(kindOf(t.o)));
}
const boxOf = (t) => ({ x: t.o.get('Left'), y: t.o.get('Top'), w: t.o.get('Width'), h: t.o.get('Height') });
const slidesFor = (doc, n) => (n ? [slideAt(doc, n)] : listed(doc.get('Slides')));

/** The masters and their layouts, where the look of every slide comes from. */
function* masters(doc) {
  const designs = doc.get('Designs');
  for (let m = 1; m <= designs.get('Count'); m++) {
    const o = designs.get('Item', m).get('SlideMaster'), all = o.get('CustomLayouts');
    yield { m, o, at: { m }, shapes: listed(o.get('Shapes')).map((x) => S.thing(x, { m, sh: x.get('Id') })) };
    for (let l = 1; l <= all.get('Count'); l++) {
      const c = all.get('Item', l);
      yield { m, l, o: c, at: { m, l }, shapes: listed(c.get('Shapes')).map((x) => S.thing(x, { m, l, sh: x.get('Id') })) };
    }
  }
}

// --- text that fits ----------------------------------------------------------------------------------------
const high = (o) => o.get('TextFrame.TextRange.BoundHeight') + o.get('TextFrame.MarginTop') + o.get('TextFrame.MarginBottom');
/** Makes the text of a box fit: the box grows where there is room, then the letters shrink, but never below what can be read. */
function fit(work, t, { floor = L.SMALLEST, others = [], H }) {
  const { o } = t, over = () => high(o) - o.get('Height');
  if (over() <= 1 || maybe(() => o.get('TextFrame2.AutoSize')) === 1) return '';
  const b = boxOf(t), below = others.filter((x) => x.y >= b.y + b.h - 2 && x.x < b.x + b.w && x.x + x.w > b.x).map((x) => x.y - 6);
  const room = Math.min(H * 0.95, ...below) - b.y;
  if (high(o) <= room && !/title/.test(kindOf(o))) return work.place(t, { h: Math.ceil(high(o)) }), 'grown';
  work.letters(t, (shape, was) => {
    const r = shape.get('TextFrame.TextRange');
    for (let k = 0.95; over() > 1 && k > 0.4; k -= 0.05) {
      let any = false;
      for (const run of was.runs) {
        const to = Math.max(Math.min(floor, run.f[1]), Math.round(run.f[1] * k));
        const f = r.get('Characters', run.at, run.n).get('Font');
        if (f.get('Size') > to) f.set('Size', to), (any = true);
      }
      if (!any) break;
    }
  });
  if (over() > 1 && high(o) <= room) work.place(t, { h: Math.ceil(high(o)) });
  return over() > 1 ? 'full' : 'smaller';
}

// --- charts and tables ----------------------------------------------------------------------------------------
/** Where something new goes: into the empty box that waits for it, else beside the text or below the title. */
function space(work, slide) {
  const { w: W, h: H } = page(work.doc), all = shapesOf(slide), seen = all.map((t, i) => look(t, i + 1)), empty = seen.findIndex((s) => s.empty && s.kind !== 'title');
  if (empty >= 0) {
    const { x, y, w, h } = seen[empty];
    work.clear(all[empty]);
    return { x, y, w, h };
  }
  const title = seen.find((s) => s.kind === 'title'), top = Math.round(title ? Math.min(H * 0.35, title.y + title.h + 12) : H * 0.1), body = seen.findIndex((s) => s.kind === 'text' && s.ph && s.text);
  const left = title ? title.x : W * 0.06;
  if (body >= 0) {
    if (seen[body].x + seen[body].w > W * 0.56) work.place(all[body], { w: Math.max(100, W * 0.5 - seen[body].x) });
    return { x: W * 0.53, y: Math.max(top, seen[body].y), w: W * 0.47 - left, h: H * 0.92 - Math.max(top, seen[body].y) };
  }
  return { x: left, y: top, w: W - 2 * left, h: H * 0.92 - top };
}
/** Text to numbers where it is one: "1,200" and "40 %" too. */
const numeral = (s) => { const t = String(s).trim().replace(/[$€£\s]/g, ''), m = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^-?\d+(?:\.\d+)?$/.exec(t.replace(/%$/, '')); return m ? (/%$/.test(t) ? Number(m[0].replace(/,/g, '')) / 100 : Number(m[0].replace(/,/g, ''))) : null; };
const letter = (n) => String.fromCharCode(64 + n);

function chart(ctx, { n, type = 'column', title = '', rows }) {
  const { com, doc } = ctx, slide = slideOf(ctx, n), kind = CHARTS[type], wide = rows[0]?.length || 0;
  if (!kind) throw new ComError('nothing', `there is no ${type} chart; it can be ${Object.keys(CHARTS).join(', ')}`);
  if (rows.length < 2 || wide < 2 || wide > 9 || rows.length > 60 || rows.some((r) => r.length !== wide)) throw new ComError('nothing', 'a chart needs a row of names and then rows of the same length: a label and up to 8 numbers');
  const data = rows.map((r, i) => r.map((c, j) => (i && j ? numeral(c) : String(c).trim()))), bad = data.slice(1).flatMap((r, i) => r.map((c, j) => (c === null ? rows[i + 1][j] : null))).find((c) => c !== null);
  if (bad !== undefined) throw new ComError('nothing', `“${bad}” is no number, so there is no chart yet`);
  return working(com, doc, (work) => {
    const at = space(work, slide), shape = slide.get('Shapes').get('AddChart2', -1, kind, at.x, at.y, at.w, at.h, true);
    work.made(slide, shape);
    const c = shape.get('Chart'), source = c.get('ChartData');
    source.get('Activate'); // without this there is no workbook to write to
    const book = source.get('Workbook');
    try {
      const sheet = book.get('Worksheets').get('Item', 1), all = `A1:${letter(wide)}${data.length}`, range = sheet.get('Range', all);
      maybe(() => sheet.get('ListObjects').get('Item', 1).get('Resize', range)); // the example that comes with a new chart sits in a table
      sheet.get('UsedRange').get('ClearContents');
      range.set('Value2', data);
      if (rows.slice(1).some((r) => r.slice(1).some((x) => /%\s*$/.test(x)))) sheet.get('Range', `B2:${letter(wide)}${data.length}`).set('NumberFormat', '0%');
      c.get('SetSourceData', `='${sheet.get('Name').replace(/'/g, "''")}'!$A$1:$${letter(wide)}$${data.length}`, BY_COLUMNS);
    } finally {
      com.tidy(() => book.get('Close')); // or Excel would stay open with it
    }
    c.set('HasTitle', !!title);
    if (title) c.set('ChartTitle.Text', title);
    const parted = ['pie', 'doughnut'].includes(type);
    c.set('HasLegend', wide > 2 || parted);
    maybe(() => c.get('ChartArea').set('Format.TextFrame2.TextRange.Font.Size', 14));
    if (parted) maybe(() => c.get('SeriesCollection', 1).set('HasDataLabels', true));
    maybe(() => shape.set('AlternativeText', `${type.charAt(0).toUpperCase()}${type.slice(1)} chart${title ? `: ${title}` : ''}. ${data[0].slice(1).join(', ')} by ${data[0][0] || 'group'}: ${rows.slice(1, 7).map((r) => r.join(' ')).join('; ')}${rows.length > 7 ? ' and more' : ''}`));
    return { ...on(slide), shape: shape.get('Name') };
  });
}

function table(ctx, { n, rows }) {
  const { com, doc } = ctx, slide = slideOf(ctx, n), wide = Math.max(...rows.map((r) => r.length));
  if (wide > 10 || rows.length > 15) throw new ComError('nothing', `a table of ${rows.length} rows and ${wide} columns can’t be read on a slide; show the most important ones`);
  return working(com, doc, (work) => {
    const at = space(work, slide), size = rows.length > 9 || wide > 6 ? 14 : rows.length > 6 ? 16 : 18;
    const shape = slide.get('Shapes').get('AddTable', rows.length, wide, at.x, at.y, at.w, Math.min(at.h, rows.length * size * 2));
    work.made(slide, shape);
    const t = shape.get('Table'), numbers = Array.from({ length: wide }, (_, j) => rows.length > 1 && rows.slice(1).every((r) => !String(r[j] ?? '').trim() || numeral(r[j]) !== null));
    rows.forEach((r, i) => { for (let j = 0; j < wide; j++) {
      const range = t.get('Cell', i + 1, j + 1).get('Shape').get('TextFrame.TextRange');
      range.set('Text', String(r[j] ?? '').trim());
      range.set('Font.Size', size);
      if (numbers[j]) range.set('ParagraphFormat.Alignment', 3);
    } });
    maybe(() => shape.set('AlternativeText', `Table: ${rows[0].filter(Boolean).join(', ')}`));
    return { ...on(slide), shape: shape.get('Name'), crowded: shape.get('Height') > at.h + 4 };
  });
}

// --- the whole deck ----------------------------------------------------------------------------------------------
function recolour({ com, doc }, { from, to, n = 0 }) {
  let meant;
  try { meant = L.swap(from, to); } catch (e) { throw new ComError('nothing', e.message); }
  return working(com, doc, (work) => {
    const slides = new Set();
    let count = 0, theme = 0;
    const one = (t, way, there = true) => {
      const c = there && maybe(() => S.reach(t.o, way));
      // What follows the theme has changed with it.
      const fresh = c && maybe(() => c.get('ObjectThemeColor'), 0) <= 0 ? meant(c.get('RGB')) : null;
      if (fresh === null || fresh === undefined || fresh === c.get('RGB')) return;
      work.colour(t, way, fresh);
      count++;
      if (t.at.s) slides.add(t.at.s);
    };
    const paint = (t) => {
      const { o } = t, table = o.get('HasTable'), kind = kindOf(o);
      for (const x of S.inside(t)) paint(x);
      if (kind === 'group') return;
      if (kind === 'chart') return void inChart(t, one);
      if (!table && kind !== 'picture') fills(t);
      if (!table && maybe(() => o.get('Line.Visible'))) one(t, [['Line.ForeColor']]);
      for (const c of table ? S.cells(t) : []) fills(c), letters(c);
      if (!table && o.get('HasTextFrame')) letters(t);
    };
    const fills = (t) => {
      if (!maybe(() => t.o.get('Fill.Visible'))) return;
      const stops = t.o.get('Fill.Type') === 3 ? maybe(() => t.o.get('Fill.GradientStops.Count'), 0) : 0;
      for (let i = 1; i <= stops; i++) one(t, [['Fill.GradientStops'], ['Item', i], ['Color']]);
      if (!stops) one(t, [['Fill.ForeColor']]);
    };
    const letters = (t) => {
      const r = t.o.get('TextFrame.TextRange');
      if (!r.get('Text')) return;
      // By place and not by number: two runs that get the same colour become one.
      const runs = Array.from({ length: r.get('Runs').get('Count') }, (_, i) => r.get('Runs', i + 1)).map((x) => [x.get('Start'), x.get('Length')]);
      for (const [at, len] of runs) one(t, [...TEXT, ['Characters', at, len], ['Font.Color']]);
    };
    if (!n) for (const m of masters(doc)) {
      if (!m.l) for (let i = 1; i <= S.COLOURS; i++) {
        const c = m.o.get('Theme.ThemeColorScheme').get('Colors', i), was = c.get('RGB'), fresh = meant(was);
        if (fresh !== null && fresh !== was) work.set(m, [['Theme.ThemeColorScheme'], ['Colors', i], 'RGB'], fresh), theme++;
      }
      m.shapes.forEach(paint);
      one(m, [['Background.Fill.ForeColor']]);
    }
    for (const s of slidesFor(doc, n)) {
      if (maybe(() => s.get('FollowMasterBackground')) === 0) one(S.thing(s, { s: s.get('SlideID') }), [['Background.Fill.ForeColor']]);
      shapesOf(s).forEach(paint);
    }
    if (!count && !theme) throw new ComError('nothing', `there is no ${from} ${n ? `on slide ${n}` : 'in it'} that is a colour of a shape, a text or the theme; it may be in a picture`);
    return { count, theme, slides: slides.size };
  });
}
function inChart(t, one) {
  const c = t.o.get('Chart'), series = maybe(() => c.get('SeriesCollection').get('Count'), 0);
  for (let i = 1; i <= Math.min(series, 20); i++) {
    const s = c.get('SeriesCollection', i), here = [['Chart'], ['SeriesCollection', i]], parted = [CHARTS.pie, CHARTS.doughnut].includes(c.get('ChartType'));
    const points = parted ? maybe(() => s.get('Points').get('Count'), 0) : 0;
    for (let p = 1; p <= Math.min(points, 20); p++) one(t, [...here, ['Points', p], ['Format.Fill.ForeColor']]);
    if (!points) one(t, [...here, ['Format.Fill.ForeColor']], maybe(() => s.get('Format.Fill.Visible')) !== 0);
    if ([4, 65, -4169].includes(c.get('ChartType'))) one(t, [...here, ['Format.Line.ForeColor']]);
  }
}

/** One pair of fonts: in the theme, and everywhere else the letters follow the theme. */
function fonts({ com, doc }, { head, body = head }) {
  return working(com, doc, (work) => {
    let count = 0;
    const one = (t, title) => {
      const r = t.o.get('TextFrame.TextRange'), want = title ? '+mj-lt' : '+mn-lt', plain = title ? head : body;
      if (!r.get('Text')) return;
      const off = (name) => name !== plain && !L.SYMBOLS.test(name || '');
      const runs = Array.from({ length: r.get('Runs').get('Count') }, (_, i) => r.get('Runs', i + 1)).map((x) => [x.get('Start'), x.get('Length'), x.get('Font.Name')]).filter(([, , f]) => off(f));
      if (!runs.length) return;
      if (work.letters(t, () => { for (const [at, n] of runs) {
        const f = r.get('Characters', at, n).get('Font');
        f.set('Name', want);
        if (![want, plain].includes(f.get('Name'))) f.set('Name', plain); // where the theme's own names are not understood
      } })) count++;
    };
    const titled = (t) => kindOf(t.o) === 'title';
    for (const m of masters(doc)) {
      if (!m.l) for (const [part, name] of [['MajorFont', head], ['MinorFont', body]]) work.set(m, [[`Theme.ThemeFontScheme.${part}`], ['Item', 1], 'Name'], name);
      for (const t of m.shapes) if (t.o.get('HasTextFrame')) one(t, titled(t));
    }
    for (const s of listed(doc.get('Slides'))) for (const t of shapesOf(s)) for (const h of holders([t])) one(h, titled(t));
    return { count, head, body };
  });
}

/** One size for all titles and one for the text. 0 for a title is the size that most have already. */
function sizes(ctx, { title, text, n = 0 }) {
  const { com, doc } = ctx;
  return working(com, doc, (work) => {
    const slides = slidesFor(doc, n).map((s) => ({ s, front: slides1(s), all: shapesOf(s) })), later = slides.length > 1 && !n ? slides.filter((x) => !x.front) : slides;
    const heads = later.flatMap((x) => x.all.filter((t) => kindOf(t.o) === 'title' && S.text(t.o).trim())), out = { count: 0, front: later.length < slides.length, tight: [] };
    if (title === 0) {
      title = L.usual(heads.map((t) => S.snap(t.o).runs[0]?.f[1]).filter((x) => x > 0), 0.6)?.v;
      if (!title) throw new ComError('nothing', 'there are no titles on the slides');
    }
    const size = (t, of) => { if (work.letters(t, (o, was) => { for (const run of was.runs) { const to = of(was, run), f = o.get('TextFrame.TextRange').get('Characters', run.at, run.n).get('Font'); if (to && f.get('Size') !== to) f.set('Size', to); } })) out.count++; if (high(t.o) - t.o.get('Height') > 3 && maybe(() => t.o.get('TextFrame2.AutoSize')) !== 1) out.tight.push(doc.get('Slides').get('FindBySlideID', t.at.s).get('SlideIndex')); };
    if (title) heads.forEach((t) => size(t, () => title));
    if (text) for (const x of later) for (const t of x.all) {
      if (kindOf(t.o) !== 'text' || !placeholder(t.o) || !S.text(t.o).trim()) continue;
      // What is moved in is one step smaller each time.
      size(t, (was, run) => { const line = was.text.slice(0, run.at - 1).split('\r').length - 1; return Math.max(L.SMALLEST, text - 2 * ((was.levels[line]?.[0] || 1) - 1)); });
    }
    return { ...out, title, text, tight: [...new Set(out.tight)] };
  });
}
const slides1 = (s) => s.get('Layout') === FRONT;

const deckOf = (doc, n) => readDeck(doc, n ? [slideAt(doc, n)] : undefined);
/** Mends what surely is a fault and leaves the rest to somebody who sees it. */
function repair({ com, doc }, { n = 0 }) {
  const before = deckOf(doc, n), all = n ? deckOf(doc) : before, home = L.homes(all), did = [];
  const got = working(com, doc, (work) => {
    for (const s of before.slides) {
      const slide = slideAt(doc, s.n), things = new Map(shapesOf(slide).map((t) => [t.at.sh, t])), say = (what) => did.push({ n: s.n, what });
      for (const x of s.shapes.filter((q) => q.empty && q.kind !== 'title')) work.clear(things.get(x.id)), say(`took the empty “${x.name}” away`);
      const live = s.shapes.filter((q) => !q.empty);
      for (const x of live) {
        const t = things.get(x.id), at = home.get(s.layout);
        if (x.kind === 'title' && at && (Math.abs(x.x - at.x) > 3 || Math.abs(x.y - at.y) > 3) && work.place(t, at)) Object.assign(x, at), say('put the title where it is on the other slides');
        if ((x.text || ['chart', 'table'].includes(x.kind)) && L.outside(x, before) > 3) {
          const w = Math.min(x.w, before.w * 0.96), h = x.kind === 'table' ? x.h : Math.min(x.h, before.h * 0.96), m = 0.02;
          const to = { w, h, x: Math.min(Math.max(x.x, before.w * m), before.w * (1 - m) - w), y: Math.min(Math.max(x.y, before.h * m), before.h * (1 - m) - h) };
          if (work.place(t, to)) Object.assign(x, to), say(`moved “${x.name}” back onto the slide`);
        }
        const floor = L.isNote(x, before) ? L.NOTE : L.SMALLEST;
        if (L.tooSmall(x, before) && x.kind !== 'table') {
          work.letters(t, (o, was) => { for (const run of was.runs) if (run.f[1] < floor) o.get('TextFrame.TextRange').get('Characters', run.at, run.n).set('Font.Size', floor); });
          say(`made the text of “${x.name}” ${floor} pt`);
        }
        if (x.text && x.kind !== 'table') {
          const how = fit(work, t, { floor, others: live.filter((q) => q !== x), H: before.h });
          if (how && how !== 'full') say(how === 'grown' ? `made “${x.name}” taller, so that its text fits` : `made the text of “${x.name}” smaller, so that it fits`);
        }
      }
    }
    return {};
  });
  return { ...got, did, left: L.findings(deckOf(doc, n)) };
}

// --- the rest ----------------------------------------------------------------------------------------------------
const LOOKS = { 'Font.Bold': 'Font.Bold', 'Font.Italic': 'Font.Italic', 'Font.Underline': 'Font.Underline', 'Font.Size': 'Font.Size', 'Font.Name': 'Font.Name' }, SIDE = { '-4131': 1, '-4108': 2, '-4152': 3, '-4130': 4 };

const JOBS = {
  /** @param to { x, y, w, h } in points, any of them */
  place(ctx, { n, shape, to }) {
    const slide = slideOf(ctx, n), t = pick(slide, shape);
    return working(ctx.com, ctx.doc, (work) => {
      work.place(t, to);
      const b = boxOf(t), out = L.outside({ ...b, kind: 'shape' }, page(ctx.doc));
      return { ...on(slide), shape: t.o.get('Name'), box: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, S.tenth(v)])), out: out > 1 ? out : 0 };
    });
  },

  arrange(ctx, { n, how, shapes }) {
    const slide = slideOf(ctx, n), all = chosen(ctx, slide, shapes);
    if (!all.length || (all.length < 2 && ['tidy', 'size', 'across', 'down', 'row', 'column'].includes(how))) throw new ComError('nothing', `there is nothing to line up on slide ${slide.get('SlideIndex')}`);
    return working(ctx.com, ctx.doc, (work) => {
      const to = L.arrange(all.map(boxOf), how, page(ctx.doc)), moved = all.filter((t, i) => work.place(t, to[i]));
      return { ...on(slide), all: all.length, moved: moved.length };
    });
  },

  /** @param looks as ./looks.js gives them for Excel, which knows a fill */
  look(ctx, { n, shapes, looks }) {
    const slide = slideOf(ctx, n), all = chosen(ctx, slide, shapes);
    return working(ctx.com, ctx.doc, (work) => {
      for (const t of all) {
        if (looks['Interior.Color'] !== undefined) {
          work.set(t, [['Fill'], 'Visible'], YES);
          work.colour(t, [['Fill.ForeColor']], looks['Interior.Color']);
        }
        for (const h of holders([t])) work.letters(h, (o) => {
          const r = o.get('TextFrame.TextRange');
          for (const [k, v] of Object.entries(looks)) if (LOOKS[k]) r.set(LOOKS[k], k === 'Font.Underline' ? (v === 2 ? YES : 0) : typeof v === 'boolean' ? (v ? YES : 0) : v);
          if (looks['Font.Color'] !== undefined) r.set('Font.Color.RGB', looks['Font.Color']);
          if (looks.HorizontalAlignment !== undefined) r.set('ParagraphFormat.Alignment', SIDE[looks.HorizontalAlignment]);
        });
      }
      return { ...on(slide), all: all.length };
    });
  },

  /** Words for other words, in boxes, groups, tables and notes. */
  replace({ com, doc }, { find, by, n = 0 }) {
    if (!find) throw new ComError('nothing', 'there is nothing to look for');
    return working(com, doc, (work) => {
      const on = (s) => holders([...shapesOf(s)]).map((t) => ({ t, words: S.text(t.o) })).concat(holders([notesOf(s)].filter(Boolean)).map((t) => ({ t, words: S.text(t.o), notes: true }))).filter((x) => x.words);
      const all = slidesFor(doc, n).flatMap(on), exact = all.some((x) => x.words.includes(find)), where = new Set(), apart = new Set();
      let count = 0, notes = 0;
      for (const { t, words, notes: said } of all) {
        const { at, apart: other } = placesIn(words, find, { exact });
        for (const o of other) apart.add(o);
        if (!at.length) continue;
        if (said) notes += at.length;
        work.letters(t, (o) => {
          const r = o.get('TextFrame.TextRange');
          for (const i of at.reverse()) { const c = r.get('Characters', i + 1, find.length); by ? c.set('Text', by) : c.get('Delete'); }
        });
        count += at.length;
        where.add(t.at.s);
      }
      if (!count) throw new ComError('nothing', apart.size ? `“${find}” is only in other numbers there: ${[...apart].slice(0, 4).join(', ')}` : n ? `“${find}” is not on slide ${n}` : `“${find}” is not in the slides`);
      // One slide was meant, and a deck that says two things about the same is worth a word.
      const still = n ? listed(doc.get('Slides')).filter((s) => s.get('SlideIndex') !== n && on(s).some((x) => placesIn(x.words, find, { exact }).at.length)).map((s) => s.get('SlideIndex')) : [];
      return { count, slides: where.size, n, notes, still, apart: [...apart].slice(0, 4) };
    });
  },

  recolour, fonts, sizes, chart, table, repair,

  fit(ctx, { n = 0 }) {
    const { com, doc } = ctx, did = [], full = [];
    return working(com, doc, (work) => {
      for (const s of slidesFor(doc, n)) {
        const all = shapesOf(s), seen = all.map((t, i) => look(t, i + 1));
        all.forEach((t, i) => {
          if (!seen[i].text || seen[i].kind === 'table') return;
          const how = fit(work, t, { others: seen.filter((q, j) => j !== i && !q.empty), H: page(doc).h });
          if (how) (how === 'full' ? full : did).push(s.get('SlideIndex'));
        });
      }
      return { count: did.length, tight: full };
    });
  },

  alt(ctx, { n, shape, text }) {
    const slide = slideOf(ctx, n), t = pick(slide, shape);
    return working(ctx.com, ctx.doc, (work) => (work.set(t, ['AlternativeText'], text), { ...on(slide), shape: t.o.get('Name') }));
  },

  /** The same quiet change from slide to slide, or none. */
  transition({ com, doc }, { none = false }) {
    return working(com, doc, (work) => {
      for (const s of listed(doc.get('Slides'))) work.set(S.thing(s, { s: s.get('SlideID') }), [['SlideShowTransition'], 'EntryEffect'], none ? 0 : FADE_ALL);
      return { none };
    });
  },

  /** Points come one by one with a click, faded in. */
  appear(ctx, { n, shape }) {
    const slide = slideOf(ctx, n), t = pick(slide, shape || 'text');
    return working(ctx.com, ctx.doc, (work) => {
      const all = slide.get('TimeLine.MainSequence'), id = t.o.get('Id');
      if (listed(all).some((e) => e.get('Shape.Id') === id)) throw new ComError('nothing', `“${t.o.get('Name')}” already has an animation`);
      const points = t.o.get('HasTextFrame') && S.text(t.o).includes('\r');
      work.log.push({ k: 'motion', at: { s: slide.get('SlideID') }, ids: [id] });
      all.get('AddEffect', t.o, FADE, points ? BY_POINT : WHOLE, ON_CLICK);
      return { ...on(slide), shape: t.o.get('Name'), points };
    });
  },

  layout(ctx, { n, name }) {
    const slide = slideOf(ctx, n), all = listed(slide.get('Master.CustomLayouts')), names = all.map((l) => l.get('Name')), low = name.toLowerCase();
    const i = [(x) => x === low, (x) => x.startsWith(low), (x) => x.includes(low)].map((f) => names.findIndex((x) => f(x.toLowerCase()))).find((x) => x >= 0);
    if (i === undefined) throw new ComError('nothing', `there is no layout “${name}”; there is ${names.join(', ')}`);
    return working(ctx.com, ctx.doc, (work) => {
      const was = slide.get('CustomLayout.Index');
      if (was !== i + 1) work.log.push({ k: 'layout', at: { s: slide.get('SlideID') }, was, is: i + 1 }), slide.set('CustomLayout', all[i]);
      return { ...on(slide), layout: names[i] };
    });
  },

  move(ctx, { n, to }) {
    const slide = slideOf(ctx, n), at = Math.max(1, Math.min(to, ctx.doc.get('Slides.Count'))), was = slide.get('SlideIndex');
    return working(ctx.com, ctx.doc, (work) => {
      if (at !== was) work.log.push({ k: 'move', at: { s: slide.get('SlideID') }, was, is: at }), slide.get('MoveTo', at);
      return on(slide);
    });
  },

  numbers({ com, doc }) {
    return working(com, doc, (work) => {
      const all = listed(doc.get('Slides'));
      for (const s of all) if (all.length < 3 || s.get('SlideIndex') > 1) work.set(S.thing(s, { s: s.get('SlideID') }), [['HeadersFooters.SlideNumber'], 'Visible'], YES);
      return { front: all.length > 2 };
    });
  },

  check({ doc }, { n = 0 }) {
    const deck = deckOf(doc, n);
    return { slides: deck.slides.length, of: deck.count, found: L.findings(deck), titles: Object.fromEntries(deck.slides.map((s) => [s.n, s.title])) };
  },
};

module.exports = { JOBS, slideOf, on, numeral, readSlide };
