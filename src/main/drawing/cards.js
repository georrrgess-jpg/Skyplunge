'use strict';
// Things to choose between and things that lie on top of each other: comparison cards,
// decisions with their outcomes, the layers of a system, before and after.
const { body, item, arrows, list, pair, keyOf } = require('./parse');
const { guessPic: guessIcon } = require('./pics');
const { badge, small } = require('./plates');
const { ellipsis, readNumber, style, unitOf, tidy } = require('./text');
const { readSpan, alike } = require('./units');
const { better, lift, arrow, icon, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const white = '#ffffff';

/** Two to five cards side by side: "Pro @star +violet: $12 a month, 10 users, no watermark", and "pick: Pro". */
function cards(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['pick', 'best', 'winner'] }), all = [];
  for (const { text: raw } of rows) {
    const [name, rest] = pair(raw.replace(/\s\|\s/g, (m, i, s) => (s.slice(0, i).includes(':') || s.slice(0, i).includes(' | ') ? '; ' : ': ')));
    const plus = /^[+✓✔]\s*\S/.test(raw) || /^(?:no|not) /i.test(raw);
    if (rest === null && all.length && plus) all.at(-1).things.push(raw);
    else all.push({ ...item(name), things: rest === null ? [] : list(rest, rest.includes(';') ? /;/ : /,/) });
  }
  if (all.length < 2) throw new Error('cards need lines such as "| Pro: $12 a month, 10 users, no ads" for each thing to compare');
  if (all.length > 6) (all.length = 6), problems.push('only the first 6 cards fit');
  const pick = keyOf(about.pick || about.best || about.winner || ''), n = all.length, cols = n === 4 || n <= 3 ? n : n === 5 ? 5 : 3, W = cols >= 5 ? 178 : cols === 4 ? 208 : 246, gap = 16;
  const made = all.map((c, i) => {
    const things = [...c.things];
    // A price or another figure in front is what one looks for first.
    const f = things.length && /^(?:\d+\s?h(?:ours?)?\b(?:\s?\d+\s?m(?:in)?\b)?|\d+\s?min\b|[~<>≈]?\s?[$€£¥]?\s?\d[\d.,]*\s*(?:[kmbt]n?\b|%|[$€£¥])?)/i.exec(things[0]), figure = f && f[0].trim().length <= 11 && !/^\s*[-–/x]\s*\d/.test(things[0].slice(f[0].length)) ? { v: f[0].trim(), u: things.shift().slice(f[0].length).trim() } : null;
    const lines2 = things.slice(0, 8).map((s) => {
      const m = /^(?:([+✓✔]|yes\b:?)|([-–](?=\s)|[✗✘]|no\b:?|not\b|without\b))\s*(\S.*)$/i.exec(s), sign = m ? (m[1] ? 'yes' : 'no') : '';
      return { sign, m: wrap(item(sign === 'no' && /^(?:no|not|without)/i.test(m[2]) ? s : m ? m[3] : s).label, { max: W - 64, size: 14, weight: 560, lines: 3 }) };
    });
    if (things.length > 8) problems.push('only eight points fit on a card');
    return { ...c, i, figure, lines: lines2, head: wrap(c.label, { max: W - 40, size: 18, weight: 720, lines: 2 }), sub: c.sub ? wrap(c.sub, { max: W - 40, size: 13, weight: 520, lines: 2 }) : null, unit: figure?.u ? wrap(figure.u, { max: W - 40, size: 13, weight: 560, lines: 2 }) : null, best: !!pick && keyOf(c.label) === pick };
  });
  if (made.every((c) => c.icon || guessIcon(c.label))) made.forEach((c) => (c.icon ||= guessIcon(c.label)));
  const signs = made.some((c) => c.icon), figures = made.some((c) => c.figure), big = (c) => (c.figure && widthOf(c.figure.v, 32, 720) > W - 40 ? 24 : 32);
  const topOf = Math.max(...made.map((c) => c.head.h + (c.sub ? c.sub.h + 2 : 0))), figureOf = figures ? 40 + Math.max(0, ...made.map((c) => c.unit?.h || 0)) + 12 : 0;
  const rowsOf = Math.ceil(n / cols), H = Array.from({ length: rowsOf }, (_, r) => 20 + (signs ? 64 : 0) + topOf + 8 + figureOf + Math.max(...made.slice(r * cols, (r + 1) * cols).map((c) => c.lines.reduce((s, l) => s + l.m.h + 9, 0))) + 16);
  const crown = made.some((c) => c.best) ? 16 : 0;
  let y0 = crown;
  made.forEach((c, i) => {
    const r = Math.floor(i / cols), x = (i % cols) * (W + gap), hue = c.color ?? i % 8, h = H[r];
    if (i && i % cols === 0) y0 += H[r - 1] + gap + crown;
    let y = 20;
    const els = [...lift(t, 0, 0, W, h, 20, c.best ? 1.6 : 1), rect(0, 0, W, h, 20, { fill: t.raised, stroke: c.best ? t.colour(hue) : t.line, sw: c.best ? 2.6 : 1.4 })];
    if (signs) els.push(...badge(scene, c.icon || 'star', 47, y + 26, 54, hue)), (y += 64);
    els.push(...words(c.head, 20, y + c.head.h / 2, { a: 'start', fill: signs ? t.ink : t.word(hue) }));
    if (c.sub) els.push(...words(c.sub, 20, y + c.head.h + 2 + c.sub.h / 2, { a: 'start', fill: t.soft }));
    y += topOf + 8;
    if (c.figure) els.push(text(c.figure.v, 20, y + 18, big(c), { a: 'start', b: 720, fill: t.ink }), ...(c.unit ? words(c.unit, 20, y + 40 + c.unit.h / 2, { a: 'start', fill: t.soft }) : []));
    y += figureOf;
    if (c.lines.length) els.push(path(`M20 ${n1(y - 4)}H${W - 20}`, { stroke: t.line, sw: 1.3 }));
    y += 8;
    for (const l of c.lines) {
      const cy = y + 9;
      if (l.sign === 'no') els.push(path(`M${24.5} ${cy - 4}l8 8m0 -8l-8 8`, { stroke: t.grey, sw: 2.2 }));
      else if (l.sign === 'yes') els.push(path(`M23.5 ${cy + 0.4}l3.4 3.5l6.6 -7.4`, { stroke: t.good, sw: 2.4 }));
      else els.push(circle(28, cy, 3, { fill: t.colour(hue) }));
      els.push(...words(l.m, 44, y + l.m.h / 2, { a: 'start', fill: l.sign === 'no' ? t.soft : t.ink }));
      y += l.m.h + 9;
    }
    scene.item(`c:${keyOf(c.label)}`, { x, y: y0, enter: 'pop' }, els);
    if (c.best) {
      const w = widthOf('Best choice', 12.5, 720) + 24;
      scene.item(`best`, { x: x + W / 2, y: y0, enter: 'pop' }, [rect(-w / 2, -13, w, 26, 13, { fill: t.deep(hue) }), text('Best choice', 0, 0, 12.5, { b: 720, fill: white })]);
    }
  });
  return { ...about, title: headline.title, w: cols * (W + gap) - gap, h: y0 + H.at(-1) };
}

