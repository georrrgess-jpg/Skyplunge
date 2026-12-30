'use strict';
// The circuit diagram: the board at the left, what hangs on its pins in rows to the right, plus on top and ground below, as in a
// textbook. A net that comes up in several places has a flag with its name there instead of wires across the page.
//
//   layout(circuit) => { ops, w, h }     lines, symbols and texts with their places
//   draw(circuit, { title }) => Paint    verify(circuit, layout) => what is wrong: a wire through a symbol, or other nets than in the circuit
const { Paint } = require('../shape/paint');
const { LEDS, ohms, farads } = require('./library');

const TWO = new Set(['resistor', 'capacitor', 'led', 'diode', 'button', 'ldr', 'thermistor', 'buzzer', 'motor', 'pump', 'battery']);
const HALF = 40, T = { size: 15 };
const measure = (s, bold) => new Paint(10, 10).widthOf(s, { size: 15, bold });
// A slide switch of which only the middle and one side are used is a plain switch with two ends.
const DUO = new WeakMap(), pair = (p) => TWO.has(p.type) || DUO.has(p);
const legs = (p) => DUO.get(p) || p.lib.pins.map((x) => x.n);
const value = (p) => ({ resistor: () => ohms(p.value), capacitor: () => farads(p.value), led: () => p.color, diode: () => p.name, ldr: () => 'LDR', thermistor: () => 'NTC 10k', battery: () => `${Number(p.value.toFixed(1))} V`, motor: () => 'motor', pump: () => 'pump', buzzer: () => `${p.kind || ''} buzzer`.trim() }[p.type] || (() => ''))();
const caption = (p) => (p.id.toLowerCase().includes(value(p).toLowerCase()) ? p.id : `${p.id} ${value(p)}`);

/** Moves drawn things. */
const move = (ops, dx, dy) => ops.map((o) => (o.k === 'line' ? { ...o, pts: o.pts.map(([x, y]) => [x + dx, y + dy]) } : { ...o, x: o.x + dx, y: o.y + dy, ...(o.box ? { box: [o.box[0] + dx, o.box[1] + dy, o.box[2] + dx, o.box[3] + dy] } : {}), ...(o.pins ? { pins: Object.fromEntries(Object.entries(o.pins).map(([n, [x, y]]) => [n, [x + dx, y + dy]])) } : {}) }));
const extent = (ops) => { const r = [Infinity, Infinity, -Infinity, -Infinity], add = (x, y) => { r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }; for (const o of ops) if (o.k === 'line') o.pts.forEach(([x, y]) => add(x, y)); else if (o.box) { add(o.box[0], o.box[1]); add(o.box[2], o.box[3]); } else add(o.x, o.y); return r; };

/** The drawing with wires where it comes out clean, and otherwise the plain one, in which every net has its name at each pin. */
function layout(c) {
  for (const p of c.parts) if (p.type === 'switch') { const used = p.lib.pins.map((x) => x.n).filter((n) => c.netOf.get(`${p.id}.${n}`)?.pins.length > 1); if (used.length === 2 && used.includes('2')) DUO.set(p, used); }
  const ring = loop(c);
  if (ring && !verify(c, ring).length) return ring;
  try { const l = arrange(c, false); if (!verify(c, l).length) return l; } catch (e) { if (!(e instanceof TypeError || e instanceof RangeError)) throw e; }
  return arrange(c, true);
}

/** A battery with everything in one line behind it is drawn as what it is: a closed loop. */
function loop(c) {
  if (c.board || c.parts.length < 3 || !c.parts.every(pair) || c.nets.some((n) => n.pins.length !== 2)) return null;
  const from = c.parts.find((p) => p.type === 'battery'), chain = [];
  if (!from) return null;
  for (let ref = `${from.id}.+`; ;) {
    const n = c.netOf.get(ref), to = n?.pins.find((x) => x !== ref), p = to && c.byId.get(to.split('.')[0].toLowerCase());
    if (!p) return null;
    if (p === from) break;
    const pin = to.split('.')[1], out = legs(p).find((q) => q !== pin);
    if (chain.some((x) => x.p === p)) return null;
    chain.push({ p, pin });
    ref = `${p.id}.${out}`;
  }
  return chain.length === c.parts.length - 1 ? arrange(c, false, { from, chain }) : null;
}

