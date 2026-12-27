'use strict';
// Things side by side: overlapping circles, quadrants, strengths and weaknesses, tables, named parts, plans in time.
const { body, item, arrows, pair, list, keyOf, strip } = require('./parse');
const { readNumber } = require('./text');
const { labelSpots } = require('./spots');
const { readDate, spanOf, dateTicks, short, yearOn } = require('./dates');
const { picFor, guessPic, guessPic: guessIcon } = require('./pics');
const { badge, small } = require('./plates');
const { ramp, lift, icon, rect, path, circle, text, words, wrap, widthOf, better } = require('./page');

const white = '#ffffff';
const fact = (s, max, set) => wrap(s, { max, size: 14, weight: 560, lines: 3, ...set });

/** Two or three circles: "Cats: quiet, clean", "Cats & Dogs: furry", "all: pets". */
function venn(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines);
  const sets = [], both = [];
  for (const r of rows) {
    const [name, rest] = pair(r.text), names = name.split(/\s*(?:&|\+|∩|\/|\band\b|\bwith\b)\s*/i).filter(Boolean).map((s) => item(s));
    const things = rest ? list(rest) : [];
    if (/^(?:all|all (?:three|of them)|both|common|shared|everything|cent(?:er|re)|middle|overlap|intersection)$/i.test(name)) both.push({ all: true, things });
    else if (names.length > 1 && names.every((n) => sets.some((s) => s.key === keyOf(n.label)))) both.push({ keys: names.map((n) => keyOf(n.label)), things });
    else {
      const it = item(name);
      sets.push({ ...it, key: keyOf(it.label), things });
    }
  }
  if (sets.length > 3) problems.push('only three circles can be shown'), (sets.length = 3);
  if (sets.length < 2) throw new Error('a venn diagram needs lines such as "| Cats: quiet, clean", "| Dogs: loyal", "| Cats & Dogs: furry"');
  const n = sets.length, shared = (keys) => both.filter((b) => (b.all ? keys.length === n : b.keys.length === keys.length && b.keys.every((k) => keys.includes(k)))).flatMap((b) => b.things);
  const areas = [];
  const crowd = Math.max(...sets.map((s) => s.things.length), 0);
  const r = (n === 2 ? 158 : 166) + Math.max(0, crowd - 4) * 13;
  // Colours that still look clean where they lie over each other.
  const clean = n === 2 ? [0, 2] : ['pink', 'blue', 'gold'], hues = sets.map((s, i) => s.color ?? clean[i]);
  const add = (things, x, y, max) => areas.push({ things, x, y, max });
  let w, h, at;
  if (n === 2) {
    const d = r * 1.12;
    at = [{ x: r, y: r }, { x: r + d, y: r }];
    (w = d + r * 2), (h = r * 2);
    const own = d; // from the left edge of a circle to where the other begins
    add(sets[0].things, own / 2 + 6, r, own - 44);
    add(sets[1].things, w - own / 2 - 6, r, own - 44);
    add(shared([sets[0].key, sets[1].key]), w / 2, r, r * 2 - d - 26);
  } else {
    const d = r * 0.64, c = (a, k) => ({ x: Math.cos(a) * k, y: Math.sin(a) * k }), dirs = [-Math.PI / 2, Math.PI / 6, (Math.PI * 5) / 6];
    const mid = { x: Math.cos(Math.PI / 6) * d + r, y: d + r };
    at = dirs.map((a) => ({ x: mid.x + c(a, d).x, y: mid.y + c(a, d).y }));
    (w = mid.x * 2), (h = mid.y + d / 2 + r);
    sets.forEach((s, i) => add(s.things, mid.x + c(dirs[i], d * 1.72).x, mid.y + c(dirs[i], d * (i ? 1.6 : 1.62)).y, r * 0.86));
    [[0, 1], [1, 2], [2, 0]].forEach(([i, j]) => {
      const m = c((dirs[i] + dirs[j]) / 2 + (i === 2 ? Math.PI : 0), d * 0.98);
      add(shared([sets[i].key, sets[j].key]), mid.x + m.x, mid.y + m.y, r * 0.5);
    });
    add(shared(sets.map((s) => s.key)), mid.x, mid.y, r * 0.62);
  }
  sets.forEach((s, i) => scene.item(`c:${s.key}`, { x: at[i].x, y: at[i].y, enter: 'pop' }, [circle(0, 0, r, { fill: t.colour(hues[i]), o: t.dark ? 0.32 : 0.2 }), circle(0, 0, r - 0.8, { fill: 'none', stroke: t.colour(hues[i]), sw: 2 })]));
  // The names stand outside, as their circles are full of words.
  let top = 0, left = 0, right = w, bottom = h;
  sets.forEach((s, i) => {
    // Two names beside each other have the way from one middle to the other for both of them.
    const m = wrap(s.label, { max: n === 2 ? r * 1.52 - 22 : i ? r * 1.108 - 14 : 260, size: 18, weight: 720, lines: 2 });
    const x = at[i].x + (n === 2 ? (i ? r * 0.2 : -r * 0.2) : 0), y = n === 3 && i ? at[i].y + r + 10 + m.h / 2 : at[i].y - r - 10 - m.h / 2;
    scene.item(`n:${s.key}`, { x, y }, words(m, 0, 0, { fill: t.word(hues[i]) }));
    (top = Math.min(top, y - m.h / 2)), (bottom = Math.max(bottom, y + m.h / 2)), (left = Math.min(left, x - m.w / 2)), (right = Math.max(right, x + m.w / 2));
  });
  areas.forEach((a, i) => {
    if (!a.things.length) return;
    const size = a.things.length > 5 ? 12.5 : 14, blocks = a.things.map((v) => wrap(item(v).label, { max: a.max, size, weight: 600, lines: 3 })), all = blocks.reduce((q, b) => q + b.h + 5, -5);
    let y = -all / 2;
    scene.item(`w:${i}`, { x: a.x, y: a.y }, blocks.flatMap((b) => ((y += b.h + 5), words(b, 0, y - 5 - b.h / 2, { fill: t.ink }))));
  });
  scene.shift(-left, -top);
  return { ...about, title: headline.title, w: right - left, h: bottom - top };
}

