'use strict';
// Curves that can be looked into: how steep one is at a place, how much lies under it, where
// two of them meet. What is looked at can be pulled along the curve, and a letter with a
// range bends it. Every number is worked out here from the formula, none is taken on trust.
const { body, item, list, strip, powers } = require('./parse');
const { compile, read, nameOf } = require('./formula');
const { readNumber, tidy, ticks } = require('./text');
const { labelSpots } = require('./spots');
const { handle } = require('./cards');
const { rect, path, circle, text, words, widthOf, lift } = require('./page');
const { block, cut, sum, L, R, wide, B } = require('./forms');
const { TOP } = require('./stage');

const n1 = (v) => Number(v.toFixed(1));
const num = (s) => { const q = readNumber(String(s).replace(/π|pi/i, (c, i, all) => (/\d/.test(all) ? '' : '1'))); return q ? q.value * (/π|\bpi\b|\dpi/i.test(s) ? Math.PI : 1) : null; };
const RANGE = /(-?\s?[\d.,]*\s?(?:π|pi)?)\s*(?:\bto\b|\s[-–—]\s|–|\.{2,3})\s*(-?\s?[\d.,]*\s?(?:π|pi)?)(?=$|[\s,:])/i;
const rangeOf = (s) => { const m = RANGE.exec(s), a = m && num(m[1].replace(/^-\s/, '-')), b = m && num(m[2].replace(/^-\s/, '-')); return m && a !== null && b !== null && b > a ? { lo: a, hi: b, rest: strip((s.slice(0, m.index) + s.slice(m.index + m[0].length)).replace(/^[\s,]+|[\s,]+$/g, '')) } : null; };
const say = (v) => tidy(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(4)), { digits: Math.abs(v) >= 100 ? 4 : 3 }).replace(/^-/, '−');

