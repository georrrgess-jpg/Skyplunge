'use strict';
// Things looked at closely: a formula set as in a book with its letters explained,
// a piece of code with notes beside its lines, and a picture of the screen with numbers on it.
const { body, item, keyOf } = require('./parse');
const { read } = require('./formula');
const { lift, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const white = '#ffffff';

// --- formulas -------------------------------------------------------------------
const RANK = { '=': 0, '<': 0, '>': 0, '<=': 0, '>=': 0, '!=': 0, '≈': 0, '∝': 0, '+': 1, '-': 1, '±': 1, '*': 2, '/': 2, neg: 2, '%': 4, '^': 3 };
const LOOK = { '-': '−', '*': '·', '<=': '≤', '>=': '≥', '!=': '≠' };

/**
 * Lays a formula out. A box is { w, up, down, put(x, y) }, y being the line on which it stands.
 * @param word(name, x, y, size) draws a letter  @param sign(els) draws all the rest
 */
function setFormula(tree, size, word, sign) {
  const plain = (s, z, weight = 600) => ({ w: widthOf(s, z, weight), up: z * 0.5, down: z * 0.5, put: (x, y) => sign(text(s, x, y, z, { a: 'start', b: weight })) });
  const row = (...all) => ({
    w: all.reduce((s, b) => s + b.w, 0), up: Math.max(...all.map((b) => b.up)), down: Math.max(...all.map((b) => b.down)),
    put: (x, y) => all.forEach((b) => (b.put(x, y), (x += b.w))),
  });
  const space = (w) => ({ w, up: 0, down: 0, put: () => {} });
  /** Brackets grow with what they hold. */
  const held = (b, z) => {
    const h = b.up + b.down, s = Math.max(5, h * 0.12), pad = z * 0.1;
    const bow = (x, y, d) => sign(path(`M${n1(x + d * s * 0.9)} ${n1(y - b.up)}Q${n1(x - d * s * 0.7)} ${n1(y + (b.down - b.up) / 2)} ${n1(x + d * s * 0.9)} ${n1(y + b.down)}`, { stroke: '', sw: z * 0.065 }));
    return { w: b.w + (s + pad) * 2, up: b.up + 2, down: b.down + 2, put: (x, y) => (bow(x + 1, y, 1), b.put(x + s + pad, y), bow(x + b.w + (s + pad) * 2 - 1, y, -1)) };
  };
  const letter = (name, z) => {
    const m = /^(.+?)[_ ]([\p{L}\p{N}]{1,6})$/u.exec(name), long = name.length > 3 && !m;
    const [base, low] = m && m[1].length <= 3 ? [m[1], m[2]] : [name.replace(/_/g, ' '), ''], w = widthOf(base, z, long ? 640 : 680), sub = low ? widthOf(low, z * 0.58, 640) + 2 : 0;
    return { w: w + sub, up: z * 0.5, down: z * (low ? 0.62 : 0.5), put: (x, y) => word(name, [text(base, x, y, z, { a: 'start', b: 680 }), ...(low ? [text(low, x + w + 1, y + z * 0.32, z * 0.58, { a: 'start', b: 640 })] : [])]) };
  };
  const box = (q, z, above = -1) => {
    let b, rank = 9;
    if (q.n !== undefined) b = plain(q.n === Math.PI ? 'π' : String(q.n), z);
    else if (q.v !== undefined) b = letter(q.v, z);
    else if (q.f === 'sqrt') {
      const a = box(q.args[0], z), s = z * 0.55;
      b = { w: a.w + s + 8, up: a.up + 7, down: a.down + 1, put: (x, y) => (sign(path(`M${n1(x + 1)} ${n1(y + a.down * 0.1)}L${n1(x + s * 0.34)} ${n1(y - 1)}L${n1(x + s * 0.62)} ${n1(y + a.down)}L${n1(x + s)} ${n1(y - a.up - 5)}H${n1(x + s + a.w + 7)}`, { stroke: '', sw: z * 0.065 })), a.put(x + s + 3, y)) };
    } else if (q.f) b = row(plain(q.f, z * 0.94, 560), held(row(...q.args.flatMap((a, i) => [...(i ? [plain(',', z), space(z * 0.25)] : []), box(a, z)])), z));
    else if (q.op === '/' && (q.a.op === '/' || q.b.op === '/')) {
      // A fraction of fractions is a tower that nobody can read: the sign of dividing stands between them.
      b = row(box({ ...q.a, held: false }, z, 5), space(z * 0.24), plain('÷', z, 560), space(z * 0.24), box({ ...q.b, held: false }, z, 5));
      rank = RANK['*'];
    }
    else if (q.op === '/') {
      const small = z > 24 ? z * 0.86 : z * 0.94, a = box({ ...q.a, held: false }, small), c = box({ ...q.b, held: false }, small), w = Math.max(a.w, c.w) + z * 0.36, g = z * 0.16;
      b = { w: w + z * 0.16, up: a.up + a.down + g, down: c.up + c.down + g, put: (x, y) => ((x += z * 0.08), a.put(x + (w - a.w) / 2, y - g - a.down), sign(path(`M${n1(x)} ${n1(y)}H${n1(x + w)}`, { stroke: '', sw: Math.max(1.6, z * 0.065) })), c.put(x + (w - c.w) / 2, y + g + c.up)) };
      rank = 5;
    } else if (q.op === '^') {
      const a = box(q.a, z, 4), c = box({ ...q.b, held: false }, z * 0.62), rise = a.up - c.down * 0.35;
      b = { w: a.w + c.w + 2, up: Math.max(a.up, rise + c.up), down: a.down, put: (x, y) => (a.put(x, y), c.put(x + a.w + 2, y - rise)) };
      rank = 3;
    } else if (q.op === 'neg') (b = row(plain('−', z), space(z * 0.05), box(q.a, z, 3))), (rank = 1.5);
    else if (q.op === '%') (b = row(box(q.a, z, 4), plain('%', z))), (rank = 4);
    else {
      rank = RANK[q.op];
      const l = box(q.a, z, rank), r = box(q.b, z, rank + (q.op === '-' || q.op === '*' ? 0.5 : 0)), numbers = q.b.n !== undefined || /^[*]$/.test(q.b.op || '');
      // "2 x" needs no sign between them.
      b = q.op === '*' ? (q.tacit && !numbers ? row(l, space(z * (q.a.n !== undefined ? 0.03 : q.b.v?.length === 1 ? 0.06 : 0.13)), r) : row(l, space(z * 0.16), plain(numbers || q.b.v === undefined ? '×' : '·', z * 0.9, 560), space(z * 0.16), r)) : row(l, space(z * (rank ? 0.24 : 0.36)), plain(LOOK[q.op] || q.op, z, 560), space(z * (rank ? 0.24 : 0.36)), r);
    }
    return rank < above ? held(b, z) : b;
  };
  return box(tree, size);
}

const LOWER = '₀₁₂₃₄₅₆₇₈₉';
/** "6CO2 + 6H2O -> C6H12O6" with its small figures and a real arrow. */
const chemical = (s) => {
  const t = s.replace(/_\{?(\d+)\}?/g, '$1').replace(/<[-=]+>/g, '⇄').replace(/\s*[-=]+>\s*/g, ' → ');
  return t === s && !/^\d*\s?(?:[A-Z][a-z]?\d*){2,}(?:[\s+→⇄]+(?:\d+\s?)?(?:[A-Z][a-z]?\d*){2,})*[\s+→⇄]*$/.test(s) ? s : t.replace(/(?<=\b\d*(?:\(?[A-Z][a-z]?\d*(?:\)\d*)?)*(?:[A-Z][a-z]?|\)))\d+/g, (n) => [...n].map((d) => LOWER[d]).join(''));
};