const CORNER = { 'top left': 0, 'top right': 1, 'bottom left': 2, 'bottom right': 3, 'upper left': 0, 'upper right': 1, 'lower left': 2, 'lower right': 3 };
const LEVEL = { low: 0.2, 'very low': 0.08, medium: 0.5, mid: 0.5, moderate: 0.5, high: 0.8, 'very high': 0.92 };

/** Four fields between two scales, with things in the fields or at a place of their own. */
// The names that quadrants usually have. "Drop" is no drop of water here.
const QUADRANT = [[/^(?:do|now|urgent|must|act)\b/i, 'bolt'], [/^(?:schedule|plan|decide|later)\b/i, 'calendar'], [/^(?:delegate|share|pass|hand over)\b/i, 'people'], [/^(?:drop|delete|eliminate|don.?t|never|skip|bin|ignore)\b/i, 'cross'], [/^(?:quick|easy) wins?/i, 'bolt'], [/^(?:big bets?|major projects?|strategic)/i, 'rocket'], [/^(?:fill[ -]?ins?|nice to have|maybe)/i, 'clock'], [/^(?:money pits?|time sinks?|thankless|avoid)/i, 'warning']];
const signOf = (f) => f.icon || QUADRANT.find(([re]) => re.test(f.label))?.[1] || guessIcon(f.label);
function matrix(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['x', 'y'] });
  const axis = (s, other) => {
    if (!s) return { name: '', ends: ['', ''], other };
    let [name, rest] = pair(s);
    const cut = arrows(rest ?? name);
    const both = !cut.arrows.length && list(rest ?? name); // "Not urgent, Urgent" are its two ends
    const ends = cut.arrows.length ? cut.parts : both && both.length === 2 ? both : null;
    if (ends && rest === null) name = '';
    return { name: rest === null && ends ? '' : name, ends: ends ? [ends[0], ends.at(-1)] : name ? ['Low', 'High'] : ['', ''] };
  };
  const x = axis(about.x), y = axis(about.y);
  const fields = [null, null, null, null], dots = [];
  for (const r of rows) {
    const [name, rest] = pair(r.text), m = /^(.*?)\s*[([]?\s*\b((?:top|bottom|upper|lower)[ -](?:left|right))\b\s*[)\]]?$/i.exec(name);
    const things = rest ? list(rest) : [];
    const spot = things.length === 2 && things.map((v) => LEVEL[v.toLowerCase()] ?? (readNumber(v) ? readNumber(v).value : null));
    if (spot && spot.every((v) => v !== null)) dots.push({ ...item(name), at: spot });
    else {
      const i = m ? CORNER[m[2].toLowerCase().replace('-', ' ')] : fields.findIndex((f) => !f);
      if (i < 0 || fields[i]) problems.push(`"${name.slice(0, 40)}" has no place left`);
      else fields[i] = { ...item(m ? m[1] || '' : name), things };
    }
  }
  if (!dots.length && !fields.some(Boolean)) throw new Error('a matrix needs four lines such as "| Do first: tax return, call mum" (top left, top right, bottom left, bottom right) or "| Idea: 20, 80"');
  // Places are read as 0 to 1, 0 to 10 or 0 to 100, whichever they fit.
  const biggest = Math.max(...dots.flatMap((d) => d.at), 0), by = biggest <= 1 ? 1 : biggest <= 10 ? 10 : 100;
  const W = 330, gap = 10, left = y.name || y.ends[0] ? 46 : 0;
  const signed = !dots.length && fields.every((f) => !f || (f.label && signOf(f))); // all of them or none
  const blocks = fields.map((f) => {
    if (!f) return null;
    const sign = signed && signOf(f), head = f.label && wrap(f.label, { max: W - (sign ? 78 : 40), size: 16.5, weight: 720, lines: 2 });
    return { f, head, sign, things: f.things.map((v) => fact(item(v).label, W - 58)), h: (head ? Math.max(head.h, sign ? 32 : 0) + 8 : 0) };
  });
  const tall = (b) => (b ? 40 + b.h + b.things.reduce((s, q) => s + q.h + 6, 0) : 0);
  const H = [Math.max(dots.length ? 215 : 150, tall(blocks[0]), tall(blocks[1])), Math.max(dots.length ? 215 : 150, tall(blocks[2]), tall(blocks[3]))];
  const colours = fields.some((f) => f?.color !== undefined) ? fields.map((f, i) => f?.color ?? i) : [1, 0, 6, 3].map((i, k) => (dots.length && !fields.some(Boolean) ? 0 : [0, 1, 3, 2][k]));
  const full = W * 2 + gap, tallAll = H[0] + H[1] + gap;
  for (let i = 0; i < 4; i++) {
    const cx = left + (i % 2 ? W + gap : 0), cy = i > 1 ? H[0] + gap : 0, b = blocks[i], hue = colours[i], plain = dots.length && !fields.some(Boolean);
    const els = [rect(0, 0, W, H[i >> 1], 16, { fill: plain ? t.tint([2, 4, 5, 1][i], 0.9) : t.tint(hue, 0.85) })];
    if (b) {
      let q = 20;
      if (b.head) {
        const tall = Math.max(b.head.h, b.sign ? 32 : 0);
        if (b.sign) els.push(...badge(scene, b.sign, 34, q + tall / 2 - 2, 32, hue));
        els.push(...words(b.head, b.sign ? 60 : 20, q + tall / 2 - (b.sign ? 2 : 0), { a: 'start', fill: t.word(hue) }));
        q += tall + 8;
      }
      for (const line of b.things) {
        els.push(circle(25, q + 9, 3, { fill: t.colour(hue) }), ...words(line, 38, q + line.h / 2, { a: 'start', fill: t.ink }));
        q += line.h + 6;
      }
    }
    scene.item(`q:${i}`, { x: cx, y: cy, enter: 'pop' }, els);
  }
  if (dots.length) {
    const pts = dots.map((d) => ({ x: left + 14 + Math.max(0, Math.min(1, d.at[0] / by)) * (full - 28), y: 14 + (1 - Math.max(0, Math.min(1, d.at[1] / by))) * (tallAll - 28), r: 9, m: wrap(d.label, { max: 130, size: 13.5, weight: 640, lines: 2 }) }));
    const heads = blocks.flatMap((b, i) => (b?.head ? [{ x: left + (i % 2 ? W + gap : 0) + 16, y: (i > 1 ? H[0] + gap : 0) + 14, w: b.head.w + 10, h: b.head.h + 10 }] : []));
    const spots = labelSpots(pts.map((p) => ({ ...p, w: p.m.w, h: p.m.h })), { x: left + 6, y: 6, w: full - 12, h: tallAll - 12 }, heads);
    dots.forEach((d, i) => {
      const s = spots[i], hue = d.color ?? (fields.some(Boolean) ? 2 : 0);
      scene.item(`d:${keyOf(d.label)}`, { x: pts[i].x, y: pts[i].y, enter: 'pop' }, [circle(0, 0, 9, { fill: t.chip(hue), stroke: t.paper, sw: 2.5 }), ...words(pts[i].m, (s.a === 'start' ? s.x : s.a === 'end' ? s.x + s.w : s.x + s.w / 2) - pts[i].x, s.y + s.h / 2 - pts[i].y, { a: s.a, fill: t.ink })]);
    });
  }
  let h = tallAll;
  const along = (name, ends, len) => [name && text(name, len / 2, 0, 14.5, { b: 720, fill: t.ink }), ends[0] && text(ends[0], 4, 0, 13.5, { a: 'start', b: 560, fill: t.soft }), ends[1] && text(ends[1], len - 4, 0, 13.5, { a: 'end', b: 560, fill: t.soft })];
  if (x.name || x.ends[0]) {
    scene.item('x', { x: left, y: tallAll + 34 }, [path(`M4 -16H${full - 10}M${full - 17} -21L${full - 10} -16L${full - 17} -11`, { stroke: t.axis, sw: 1.8 }), ...along(x.name, x.ends, full)]);
    h += 44;
  }
  if (left) {
    // Standing words: the row is written level and then turned.
    const it = scene.item('y', { x: 10, y: tallAll }, [path(`M4 20H${tallAll - 10}M${tallAll - 17} 15L${tallAll - 10} 20L${tallAll - 17} 25`, { stroke: t.axis, sw: 1.8 }), ...along(y.name, y.ends, tallAll)]);
    it.turn = -90;
  }
  return { ...about, title: headline.title, w: left + full, h };
}