function arrange(c, plain, ring = null) {
  const drawn = new Set(), seen = new Set(), rail = (n) => n && n.kind !== 'signal', real = (n) => n && n.pins.length > 1, net = (p, pin) => c.netOf.get(`${p.id}.${pin}`) || null;
  if (plain) for (const n of c.nets) if (n.kind === 'signal') seen.add(n);
  const line = (...pts) => ({ k: 'line', pts }), dot = (x, y) => ({ k: 'dot', x, y });
  const text = (x, y, s, o = {}) => { const w = measure(s, o.bold), l = o.anchor === 'middle' ? x - w / 2 : o.anchor === 'end' ? x - w : x; return { k: 'text', x, y, s, ...o, box: [l, y - 13, l + w, y + 4] }; };
  // Plus and ground, and the flag with the name of a net. dir: where it points.
  const power = (n, x, y) => { const s = n.name, w = Math.max(24, measure(s, true)); return n.kind === 'gnd' ? { k: 'gnd', net: n, x, y, apart: n.apart && c.nets.filter((q) => q.kind === 'gnd').length > 1, box: [x - 16, y, x + 16, y + (n.apart ? 40 : 22)] } : { k: 'plus', net: n, x, y, box: [x - w / 2, y - 30, x + w / 2, y] }; };
  const flag = (n, x, y, dir) => { const w = measure(n.name, true) + 24; return { k: 'flag', net: n, x, y, dir, box: dir > 0 ? [x, y - 12, x + w, y + 12] : [x - w, y - 12, x, y + 12] }; };
  /** A part with two legs from (x, y) on, along a direction: r right, d down, u up. `first` is the leg at the beginning. */
  const two = (p, first, x, y, dir) => {
    drawn.add(p);
    const [a, b] = legs(p), second = first === a ? b : a, [dx, dy] = { r: [1, 0], d: [0, 1], u: [0, -1] }[dir], cx = x + dx * HALF, cy = y + dy * HALF, s = caption(p), w = measure(s, true), t = { button: 24, led: 27, motor: 24, pump: 24, buzzer: 24, ldr: dir === 'r' ? 27 : 15 }[p.type] || 15;
    const ops = [{ k: 'two', part: p, x: cx, y: cy, dir: first === a ? dir : { r: 'l', d: 'u', u: 'd' }[dir], box: dx ? [cx - 26, cy - t, cx + 26, cy + Math.min(t, 18)] : [cx - t, cy - 26, cx + t, cy + 26], pins: { [first]: [x, y], [second]: [x + dx * 80, y + dy * 80] } }];
    ops.push(dx ? text(cx, cy - t - 9, s, { anchor: 'middle', bold: true }) : text(cx + t + 8, cy + 5, s, { bold: true }));
    return { ops, w, other: net(p, second), end: [x + dx * 80, y + dy * 80] };
  };
  /** A plus above or a ground below; where the leg points the other way, a step to the right first. */
  const tie = (n, x, y, dir, far = 44) => { const s = n.kind === 'gnd' ? 1 : -1; return s === dir ? [line([x, y], [x, y + s * 10]), power(n, x, y + s * 10)] : [line([x, y], [x + far, y], [x + far, y + s * 10]), power(n, x + far, y + s * 10)]; };
  const open = (x, y) => ({ k: 'open', x, y });

  /** Draws what hangs on a net from (x, 0) to the right. `to` is the block that is wanted at the end. */
  function grow(n, x, to = null, depth = 0) {
    seen.add(n);
    const ops = [], left = n.pins.filter((r) => !r.startsWith('board.')).map((r) => { const at = r.indexOf('.'); return { p: c.byId.get(r.slice(0, at).toLowerCase()), pin: r.slice(at + 1) }; }).filter(({ p }) => !drawn.has(p));
    const far = ({ p, pin }) => net(p, legs(p).find((q) => q !== pin)), isTwo = left.filter(({ p }) => pair(p)), ends = isTwo.filter((e) => !real(far(e)) || rail(far(e))), series = isTwo.filter((e) => !ends.includes(e));
    const blocks = left.filter(({ p }) => !pair(p)), next = blocks.find(({ p }) => p === to) || (to && series.find((e) => far(e).pins.some((r) => r.startsWith(`${to.id}.`)))) || blocks.find(({ p, pin }) => p.lib.key === 'npn' ? pin === 'B' : p.lib.key === 'mosfet' ? pin === 'G' : false) || blocks.find(({ p }) => !['npn', 'mosfet'].includes(p.type)) || series.find((e) => !seen.has(far(e))) || null;
    const single = ends.length === 1 && !next && left.length === 1;
    if (single) {
      const e = ends[0], o = far(e), adv = Math.max(100, measure(caption(e.p), true) + 24), x1 = x + (adv - 80) / 2, t = two(e.p, e.pin, x1, 0, 'r');
      ops.push(line([x, 0], [x1, 0]), ...t.ops);
      if (rail(o)) { const x2 = x1 + 80 + 26; ops.push(line(t.end, [x2, 0], [x2, o.kind === 'gnd' ? 12 : -12]), power(o, x2, o.kind === 'gnd' ? 12 : -12)); return { ops, x: x2 }; }
      ops.push(open(...t.end));
      return { ops, x: x1 + 80 };
    }
    let cur = x, count = 0;
    const loose = left.filter((e) => !ends.includes(e) && e !== next), total = ends.length + (next ? 1 : 0) + (loose.length ? 1 : 0);
    const thick = (e) => ({ button: 24, led: 27, motor: 24, pump: 24, buzzer: 24 }[e.p.type] || 15), room = Math.max(0, ...ends.map(thick)) - 15; // so that the upper and the lower one stand on one line
    for (const up of [true, false]) {
      let at = cur + room;
      for (const e of ends.filter((q) => (far(q)?.kind === 'power') === up)) {
        const o = far(e); at += 34; const t0 = thick(e); if (at > cur + room + 34) at += t0 - 15;
        const s = up ? -1 : 1, t = two(e.p, e.pin, at, s * 22, up ? 'u' : 'd');
        ops.push(line([at, 0], [at, s * 22]), ...t.ops);
        if (rail(o)) ops.push(line(t.end, [at, s * 110]), power(o, at, s * 110)); else ops.push(open(...t.end));
        ops.push({ k: 'maybe', x: at, y: 0 });
        ops.push({ k: 'reach', x: at, y: 0 });
        count++;
        at += t0 + 10 + t.w;
      }
      if (up) ops.upTo = at; else cur = Math.max(ops.upTo, at);
    }
    void count; void total; void depth;
    const reach = Math.max(x, ...ops.filter((o) => o.k === 'reach').map((o) => o.x)), res = ops.filter((o) => o.k !== 'reach');
    let end = null, stop = reach;
    if (next) {
      const { p, pin } = next;
      if (pair(p)) {
        const adv = Math.max(100, measure(caption(p), true) + 24), x1 = cur + (adv - 80) / 2, t = two(p, pin, x1, 0, 'r'), more = grow(t.other, x1 + adv - (adv - 80) / 2, to, depth + 1);
        res.push(line([x, 0], [x1, 0]), ...t.ops, line(t.end, [x1 + adv - (adv - 80) / 2, 0]), ...more.ops);
        stop = x1; cur = more.x; end = more.end;
      } else if (['npn', 'mosfet'].includes(p.type) && ['B', 'G'].includes(pin)) {
        const q = transistor(p, pin, cur + 34);
        res.push(line([x, 0], [cur + 34, 0]), ...q.ops);
        stop = cur + 34; cur = q.x;
      } else { res.push(line([x, 0], [cur + 20, 0])); cur += 20; stop = cur; end = { p, pin }; }
    } else res.push(line([x, 0], [reach, 0]));
    if (loose.length && !next) { res.push(line([reach, 0], [cur + 20, 0]), flag(n, cur + 20, 0, 1)); cur += 20 + measure(n.name, true) + 24; stop = cur; }
    if (loose.length) n.flagged = true;
    // Where more than two wires meet there is a dot; the last of a row is a corner.
    return { ops: res.flatMap((o) => (o.k === 'maybe' ? (o.x < stop - 0.5 || res.filter((q) => q.k === 'maybe' && q.x === o.x).length > 1 ? [dot(o.x, 0)] : []) : [o])), x: cur, end };
  }

  function transistor(p, pin, x) {
    drawn.add(p);
    const fet = p.type === 'mosfet', [hi, lo] = fet ? ['D', 'S'] : ['C', 'E'], cx = x + 34, s = `${p.id} ${p.name || ''}`.trim(), ops = [{ k: 'transistor', part: p, x: cx, y: 0, fet, box: [cx - 24, -24, cx + 24, 24], pins: { [pin]: [x, 0], [hi]: [cx + 12, -44], [lo]: [cx + 12, 44] } }, text(cx + 32, 18, s, { bold: true })];
    let right = cx + 32 + measure(s, true);
    const low = net(p, lo), top = net(p, hi);
    if (rail(low)) { ops.push(...tie(low, cx + 12, 44, 1, 44 + measure(s, true))); if (low.kind !== 'gnd') right += 60; } else if (real(low) && seen.has(low)) { ops.push(line([cx + 12, 44], [cx + 40, 44]), flag(low, cx + 40, 44, 1)); low.flagged = true; right = Math.max(right, cx + 64 + measure(low.name, true)); } else if (real(low)) { const more = grow(low, cx + 12); ops.push(...move(more.ops, 0, 44)); right = Math.max(right, more.x); } else ops.push(open(cx + 12, 44));
    if (rail(top)) ops.push(...tie(top, cx + 12, -44, -1)); else if (real(top) && !seen.has(top)) { const more = grow(top, cx + 12); ops.push(...move(more.ops, 0, -44)); right = Math.max(right, more.x); if (more.end) { const b = block(more.end.p, [{ ...more, from: null, pin: more.end.pin, raw: true }], more.x); ops.push(...move(b.ops, 0, -44)); right = Math.max(right, b.x); } } else if (real(top)) { ops.push(line([cx + 12, -44], [cx + 40, -44]), flag(top, cx + 40, -44, 1)); top.flagged = true; right = Math.max(right, cx + 64 + measure(top.name, true)); } else ops.push(open(cx + 12, -44));
    return { ops, x: right };
  }

  /** A part with many pins. rows: what comes in at the left, the first at y = 0. */
  function block(p, rows, at) {
    drawn.add(p);
    const pins = p.lib.pins, mid = p.type === 'pot' ? 'W' : '2', isPot = ['pot', 'switch'].includes(p.type) && rows.length === 1 && rows[0].pin === mid && ['1', '3'].every((q) => rail(net(p, q))) && net(p, '1') !== net(p, '3');
    const taken = new Set(rows.map((r) => r.pin)), top = [], bottom = [], right = [], open2 = [];
    for (const { n } of pins) { const q = net(p, n); if (taken.has(n)) continue; if (!real(q)) open2.push(n); else if (q.kind === 'gnd') bottom.push(n); else if (q.kind === 'power') top.push(n); else if (seen.has(q)) rows.push({ pin: n, ops: [flag(q, at - 24, 0, -1), line([at - 24, 0], [at, 0])], x: at, label: true }) && (q.flagged = true) && taken.add(n); else right.push(n); }
    if (p.type === '74hc595') right.sort(); // Q0 has its leg on the other side
    const ops = [];
    let y = 0, prev = null;
    for (const r of rows) { const e = extent(r.ops); r.up = -e[1]; r.down = e[3]; if (prev !== null) y += Math.max(36, prev + r.up + 14); r.y = y; prev = r.down; }
    // What comes out at the right. A motor between two outputs hangs across them.
    const outs = [], pairs = [];
    for (const n of right) {
      if (outs.some((o) => o.pin === n)) continue;
      const q = net(p, n);
      if (seen.has(q)) { q.flagged = true; outs.push({ pin: n, ops: [line([0, 0], [24, 0]), flag(q, 24, 0, 1)] }); continue; }
      const load = q.pins.length === 2 && c.parts.find((d) => pair(d) && !drawn.has(d) && legs(d).some((l) => net(d, l) === q) && legs(d).some((l) => { const o = net(d, l); return o && o !== q && o.pins.length === 2 && right.some((m) => m !== n && net(p, m) === o); }));
      if (load) {
        const l1 = legs(load).find((l) => net(load, l) === q), l2 = legs(load).find((l) => l !== l1), q2 = net(load, l2), m = right.find((w) => net(p, w) === q2), t = two(load, l1, 60, 0, 'd');
        seen.add(q); seen.add(q2);
        outs.push({ pin: n, ops: [line([0, 0], [60, 0]), ...t.ops], tall: 80 }, { pin: m, ops: [line([0, 0], [60, 0])], join: true });
        pairs.push(load);
        continue;
      }
      // Several outputs that lead to one part, as to a display, run there side by side.
      const goes = (w) => { const o = net(p, w), hit = (m) => m.pins.map((x) => c.byId.get(x.split('.')[0].toLowerCase())).find((d) => d && d !== p && !drawn.has(d) && !pair(d) && !['npn', 'mosfet'].includes(d.type)); if (seen.has(o)) return null; return hit(o) || o.pins.map((x) => { const [id, pin] = x.split('.'), d = c.byId.get(id.toLowerCase()); if (!d || !pair(d) || drawn.has(d)) return null; const m = net(d, legs(d).find((l) => l !== pin)); return m && m.kind === 'signal' && m !== o && !seen.has(m) ? hit(m) : null; }).find(Boolean) || null; };
      const to = goes(n), list = (to ? right.filter((w) => !outs.some((o) => o.pin === w) && goes(w) === to) : [n]).map((w) => { const m = net(p, w); return seen.has(m) ? null : { w, ...grow(m, 20, to) }; }).filter(Boolean), into = list.filter((g) => g.end && (g.end.p === to || list.length === 1) && !drawn.has(g.end.p));
      if (into.length) {
        const rows2 = into.map((g) => ({ ...g, pin: g.end.pin })), b = block(into[0].end.p, [...rows2], Math.max(...into.map((g) => g.x)));
        outs.push({ pin: into[0].w, ops: [line([0, 0], [20, 0]), ...b.ops] });
        for (const g of rows2.slice(1)) outs.push({ pin: g.w, ops: [line([0, 0], [20, 0])], beside: true, dy: g.y });
      }
      for (const g of list) if (!into.includes(g)) { if (g.end) net(g.end.p, g.end.pin).flagged = true; outs.push({ pin: g.w, ops: [line([0, 0], [20, 0]), ...g.ops, ...(g.end ? [flag(net(g.end.p, g.end.pin), g.x, 0, 1)] : [])] }); }
    }
    let yr = 0, from = 0, low = 0; prev = null;
    for (const r of outs) { const e = extent(r.ops); if (r.beside) { r.y = from + r.dy; yr = Math.max(yr, r.y); prev = Math.max(8, low - yr); continue; } if (r.join) yr += 80; else if (prev !== null) yr += Math.max(36, prev - e[1] + 14); r.y = yr; from = yr; low = yr + e[3]; prev = r.join ? 8 : e[3]; }
    const name = p.name || p.lib.name, wide = Math.max(...pins.map(({ n }) => measure(n))), names = [p.id, name], inner = Math.max(110, (rows.length ? wide + 14 : 8) + (outs.length ? wide + 14 : 8) + Math.max(measure(name, true), measure(p.id, true)) + 16, Math.max(top.length, bottom.length) * 46 + 14);
    if (isPot) {
      ops.push({ k: 'pot', part: p, x: at + 40, y: 0, box: [at + 12, -26, at + 52, 26], pins: { [mid]: [at, 0], [net(p, '1').kind === 'gnd' ? '1' : '3']: [at + 40, 40], [net(p, '1').kind === 'gnd' ? '3' : '1']: [at + 40, -40] } }, text(at + 58, 5, (p.type === 'pot' ? `${p.id} ${ohms(p.value)}` : p.id), { bold: true }));
      for (const q of ['1', '3']) { const o = net(p, q), s = o.kind === 'gnd' ? 1 : -1; ops.push(line([at + 40, s * 40], [at + 40, s * 50]), power(o, at + 40, s * 50)); }
      return { ops: [...rows[0].ops, ...ops], x: at + 60 + measure((p.type === 'pot' ? `${p.id} ${ohms(p.value)}` : p.id), true) };
    }
    const high = Math.max(y, yr), slim = Math.max(0, (96 - high - 68) / 2), y0 = -34 - slim, y1 = high + 34 + slim, shift = (k, len) => at + inner / 2 + (k - (len - 1) / 2) * Math.max(46, Math.min(60, inner / len)), places = {};
    for (const r of rows) { ops.push(...move(r.ops, 0, r.y), ...(r.x < at ? [line([r.x, r.y], [at, r.y])] : [])); places[r.pin] = [at, r.y]; }
    for (const r of outs) { ops.push(...move(r.ops, at + inner, r.y)); places[r.pin] = [at + inner, r.y]; }
    // Several pins on one plus or ground, as with the L293D, share one symbol.
    const same = (list, sy, s) => { const by = new Map(); list.forEach((n) => { const o = net(p, n); by.set(o, [...(by.get(o) || []), n]); }); const flat = [...by.values()].flat(); flat.forEach((n, k) => { places[n] = [shift(k, flat.length), sy]; }); for (const [o, ns] of by) { const xs = ns.map((n) => places[n][0]), mid = xs[Math.floor((xs.length - 1) / 2)]; for (const q of xs) ops.push(line([q, sy], [q, sy + s * 14])); if (xs.length > 1) { ops.push(line([xs[0], sy + s * 14], [xs.at(-1), sy + s * 14])); if (xs.length > 2 || true) ops.push(dot(mid, sy + s * 14)); } ops.push(line([mid, sy + s * 14], [mid, sy + s * 24]), power(o, mid, sy + s * 24)); } return flat; };
    const tops = same(top, y0, -1), lows = same(bottom, y1, 1);
    ops.push({ k: 'block', part: p, x: at, y: y0, w: inner, h: y1 - y0, box: [at, y0, at + inner, y1], pins: places, left: rows.map((r) => r.pin), right: outs.map((r) => r.pin), top: tops, bottom: lows, names });
    return { ops, x: extent(ops)[2] };
  }

  if (ring) {
    const { from, chain } = ring, side = chain.length > 1 ? chain.pop() : null, high = 180, cell = two(from, '-', 0, high / 2 + 40, 'u'), ops = [...cell.ops, line([0, high / 2 + 40], [0, high]), line([0, high / 2 - 40], [0, 0])];
    let x = Math.max(60, cell.w - 40), last = 0;
    for (const { p, pin } of chain) { const adv = Math.max(110, measure(caption(p), true) + 40), x1 = x + (adv - 80) / 2, t = two(p, pin, x1, 0, 'r'); ops.push(line([last, 0], [x1, 0]), ...t.ops); last = x1 + 80; x += adv; }
    x += 30;
    ops.push(line([last, 0], [x, 0]));
    if (side) ops.push(...two(side.p, side.pin, x, high / 2 - 40, 'd').ops, line([x, 0], [x, high / 2 - 40]), line([x, high / 2 + 40], [x, high])); else ops.push(line([x, 0], [x, high]));
    ops.push(line([0, high], [x, high]));
    const e = extent(ops), w = Math.max(700, Math.ceil(e[2] - e[0] + 80));
    return { ops: move(ops, (w - e[2] + e[0]) / 2 - e[0], 110 - e[1]), w, h: Math.ceil(e[3] - e[1] + 150) };
  }

  // ----- rows from the board -----
  const groups = [], b = c.board, starts = [];
  if (b) for (const n of c.nets) if (n.kind === 'signal') n.pins.filter((r) => r.startsWith('board.')).forEach((r, i) => starts.push({ net: n, pin: r.slice(6), again: plain || i > 0 || n.pins.length === 1 }));
  const row = (s, to) => { const w = 90, g = grow(s.net, w, to); return { s, ops: [line([0, 0], [w, 0]), ...g.ops], x: g.x, end: g.end, name: true }; };
  const left = new Set(starts.filter((s) => !s.again)), near = (p) => starts.filter((s) => left.has(s) && s.net.pins.some((r) => { const [id, pin] = r.split('.'), q = c.byId.get(id.toLowerCase()); if (q === p) return true; if (!q || !pair(q)) return false; const o = net(q, legs(q).find((l) => l !== pin)); return o && o.kind === 'signal' && o !== s.net && o.pins.some((x) => x.startsWith(`${p.id}.`)); }));
  const pinPlace = (p, s) => { const i = legs(p).findIndex((l) => net(p, l) === s.net || s.net.pins.some((r) => { const [id, pin] = r.split('.'), q = c.byId.get(id.toLowerCase()); return q && pair(q) && net(q, legs(q).find((x) => x !== pin)) === net(p, l) && net(p, l)?.kind === 'signal'; })); return i < 0 ? 99 : i; };
  for (const s of starts) { // in the order of the board, but what goes to one part stays together
    if (!left.has(s)) continue;
    const p = c.parts.find((q) => !pair(q) && !['npn', 'mosfet'].includes(q.type) && !drawn.has(q) && near(q).includes(s));
    if (!p) { left.delete(s); const r = row(s, null); if (r.end) { const k = block(r.end.p, [{ ...r, pin: r.end.pin }], r.x); groups.push({ rows: [{ s, y: 0 }], ops: k.ops }); } else groups.push({ rows: [{ s, y: 0 }], ops: r.ops }); continue; }
    const rows = [], mine = near(p).sort((x, y) => pinPlace(p, x) - pinPlace(p, y)), extra = [];
    for (const m of mine) { left.delete(m); const r = row(m, p); if (r.end && r.end.p === p && !rows.some((q) => q.pin === r.end.pin)) rows.push({ ...r, pin: r.end.pin }); else extra.push(r); }
    if (rows.length) { const at = Math.max(...rows.map((r) => r.x)), k = block(p, rows, at); groups.push({ rows: rows.filter((r) => r.s).map((r) => ({ s: r.s, y: r.y })), ops: k.ops }); }
    for (const r of extra) { if (r.end && !drawn.has(r.end.p)) { const k = block(r.end.p, [{ ...r, pin: r.end.pin }], r.x); groups.push({ rows: [{ s: r.s, y: 0 }], ops: k.ops }); } else { if (r.end) r.s.net.flagged = true; groups.push({ rows: [{ s: r.s, y: 0 }], ops: r.ops }); } }
  }
  for (const s of starts) if (s.again) { s.net.flagged = s.net.pins.length > 1; groups.push({ rows: [{ s, y: 0 }], ops: [line([0, 0], [90, 0]), ...(s.net.pins.length > 1 ? [flag(s.net, 90, 0, 1)] : [open(90, 0)])] }); }

  // ----- the board and its rows -----
  const ops = [], places = {}, listed = [];
  let y = 0;
  const wide = b ? Math.max(170, measure(b.name, true) * 1.15 + 40 + Math.max(0, ...starts.map((s) => measure(s.pin, true)))) : 0;
  groups.forEach((g, i) => { const e = extent(g.ops); y += i ? Math.max(20, -e[1] + 16) : 0; g.rows.forEach((r) => { places[r.s.pin] = [wide, y + r.y]; listed.push([r.s, y + r.y]); }); ops.push(...move(g.ops, wide, y)); y += Math.max(20, e[3] + 16); });
  if (b) {
    const last = Math.max(0, ...Object.values(places).map((q) => q[1])), y0 = -44, y1 = last + 60, tops = [], lows = [];
    for (const n of c.nets) if (rail(n)) for (const r of n.pins.filter((q) => q.startsWith('board.'))) (n.kind === 'gnd' ? lows : tops).push([r.slice(6), n]);
    for (const [list, sy, s] of [[tops, y0, -1], [lows, y1, 1]]) list.forEach(([pin, n], k) => { const x = wide / 2 + (k - (list.length - 1) / 2) * 56; places[pin] = [x, sy]; ops.push(line([x, sy], [x, sy + s * 20]), power(n, x, sy + s * 20)); });
    ops.push({ k: 'block', board: true, x: 0, y: y0, w: wide, h: y1 - y0, box: [0, y0, wide, y1], pins: places, left: [], right: starts.map((s) => s.pin), top: tops.map((t) => t[0]), bottom: lows.map((t) => t[0]), names: [b.name], part: { id: 'board' } });
    for (const [s, ry] of listed) if (s.net.name !== s.pin && s.net.pins.length > 1) ops.push({ k: 'name', net: s.net, x: wide + 45, y: ry, box: [wide + 4, ry - 20, wide + 86, ry - 3], s: s.net.name });
  }
  // ----- what does not hang on the board: supplies, spare parts, circuits without a board -----
  const rest = [];
  const standing = (p) => { const [a, z] = legs(p), na = net(p, a), nz = net(p, z), first = na?.kind === 'gnd' || nz?.kind === 'power' ? z : a, n1 = first === a ? na : nz, t = two(p, first, 0, 0, 'd'); rest.push({ ops: [line([0, 0], [0, -14]), ...(rail(n1) ? (n1.kind === 'gnd' ? tie(n1, 0, -14, -1, -44) : [power(n1, 0, -14)]) : [open(0, -14)]), ...t.ops, line(t.end, [0, 94]), ...(rail(t.other) ? (t.other.kind === 'gnd' ? [power(t.other, 0, 94)] : [line([0, 94], [40, 94], [40, 80]), power(t.other, 40, 80)]) : [open(0, 94)])] }); };
  const chain = (p, pin, n) => { const o = net(p, legs(p).find((q) => q !== pin)), x1 = 40, adv = Math.max(100, measure(caption(p), true) + 24), t = two(p, pin, x1, 0, 'r'), g = grow(o, x1 + adv - 10), list = [...(n.kind === 'gnd' ? [line([0, 12], [0, 0], [x1, 0]), power(n, 0, 12)] : [line([0, -12], [0, 0], [x1, 0]), power(n, 0, -12)]), ...t.ops, line(t.end, [x1 + adv - 10, 0]), ...g.ops]; rest.push({ ops: g.end ? [...list, ...block(g.end.p, [{ ops: [], x: g.x, pin: g.end.pin }], g.x).ops] : list }); };
  for (const p of c.parts) if (!drawn.has(p) && pair(p) && legs(p).every((l) => !real(net(p, l)) || rail(net(p, l)))) standing(p);
  for (const p of c.parts) if (!drawn.has(p) && !pair(p) && !['npn', 'mosfet'].includes(p.type)) rest.push({ ops: block(p, [], 0).ops });
  for (let turn = 0; turn < c.parts.length; turn++) {
    const p = c.parts.find((q) => !drawn.has(q)); if (!p) break;
    const from = !plain && c.parts.filter((q) => !drawn.has(q) && pair(q)).flatMap((q) => legs(q).map((l) => [q, l])).find(([q, l]) => rail(net(q, l)) && !seen.has(net(q, legs(q).find((x) => x !== l))));
    if (from) { chain(from[0], from[1], net(...from)); continue; }
    if (pair(p)) { const [a, z] = legs(p), t = two(p, a, 0, 0, 'r'), list = [], reach = Math.max(24, t.w / 2 - 40 + 24); for (const [n, x, dir] of [[net(p, a), 0, -1], [net(p, z), 80, 1]]) { if (!real(n)) { list.push(open(x, 0)); continue; } if (rail(n)) { const s = n.kind === 'gnd' ? 1 : -1; list.push(line([x, 0], [x + dir * reach, 0], [x + dir * reach, s * 12]), power(n, x + dir * reach, s * 12)); } else { n.flagged = true; seen.add(n); list.push(line([x, 0], [x + dir * 24, 0]), flag(n, x + dir * 24, 0, dir)); } } rest.push({ ops: [...t.ops, ...list] }); } else { const g = p.type === 'mosfet' ? 'G' : 'B', n = net(p, g), q = transistor(p, g, 40); if (real(n)) n.flagged = true; rest.push({ ops: [line([0, 0], [40, 0]), ...(real(n) ? (rail(n) ? tie(n, 0, 0, n.kind === 'gnd' ? 1 : -1) : [flag(n, 0, 0, -1)]) : [open(0, 0)]), ...q.ops] }); }
  }
  // They stand in lines below, or beside when there is room.
  const main = ops.length ? extent(ops) : [0, 0, 0, 0], width = Math.max(main[2] - main[0], 900);
  let rx = main[0], ry = ops.length ? main[3] + 50 : 0, line2 = [];
  const settle = () => { const up = Math.min(0, ...line2.map((g) => g.e[1])), down = Math.max(0, ...line2.map((g) => g.e[3])); for (const g of line2) ops.push(...move(g.ops, g.x - g.e[0], ry - up)); ry += down - up + 40; line2 = []; rx = main[0]; };
  for (const g of rest) { g.e = extent(g.ops); const w = g.e[2] - g.e[0]; if (line2.length && rx + w - main[0] > width) settle(); g.x = rx; line2.push(g); rx += w + 60; }
  if (line2.length) settle();
  // A net with flags needs one at its first place too.
  for (const n of c.nets) if (n.flagged && !plain && !rail(n) && !ops.some((o) => o.k === 'name' && o.net === n)) { const at = ops.find((o) => o.pins && !o.board && Object.keys(o.pins).some((pin) => net(o.part, pin) === n) && !ops.some((f) => f.k === 'flag' && f.net === n && Object.entries(o.pins).some(([pin, q]) => net(o.part, pin) === n && Math.hypot(f.x - q[0], f.y - q[1]) < 60))); if (at) { const pin = Object.keys(at.pins).find((q) => net(at.part, q) === n), [x, py] = at.pins[pin]; ops.push({ k: 'name', net: n, x: x + 8, y: py, s: n.name, anchor: 'start', box: [x + 8, py - 20, x + 8 + measure(n.name, true), py - 3], at: [x, py] }); } }
  for (const n of c.nets) delete n.flagged;
  const e = extent(ops), pad = 40, head = 60;
  return { ops: move(ops, pad - e[0], head + pad - e[1]).map((o, i) => (ops[i].at ? { ...o, at: [ops[i].at[0] + pad - e[0], ops[i].at[1] + head + pad - e[1]] } : o)), w: Math.max(700, Math.ceil(e[2] - e[0] + 2 * pad)), h: Math.ceil(e[3] - e[1] + 2 * pad + head) };
}