/** "E = m * c^2" and "m: mass of the body" apart. @returns { sums, names: [{ name, label, said, color }], apart(s) for reading it, about, title } */
function termsIn(lines, headline, problems) {
  const { about, rows } = body(lines), sums = [], names = [];
  for (const { text: raw } of rows) {
    const cut = /^([^:=]{1,30}?)\s*(?::|\s[-–—])\s+(\S.*)$/.exec(raw), [name, rest] = cut ? [cut[1], cut[2]] : [raw, null], it = item(name);
    if (rest !== null && it.label.length <= 24 && !/[=^*/]/.test(it.label)) names.push({ ...it, name: it.label.replace(/\s+/g, '_'), said: rest });
    else sums.push(raw.replace(/^\$+|\$+$/g, '').trim());
  }
  if (!sums.length && headline.title && /=/.test(headline.title)) sums.push(headline.title), (headline = { ...headline, title: '' });
  if (!sums.length) throw new Error('a formula needs a line such as "| E = m * c^2" and lines such as "| m: mass"');
  if (sums.length > 5) (sums.length = 5), problems.push('only the first 5 formulas fit');
  // Of "4ac" the a and the c are explained: they are two letters there, not one word, and each has its colour.
  const single = names.map((n) => n.name).filter((n) => /^\p{L}$/u.test(n)), apart = (s) => (single.length < 2 ? s : s.replace(/(?<![\p{L}_])\p{L}{2,}(?![\p{L}_(])/gu, (w) => (!names.some((n) => n.name === w) && [...w].every((c) => single.includes(c)) ? [...w].join(' ') : w)));
  return { sums, names, apart, about, title: headline.title };
}

/** Letters that are explained have a colour, here and there. */
function formula(scene, lines, headline, problems) {
  const t = scene.theme, { sums, names, apart, about, title } = termsIn(lines, headline, problems);
  const hue = new Map(names.map((n, i) => [n.name, n.color ?? i % 8])), els = new Map(), MAX = 780;
  const word = (name, made) => {
    const c = hue.get(name);
    if (!els.has(name)) els.set(name, []);
    els.get(name).push(...made.map((e) => ({ ...e, fill: c === undefined ? t.ink : t.word(c) })));
  };
  const rest = [], sign = (e) => rest.push(e.t === 'text' ? { ...e, fill: t.ink } : { ...e, stroke: t.ink });
  let y = 0;
  const made = sums.map((s) => {
    try {
      const tree = read(apart(s), names.map((n) => n.name), { free: true });
      let b = setFormula(tree, 46, word, sign);
      if (b.w > MAX) b = setFormula(tree, Math.max(20, (46 * MAX) / b.w), word, sign);
      return b;
    } catch {
      // Not a sum that can be set, such as a chemical equation: it is shown as it was written.
      const m = wrap(chemical(s), { max: MAX, size: 30, weight: 640, lines: 3 });
      return { w: m.w, up: m.h / 2, down: m.h / 2, put: (x, cy) => rest.push(...words(m, x + m.w / 2, cy, { fill: t.ink })) };
    }
  });
  const W = Math.max(440, ...made.map((b) => b.w + 72), Math.min(700, names.length * 160));
  const tall = made.reduce((s, b) => s + b.up + b.down + 26, -26) + 60;
  scene.item('sheet', { enter: 'fade' }, [rect(0, 0, W, tall, 22, { fill: t.card })]);
  y = 30;
  for (const b of made) {
    b.put((W - b.w) / 2, y + b.up);
    y += b.up + b.down + 26;
  }
  scene.item('signs', { enter: 'fade' }, rest);
  for (const [name, all] of els) scene.item(`n:${keyOf(name)}`, { enter: 'fade', tip: names.find((n) => n.name === name)?.said || '' }, all);
  y = tall + 20;
  const two = names.length > 3, cw = two ? (W - 16) / 2 : W;
  for (let i = 0; i < names.length; i += two ? 2 : 1) {
    const row = names.slice(i, i + (two ? 2 : 1)).map((n) => ({ n, l: widthOf(n.label.replace(/_/g, ' '), 19, 720), m: null }));
    row.forEach((q) => (q.m = wrap(q.n.said, { max: cw - Math.max(38, q.l + 24) - 20, size: 15, weight: 560, lines: 3 })));
    const h = Math.max(40, ...row.map((q) => q.m.h + 16));
    row.forEach((q, k) => {
      const c = hue.get(q.n.name), w = Math.max(38, q.l + 24);
      scene.item(`p:${keyOf(q.n.label)}`, { x: k * (cw + 16), y, enter: 'pop' }, [rect(0, h / 2 - 17, w, 34, 11, { fill: t.tint(c) }), text(q.n.label.replace(/_/g, ' '), w / 2, h / 2, 19, { b: 720, fill: t.word(c) }), ...words(q.m, w + 14, h / 2, { a: 'start', fill: t.ink })]);
    });
    y += h + 6;
  }
  return { ...about, title, w: W, h: names.length ? y - 6 : tall };
}

// --- code -----------------------------------------------------------------------
const WORDS = new Set('and as assert async await break case catch class const continue def default del do elif else end enum export extends false False finally fn for from func function go if implements import in instanceof interface is lambda let loop match mut new nil none None not null or package pass private protected public pub raise return self static struct super switch then this throw true True try type typeof undefined use using var void where while with yield select insert update delete from where join on group by order limit SELECT FROM WHERE JOIN ON GROUP BY ORDER INSERT UPDATE DELETE LIMIT AS AND OR NOT'.split(' '));
/** Cuts a line into pieces that have a colour each. */
function colours(line, hash) {
  const out = [], re = new RegExp(`(${hash ? '#.*|' : ''}//.*|--\\s.*|/\\*.*?\\*/)|("(?:[^"\\\\]|\\\\.)*"?|'(?:[^'\\\\]|\\\\.)*'?|\`[^\`]*\`?)|(\\b\\d[\\d._]*\\b)|([\\p{L}_$][\\p{L}\\p{N}_$]*)(\\s*\\()?|(\\s+)|([^])`, 'gu');
  for (const m of line.matchAll(re)) {
    const kind = m[1] ? 'note' : m[2] ? 'string' : m[3] ? 'number' : m[4] ? (WORDS.has(m[4]) ? 'word' : m[5] ? 'call' : '') : '';
    const v = m[4] || m[0];
    if (!m[6]) out.push({ v, at: m.index, kind });
    if (m[5]) out.push({ v: '(', at: m.index + m[0].length - 1, kind: '' });
  }
  // Neighbours of one colour are one word.
  return out.reduce((all, q) => {
    const last = all.at(-1);
    if (last && last.kind === q.kind && last.at + last.v.length === q.at) last.v += q.v;
    else all.push(q);
    return all;
  }, []);
}

/** Lines of code, and "mark 2-3: what they do". */
function code(scene, lines, headline, problems) {
  const t = scene.theme, src = [], marks = [];
  for (const l of lines) {
    const m = /^\s*mark\s+(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?\s*:\s*(.+)$/i.exec(l);
    if (m) marks.push({ from: +m[1], to: Math.max(+m[1], +(m[2] || m[1])), ...item(m[3]) });
    else if (!/^\s*```/.test(l)) src.push(l.replace(/\t/g, '    ').replace(/\s+$/, ''));
  }
  while (src.length && !src.at(-1)) src.pop();
  if (!src.length) throw new Error('code needs its lines, each after "| ", and notes such as "| mark 2-3: what they do"');
  if (src.length > 34) (src.length = 34), problems.push('only the first 34 lines fit; show the part that matters');
  const cut = Math.min(...src.filter(Boolean).map((l) => /^ */.exec(l)[0].length)), rows = src.map((l) => l.slice(cut));
  const longest = Math.max(...rows.map((l) => l.length)), size = longest > 78 ? 12 : longest > 58 ? 13.5 : 15, cw = size * 0.602, step = size * 1.62, room = Math.floor(740 / cw);
  if (longest > room) problems.push(`lines of code longer than ${room} letters are cut`);
  const gut = 46, W = Math.max(360, Math.min(longest, room) * cw + gut + 24), top = 42, H = top + rows.length * step + 16, back = t.dark ? '#0e0f17' : '#241f38', edge = t.dark ? '#2b2d3c' : '#241f38';
  const ink = { note: '#8f8aa8', string: '#8ee0b0', number: '#ffc27a', word: '#ff9d84', call: '#a9c6ff', '': '#f0edf9' }, hash = !/^(?:js|javascript|typescript|ts|java|c|c#|c\+\+|css|go|rust)\b/i.test(headline.title || '');
  scene.item('sheet', { enter: 'fade' }, [...lift(t, 0, 0, W, H, 18), rect(0, 0, W, H, 18, { fill: back, stroke: edge, sw: 1.4 }), ...['#ff6b57', '#ffc04d', '#4fc98f'].map((c, i) => circle(23 + i * 17, 21, 5, { fill: c }))]);
  marks.forEach((m, i) => {
    m.hue = m.color ?? i % 8;
    m.i = i;
    m.from = Math.min(m.from, rows.length), (m.to = Math.min(m.to, rows.length));
    const y = top + (m.from - 1) * step, h = (m.to - m.from + 1) * step;
    scene.item(`k:${i}`, { x: 0, y, enter: 'fade' }, [rect(8, 0, W - 16, h, 7, { fill: t.colour(m.hue), o: 0.24 }), rect(8, 0, 3.5, h, 1.7, { fill: t.colour(m.hue) })]);
  });
  rows.forEach((l, i) => {
    const y = top + (i + 0.5) * step, shown = l.length > room ? `${l.slice(0, room - 1)}…` : l;
    scene.item(`l:${i + 1}`, { x: 0, y, enter: 'fade' }, [text(i + 1, gut - 16, 0, size * 0.82, { a: 'end', b: 450, fill: '#8f8aa8', mono: true }), ...colours(shown, hash).map((q) => text(q.v, gut + q.at * cw, 0, size, { a: 'start', b: q.kind === 'word' ? 700 : 500, fill: ink[q.kind], mono: true }))]);
  });
  // The notes stand beside their lines, below each other.
  const X = W + 40, NW = 250;
  let y = 0;
  for (const m of [...marks].sort((a, b) => a.from - b.from)) {
    const w = wrap(m.label, { max: NW - 32, size: 14.5, weight: 600, lines: 6 }), h = w.h + 24, mid = top + ((m.from + m.to - 1) / 2) * step, cy = Math.max(y + h / 2, mid);
    scene.item(`n:${m.i}`, { x: X, y: cy, enter: 'pop' }, [...lift(t, 0, -h / 2, NW, h, 13, 0.8), rect(0, -h / 2, NW, h, 13, { fill: t.raised, stroke: t.rim(m.hue), sw: 1.5 }), ...words(w, 16, 0, { a: 'start', fill: t.ink })]);
    scene.item(`e:${m.i}`, { enter: 'draw' }, [path(`M${n1(W - 8)} ${n1(mid)}C${n1(W + 20)} ${n1(mid)} ${n1(W + 14)} ${n1(cy)} ${X} ${n1(cy)}`, { stroke: t.colour(m.hue), sw: 2.2 })]);
    y = cy + h / 2 + 12;
  }
  return { title: headline.title, w: marks.length ? X + NW : W, h: Math.max(H, y - 12) };
}

/**
 * What is on the screen, with numbered places: "| 120 340 200 40: Type the amount here", or "| 120 340: ...".
 * @param picture { href, w, h, px, py } px, py: the size in which the places are given
 */
function shot(scene, lines, headline, problems, { picture } = {}) {
  const t = scene.theme, { about, rows } = body(lines), all = [];
  if (!picture) throw new Error('there is no picture of the screen to write on');
  const px = picture.px || picture.w, py = picture.py || picture.h;
  for (const { text: raw } of rows) {
    const m = /^\(?\s*(\d{1,5})[ ,]+(\d{1,5})(?:[ ,]+(\d{1,5})[ ,]+(\d{1,5}))?\s*\)?\s*[:|]?\s+(\S.*)$/.exec(raw);
    if (!m || +m[1] > px || +m[2] > py) problems.push(`"${raw.slice(0, 50)}" needs a place on the screen in front, such as "| 120 340: Type the amount here"`);
    else all.push({ x: +m[1], y: +m[2], w: +(m[3] || 0), h: +(m[4] || 0), ...item(m[5]) });
  }
  if (all.length > 9) (all.length = 9), problems.push('only the first 9 places fit');
  const W = 820, k = Math.min(W / px, 520 / py), w = px * k, h = py * k, list = 268;
  scene.item('picture', { enter: 'fade' }, [...lift(t, 0, 0, w, h, 12), { t: 'image', x: 0, y: 0, w: n1(w), h: n1(h), href: picture.href, round: 10 }, rect(0, 0, w, h, 10, { fill: 'none', stroke: t.line, sw: 1.5 })]);
  const spots = [];
  all.forEach((q, i) => {
    const c = t.colour(q.color ?? 0), bx = q.x * k, by = q.y * k;
    if (q.w) scene.item(`f:${i}`, { x: q.x * k, y: q.y * k, enter: 'fade' }, [rect(-4, -4, q.w * k + 8, q.h * k + 8, 8, { fill: c, o: 0.12 }), rect(-4, -4, q.w * k + 8, q.h * k + 8, 8, { fill: 'none', stroke: c, sw: 2.6 })]);
    // A number may not lie on another one.
    let x = Math.max(12, Math.min(w - 12, bx - (q.w ? 4 : 0))), y = Math.max(12, Math.min(h - 12, by - (q.w ? 4 : 0)));
    while (spots.some((s) => Math.hypot(s[0] - x, s[1] - y) < 28) && y < h - 12) y += 28;
    spots.push([x, y]);
    scene.item(`b:${i}`, { x, y, enter: 'pop' }, [circle(0, 1.5, 15, { fill: t.shade, o: 0.25 }), circle(0, 0, 14, { fill: t.deep(q.color ?? 0), stroke: white, sw: 2.4 }), text(i + 1, 0, 0, 14.5, { b: 720, fill: white })]);
  });
  const X = w + 30;
  let y = 0;
  all.forEach((q, i) => {
    const m = wrap(q.label, { max: list - 44, size: 15, weight: 640, lines: 4 }), s = q.sub ? wrap(q.sub, { max: list - 44, size: 13, weight: 520, lines: 3 }) : null, tall = Math.max(30, m.h + (s ? s.h + 2 : 0));
    scene.item(`n:${keyOf(q.label)}`, { x: X, y, enter: 'pop' }, [circle(15, 15, 14, { fill: t.deep(q.color ?? 0) }), text(i + 1, 15, 15, 14.5, { b: 720, fill: white }), ...words(m, 42, Math.max(15, m.h / 2), { a: 'start', fill: t.ink }), ...(s ? words(s, 42, Math.max(30, m.h) + 1 + s.h / 2, { a: 'start', fill: t.soft }) : [])]);
    y += tall + 16;
  });
  return { ...about, title: headline.title, w: all.length ? X + list : w, h: Math.max(h, y - 16) };
}

module.exports = { setFormula, chemical, termsIn, formula, code, shot };