// "x: 0 to 40", and just as well "x from 0 to 40", "0 <= x <= 40", "for t = 0 to 10": what the curve runs over.
const OVER = /^(?:for |with |range )?([a-z])(?:[ -]axis)?\s*(?::|=|from|in|goes from|runs from|(?=\s-?\d))\s*(\[?-?\s?[\d.,]+.*)$/i, BETWEEN = /^(-?[\d.,]+)\s*(?:<=?|≤)\s*([a-z])\s*(?:<=?|≤)\s*(-?[\d.,]+)$/i;
function axisIn(s) {
  const b = BETWEEN.exec(s), m = b ? [0, b[2], `${b[1]} to ${b[3]}`] : OVER.exec(s), r = m && (/[xyt]/i.test(m[1]) || !/^\w\s*:/.test(s)) && /^\[?-?\s?[\d.,]+\s*(?:π|pi)?\s*(?:to\b|\.{2,3}|[-–—,\]]|$)/i.test(m[2]) && rangeOf(m[2].replace(/^\[|\]$/g, '').replace(/^(-?[\d.]+)\s*,\s*(-?[\d.]+)$/, '$1 to $2'));
  return r ? { of: m[1].toLowerCase(), ...r } : null;
}

/** What stands there. @returns { curves, axis, marks, areas, slopes, knobs } or null */
function readPlot(lines) {
  const p = { curves: [], x: null, y: null, points: [], areas: [], slopes: [], knobs: [], fixed: [] };
  for (const { text: raw } of body(lines).rows) {
    const s = raw.replace(/^\$+|\$+$/g, ''), told = /^(points?|mark|at|slope|tangent|steepness|area|integral|under)\b\s*(?:(?:at|of|from|under|between)\b)?\s*(.*)$/i.exec(s), axis = /^([xy])(?:[ -]axis)?\s*:\s*(\S.*)$/i.exec(s);
    const free = !axis && axisIn(s);
    if (free) {
      p[free.of === 'y' ? 'y' : 'x'] = { lo: free.lo, hi: free.hi, name: free.rest };
      if (!/[xy]/.test(free.of)) p.runs = free.of;
      continue;
    }
    if (axis && !/=/.test(s)) {
      const r = rangeOf(axis[2]);
      p[axis[1].toLowerCase()] = r ? { lo: r.lo, hi: r.hi, name: r.rest } : { name: strip(axis[2]) };
      continue;
    }
    if (told && !/=.*[a-z(]/i.test(told[2].split(':')[0].replace(/^\s*[a-z]\s*=\s*/i, ''))) {
      const [where, ...more] = told[2].replace(/^\s*[a-z]\s*=\s*/i, '').split(/:\s*/), said = powers(strip(more.join(': '))), kind = told[1].toLowerCase();
      if (/^(?:area|integral|under)$/.test(kind)) { const r = rangeOf(where); if (r) p.areas.push({ ...r, said }); }
      else { const v = num(where.replace(/[()]/g, '').split(',')[0]); if (v !== null) (/^(?:slope|tangent|steepness)$/.test(kind) ? p.slopes : p.points).push({ x: v, said }); }
      continue;
    }
    const m = /^([^:=]{1,40}?)\s*:\s*(\S.*)$/.exec(s), cells = m ? list(m[2]) : [], first = cells[0] && !/[a-z]\s*[=*^(]/i.test(cells[0]) ? readNumber(cells[0]) : null;
    if (m && first && /^[-+\d.,%$€£\s]+[^=(]*$/.test(cells[0])) {
      const r = cells[1] && rangeOf(cells.slice(1).join(', ')), it = item(m[1]);
      (r ? p.knobs : p.fixed).push({ label: it.label, key: nameOf(it.label), value: first.value, min: r ? Math.min(r.lo, first.value) : 0, max: r ? Math.max(r.hi, first.value) : 0 });
      continue;
    }
    const only = /^([\p{L}][\p{L}_ ]{0,20}?)\s*=\s*(-?[\d.,]+)\s*$/u.exec(s);
    if (only && !/^(?:y|f\(x\))$/i.test(only[1])) { p.fixed.push({ label: only[1], key: nameOf(only[1]), value: num(only[2]) }); continue; }
    const own = m && /=/.test(m[2]) ? m : null, sum2 = own ? own[2] : s, eq = /^(.*?[^<>!])=\s*([^=].*)$/.exec(sum2);
    if (eq || (m && /[\p{L}\d)]/u.test(m[2])) || /x/.test(s)) {
      // "y = 200 * 1.07^x: Savings": what it is called stands behind it as well.
      const tail = !own && eq ? /^(.+?)\s*:\s*(\p{L}[^=]*)$/u.exec(eq[2]) : null, right = strip(tail ? tail[1] : eq ? eq[2] : m ? m[2] : s), leftName = eq ? strip(eq[1]) : m ? m[1] : '', it = item(tail ? tail[2] : own ? own[1] : /^(?:y|[a-z]\s*\([a-z]\))$/i.test(leftName) ? '' : leftName || ' ');
      p.curves.push({ label: tail || own || !/^\p{L}$/u.test(it.label) ? it.label : '', color: it.color, formula: right, shown: `${eq ? leftName : 'y'} = ${right}`, of: leftName });
    }
  }
  if (!p.curves.length) return null;
  p.curves.length = Math.min(3, p.curves.length);
  return p;
}

/** What the curves run over, and the letters nobody has explained. */
function letters(p) {
  const found = [];
  for (const c of p.curves) {
    const tree = read(c.formula, [...p.knobs, ...p.fixed].map((k) => k.label), { free: true }), go = (q) => { if (!q) return; if (q.v !== undefined && !found.includes(q.v)) found.push(q.v); [q.a, q.b, ...(q.args || [])].forEach(go); };
    go(tree);
    c.tree = tree;
  }
  const given = new Set([...p.knobs, ...p.fixed].map((k) => k.key)), open = found.filter((v) => !given.has(nameOf(v)) && !/^e$/.test(v)), over = open.find((v) => v === p.runs) || open.find((v) => v === 'x') || open.find((v) => /^(?:t|n|time|years?|q)$/i.test(v)) || open.at(-1) || 'x';
  for (const v of open) if (v !== over) p.knobs.push({ label: v, key: nameOf(v), value: 1, min: 0, max: 3 });
  if (found.includes('e') && !given.has('e')) p.fixed.push({ label: 'e', key: 'e', value: Math.E });
  p.knobs.splice(2).forEach((k) => p.fixed.push(k));
  p.over = over;
}

/** From where to where, when nobody said it. */
function reachOf(p) {
  if (p.x?.hi !== undefined) return [p.x.lo, p.x.hi];
  const at = [...p.points.map((q) => q.x), ...p.slopes.map((q) => q.x), ...p.areas.flatMap((q) => [q.lo, q.hi])], s = p.curves.map((c) => c.formula).join(' '), low = Math.min(0, ...at), top = Math.max(0, ...at);
  if (/\b(?:sin|cos|tan)\b/.test(s)) return [Math.min(0, low), Math.max(4 * Math.PI, top * 1.1)];
  if (at.length) return [low < 0 ? low * 1.4 : 0, top > 0 ? top * 1.7 : Math.max(1, -low * 0.4)];
  if (/\^\s*\d|²|³|\babs\b/.test(s)) return [-4, 4];
  return [0, 10];
}

/** Where the first two curves meet, but for the edges: that they begin together is plain to see. */
function meets(p, xs, span) {
  const out = [], lo = xs[0], hi = xs.at(-1), gap = (x) => { const u = p.curves[0].at(x), v = p.curves[1].at(x); return u === null || v === null ? null : u - v; };
  if (p.curves.length !== 2) return out;
  for (let i = 0; i < xs.length - 1 && out.length < 3; i++) {
    let u = xs[i], w = xs[i + 1], gu = gap(u);
    const gw = gap(w);
    if (gu === null || gw === null || gu * gw > 0 || (gu === 0 && i)) continue;
    for (let k = 0; k < 50; k++) { const m = (u + w) / 2, gm = gap(m); if (gm === null) break; if (gu * gm <= 0) w = m; else (u = m), (gu = gm); }
    if (Math.min(u - lo, hi - u) >= span * 0.03 && !p.points.some((q) => Math.abs(q.x - u) < span / 60)) out.push(u);
  }
  return out;
}

function plot(scene, lines, { values = {}, still = false } = {}) {
  const t = scene.theme, p = readPlot(lines);
  if (!p) return false;
  letters(p);
  const env = {}, names = [];
  for (const k of [...p.fixed, ...p.knobs]) {
    const v = Number(values[k.key]);
    if (k.max > k.min && values[k.key] !== undefined && Number.isFinite(v)) k.value = Math.max(k.min, Math.min(k.max, v));
    env[k.key] = k.value;
    names.push(k.label);
  }
  const key = nameOf(p.over), [lo, hi] = reachOf(p);
  p.curves.forEach((c, i) => { const f = compile(c.formula, [...names, p.over]); c.at = (x) => f.run({ ...env, [key]: x }); c.hue = c.color ?? (i ? i + 1 : 0); });
  const main = p.curves[0], span = hi - lo;
  // What can be pulled: the place one looks at, how far the area goes, or a finger on the curve.
  const pulled = Number(values[key]), here = (v) => (values[key] !== undefined && Number.isFinite(pulled) ? Math.max(lo, Math.min(hi, pulled)) : v);
  const mover = p.slopes[0] ? ((p.slopes[0].x = here(p.slopes[0].x)), 'slope') : p.areas[0] ? ((p.areas[0].hi = Math.max(p.areas[0].lo, here(p.areas[0].hi))), 'area') : p.points.length || p.curves.length > 1 ? '' : 'reader';
  const reader = mover === 'reader' && !still ? here(lo + span * 0.7) : null;
  // How high: outliers such as next to a pole do not press all the rest flat.
  const N = 160, xs = Array.from({ length: N + 1 }, (_, i) => lo + (span * i) / N), all = p.curves.flatMap((c) => xs.map(c.at)).filter((v) => v !== null).sort((a, b) => a - b);
  if (all.length < 12) return false;
  const q1 = all[Math.floor(all.length * 0.05)], q9 = all[Math.floor(all.length * 0.95)], far = Math.max(1e-9, q9 - q1);
  let y0 = p.y?.lo ?? (all[0] < q1 - far * 4 ? q1 - far : all[0]), y1 = p.y?.hi ?? (all.at(-1) > q9 + far * 4 ? q9 + far : all.at(-1));
  if (p.y?.lo === undefined && y0 > 0 && y0 < y1 * 0.6) y0 = 0;
  if (p.y?.hi === undefined && y1 < 0 && y1 > y0 * 0.6) y1 = 0;
  const met = meets(p, xs, span), ends = p.curves.length > 1 && !met.length && !p.points.length && !p.areas.length && !p.slopes.length;
  const marksY = ticks(y0, y1, 5), marksX = ticks(lo, hi, 8).filter((v) => v >= lo - span * 1e-6 && v <= hi + span * 1e-6), a = marksY[0], b = marksY.at(-1), stepY = marksY[1] - marksY[0], stepX = (marksX[1] ?? 1) - (marksX[0] ?? 0);
  const chips = p.curves.map((c) => ({ c, f: sum(scene, c.shown, 21, 360, t.word(c.hue)), name: c.label ? block(c.label, 200, 17, { weight: 700, lines: 1 }) : null })), chipH = Math.max(...chips.map((q) => q.f.h)) + 14, knobs = still ? [] : p.knobs, foot = (knobs.length ? 52 : 0) + (p.x?.name ? 24 : 0) + 37;
  if (chips.some((q) => q.f.cut)) return false;
  const nameY = p.y?.name ? block(p.y.name, 340, 16.4, { weight: 640, lines: 1 }) : null, gut = Math.max(26, ...marksY.map((v) => widthOf(tidy(v, { compact: true, step: stepY }), 16.4, 560))) + 14, x0 = L + gut, x1 = R - 8 - (ends ? 14 + Math.max(...p.curves.map((c) => widthOf(say(c.at(hi) ?? 0), 16, 700))) : 0), top = TOP + Math.max(chipH, nameY ? 26 : 0) + 6, base = B - foot, X = (v) => x0 + ((v - lo) / span) * (x1 - x0), Y = (v) => base - ((v - a) / (b - a)) * (base - top), kept = (v) => Math.max(top - 2, Math.min(base + 2, Y(v)));
  if (base - top < 150) return false;
  const zero = a < 0 && b > 0 ? Y(0) : base, side = lo < 0 && hi > 0 ? X(0) : x0, paper = t.world === 'maths' || t.world === 'neutral' ? t.raised : t.mix(t.paper, t.raised, 0.9);
  scene.item('sheet', {}, [rect(L - 12, top - 10, wide + 24, base - top + 44 + (p.x?.name ? 22 : 0), 16, { fill: paper, stroke: t.line, sw: 1.3 })]);
  scene.item('grid', {}, [...marksY.map((v) => path(`M${n1(x0)} ${n1(Y(v))}H${n1(x1)}`, { stroke: t.line, sw: 1.1 })), ...marksX.map((v) => path(`M${n1(X(v))} ${n1(top)}V${n1(base)}`, { stroke: t.line, sw: 1.1 })), ...marksY.map((v) => text(tidy(v, { compact: true, step: stepY }), x0 - 10, Y(v), 16.4, { a: 'end', b: 560, fill: t.soft })), ...marksX.filter((v) => Math.abs(X(v) - x0) > 4 || lo === v).map((v) => text(tidy(v, { compact: true, step: stepX }), X(v), base + 22, 16.4, { b: 560, fill: t.soft })), ...(p.x?.name ? [text(p.x.name, x1, base + 45, 16.4, { a: 'end', b: 640, fill: t.ink })] : [])]);
  scene.item('axis', { enter: 'draw' }, [path(`M${n1(x0)} ${n1(zero)}H${n1(x1)}M${n1(side)} ${n1(base)}V${n1(top)}`, { stroke: t.edge, sw: 2.2 })]);
  if (nameY) scene.item('axis:y', { x: L, y: TOP + 11 }, words(nameY, 0, 0, { a: 'start', fill: t.ink }));
  // The curve keeps the same number of points, so that it glides when it is bent.
  const draw = (c, from = lo, to = hi, n = N) => { let d = '', open = false, was = null; for (let i = 0; i <= n; i++) { const x = from + ((to - from) * i) / n, v = c.at(x), out = v === null || v < a - (b - a) * 0.004 || v > b + (b - a) * 0.004, jump = was !== null && v !== null && Math.abs(v - was) > (b - a) * 0.9; if (out && !open) { was = v; continue; } d += `${open && !jump ? 'L' : 'M'}${n1(X(x))} ${n1(kept(v ?? was ?? 0))}`; open = !out; was = v; } return d; };
  const cap = [], said = [];
  p.areas.forEach((q, i) => {
    q.lo = Math.max(lo, q.lo), q.hi = Math.min(hi, q.hi);
    const n = 60, pts = Array.from({ length: n + 1 }, (_, k) => q.lo + ((q.hi - q.lo) * k) / n).map((x) => [x, main.at(x) ?? 0]), other = p.curves[1] && /\bbetween\b/i.test(q.said) ? p.curves[1] : null, size = pts.slice(1).reduce((s, [x, v], k) => s + ((v + pts[k][1]) / 2) * (x - pts[k][0]), 0), c = t.colour(main.hue);
    scene.item(`under:${i}`, {}, [path(`M${n1(X(q.lo))} ${n1(other ? kept(other.at(q.lo) ?? 0) : Math.min(base, zero))}${pts.map(([x, v]) => `L${n1(X(x))} ${n1(kept(v))}`).join('')}${other ? pts.slice().reverse().map(([x]) => `L${n1(X(x))} ${n1(kept(other.at(x) ?? 0))}`).join('') : `L${n1(X(q.hi))} ${n1(Math.min(base, zero))}`}Z`, { fill: scene.gradient(`under${c.slice(1)}`, [[c, 0.42], [c, 0.14]], { x2: 0, y2: 1 }) }), path(`M${n1(X(q.lo))} ${n1(zero)}V${n1(kept(pts[0][1]))}M${n1(X(q.hi))} ${n1(zero)}V${n1(kept(pts[n][1]))}`, { stroke: c, sw: 2, dash: '2 6' })]);
    const mid = (q.lo + q.hi) / 2, v = main.at(mid) ?? 0;
    if (!other && q.hi > q.lo) cap.push({ x: X(mid), y: (kept(v) + zero) / 2, hue: main.hue, big: `area ${say(size)}`, said: q.said, in: true, room: X(q.hi) - X(q.lo) });
  });
  p.curves.forEach((c, i) => scene.item(`curve:${i}`, { enter: 'draw' }, [path(draw(c), { stroke: t.colour(c.hue), sw: 4 })]));
  let cx = R + 4;
  [...chips].reverse().forEach(({ c, f, name }) => {
    const w = f.w + 28 + (name ? name.w + 14 : 0);
    cx -= w;
    scene.item(`c:${c.shown}`, { x: cx, y: TOP + chipH / 2 - 6, enter: 'pop' }, [rect(0, -chipH / 2, w, chipH, Math.min(14, chipH / 2), { fill: t.tint(c.hue, 1.2), stroke: t.rim(c.hue), sw: 1.4 }), ...(name ? words(name, 14, 0, { a: 'start', fill: t.ink }) : []), ...f.els(14 + (name ? name.w + 14 : 0), (f.up - f.down) / 2)]);
    cx -= 10;
  });
  p.slopes.slice(0, 2).forEach((q, i) => {
    const h = span * 1e-4, v = main.at(q.x), up = main.at(q.x + h), dn = main.at(q.x - h);
    if (v === null || (up === null && dn === null)) return;
    const m = up !== null && dn !== null ? (up - dn) / (2 * h) : up !== null ? (up - v) / h : (v - dn) / h, c = t.good, px = X(q.x), py = kept(v), sx = (x1 - x0) / span, sy = (base - top) / (b - a), long = 170, tilt = Math.atan2(-m * sy, sx), at = (d) => [px + Math.cos(tilt) * d, py + Math.sin(tilt) * d];
    // One step along, and how far that leads up. A step that would be too small to see is a larger one.
    let dx = [1, 0.5, 2, 0.1, 5, 10, 20, 50, 100, 0.01].find((s) => s * sx > 44 && s * sx < 150 && Math.abs(m * s * sy) < (base - top) * 0.7) || 90 / sx;
    if (X(q.x + dx) > x1 - 30) dx = -dx;
    const ex = X(q.x + dx), ey = py - m * dx * sy, r = (s) => text(s, 0, 0, 16.4, { b: 700, fill: c });
    scene.item(`tangent:${i}`, { enter: 'draw' }, [path(`M${at(-long).map(n1).join(' ')}L${at(long).map(n1).join(' ')}`, { stroke: c, sw: 3 })]);
    if (Math.abs(ey - py) > 16) scene.item(`rise:${i}`, {}, [path(`M${n1(px)} ${n1(py)}H${n1(ex)}V${n1(ey)}Z`, { fill: c, o: 0.14 }), path(`M${n1(px)} ${n1(py)}H${n1(ex)}V${n1(ey)}`, { stroke: c, sw: 2.2, dash: '5 6' }), { ...r(say(Math.abs(dx))), x: n1((px + ex) / 2), y: n1(py + (ey < py ? 20 : -8)) }, { ...r(say(Math.abs(m * dx))), x: n1(ex + (dx > 0 ? 9 : -9)), y: n1((py + ey) / 2 + 5), a: dx > 0 ? 'start' : 'end' }]);
    scene.item(`p:s${i}`, { enter: 'pop' }, [circle(px, py, 7.5, { fill: c, stroke: paper, sw: 3 })]);
    cap.push({ x: px, y: py, hue: 'green', big: `slope ${say(m)}`, said: q.said, ink: c });
  });
  if (reader !== null && main.at(reader) !== null) {
    const v = main.at(reader), c = t.colour(main.hue);
    scene.item('reader', {}, [path(`M${n1(X(reader))} ${n1(zero)}V${n1(kept(v))}H${n1(side)}`, { stroke: c, sw: 2, dash: '2 6' }), circle(X(reader), kept(v), 8, { fill: c, stroke: paper, sw: 3 })]);
    cap.push({ x: X(reader), y: kept(v), hue: main.hue, big: `${p.over.length < 9 ? p.over : 'x'} = ${say(reader)}, ${/^\p{L}{1,8}$/u.test(main.of) ? main.of : 'y'} = ${say(v)}`, said: '' });
  }
  for (const [i, q] of p.points.slice(0, 5).entries()) {
    const c = p.curves.find((k) => k.at(q.x) !== null), v = c?.at(q.x);
    if (v === undefined || q.x < lo || q.x > hi || v < a || v > b) continue;
    scene.item(`p:${i}`, { enter: 'pop' }, [circle(X(q.x), kept(v), 7.5, { fill: t.colour(c.hue), stroke: paper, sw: 3 })]);
    cap.push({ x: X(q.x), y: kept(v), hue: c.hue, big: q.said ? '' : `(${say(q.x)}, ${say(v)})`, said: q.said });
  }
  met.forEach((u, i) => {
    const v = p.curves[0].at(u);
    if (v === null || v < a || v > b) return;
    scene.item(`p:x${i}`, { enter: 'pop' }, [path(`M${n1(X(u))} ${n1(base)}V${n1(kept(v))}H${n1(x0)}`, { stroke: t.edge, sw: 1.6, dash: '2 6' }), circle(X(u), kept(v), 8.5, { fill: t.solid, stroke: paper, sw: 3 })]);
    cap.push({ x: X(u), y: kept(v), hue: 0, big: `they meet at (${say(u)}, ${say(v)})`, said: '', ink: t.ink });
  });
  // Curves that never meet are told apart by where they end up.
  if (ends) {
    const all = p.curves.map((c, i) => ({ c, i, v: c.at(hi) })).filter((q) => q.v !== null && q.v >= a && q.v <= b).sort((q, r) => r.v - q.v);
    let low = -Infinity;
    for (const { c, i, v } of all) {
      const y = Math.max(low + 23, kept(v));
      low = y;
      scene.item(`p:e${i}`, { enter: 'pop' }, [circle(X(hi), kept(v), 7, { fill: t.colour(c.hue), stroke: paper, sw: 3 }), text(say(v), x1 + 14, y, 16, { a: 'start', b: 700, fill: t.word(c.hue) })]);
    }
  }
  // The words beside their points, off the curves and off each other.
  cap.forEach((q) => { q.a1 = q.big ? block(q.big, 260, 17, { weight: 720, lines: 1 }) : null; q.b1 = q.said ? block(q.said, 210, 16.4, { weight: 580, lines: 4 }) : null; q.w = Math.max(q.a1?.w || 0, q.b1?.w || 0) + 24; q.h = (q.a1?.h || 0) + (q.b1?.h || 0) + 14; });
  if (cap.some((q) => cut(q.a1, q.b1))) return false;
  const inner = cap.filter((q) => q.in && q.w < q.room - 14 && q.h < zero - q.y + 60), rest = cap.filter((q) => !inner.includes(q));
  const solid = p.curves.flatMap((c) => xs.filter((_, i) => i % 3 === 0).map((x) => [x, c.at(x)]).filter(([, v]) => v !== null && v >= a && v <= b).map(([x, v]) => ({ x: X(x) - 5, y: Y(v) - 5, w: 10, h: 10 })));
  for (const it of scene.items.filter((q) => /^(?:tangent|rise):/.test(q.id))) for (const e of it.els) if (e.t === 'text') solid.push({ x: e.x - (e.a === 'end' ? 40 : 6), y: e.y - 16, w: 46, h: 20 });
  for (const q of inner) (q.bx = q.x - q.w / 2), (q.by = Math.max(q.y - q.h / 2, Math.min(zero - q.h - 8, q.y))), solid.push({ x: q.bx, y: q.by, w: q.w, h: q.h });
  const spots = labelSpots(rest.map((q) => ({ x: q.x, y: q.y, r: 12, w: q.w, h: q.h })), { x: x0, y: top - 4, w: x1 - x0, h: base - top }, solid);
  rest.forEach((q, i) => ((q.bx = Math.max(x0, Math.min(x1 - q.w, spots[i].x))), (q.by = Math.max(top - 4, Math.min(base - q.h, spots[i].y)))));
  cap.forEach((q, i) => {
    const ink = q.ink || t.word(q.hue);
    scene.item(`t:${i}`, { x: q.bx, y: q.by, enter: 'fade' }, [...(q.in && inner.includes(q) ? [] : [...lift(t, 0, 0, q.w, q.h, 10, 0.8), rect(0, 0, q.w, q.h, 10, { fill: t.raised, stroke: t.mix(t.paper, ink, 0.5), sw: 1.3 })]), ...(q.a1 ? words(q.a1, q.w / 2, 7 + q.a1.h / 2, { fill: q.in ? t.ink : ink }) : []), ...(q.b1 ? words(q.b1, q.w / 2, q.h - 7 - q.b1.h / 2, { fill: t.ink }) : [])]);
    said.push(`t:${i}`);
  });
  if (mover && !still) {
    const at = mover === 'slope' ? p.slopes[0].x : mover === 'area' ? p.areas[0].hi : reader, auto = 10 ** Math.floor(Math.log10(span / 40));
    const it = handle(scene, { name: key, value: at, min: lo, max: hi, step: auto, x: x0, y: base, w: x1 - x0, hue: mover === 'slope' ? 'green' : main.hue });
    it.els[1].o = 0.0; // the axis is its way
    it.els[2].o = 0.55;
  }
  knobs.forEach((k, i) => {
    const w = Math.min(330, wide / knobs.length - 40), x = L + (wide - knobs.length * w - (knobs.length - 1) * 40) / 2 + i * (w + 40), y = B - 12, head = widthOf(k.label, 17, 700) + widthOf(` = ${say(k.value)}`, 17, 700) + 16, auto = 10 ** Math.floor(Math.log10((k.max - k.min) / 20));
    scene.item(`i:${k.key}`, { x, y }, [text(`${k.label} = ${say(k.value)}`, 0, 0, 17, { a: 'start', b: 700, fill: t.ink })]);
    handle(scene, { name: k.key, value: k.value, min: k.min, max: k.max, step: auto, x: x + Math.max(82, head), y, w: Math.max(90, w - Math.max(82, head)), hue: main.hue });
  });
  scene.pace = [p.curves.map((_, i) => `curve:${i}`), scene.items.filter((q) => /^(?:under|tangent|rise|p):/.test(q.id)).map((q) => q.id), said].filter((l) => l.length);
  return true;
}

module.exports = { plot, readPlot };