/** Strengths, weaknesses, opportunities and threats, or any two to six lists as cards. */
function swot(scene, lines, headline) {
  const t = scene.theme, { about, rows } = body(lines);
  const SIGN = { strengths: ['bolt', 'teal'], weaknesses: ['warning', 'coral'], opportunities: ['rocket', 'blue'], threats: ['storm', 'violet'] };
  const cards = [];
  for (const r of rows) {
    const [name, rest] = pair(r.text);
    if (rest !== null || !cards.length) cards.push({ ...item(name), things: rest ? list(rest) : [] });
    else cards.at(-1).things.push(r.text);
  }
  if (cards.length < 2) throw new Error('a swot needs lines such as "| Strengths: loyal customers, low costs"');
  const W = 318, gap = 14, cols = cards.length === 3 || cards.length > 4 ? 3 : 2;
  const all = cards.slice(0, 6).map((c) => ({ ...c, lines: c.things.map((v) => fact(item(v).label, W - 58)) }));
  const h = [];
  all.forEach((c, i) => (h[Math.floor(i / cols)] = Math.max(h[Math.floor(i / cols)] || 0, 78 + c.lines.reduce((s, l) => s + l.h + 7, 0) + 8)));
  let y = 0;
  all.forEach((c, i) => {
    const row = Math.floor(i / cols), known = SIGN[keyOf(c.label)] || SIGN[`${keyOf(c.label)}s`], hue = c.color ?? known?.[1] ?? i, sign = c.icon || known?.[0] || guessIcon(c.label) || 'check';
    if (i && i % cols === 0) y += h[row - 1] + gap;
    let q = 72;
    const els = [rect(0, 0, W, h[row], 18, { fill: t.tint(hue, 0.85) }), ...badge(scene, sign, 37, 37, 40, hue), text(c.label, 68, 37, 18, { a: 'start', b: 720, fill: t.ink })];
    for (const l of c.lines) {
      els.push(circle(26, q + 9, 3, { fill: t.colour(hue) }), ...words(l, 40, q + l.h / 2, { a: 'start', fill: t.ink }));
      q += l.h + 7;
    }
    scene.item(`c:${keyOf(c.label)}`, { x: (i % cols) * (W + gap), y, enter: 'pop' }, els);
  });
  return { ...about, title: headline.title, w: cols * W + (cols - 1) * gap, h: y + h.at(-1) };
}

const YES = /^(?:yes|y|true|✓|✔|✅|x|tick|check|included)$/i, NO = /^(?:no|n|false|✗|✘|❌|-|–|—|none|not included)$/i;

/** The best number of each line, or of each column, where its name says what is good: the lowest price, the highest rating. Not where it is a draw. */
function winners(heads, cells) {
  const out = new Set(), only = (c) => (/^[^\d]{0,3}\d[\d.,]*\s?\S{0,8}$/.test(c.label) && !/\d\s?[:/-]\s?\d/.test(c.label) ? readNumber(c.label) : null);
  const judge = (name, some) => {
    const way = /\breturns?\b|\b(?:start|end|opening|closing|arrival|departure)\b/i.test(name) ? null : better(name, 1), v = some.map(([, c]) => only(c)?.value);
    if (way === null || some.length < 2 || v.some((q) => q === undefined)) return;
    const most = way ? Math.max(...v) : Math.min(...v);
    if (v.filter((q) => q === most).length === 1) out.add(some[v.indexOf(most)][0]);
  };
  cells.forEach((r, j) => judge(r[0].label, r.slice(1).map((c, i) => [`${j}:${i + 1}`, c])));
  if (!out.size) heads.forEach((h, i) => i && judge(h.label, cells.map((r, j) => [`${j}:${i}`, r[i]])));
  return out;
}