/**
 * Options, what may come of them and what each is worth:
 * "Launch now -> Goes well 60%: $120k", "Launch now -> Flops 40%: -$50k", "Wait: $20k".
 * What an option is worth on average is worked out here.
 */
function decide(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['pick'] }), samples = [];
  const root = { label: headline.title || 'What to do?', kids: [], depth: 0, id: 'root' }, seen = [root];
  const read = (s) => {
    let p = null;
    const label = s.replace(/[,(\s]*\b(\d{1,3}(?:\.\d+)?)\s?%\)?/, (_, v) => ((p = Math.min(100, +v) / 100), '')).trim();
    return { ...item(label), p };
  };
  const child = (parent, s) => {
    const it = read(s), key = keyOf(it.label);
    let n = parent.kids.find((k) => k.key === key);
    if (!n) {
      if (seen.length > 40) return null;
      n = { ...it, key, kids: [], parent, depth: parent.depth + 1, id: `${parent.id}/${key}` };
      parent.kids.push(n), seen.push(n);
    }
    n.p ??= it.p;
    return n;
  };
  for (const { text: raw } of rows) {
    const cut = arrows(raw), parts = cut.arrows.length ? cut.parts : [raw];
    const [last, said] = pair(parts.at(-1));
    parts[parts.length - 1] = last;
    cut.arrows.forEach((a, i) => a.label && (parts[i + 1] += ` ${a.label}`));
    const first = keyOf(read(parts[0]).label);
    // The question itself may stand in front.
    let at = keyOf(root.label) === first ? root : seen.findLast((n) => n.key === first) || null;
    if (!at) at = child(root, parts[0]);
    else if (parts.length === 1 && read(parts[0]).p !== null) at.p = read(parts[0]).p;
    for (const p of parts.slice(1)) at = at && child(at, p);
    if (!at) continue;
    const v = said && readNumber(said);
    if (v) (at.v = v.value), (at.from = v), samples.push(v);
    else if (said) at.sub = item(said).label;
  }
  // "Launch now?" as the first line with everything under it is the question.
  if (root.kids.length === 1 && root.kids[0].kids.length > 1) {
    const only = root.kids[0], up = (n, d) => ((n.depth = d), n.kids.forEach((k) => up(k, d + 1)));
    Object.assign(root, { label: only.label, icon: only.icon, kids: only.kids });
    root.kids.forEach((k) => ((k.parent = root), up(k, 1)));
  }
  if (root.kids.length < 2) throw new Error('a decision needs lines such as "| Launch now -> Goes well 60%: $120k" and "| Wait: $20k"');
  if (seen.length > 40) problems.push('only the first 40 outcomes fit');
  const money = samples.length && unitOf(samples), show = style(samples);
  /** Worth on average, when it can be known. */
  const worth = (n) => {
    if (!n.kids.length) return n.v ?? null;
    const v = n.kids.map(worth), p = n.kids.map((k) => k.p), sum = p.reduce((a, b) => a + (b || 0), 0);
    if (v.some((q) => q === null) || p.some((q) => q === null)) return n.v ?? null;
    if (Math.abs(sum - 1) > 0.02) problems.push(`the chances under “${n.label}” add up to ${Math.round(sum * 100)}%, not 100%`);
    n.average = true;
    return v.reduce((a, q, i) => a + q * p[i], 0);
  };
  root.kids.forEach((k) => (k.e = money ? worth(k) : null));
  const pick = keyOf(about.pick || ''), known = root.kids.every((k) => k.e !== null) && root.kids.length > 1;
  const best = pick ? root.kids.find((k) => k.key === pick) : known ? root.kids.reduce((a, b) => (b.e > a.e ? b : a)) : null;
  const levels = [], leaves = [];
  (function walk(n) {
    (levels[n.depth] ||= []).push(n);
    n.kids.length ? n.kids.forEach(walk) : leaves.push(n);
  })(root);
  const averaged = (n) => n.depth === 1 && n.e !== null && n.average;
  for (const n of [root, ...seen.slice(1)]) {
    n.m = wrap(n.label, { max: n === root ? 170 : 190, grow: 230, size: n === root ? 17 : 15, weight: 680, lines: 4 });
    n.s = n.sub ? wrap(n.sub, { max: 190, size: 13, weight: 520, lines: 3 }) : null;
    n.note = averaged(n) ? `${show(Number(n.e.toPrecision(3)))} on average` : '';
    n.value = n.from && !n.kids.length ? show(n.v) : '';
    if (n.from && n.kids.length && !n.note) n.note = show(n.v);
    n.w = Math.max(n.m.w, n.s?.w || 0, widthOf(n.note, 13, 640)) + 36;
    n.h = Math.max(42, n.m.h + (n.s ? n.s.h + 3 : 0) + (n.note ? 19 : 0) + 22);
  }
  // What comes of an option may take less room than the option itself.
  const room = (n) => (n.room ??= Math.max(n.h + (n.depth === 1 ? 24 : 12), n.kids.reduce((s, k) => s + room(k), 0) + (n.depth === 1 ? 12 : 0)));
  const put = (n, from) => {
    let at = from + (room(n) - n.kids.reduce((s, k) => s + room(k), 0)) / 2;
    n.kids.forEach((k) => (put(k, at), (at += room(k))));
    n.y = n.kids.length ? (n.kids[0].y + n.kids.at(-1).y) / 2 : from + room(n) / 2;
    n.y = Math.max(from + n.h / 2, Math.min(from + room(n) - n.h / 2, n.y));
  };
  put(root, 0);
  const y = Math.max(...seen.map((n) => n.y + n.h / 2));
  let x = 0;
  for (const l of levels) {
    l.forEach((n) => (n.x = x));
    x += Math.max(...l.map((n) => n.w)) + (l.some((n) => n.kids.some((k) => k.p !== null)) ? 96 : 62);
  }
  const top = Math.min(...seen.map((n) => n.y - n.h / 2)), right = Math.max(...levels.flat().map((n) => n.x + n.w + (n.value ? widthOf(n.value, 17, 720) + 30 : 0)));
  const chosen = (n) => { for (let q = n; q; q = q.parent) if (q === best) return true; return false; };
  for (const n of levels.flat()) {
    const hue = n.color ?? (n.depth === 1 ? root.kids.indexOf(n) : null), own = (() => { let q = n; while (q.depth > 1) q = q.parent; return q.color ?? root.kids.indexOf(q); })(), els = [];
    if (n.parent) {
      const a = n.parent, x0 = a.x + a.w + (a.value ? 0 : 0), m = n.x - (n.p !== null ? 62 : 32), c = n1(n.y);
      scene.item(`e:${n.id}`, { enter: 'draw' }, arrow([[x0, a.y], [m, a.y], [m, n.y], [n.x, n.y]], chosen(n) ? t.word(own) : t.edge, { sw: chosen(n) ? 2.8 : 1.8, r: 14 }));
      scene.moves(`e:${n.id}`, `M${n1(x0)} ${n1(a.y)}H${n1(m)}V${c}H${n1(n.x)}`, { from: `n:${a.id}`, to: `n:${n.id}`, at: n.depth });
      if (n.p !== null) {
        const said = `${Number((n.p * 100).toFixed(1))}%`, w = widthOf(said, 13, 680) + 14;
        scene.item(`p:${n.id}`, { x: n.x - 34, y: n.y }, [rect(-w / 2, -11, w, 22, 11, { fill: t.paper }), text(said, 0, 0, 13, { b: 680, fill: t.soft })]);
      }
    }
    const solid = n === root, option = n.depth === 1;
    els.push(...lift(t, 0, -n.h / 2, n.w, n.h, 14, solid ? 1.4 : 1), rect(0, -n.h / 2, n.w, n.h, 14, solid ? { fill: t.solid } : { fill: option ? t.mix(t.raised, t.colour(hue), t.dark ? 0.2 : 0.09) : t.raised, stroke: n === best ? t.colour(hue) : option ? t.rim(hue) : t.line, sw: n === best ? 2.8 : 1.5 }));
    let q = -n.h / 2 + 11;
    const inside = n.m.h + (n.s ? n.s.h + 3 : 0) + (n.note ? 19 : 0);
    q = -inside / 2;
    els.push(...words(n.m, 18, q + n.m.h / 2, { a: 'start', fill: solid ? t.onSolid : t.ink }));
    q += n.m.h;
    if (n.s) els.push(...words(n.s, 18, q + 3 + n.s.h / 2, { a: 'start', fill: solid ? t.onSolid : t.soft })), (q += n.s.h + 3);
    if (n.note) els.push(text(n.note, 18, q + 11, 13, { a: 'start', b: 640, fill: t.word(hue) }));
    scene.item(`n:${n.id}`, { x: n.x, y: n.y, enter: 'pop' }, els);
    if (n.value) scene.item(`v:${n.id}`, { x: n.x + n.w + 14, y: n.y }, [text(n.value, 0, 0, 17, { a: 'start', b: 720, fill: n.v < 0 ? t.bad : n.v > 0 ? t.good : t.soft })]);
  }
  if (best) {
    const w = widthOf('Best on average', 12.5, 720) + 24, said = best.average || known ? 'Best on average' : 'Best choice', hue = best.color ?? root.kids.indexOf(best);
    scene.item('best', { x: best.x + 16 + w / 2, y: best.y - best.h / 2 - 5, enter: 'pop' }, [rect(-w / 2, -12, w, 24, 12, { fill: t.deep(hue) }), text(pick ? 'Best choice' : said, 0, 0, 12.5, { b: 720, fill: white })]);
  }
  const lead = best && best.y - best.h / 2 - 17 < top ? 19 : 0;
  scene.shift(0, -top + lead);
  return { ...about, title: root.label === headline.title ? '' : headline.title, w: right, h: y - top + lead };
}

