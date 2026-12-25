// Study guides on paper: the cheat sheet, which fits exactly one page, and the whole guide for printing. The page of the guides
// shows the sheet with it, and main/study-guides/paper.js prints with the very same code, so both look alike. It imports nothing:
// what makes elements, sets words and draws comes along. The looks are in guides-paper.css.

const tools = ({ doc, rich, maths, svg }) => {
  const el = (tag, cls, ...kids) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false && k !== ''));
    return e;
  };
  const words = (t) => rich(t, { doc });
  return {
    el, words,
    drawing: (f) => { const d = f && svg(f.svg); return d ? el('div', `gp-fig${f.w / f.h > 2.4 ? ' wide' : ''}`, d) : null; },
    large: (f, large = false) => maths(f, { large, doc }),
    mark: (x) => (x?.own ? el('sup', 'gp-own', '†') : null),
    drop: (e, n) => (e && e.setAttribute('data-drop', String(n)), e),
  };
};

/**
 * One page with all that matters.
 * @param g { title, idea, hue, art, from, own, a4, parts: [{ title, short, terms, formulas, mistakes, hook, figure: { svg, w, h } }] }
 */
export function sheetPaper(g, set) {
  const { el, words, drawing, large, mark, drop } = tools(set), last = g.parts.length;
  // Of the drawings, the first ones that are low enough for a column find room.
  let drawings = 0;
  const part = (p, i) => {
    const pic = p.figure && p.figure.h / p.figure.w < 0.72 && drawings < 3 ? drop(drawing(p.figure), ++drawings === 1 ? 6 : 3) : null;
    const kids = [
      el('h2', '', el('i', '', String(i + 1)), el('span', '', ...words(p.title))),
      p.short.length > 0 && el('ul', '', ...p.short.map((s, k) => { const li = el('li', '', ...words(s.t), mark(s)); return k > 2 ? drop(li, 5) : li; })),
      ...p.formulas.map((f) => el('div', 'gp-formula', el('div', '', large(f.f)), f.where.length > 0 && el('small', '', ...f.where.flatMap(([s, m], k) => [k ? ', ' : '', large(s), ' ', ...words(m)])))),
      pic,
      p.terms.length > 0 && el('dl', '', ...p.terms.map((t, k) => { const row = el('div', '', el('dt', '', ...words(t.w)), ' ', el('dd', '', ...words(t.m), mark(t))); return k > 2 ? drop(row, 4) : row; })),
      ...p.mistakes.slice(0, 1).map((m) => drop(el('p', 'gp-not', el('b', '', 'Careful '), ...words(m.but), mark(m)), 2)),
      p.hook && drop(el('p', 'gp-hook', el('b', '', 'Remember '), ...words(p.hook.t)), 1),
    ];
    return el('section', '', ...kids);
  };
  const page = el('article', `gp gp-sheet ${g.a4 ? 'gp-a4' : 'gp-letter'}`,
    el('header', '', el('div', '', el('h1', '', ...words(g.title)), g.idea && el('p', '', ...words(g.idea))), g.art && el('span', 'gp-art', set.svg(g.art))),
    el('div', 'gp-room', el('div', 'gp-cols', ...g.parts.map(part))),
    el('footer', '', el('span', '', g.from), g.parts.some((p) => [...p.short, ...p.terms, ...p.mistakes.slice(0, 1)].some((x) => x.own)) && el('span', '', '† not in your notes'), el('span', '', `${last} ${last === 1 ? 'part' : 'parts'}`)));
  page.setAttribute('data-hue', g.hue || 'amber');
  return page;
}