/** Rows of cells between bars. yes and no become signs, numbers stand to the right. */
function table(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { keep: true });
  let grid = rows.map(({ text: r }, i) => {
    if (!i) r = r.replace(/^\s*:\s*(?=[^\s:-])/, ''); // ": Blue, Red" has nothing over the first column
    if (r.includes('|')) return r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const [name, rest] = pair(r);
    return rest !== null ? [name, ...list(rest)] : list(r);
  }).filter((r) => r.some(Boolean));
  const rule = (r) => r.every((c) => /^:?-{2,}:?$/.test(c)), dashed = grid.some(rule);
  grid = grid.filter((r) => !rule(r));
  if (grid.length < 2) throw new Error('a table needs a line of headings and lines of cells, such as "| Plan | Free | Pro"');
  if (grid.length > 31) (grid = grid.slice(0, 31)), problems.push('only the first 30 rows fit');
  const n = Math.min(8, Math.max(...grid.map((r) => r.length)));
  if (grid.some((r) => r.length > 8)) problems.push('only the first 8 columns fit');
  // A heading line that lacks the corner has one cell less than the others.
  if (grid[0].length === n - 1 && grid.slice(1).every((r) => r.length === n)) grid[0].unshift('');
  // "Mon: Maths, 17:00" is a day like those below it, not a heading.
  const day = (s) => /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$|^\d{1,2}(?:[:.]\d\d)?\s?(?:[ap]m|h)?(?:\s?[-–].*)?$|^(?:day|week|step|lesson)\s\d+$/i.test(s || '');
  const bare = !dashed && day(grid[0][0]) && grid.slice(1).every((r) => day(r[0]));
  if (bare) grid.unshift([]);
  const [heads, ...cells] = grid.map((r) => Array.from({ length: n }, (_, i) => item(r[i] || '')));
  const plain = (c) => c.label && !readNumber(c.label);
  const signs = cells.some((r) => r.some((c, i) => i && YES.test(c.label) && !/^[xy]$/i.test(c.label))); // then "no" is a sign as well
  const kinds = heads.map((_, i) => {
    const some = cells.map((r) => r[i].label).filter((v) => v && !NO.test(v));
    if (!i) return 'name';
    return signs ? 'sign' : some.length && cells.every((r) => !plain(r[i]) || NO.test(r[i].label)) ? 'number' : 'words';
  });
  const most = n <= 3 ? 250 : n <= 5 ? 170 : 132, size = 14.5;
  const m = [heads, ...cells].map((r, j) => r.map((c, i) => {
    const sign = j && i && (YES.test(c.label) ? 'yes' : NO.test(c.label) ? 'no' : '');
    return { c, sign: kinds[i] === 'sign' ? sign : '', b: wrap(c.label, { max: i ? most : Math.max(most, 170), size, weight: !j || !i ? 680 : 560, lines: j ? 4 : 2 }), s: c.sub ? wrap(c.sub, { max: most, size: 12.5, weight: 520, lines: 3 }) : null };
  }));
  const cw = heads.map((_, i) => Math.max(i ? 74 : 90, ...m.map((r) => (r[i].sign ? 22 : Math.max(r[i].b.w, r[i].s?.w || 0)) + (r[i].c.icon ? 26 : 0))) + 32);
  const x = cw.reduce((a, w) => (a.push(a.at(-1) + w), a), [0]), W = x.at(-1);
  const rh = m.map((r, j) => (!j && bare ? 0 : 1) * Math.max(j ? 40 : 46, ...r.map((q) => q.b.h + (q.s?.h || 0) + (j ? 20 : 24))));
  // One column can be brought forward with its colour.
  const best = heads.findIndex((h, i) => i && h.color !== undefined), H = rh.reduce((a, b) => a + b, 0);
  const mid = (i) => (kinds[i] === 'sign' ? 'middle' : kinds[i] === 'number' ? 'end' : 'start');
  const at = (i) => ({ start: x[i] + 16, middle: (x[i] + x[i + 1]) / 2, end: x[i + 1] - 16 })[mid(i)];
  if (!bare) scene.item('head', { x: 0, y: 0, enter: 'fade' }, [rect(0, 0, W, rh[0], 13, { fill: t.tint(0, t.dark ? 0.8 : 0.9) })]);
  const top = winners(heads, cells);
  if (best > 0) scene.item('best', { x: x[best], y: 0, enter: 'pop' }, [rect(0, -7, cw[best], H + 14, 14, { fill: t.tint(heads[best].color, 1.1), stroke: t.colour(heads[best].color), sw: 2 }), rect(0, -7, cw[best], rh[0] + 7, 14, { fill: t.deep(heads[best].color) })]);
  let y = 0;
  m.forEach((r, j) => {
    const els = [];
    if (bare && !j) return;
    if (j > 1) els.push(path(`M0 0H${W}`, { stroke: t.line, sw: 1.3 }));
    r.forEach((q, i) => {
      const cy = rh[j] / 2, a = mid(i), h = q.b.h + (q.s?.h || 0), px = at(i) + (q.c.icon && a === 'start' ? 26 : 0), won = j && top.has(`${j - 1}:${i}`), ink = !j ? (i === best ? white : t.word(0)) : won ? t.good : t.ink;
      if (q.sign) {
        const yes = q.sign === 'yes';
        els.push(circle((x[i] + x[i + 1]) / 2, cy, 11.5, { fill: yes ? t.tint('green', 1.5) : t.card }), path(yes ? `M${(x[i] + x[i + 1]) / 2 - 4.6} ${cy + 0.4}l3.2 3.3l6 -6.8` : `M${(x[i] + x[i + 1]) / 2 - 3.6} ${cy - 3.6}l7.2 7.2m0 -7.2l-7.2 7.2`, { stroke: yes ? t.good : t.grey, sw: 2.4 }));
        return;
      }
      if (q.c.icon && a === 'start') els.push(small(scene, q.c.icon, x[i] + 25, cy, 24, q.c.color ?? 0));
      els.push(...words(q.b, px, cy - h / 2 + q.b.h / 2, { a, fill: j && q.c.color !== undefined ? t.word(q.c.color) : ink }));
      if (q.s) els.push(...words(q.s, px, cy + h / 2 - q.s.h / 2, { a, fill: j ? t.soft : ink }));
    });
    scene.item(`r:${j}`, { x: 0, y, enter: 'up' }, els);
    y += rh[j];
  });
  if (best > 0) scene.shift(0, 7);
  return { ...about, title: headline.title, w: W, h: H + (best > 0 ? 14 : 0) };
}

const PLACE = { top: [50, 12], bottom: [50, 88], left: [12, 50], right: [88, 50], middle: [50, 50], centre: [50, 50], center: [50, 50], 'top left': [18, 18], 'top right': [82, 18], 'bottom left': [18, 82], 'bottom right': [82, 82] };