const INK = '#1b2733', WIRE = '#1f7a4d';
function draw(c, { title = '', plan = null } = {}) {
  const l = plan || layout(c), size = Math.min(26, 26 * (l.w - 220) / Math.max(1, measure(title, true) * 26 / 15)), p = new Paint(l.w, l.h, { background: '#ffffff' }), S = { stroke: INK, width: 2.2 };
  if (title) { p.text(40, 42, title, { size: Math.max(15, size), bold: true, fill: '#17202c' }); p.text(l.w - 40, 42, 'Circuit diagram', { size: 15, fill: '#66707d', anchor: 'end' }); }
  const text = (x, y, s, o = {}) => p.text(x, y, s, { ...T, fill: INK, ...o });
  for (const o of l.ops) if (o.k === 'line') p.path([o.pts], { stroke: WIRE, width: 2.2, cap: 'round' });
  for (const o of l.ops) {
    const { x, y } = o;
    if (o.k === 'dot') p.circle(x, y, 4.2, { fill: WIRE });
    else if (o.k === 'text') text(x, y, o.s, { bold: o.bold, anchor: o.anchor });
    else if (o.k === 'name') p.text(x, y - 7, o.s, { size: Math.min(13, 13 * 80 / Math.max(80, p.widthOf(o.s, { size: 13, bold: true }))), bold: true, fill: '#8a4b08', anchor: o.anchor || 'middle' });
    else if (o.k === 'open') { p.line(x - 5, y - 5, x + 5, y + 5, { stroke: '#8d959e', width: 1.8 }); p.line(x - 5, y + 5, x + 5, y - 5, { stroke: '#8d959e', width: 1.8 }); } else if (o.k === 'gnd') { p.line(x, y, x, y + 6, S); for (const [k, w] of [[6, 14], [12, 9], [18, 4]]) p.line(x - w, y + k, x + w, y + k, S); if (o.apart) p.text(x, y + 36, o.net.name, { size: 13, bold: true, fill: INK, anchor: 'middle' }); } else if (o.k === 'plus') { p.line(x, y, x, y - 8, { stroke: '#b3261e', width: 2.2 }); p.line(x - 13, y - 8, x + 13, y - 8, { stroke: '#b3261e', width: 2.6 }); p.text(x, y - 15, o.net.name, { size: 15, bold: true, fill: '#b3261e', anchor: 'middle' }); } else if (o.k === 'flag') { const w = p.widthOf(o.net.name, { size: 14, bold: true }) + 20, d = o.dir; p.path([[[x, y], [x + d * 9, y - 11], [x + d * w, y - 11], [x + d * w, y + 11], [x + d * 9, y + 11]]], { fill: '#fff4dd', stroke: '#b5762a', width: 1.5, close: true }); p.text(x + d * (w + 6) / 2, y + 5, o.net.name, { size: 14, bold: true, fill: '#8a4b08', anchor: 'middle' }); } else if (o.k === 'two') {
      const turn = { r: 0, d: 90, l: 180, u: 270 }[o.dir] * Math.PI / 180, C = Math.cos(turn), Z = Math.sin(turn), at = (a, b) => [x + a * C - b * Z, y + a * Z + b * C], ln = (...pts) => p.path([pts.map(([a, b]) => at(a, b))], S), { type } = o.part, sign = (s, a, b) => { const [tx, ty] = at(a, b); p.text(tx, ty + 5, s, { size: 15, bold: true, fill: INK, anchor: 'middle' }); };
      const boxed = () => { ln([-40, 0], [-24, 0]); ln([24, 0], [40, 0]); p.path([[[-24, -9], [24, -9], [24, 9], [-24, 9]].map(([a, b]) => at(a, b))], { ...S, fill: '#ffffff', close: true }); };
      const arrow = (a1, b1, a2, b2) => { ln([a1, b1], [a2, b2]); const an = Math.atan2(b2 - b1, a2 - a1); p.path([[[a2, b2], [a2 - 7 * Math.cos(an - 0.45), b2 - 7 * Math.sin(an - 0.45)], [a2 - 7 * Math.cos(an + 0.45), b2 - 7 * Math.sin(an + 0.45)]].map(([a, b]) => at(a, b))], { fill: INK, close: true }); };
      const side = o.dir === 'l' || o.dir === 'd' ? 1 : -1; // light always goes up, or to the left where the name is at the right
      if (type === 'resistor') boxed();
      else if (type === 'ldr') { boxed(); const s = o.dir === 'u' || o.dir === 'r' ? -1 : 1; arrow(-16, s * 25, -7, s * 13); arrow(-4, s * 25, 5, s * 13); } else if (type === 'thermistor') { boxed(); ln([-20, 15], [-12, 15], [12, -15]); } else if (type === 'capacitor') { ln([-40, 0], [-5, 0]); ln([5, 0], [40, 0]); ln([-5, -14], [-5, 14]); if (o.part.polar) { p.path([[[5, -14], [10, -14], [10, 14], [5, 14]].map(([a, b]) => at(a, b))], { fill: INK, stroke: INK, width: 1.5, close: true }); sign('+', -14, side * 11); } else ln([5, -14], [5, 14]); } else if (type === 'diode' || type === 'led') {
        ln([-40, 0], [-11, 0]); ln([11, 0], [40, 0]);
        p.path([[[-11, -12], [11, 0], [-11, 12]].map(([a, b]) => at(a, b))], { ...S, fill: type === 'led' ? LEDS[o.part.color][1] : '#ffffff', close: true });
        ln([11, -12], [11, 12]);
        if (type === 'led') { const s = o.dir === 'r' ? -1 : o.dir === 'l' ? 1 : o.dir === 'd' ? 1 : -1; arrow(-2, s * 13, 6, s * 25); arrow(8, s * 13, 16, s * 25); }
      } else if (type === 'switch') { ln([-40, 0], [-16, 0]); ln([16, 0], [40, 0]); const s = o.dir === 'l' || o.dir === 'd' ? 1 : -1; ln([-16, 0], [14, s * 13]); for (const a of [-16, 16]) p.circle(...at(a, 0), 3.4, { fill: '#ffffff', stroke: INK, width: 2 }); } else if (type === 'button') { ln([-40, 0], [-16, 0]); ln([16, 0], [40, 0]); const s = o.dir === 'l' || o.dir === 'd' ? 1 : -1; p.circle(...at(-16, 0), 3.4, { fill: '#ffffff', stroke: INK, width: 2 }); p.circle(...at(16, 0), 3.4, { fill: '#ffffff', stroke: INK, width: 2 }); ln([-18, s * 9], [18, s * 9]); ln([0, s * 9], [0, s * 19]); ln([-7, s * 19], [7, s * 19]); } else if (type === 'battery') { ln([-40, 0], [-9, 0]); ln([9, 0], [40, 0]); ln([-9, -15], [-9, 15]); ln([-3, -7], [-3, 7]); ln([3, -15], [3, 15]); ln([9, -7], [9, 7]); sign('+', -20, side * 12); } else if (type === 'buzzer') { ln([-40, 0], [-18, 0]); ln([18, 0], [40, 0]); p.circle(x, y, 18, { fill: '#ffffff', ...S }); p.circle(x, y, 5, { fill: INK }); sign('+', -28, side * 11); } else { ln([-40, 0], [-20, 0]); ln([20, 0], [40, 0]); p.circle(x, y, 20, { fill: '#ffffff', ...S }); p.text(x, y + 7, type === 'pump' ? 'P' : 'M', { size: 19, bold: true, fill: INK, anchor: 'middle' }); }
    } else if (o.k === 'transistor') {
      p.circle(x, y, 24, { fill: '#ffffff', ...S });
      const L = (...pts) => p.path([pts], S);
      L([x - 34, y], [x - 9, y]);
      if (o.fet) { L([x - 9, y - 13], [x - 9, y + 13]); for (const k of [-11, 0, 11]) L([x - 3, y + k - 4], [x - 3, y + k + 4]); L([x - 3, y - 11], [x + 12, y - 11], [x + 12, y - 44]); L([x - 3, y + 11], [x + 12, y + 11], [x + 12, y + 44]); L([x - 3, y], [x + 12, y], [x + 12, y + 11]); p.path([[[x - 3, y], [x + 5, y - 4], [x + 5, y + 4]]], { fill: INK, close: true }); } else { p.line(x - 9, y - 14, x - 9, y + 14, { stroke: INK, width: 3.4 }); L([x - 9, y - 6], [x + 12, y - 19], [x + 12, y - 44]); L([x - 9, y + 6], [x + 12, y + 19], [x + 12, y + 44]); p.path([[[x + 11, y + 18.4], [x + 1, y + 17], [x + 5.5, y + 9.5]]], { fill: INK, close: true }); }
    } else if (o.k === 'pot' && o.part.type === 'switch') { p.line(x, y - 40, x, y - 16, S); p.line(x, y + 16, x, y + 40, S); p.line(x - 40, y, x - 18, y, S); p.line(x - 18, y, x - 1, y - 15, S); for (const [a, b] of [[x - 18, y], [x, y - 16], [x, y + 16]]) p.circle(a, b, 3.4, { fill: '#ffffff', stroke: INK, width: 2 }); } else if (o.k === 'pot') { const X = x; p.line(X, y - 40, X, y - 24, S); p.line(X, y + 24, X, y + 40, S); p.rect(X - 9, y - 24, 18, 48, { fill: '#ffffff', ...S }); p.line(X - 40, y, X - 12, y, S); p.path([[[X - 10, y], [X - 21, y - 6], [X - 21, y + 6]]], { fill: INK, close: true }); } else if (o.k === 'block') {
      p.rect(x, y, o.w, o.h, { r: 4, fill: o.board ? '#e8f3f4' : '#f7f3e8', ...S });
      const inside = (s) => s.replace(/^GND\.\d+$/, 'GND').replace(/_/g, ' '), wideL = o.left.length ? Math.max(...o.left.map((q) => p.widthOf(q, { size: 14 }))) + 12 : 0, wideR = o.right.length ? Math.max(...o.right.map((q) => p.widthOf(q, { size: 14 }))) + 12 : 0, cx = x + wideL + (o.w - wideL - wideR) / 2, cy = y + o.h / 2;
      for (const n of o.left) p.text(x + 8, o.pins[n][1] + 5, inside(n), { size: 14, fill: INK });
      for (const n of o.right) p.text(x + o.w - 8, o.pins[n][1] + 5, inside(n), { size: 14, fill: INK, anchor: 'end' });
      for (const n of o.top) p.text(o.pins[n][0], y + 17, inside(n), { size: 13, fill: INK, anchor: 'middle' });
      for (const n of o.bottom) p.text(o.pins[n][0], y + o.h - 8, inside(n), { size: 13, fill: INK, anchor: 'middle' });
      if (o.names.length > 1) { p.text(cx, cy - 2, o.names[0], { size: 16, bold: true, fill: INK, anchor: 'middle' }); p.text(cx, cy + 17, o.names[1], { size: 14, fill: INK, anchor: 'middle' }); } else p.text(cx, cy + 6, o.names[0], { size: 17, bold: true, fill: INK, anchor: 'middle' });
    }
  }
  return p;
}