/** What a system is made of, top to bottom: "Interface: web app, phone app". */
function layers(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines), all = [];
  for (const { text: raw } of rows) {
    const [name, rest] = pair(raw.replace(/\s\|\s/, ': '));
    all.push({ ...item(name), things: rest === null ? [] : list(rest).map(item).filter((q) => q.label) });
  }
  if (all.length < 2) throw new Error('layers need lines such as "| Interface: web app, phone app", the top one first');
  if (all.length > 9) (all.length = 9), problems.push('only the first 9 layers fit');
  const heads = all.map((l) => wrap(l.label, { max: 150, size: 16.5, weight: 720, lines: 2 })), subs = all.map((l) => (l.sub ? wrap(l.sub, { max: 160, size: 13, weight: 520, lines: 2 }) : null)), signs = all.map((l) => l.icon || guessIcon(l.label));
  const lead = signs.every(Boolean) ? 56 : 0, left = 22 + lead + Math.max(...heads.map((m) => m.w), ...subs.map((m) => m?.w || 0)) + 26, room = 860 - left - 18;
  let y = 0;
  const gap = 26;
  all.forEach((l, i) => {
    const hue = l.color ?? i % 8, tiles = l.things.map((q) => {
      const m = wrap(q.label, { max: 150, grow: 200, size: 14.5, weight: 640, lines: 2 }), s = q.sub ? wrap(q.sub, { max: 150, size: 12.5, weight: 520, lines: 2 }) : null, sign = q.icon || guessIcon(q.label);
      return { q, m, s, sign, w: Math.max(m.w, s?.w || 0) + 30 + (sign ? 30 : 0), h: m.h + (s ? s.h + 2 : 0) + 22 };
    });
    const lines2 = [[]];
    let used = 0;
    for (const b of tiles) {
      if (used && used + b.w > room) lines2.push([]), (used = 0);
      lines2.at(-1).push(b);
      used += b.w + 10;
    }
    const hs = lines2.map((r) => Math.max(0, ...r.map((b) => b.h))), h = Math.max(74, heads[i].h + (subs[i]?.h || 0) + 30, hs.reduce((a, b) => a + b + 10, -10) + 32);
    scene.item(`l:${keyOf(l.label)}`, { x: 0, y, enter: 'up' }, [rect(0, 0, 860, h, 18, { fill: t.tint(hue, 0.8), stroke: t.tint(hue, 1.8), sw: 1.3 }), ...(lead ? [...badge(scene, signs[i], 43, h / 2, 48, hue)] : []), ...words(heads[i], 22 + lead, h / 2 - (subs[i] ? subs[i].h / 2 + 1 : 0), { a: 'start', fill: t.mix(t.word(hue), t.ink, 0.3) }), ...(subs[i] ? words(subs[i], 22 + lead, h / 2 + heads[i].h / 2 + 1, { a: 'start', fill: t.soft }) : [])]);
    let ty = y + (h - hs.reduce((a, b) => a + b + 10, -10)) / 2;
    lines2.forEach((r, k) => {
      let x = left;
      // A full row reaches to the edge.
      const spare = lines2.length > 1 || r.length > 2 ? Math.max(0, Math.min(60, (room - r.reduce((a, b) => a + b.w + 10, -10)) / r.length)) : 0;
      for (const b of r) {
        const w = b.w + spare, inner = b.m.h + (b.s ? b.s.h + 2 : 0), cx = w / 2 + (b.sign ? 14 : 0);
        scene.item(`n:${keyOf(l.label)}/${keyOf(b.q.label)}`, { x, y: ty, enter: 'pop' }, [...lift(t, 0, 0, w, hs[k], 12, 0.8), rect(0, 0, w, hs[k], 12, { fill: t.raised }), b.sign ? small(scene, b.sign, cx - Math.max(b.m.w, b.s?.w || 0) / 2 - 18, hs[k] / 2, 27, b.q.color ?? hue) : null, ...words(b.m, cx, hs[k] / 2 - inner / 2 + b.m.h / 2, { fill: t.ink }), ...(b.s ? words(b.s, cx, hs[k] / 2 + inner / 2 - b.s.h / 2, { fill: t.soft }) : [])].filter(Boolean));
        x += w + 10;
      }
      ty += hs[k] + 10;
    });
    if (i < all.length - 1) {
      scene.item(`d:${i}`, { x: 430, y: y + h, enter: 'draw' }, arrow([[0, 3], [0, gap - 3]], t.edge, { off: 0, from: true, sw: 2 }));
      scene.moves(`d:${i}`, `M0 0V${gap}`, { from: `l:${keyOf(l.label)}`, to: `l:${keyOf(all[i + 1].label)}`, at: i });
    }
    y += h + gap;
  });
  return { ...about, title: headline.title, w: 860, h: y - gap };
}