/** A figure in the middle and the names of its parts to both sides. @param picture { href, w, h } what is on the board */
function parts(scene, lines, headline, problems, { picture, of, stage = false } = {}) {
  const { figure, large, bestOf, isPlan, placeOf } = require('./figures');
  const t = scene.theme, { about, rows } = body(lines, { meta: ['icon', 'picture', 'of'] });
  let sign = null, own = null;
  const all = [];
  for (const r of rows) {
    const only = /^@([a-z-]+)$/i.exec(r.text);
    if (only) {
      sign = picFor(only[1]);
      continue;
    }
    let [name, rest] = pair(r.text), spot = null;
    let where = rest || '';
    const m = /^\(?(\d{1,3}(?:\.\d+)?)\s*%?\s*[, ]\s*(\d{1,3}(?:\.\d+)?)\s*%?\)?\s*(?:[:;,.]\s*|\s+)?([^]*)$/.exec(where);
    const w = /^(top left|top right|bottom left|bottom right|top|bottom|left|right|middle|cent(?:er|re))\b(?=\s*(?:[:;,]|$))\s*[:;,]?\s*([^]*)$/i.exec(where); // left behind says what happens, not where
    if (m && +m[1] <= 100 && +m[2] <= 100) (spot = [+m[1], +m[2]]), (where = m[3]);
    else if (w && (picture || w[2] || /^\w+$/.test(where))) (spot = PLACE[w[1].toLowerCase()]), (where = w[2]);
    const it = item(name);
    if (it.label) all.push({ ...it, sub: where ? item(where).label : it.sub, spot });
  }
  if (all.length < 1) throw new Error('labels need lines such as "| Beak: 30, 40, cracks seeds" (a name, its place in percent from the left and the top, what to say)');
  if (all.length > 14) (all.length = 14), problems.push('only the first 14 labels fit');
  const what = about.of || headline.title || of || '';
  if (!picture && !sign && !about.icon && !headline.icon) {
    if (isPlan(what, all.filter((p) => p.spot))) return room(scene, all, { ...about, title: headline.title });
    own = bestOf(what, all.map((p) => p.label));
    // The picture knows best where its parts are. A "cell phone" has none of the parts of a cell.
    if (all.filter((p) => placeOf(own, p.label)).length < Math.min(2, all.length)) own = null;
  }
  sign ||= picFor(about.icon || about.of || '') || picFor(headline.icon) || guessPic(headline.title || of) || (stage && guessPic(of || ''));
  if (sign === 'question' && stage) sign = null;
  // Nothing true to point at: on a stage its parts are then told one by one, without a large question mark.
  if (stage && !picture && !own && !sign) return { list: all.map((p) => `${p.label}${p.icon ? ` @${p.icon}` : ''}${p.sub ? `: ${p.sub}` : ''}`) };
  // What the picture has no place for is only named beside it: a wrong place would teach something wrong.
  if (own) for (const p of all) p.spot = placeOf(own, p.label);
  const pic = picture && !about.icon ? picture : null, art = pic ? null : (own && figure(scene, own)) || large(scene, sign), wide = !!art?.wide, box = pic || art;
  // On the stage of an explanation the figure gets all that its names leave free.
  const set = stage && !wide ? roomy(all, box) : {};
  const k = set.k ? set.k : pic ? Math.min(430 / pic.h, 520 / pic.w) : wide ? Math.min(700 / art.w, 330 / art.h) : Math.min(410 / art.h, 440 / art.w), w = box.w * k, h = box.h * k;
  all.forEach((p, i) => (p.at = p.spot ? [(p.spot[0] / 100) * w, (p.spot[1] / 100) * h] : null, (p.hue = p.color ?? (all.length <= 8 ? i : 0))));
  if (pic && all.every((p) => !p.at)) problems.push('to point at the parts, say where each is in percent, such as "| Beak: 30, 40, cracks seeds"');
  const drawn = pic ? { t: 'image', x: -w / 2, y: -h / 2, w, h, href: pic.href } : { t: 'g', x: 0, y: 0, k: Number(k.toFixed(4)), els: art.els }, size = wide ? rowed(all, w, h) : sided(all, w, h, set);
  scene.item('figure', { x: size.x + w / 2, y: size.y + h / 2, enter: pic ? 'fade' : 'pop' }, [drawn]);
  for (const p of all) {
    // What is hardly larger than the dot at the end of a line would vanish under it: the line stops at its rim.
    if (p.line && p.spot?.[2]) {
      const [a, b] = p.line, d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = (p.spot[2] / 100) * w + 5, end = [a[0] + ((b[0] - a[0]) / d) * r, a[1] + ((b[1] - a[1]) / d) * r];
      (p.line = [end, ...p.line.slice(1)]), (p.at = end);
    }
    const key = keyOf(p.label), c = t.chip(p.hue), line = p.line?.map(([x, y]) => `${(x + size.x).toFixed(1)} ${(y + size.y).toFixed(1)}`).join('L'), x = p.x + size.x, y = p.y + size.y;
    // A line to the figure says "this is here", so without a known place there is only a mark in front of the name.
    if (line) scene.item(`l:${key}`, { x: 0, y: 0, enter: 'draw' }, [path(`M${line}`, { stroke: t.paper, sw: 5 }), path(`M${line}`, { stroke: c, sw: 2.2 }), circle(p.at[0] + size.x, p.at[1] + size.y, p.spot[2] ? 4 : 6.5, { fill: c, stroke: t.paper, sw: 2.6 })]);
    else scene.item(`l:${key}`, { x: x - (p.a === 'end' ? -13 : p.a === 'start' ? 13 : p.w / 2 + 13), y, enter: 'pop' }, [rect(-2.5, -p.h / 2, 5, p.h, 2.5, { fill: c })]);
    scene.item(`t:${key}`, { x, y }, [...words(p.m, 0, -p.h / 2 + p.m.h / 2, { a: p.a, fill: t.ink }), ...(p.d ? words(p.d, 0, p.h / 2 - p.d.h / 2, { a: p.a, fill: t.soft }) : [])]);
  }
  return { ...about, title: headline.title, w: size.w, h: size.h };
}