/** Reads the nets back out of the drawing. */
function verify(c, l) {
  const up = new Map(), root = (x) => { if (!up.has(x)) up.set(x, x); let r = x; while (up.get(r) !== r) r = up.get(r); return r; }, join = (a, b) => up.set(root(a), root(b)), wrong = [], key = ([x, y]) => `${Math.round(x * 2)}|${Math.round(y * 2)}`;
  const lines = l.ops.filter((o) => o.k === 'line').flatMap((o) => o.pts.slice(1).map((q, i) => [o.pts[i], q])), on = ([x, y], [[a, b], [d, e]]) => x >= Math.min(a, d) - 0.6 && x <= Math.max(a, d) + 0.6 && y >= Math.min(b, e) - 0.6 && y <= Math.max(b, e) + 0.6;
  lines.forEach(([a, z], i) => { join(key(a), key(z)); join(key(a), `line${i}`); if (Math.abs(a[0] - z[0]) > 0.5 && Math.abs(a[1] - z[1]) > 0.5) wrong.push(`a slanting wire at ${a}`); });
  // Ends touch, and dots; two wires that merely cross are not joined.
  const points = [...lines.flat(), ...l.ops.filter((o) => o.k === 'dot').map((o) => [o.x, o.y]), ...l.ops.filter((o) => o.pins).flatMap((o) => Object.values(o.pins)), ...l.ops.filter((o) => ['gnd', 'plus', 'flag'].includes(o.k)).map((o) => [o.x, o.y])];
  for (const q of points) lines.forEach((s, i) => { if (on(q, s)) join(key(q), `line${i}`); });
  for (const o of l.ops) { if (['gnd', 'plus', 'flag'].includes(o.k)) join(key([o.x, o.y]), `net ${o.net.name}`); if (o.k === 'name') lines.forEach((s, i) => { if (on(o.at || [o.x, o.y], s)) join(`net ${o.net.name}`, `line${i}`); }); if (o.pins) for (const [pin, q] of Object.entries(o.pins)) join(`${o.part.id}.${pin}`, key(q)); }
  const owner = new Map();
  for (const n of c.nets) { if (n.pins.length < 2) continue; const roots = new Set([...n.pins, ...(up.has(`net ${n.name}`) ? [`net ${n.name}`] : [])].map(root)); if (roots.size > 1) wrong.push(`${n.name} is not one: ${n.pins.map((r) => `${r}${up.has(r) ? `→${root(r)}` : ' missing'}`).join(', ')}`); for (const r of roots) { if (owner.has(r) && owner.get(r) !== n) wrong.push(`${n.name} touches ${owner.get(r).name}`); owner.set(r, n); } }
  const solid = l.ops.filter((o) => ['two', 'transistor', 'pot', 'block', 'gnd', 'plus', 'flag', 'text', 'name'].includes(o.k)), what = (o) => o.s || o.part?.id || o.net?.name;
  for (const o of solid) for (const [a, z] of lines) { const [x0, y0, x1, y1] = o.box, m = o.k === 'name' ? 0.5 : 1.5; if (Math.max(a[0], z[0]) > x0 + m && Math.min(a[0], z[0]) < x1 - m && Math.max(a[1], z[1]) > y0 + m && Math.min(a[1], z[1]) < y1 - m) wrong.push(`a wire runs through ${o.k} ${what(o)}`); }
  for (let i = 0; i < solid.length; i++) for (let k = i + 1; k < solid.length; k++) { const p = solid[i].box, q = solid[k].box; if (p[0] < q[2] - 2 && q[0] < p[2] - 2 && p[1] < q[3] - 2 && q[1] < p[3] - 2) wrong.push(`${solid[i].k} ${what(solid[i])} lies on ${solid[k].k} ${what(solid[k])}`); }
  for (const p of c.parts) if (!l.ops.some((o) => o.part === p)) wrong.push(`${p.id} is missing`);
  return [...new Set(wrong)];
}

module.exports = { layout, draw, verify };