/**
 * "Commute: 50 min -> 20 min", "Mood: tired -> rested". A handle below goes from before to after.
 * @param values { now: 0 to 1 } where the handle is
 */
function before(scene, lines, headline, problems, { values = {}, still = false } = {}) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['before', 'after'] }), all = [], k = Math.max(0, Math.min(1, values.now ?? 1));
  for (const { text: raw } of rows) {
    const [name, rest] = pair(raw), cut = arrows(rest ?? raw);
    if (!cut.arrows.length) {
      problems.push(`"${raw.slice(0, 50)}" needs both sides, such as "Commute: 50 min -> 20 min"`);
      continue;
    }
    const a = item(cut.parts[0]), b = item(cut.parts.at(-1)), p = readSpan(a.label) || readNumber(a.label), q = readSpan(b.label) || readNumber(b.label);
    if (p && q) alike([p, q]); // "2 h -> 45 min"
    const same = p && q && p.value * q.value >= 0 && unitOf([p, q]); // from a loss to a gain, two bars from the same side would say it wrongly
    const it = item(rest === null ? '' : name);
    all.push({ ...it, a: a.label, b: b.label, ...(same ? { p: p.value, q: q.value, show: style([p, q]), points: p.after === '%' && q.after === '%', digits: Math.max(p.digits, q.digits) } : {}) });
  }
  if (!all.length) throw new Error('before and after needs lines such as "| Commute: 50 min -> 20 min"');
  if (all.length > 10) (all.length = 10), problems.push('only the first 10 lines fit');
  const labels = all.map((r) => wrap(r.label, { max: 190, size: 15.5, weight: 680, lines: 2 })), signs = all.every((r) => r.icon || guessIcon(r.label)), lead = signs ? 40 : 0, left = lead + Math.max(0, ...labels.map((m) => m.w)) + 26;
  const W = left + 560, bar = 300, right = left + bar + 24, side = W - right;
  let y = 0;
  all.forEach((r, i) => {
    const hue = r.color ?? i % 8, sign = signs ? r.icon || guessIcon(r.label) : null, id = keyOf(r.label) || i;
    const word = r.p === undefined ? wrap(k < 0.5 ? r.a : r.b, { max: bar + side - 10, size: 18, weight: 720, lines: 3 }) : null, h = Math.max(62, labels[i].h + 24, word ? Math.max(word.h, wrap(r.a, { max: bar + side - 10, size: 18, weight: 720, lines: 3 }).h, wrap(r.b, { max: bar + side - 10, size: 18, weight: 720, lines: 3 }).h) + 40 : 0), cy = h / 2;
    scene.item(`r:${id}`, { x: 0, y }, [i ? path(`M0 0H${W}`, { stroke: t.line, sw: 1.3 }) : null, sign ? small(scene, sign, 14, cy, 32, hue) : null, ...words(labels[i], lead, cy, { a: 'start', fill: t.ink })].filter(Boolean));
    if (word) {
      const other = k < 0.5 ? `then ${r.b}` : `was ${r.a}`, low = wrap(other, { max: bar + side - 10, size: 13, weight: 520, lines: 1 });
      scene.item(`w:${id}`, { x: left, y: y + cy }, [...words(word, 0, -9, { a: 'start', fill: k < 0.5 ? t.soft : t.word(hue) }), ...words(low, 0, word.h / 2 + 4, { a: 'start', fill: t.soft })]);
    } else {
      // The whole of a percentage is 100, not the larger of the two.
      const most = Math.max(Math.abs(r.p), Math.abs(r.q)), far = (r.points && most <= 100 ? 100 : most) || 1, at = r.p + (r.q - r.p) * k, len = (v) => Math.max(5, (Math.abs(v) / far) * bar), move = r.p ? ((at - r.p) / Math.abs(r.p)) * 100 : null;
      const said = r.show(k === 0 ? r.p : k === 1 ? r.q : Number(at.toFixed(Math.max(r.digits, Math.abs(r.q - r.p) < 5 ? 1 : 0))));
      scene.item(`g:${id}`, { x: left, y: y + cy, enter: 'right', tip: `${r.label}: ${r.a} before, ${r.b} after` }, [rect(0, -11, bar, 22, 8, { fill: t.card }), rect(0, -11, len(r.p), 22, 8, { fill: t.mix(t.paper, t.grey, 0.55) })]);
      scene.item(`b:${id}`, { x: left, y: y + cy, enter: 'right' }, [rect(0, -11, len(at), 22, 8, { fill: t.colour(hue) })]);
      // From 71% to 96% are 25 points, not 35%.
      const step = r.points ? at - r.p : move, chip = step === null || Math.abs(step) < 0.5 ? null : `${step > 0 ? '+' : '−'}${!r.points && step > -100 && step < -99.5 ? '99.9' : Math.round(Math.abs(step))}${r.points ? ' pts' : '%'}`, good = better(r.label, step), c = good === null ? t.soft : good ? t.good : t.bad, vw = widthOf(said, 20, 720);
      const room = side - vw - 12 > (chip ? widthOf(chip, 13, 680) + 18 : 0);
      scene.item(`v:${id}`, { x: right, y: y + cy }, [text(said, 0, -8, vw > side ? 15 : 20, { a: 'start', b: 720, fill: t.ink }), text(ellipsis(k < 0.5 ? `then ${r.b}` : `was ${r.a}`, side - (chip ? widthOf(chip, 13, 680) + 30 : 0), 13, 520), 0, 13, 13, { a: 'start', b: 520, fill: t.soft }), ...(chip && room ? [rect(side - widthOf(chip, 13, 680) - 18, -12, widthOf(chip, 13, 680) + 18, 24, 12, { fill: t.mix(t.paper, c, t.dark ? 0.24 : 0.12) }), text(chip, side - widthOf(chip, 13, 680) / 2 - 9, 0, 13, { b: 680, fill: c })] : [])]);
    }
    y += h;
  });
  if (!still) {
    // The handle runs under the bars.
    y += 22;
    const x0 = left, w = bar, names = [about.before || 'Before', about.after || 'After'].map((s) => wrap(s, { max: 150, size: 14, weight: 680, lines: 1 }));
    scene.item('words', { x: x0, y }, [...words(names[0], -16, 0, { a: 'end', fill: k < 0.5 ? t.ink : t.soft }), ...words(names[1], w + 16, 0, { a: 'start', fill: k < 0.5 ? t.soft : t.ink })]);
    handle(scene, { name: 'now', value: k, min: 0, max: 1, step: 0.01, x: x0, y, w, hue: 0 });
    y += 14;
  }
  return { ...about, title: headline.title, w: W, h: y };
}

/** A track with a knob on it that can be dragged. */
function handle(scene, { name, value, min, max, step, x, y, w, hue = 0 }) {
  const t = scene.theme, k = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  const it = scene.item(`knob:${name}`, { x, y, enter: 'fade' }, [rect(-8, -16, w + 16, 32, 8, { fill: t.paper, o: 0 }), rect(0, -4, w, 8, 4, { fill: t.dark ? t.line : '#e3deee' }), rect(0, -4, Math.max(8, w * k), 8, 4, { fill: t.colour(hue) }), circle(w * k, 2, 12, { fill: t.shade, o: 0.12 }), circle(w * k, 0, 11, { fill: '#ffffff', stroke: t.colour(hue), sw: 4 })]);
  it.knob = { name, min, max, step, value, w };
  return it;
}

module.exports = { cards, decide, layers, before, handle, tidy };