/** How large a figure can be on a stage of 872 by 414 beside its names, and how wide those are. */
function roomy(all, box) {
  const few = all.length < 9;
  return [215, 185, 160, 140].map((max) => {
    const set = { max, big: few ? 18.5 : 17, small: 16.4 }, list = all.map((p) => ({ ...p }));
    list.forEach((p) => sizeOf(p, max, set));
    const side = Math.max(...list.map((p) => p.w)), long = list.some((p) => p.d && /…$/.test(p.d.lines.at(-1)));
    return { ...set, k: Math.min(410 / box.h, (872 - side * 2 - 84) / box.w), long };
  }).reduce((a, b) => (a.long && !b.long ? b : b.long ? a : b.k > a.k * 1.06 ? b : a));
}
const sizeOf = (p, max, { big = 17, small = 14 } = {}) => {
  p.m = wrap(p.label, { max, grow: max + 50, size: big, weight: 700, lines: 3 });
  p.d = p.sub ? wrap(p.sub, { max, size: small, weight: 520, lines: 4 }) : null;
  p.h = p.m.h + (p.d ? p.d.h + 2 : 0);
  p.w = Math.max(p.m.w, p.d?.w || 0);
};
/** Moves things along a line until none touches the next. @param at, half names of where it is and half its size */
function spread(list, at, half, gap) {
  for (let round = 0; round < 80; round++) for (let i = 1; i < list.length; i++) {
    const over = list[i - 1][at] + half(list[i - 1]) + gap - (list[i][at] - half(list[i]));
    if (over > 0) (list[i - 1][at] -= over / 2), (list[i][at] += over / 2);
  }
}
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cross = ([a, b], [c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
/** Puts the names into an order in which no line crosses another. @param set places them all and gives each its line */
function untangle(list, set) {
  set();
  for (let round = 0; round < 8; round++) {
    let done = true;
    for (let i = 1; i < list.length; i++) if (list[i].line && list[i - 1].line && cross(list[i - 1].line, list[i].line)) ([list[i - 1], list[i]] = [list[i], list[i - 1]]), set(), (done = false);
    if (done) return;
  }
}

/** Names to the left and right of a figure that is w wide and h high. @returns how large it all is, and where the figure stands in it */
function sided(all, w, h, set = {}) {
  const free = all.filter((p) => !p.at), half = Math.ceil(free.length / 2), arm = 38;
  free.forEach((p, i) => (p.side = i < half ? -1 : 1));
  // The rest go to the side they are nearer to, as evenly as possible.
  const spots = all.filter((p) => p.at).sort((a, b) => a.at[0] - b.at[0]);
  spots.forEach((p, i) => (p.side = i < spots.length / 2 ? -1 : 1));
  for (const s of [-1, 1]) {
    const col = all.filter((p) => p.side === s), x = s < 0 ? -arm : w + arm;
    for (const p of col) sizeOf(p, set.max || 185, set), (p.a = s < 0 ? 'end' : 'start'), (p.x = x);
    const known = col.filter((p) => p.at).sort((a, b) => a.at[1] - b.at[1]), rest = col.filter((p) => !p.at);
    const order = [...known, ...rest];
    untangle(order, () => {
      order.forEach((p, i) => (p.y = p.at ? p.at[1] : h * ((i + 0.5) / order.length)));
      const sum = order.reduce((a, p) => a + p.h, 0), gap = Math.max(16, Math.min(40, (h - sum) / order.length));
      // What an exchange has put in another order must not stand where it stood.
      for (let i = 1; i < order.length; i++) order[i].y = Math.max(order[i].y, order[i - 1].y + 1);
      spread(order, 'y', (p) => p.h / 2, gap);
      for (const p of known) p.line = [p.at, [s < 0 ? -10 : w + 10, p.y], [x + s * -8, p.y]];
    });
  }
  const lw = Math.max(0, ...all.filter((p) => p.side < 0).map((p) => p.w)), rw = Math.max(0, ...all.filter((p) => p.side > 0).map((p) => p.w));
  const top = Math.min(0, ...all.map((p) => p.y - p.h / 2)), bottom = Math.max(h, ...all.map((p) => p.y + p.h / 2)), x = lw ? lw + arm : 0;
  return { x, y: -top, w: x + w + (rw ? arm + rw : 0), h: bottom - top };
}

/** Names above and below a figure that is wide. */
function rowed(all, w, h) {
  const known = all.filter((p) => p.at).sort((a, b) => a.at[1] - b.at[1]), most = Math.max(2, Math.ceil(all.length / 2)), up = known.filter((p) => p.at[1] < h * 0.5).slice(0, most);
  const down = known.filter((p) => !up.includes(p));
  while (down.length > most && up.length < most) up.push(down.shift());
  for (const p of all.filter((q) => !q.at)) (up.length < down.length ? up : down).push(p);
  const room = Math.max(w, 840), rows = [up, down].map((row) => {
    for (const p of row) sizeOf(p, Math.min(210, room / row.length - 30)), (p.a = 'middle');
    return { row, h: Math.max(0, ...row.map((p) => p.h)) };
  });
  rows.forEach(({ row, h: tall }, i) => {
    row.sort((a, b) => (a.at?.[0] ?? w) - (b.at?.[0] ?? w));
    untangle(row, () => {
      row.forEach((p, k) => (p.x = p.at ? p.at[0] : k ? row[k - 1].x + 1 : w / 2));
      for (let k = 1; k < row.length; k++) row[k].x = Math.max(row[k].x, row[k - 1].x + 1);
      spread(row, 'x', (p) => p.w / 2, 24);
      // Back over the figure as a whole when the row has slid off to one side.
      const l = Math.min(...row.map((p) => p.x - p.w / 2)), r = Math.max(...row.map((p) => p.x + p.w / 2)), over = l < (w - room) / 2 ? (w - room) / 2 - l : r > (w + room) / 2 ? (w + room) / 2 - r : 0;
      for (const p of row) {
        p.x += over;
        p.y = i ? h + 22 + p.h / 2 : -22 - p.h / 2;
        if (p.at) p.line = [p.at, [p.x, i ? h + 16 : -16]];
      }
    });
    rows[i].h = tall ? tall + 22 : 0;
  });
  const l = Math.min(0, ...all.map((p) => p.x - p.w / 2)), r = Math.max(w, ...all.map((p) => p.x + p.w / 2));
  return { x: -l, y: rows[0].h, w: r - l, h: rows[0].h + h + rows[1].h };
}

/** A room seen from above: what stands in it, each thing at its place, doors and windows in the wall. */
function room(scene, all, about) {
  const t = scene.theme, W = 700, H = 420, PAD = 16, tiles = [], walls = [];
  all.forEach((p, i) => {
    const [px, py] = p.spot || [50, 50], edge = [[px, 'left'], [100 - px, 'right'], [py, 'top'], [100 - py, 'bottom']].sort((a, b) => a[0] - b[0])[0];
    const label = wrap(p.label, { max: 140, size: 15.5, weight: 680, lines: 2 }), sub = p.sub ? wrap(p.sub, { max: 140, size: 12.5, weight: 520, lines: 2 }) : null, sign = p.icon || guessIcon(p.label), hue = p.color ?? i % 8;
    const q = { p, label, sub, sign, hue, w: Math.max(96, label.w, sub?.w || 0) + 28, h: label.h + (sub ? sub.h + 2 : 0) + (sign ? 62 : 26) };
    if (/\b(?:doors?|windows?|entrance|exit)\b/i.test(p.label) && edge[0] <= 16) return void walls.push({ ...q, side: edge[1], at: /left|right/.test(edge[1]) ? py : px, w: Math.max(label.w, sub?.w || 0), h: label.h + (sub ? sub.h : 0) });
    tiles.push({ ...q, x: (px / 100) * W, y: (py / 100) * H });
  });
  const keep = (q) => ((q.x = Math.min(W - PAD - q.w / 2, Math.max(PAD + q.w / 2, q.x))), (q.y = Math.min(H - PAD - q.h / 2, Math.max(PAD + q.h / 2, q.y))));
  const names = walls.map((q) => {
    const upright = /left|right/.test(q.side), long = upright ? H : W, at = Math.min(long - 60, Math.max(60, (q.at / 100) * long)), s = /left|top/.test(q.side) ? 1 : -1, x = upright ? (s > 0 ? 0 : W) : at, y = upright ? at : s > 0 ? 0 : H;
    return { ...q, upright, x, y, s, box: { x: upright ? (s > 0 ? 12 : W - 12 - q.w) : x - q.w / 2, y: upright ? y - q.h / 2 : s > 0 ? 12 : H - 12 - q.h, w: q.w, h: q.h } };
  });
  // Nothing stands on anything else, nor on the words of a door.
  for (let n = 0; n < 80; n++) {
    tiles.forEach(keep);
    for (const [i, a] of tiles.entries()) {
      for (const b of [...tiles.slice(i + 1), ...names.map((q) => ({ x: q.box.x + q.w / 2, y: q.box.y + q.h / 2, w: q.w, h: q.h, fixed: true }))]) {
        const ox = (a.w + b.w) / 2 + 10 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 10 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        const k = b.fixed ? 1 : 0.5, axis = ox < oy ? 'x' : 'y', by = Math.min(ox, oy) * (a[axis] < b[axis] || (a[axis] === b[axis] && i % 2) ? -1 : 1);
        a[axis] += by * k;
        if (!b.fixed) b[axis] -= by * k;
      }
    }
  }
  tiles.forEach(keep);
  const dots = [];
  for (let x = 35; x < W; x += 35) for (let y = 35; y < H; y += 35) dots.push(`M${x} ${y}h.01`);
  scene.item('sheet', { enter: 'fade' }, [rect(0, 0, W, H, 16, { fill: t.card, stroke: t.solid, sw: 7 }), path(dots.join(''), { stroke: t.axis, sw: 2, o: 0.6 })]);
  for (const q of names) {
    const glass = /window/i.test(q.p.label), c = t.chip(q.hue), half = 42, line = (off) => (q.upright ? `M${off} ${-half}V${half}` : `M${-half} ${off}H${half}`);
    scene.item(`l:${keyOf(q.p.label)}`, { x: q.x, y: q.y, enter: 'pop' }, [path(line(0), { stroke: t.paper, sw: 11 }), ...(glass ? [path(line(-3), { stroke: c, sw: 2.4 }), path(line(3), { stroke: c, sw: 2.4 })] : [path(line(0), { stroke: c, sw: 5 })])]);
    const a = q.upright ? (q.s > 0 ? 'start' : 'end') : 'middle', tx = q.upright ? q.x + q.s * 14 : q.x, ty = q.box.y;
    scene.item(`t:${keyOf(q.p.label)}`, { x: tx, y: ty }, [...words(q.label, 0, q.label.h / 2, { a, fill: t.word(q.hue) }), ...(q.sub ? words(q.sub, 0, q.label.h + q.sub.h / 2, { a, fill: t.soft }) : [])]);
  }
  for (const q of tiles) {
    const top = -q.h / 2 + (q.sign ? 50 : 13);
    scene.item(`t:${keyOf(q.p.label)}`, { x: q.x, y: q.y, enter: 'pop' }, [...lift(t, -q.w / 2, -q.h / 2, q.w, q.h, 14), rect(-q.w / 2, -q.h / 2, q.w, q.h, 14, { fill: t.raised, stroke: t.rim(q.hue), sw: 1.6 }), ...(q.sign ? [rect(-17, -q.h / 2 + 11, 34, 34, 10, { fill: t.chip(q.hue) }), icon(q.sign, 0, -q.h / 2 + 28, 20, '#ffffff')] : []), ...words(q.label, 0, top + q.label.h / 2, { fill: t.ink }), ...(q.sub ? words(q.sub, 0, top + q.label.h + 2 + q.sub.h / 2, { fill: t.soft }) : [])]);
  }
  return { ...about, w: W, h: H };
}

/** A plan: a bar for each task, from day to day or week to week. */
const pill = (t, s, y) => [rect(-widthOf(s, 12.5, 680) / 2 - 9, y - 11, widthOf(s, 12.5, 680) + 18, 22, 11, { fill: t.tint('gold', 1.4) }), text(s, 0, y, 12.5, { b: 680, fill: t.word('gold') })];

function gantt(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { keep: true }), tasks = [];
  let phase = null, skipped = 0;
  for (const { text: raw } of rows) {
    const title = /^(?:#+|section\b|phase\b(?=[^:]*$)|-{2,}(?=\s))\s*(.+?)\s*:?$/i.exec(raw), r = raw.replace(/^[-*•]\s+/, '');
    let [name, rest] = pair(r.replace(/\s\|\s/, ': ').replace(/\s\|\s/g, ' - '));
    // "Design, Mar 1: Mar 14" begins on the first of March, "Done, Apr 28" is one day.
    const early = title ? null : /^(\S.*?)\s*,\s*([^,]+(?:,?\s\d{4})?)$/.exec(name), start = early && readDate(early[2]);
    if (start && !rest) [name, rest] = [early[1], early[2]];
    else if (start && readDate(rest, start.year)?.unit === start.unit) [name, rest] = [early[1], `${early[2]} - ${rest}`];
    if (title || (!rest && !readDate(name))) {
      phase = item(title ? title[1] : name);
      continue;
    }
    let info = rest, done = null;
    info = info.replace(/[,(\s]*(\d{1,3})\s?%\s*(?:done|complete)?\)?/i, (_, p) => ((done = Math.min(100, +p)), ''));
    const span = spanOf(info, tasks);
    if (!span) {
      if (skipped++ < 2) problems.push(`"${raw.slice(0, 50)}" has no dates such as "Jan 3 - Jan 20" or "week 2 - 4"`);
      continue;
    }
    // "Build: Dec 20 - Jan 20" and then "Launch: Jan 25": that is the January after it.
    if (tasks.length && span.unit === 'date' && !/\b\d{4}\b/.test(raw) && span.from < tasks.at(-1).from - 200) (span.from = yearOn(span.from)), (span.to = yearOn(span.to));
    tasks.push({ ...item(name), ...span, done, phase });
  }
  if (!tasks.length) throw new Error('a plan needs lines such as "| Design: Jan 3 - Jan 20" or "| Design: week 1 - 3"');
  if (tasks.length > 30) (tasks.length = 30), problems.push('only the first 30 tasks fit');
  const unit = tasks.some((q) => q.unit === 'date') ? 'date' : tasks[0].unit;
  const mine = tasks.filter((q) => q.unit === unit);
  if (mine.length < tasks.length) problems.push('dates and numbered weeks cannot be mixed in one plan');
  const phases = [...new Set(mine.map((q) => q.phase))];
  const lo = Math.min(...mine.map((q) => q.from)), hi = Math.max(...mine.map((q) => q.to));
  const marksAt = dateTicks(lo, hi, unit), from = marksAt[0].mid ? Math.min(lo, marksAt[0].at) : lo, to = Math.max(hi, marksAt.at(-1).at);
  const labels = mine.map((q) => wrap(q.label, { max: 210, size: 14.5, weight: 600, lines: 2 }));
  const left = Math.max(...labels.map((l) => l.w), ...phases.filter(Boolean).map((p) => widthOf(p.label, 14.5, 720))) + 22, W = Math.max(520, Math.min(760, marksAt.length * 74)), X = (v) => left + ((v - from) / (to - from || 1)) * W;
  let y = 34;
  const grid = scene.item('grid', { x: 0, y: 0, enter: 'fade' }), late = [];
  let i = 0, wide = W;
  for (const p of phases) {
    const hue = p?.color ?? (phases.length > 1 ? phases.indexOf(p) : 0);
    if (p) {
      const at = y;
      late.push(() => scene.item(`p:${keyOf(p.label)}`, { x: 0, y: at + 15 }, [text(p.label, 0, 0, 14.5, { a: 'start', b: 720, fill: t.word(hue) })]));
      y += 30;
    }
    for (const q of mine.filter((o) => o.phase === p)) {
      const l = labels[mine.indexOf(q)], h = Math.max(36, l.h + 12), cy = y + h / 2, x = X(q.from), w = Math.max(6, X(q.to) - x), own = q.color ?? hue, n = i++, say = q.done === null || q.point ? q.say : `${q.done}%`;
      wide = Math.max(wide, x - left + (q.point ? 18 : w + 10) + widthOf(say, 12.5, 640)); // the last dates may stand beside the grid
      late.push(() => {
        scene.item(`t:${n}`, { x: left - 18, y: cy }, words(l, 0, 0, { a: 'end', fill: t.ink }));
        if (q.point) return scene.item(`b:${n}`, { x, y: cy, enter: 'pop' }, [path('M0 -10L10 0L0 10L-10 0Z', { fill: t.deep(own), stroke: t.deep(own), sw: 2 }), text(q.say, 18, 0, 12.5, { a: 'start', b: 600, fill: t.soft })]);
        scene.item(`b:${n}`, { x, y: cy, enter: 'right' }, [
          rect(0, -11, w, 22, 7, { fill: q.done === null ? t.chip(own) : t.tint(own, 2.2) }), q.done ? rect(0, -11, Math.max(12, (w * q.done) / 100), 22, 7, { fill: t.chip(own) }) : null,
          rect(w + 6, -8, widthOf(say, 12.5, 640) + 8, 16, 4, { fill: t.paper }), text(say, w + 10, 0, 12.5, { a: 'start', b: q.done === null ? 560 : 640, fill: t.soft }),
        ]);
      });
      y += h;
    }
    y += 8;
  }
  const now = Date.now() / 864e5;
  if (from < marksAt[0].at || (marksAt[1] && marksAt[0].at < from && X(marksAt[1].at) - X(from) > 58)) marksAt.unshift({ at: from, label: short(from) });
  if (unit === 'date' && now > lo && now < hi) late.unshift(() => scene.item('today', { x: X(now), y: 0, enter: 'draw' }, [path(`M0 26V${y}`, { stroke: t.word('gold'), sw: 2 }), ...pill(t, `Today, ${short(Math.floor(now))}`, y + 13)]));
  marksAt.forEach((m, k) => {
    if (m.at < from) return; // before anything begins
    grid.els.push(path(`M${X(m.at).toFixed(1)} 26V${y}`, { stroke: t.line, sw: 1.2 }));
    if (m.label) grid.els.push(text(m.label, X(m.at) + (m.mid ? (X(m.mid) - X(m.at)) / 2 : 0), 12, 12.5, { b: 600, a: m.mid ? 'middle' : k === marksAt.length - 1 ? 'end' : 'start', fill: t.soft }));
  });
  late.forEach((f) => f());
  return { ...about, title: headline.title, w: left + wide, h: y + (scene.items.some((it) => it.id === 'today') ? 24 : 0) };
}

module.exports = { venn, matrix, swot, table, parts, gantt, ramp, strip };