/** The whole guide, to be printed on as many pages as it takes. The answers stand at its end. */
export function guidePaper(g, set) {
  const { el, words, drawing, large, mark } = tools(set), asked = g.parts.flatMap((p) => p.check);
  let n = 0;
  const passage = (p) => String(p.t).split(/\n\s*\n/).map((t, i, all) => el('p', '', ...words(t), i === all.length - 1 && mark(p)));
  const page = el('article', 'gp gp-guide',
    el('header', '', g.art && el('span', 'gp-art', set.svg(g.art)), el('h1', '', ...words(g.title)), g.idea && el('p', 'gp-idea', ...words(g.idea)), el('p', 'gp-from', g.from)),
    g.parts.length > 2 && el('ol', 'gp-toc', ...g.parts.map((p, i) => el('li', '', el('i', '', String(i + 1)), ...words(p.title)))),
    ...g.parts.map((p, i) => el('section', '',
      el('h2', '', el('i', '', String(i + 1)), el('span', '', ...words(p.title))),
      ...p.say.flatMap(passage),
      ...p.formulas.map((f) => el('div', 'gp-formula', el('div', '', large(f.f, true)), f.where.length > 0 && el('ul', '', ...f.where.map(([s, m]) => el('li', '', large(s), el('span', '', ...words(m))))))),
      p.figure && el('figure', '', drawing(p.figure), p.figure.title && el('figcaption', '', ...words(p.figure.title), mark(p.figure))),
      p.example && el('div', 'gp-example', el('b', '', p.example.title || 'For example'), ...passage(p.example)),
      p.terms.length > 0 && el('dl', '', ...p.terms.map((t) => el('div', '', el('dt', '', ...words(t.w)), el('dd', '', ...words(t.m), mark(t))))),
      ...p.mistakes.map((m) => el('div', 'gp-not', el('p', '', el('b', '', 'People often think '), ...words(m.think)), el('p', '', el('b', '', 'But '), ...words(m.but), mark(m)))),
      p.hook && el('p', 'gp-hook', el('b', '', 'To remember '), ...words(p.hook.t)),
      p.check.length > 0 && el('div', 'gp-check', el('b', '', 'Check yourself'), ...p.check.map((c) => el('div', '', el('i', '', String(++n)), el('span', '', ...words(c.q))))))),
    asked.length > 0 && el('section', 'gp-answers', el('h2', '', el('span', '', 'Answers')), ...asked.map((c, i) => el('div', '', el('i', '', String(i + 1)), el('span', '', ...words(c.a), mark(c))))),
    g.own && el('p', 'gp-from', '† This is not in your notes. It was added so that they can be understood.'));
  page.setAttribute('data-hue', g.hue || 'amber');
  return page;
}

/**
 * Makes the cheat sheet fill its page and no more: as large as it can be read, in two columns or three. When it is too much even
 * when small, what matters least goes first: memory hooks, then warnings, drawings, further terms and lines.
 * It is also sent as text into the window that prints, so it may use nothing from outside.
 * @returns { scale, columns, dropped }
 */
export function fit(page) {
  const room = page.querySelector('.gp-room'), cols = page.querySelector('.gp-cols'), set = (k, v) => page.style.setProperty(k, String(v));
  const fits = () => cols.offsetHeight <= room.clientHeight && cols.scrollWidth <= cols.clientWidth + 1;
  /** The largest value that still fits, or 0. */
  const most = (name, lo, hi) => {
    set(name, lo);
    if (!fits()) return 0;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      set(name, mid);
      if (fits()) lo = mid;
      else hi = mid;
    }
    set(name, lo);
    return lo;
  };
  for (const e of page.querySelectorAll('[data-drop]')) e.style.display = '';
  set('--air', 0);
  let scale = 0, columns = 2, dropped = 0;
  for (; !scale; dropped++) {
    for (const [n, lo, hi] of [[2, 0.94, 1.3], [3, 0.78, 1.05]]) {
      set('--n', (columns = n));
      if ((scale = most('--s', lo, hi))) break;
    }
    if (scale) break;
    if (dropped === 6) { scale = most('--s', 0.4, 0.8) || 0.4; break; }
    for (const e of page.querySelectorAll(`[data-drop="${dropped + 1}"]`)) e.style.display = 'none';
  }
  most('--air', 0, 26); // what is left over goes between the parts
  return { scale, columns, dropped };
}
