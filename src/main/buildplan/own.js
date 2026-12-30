'use strict';
// A plan for something that Bob does not know by heart. The model says which pieces go where; everything else is worked out
// here from their places: whether each touches the next, which one is screwed through which, what to buy and how to saw it.
// What is a little wrong is put right without asking anybody; only what is far off is asked about once more.
const { Bench, touch, roomOf } = require('./bench');
const { turnBy } = require('../holo/measure');

const AX = 'xyz', LIES = new Set(['xyz', 'xzy', 'yxz', 'yzx', 'zxy', 'zyx']), MOST = 60;
const SLIP = 14, DEEP = 26; // how far two pieces may miss or run into each other and still be put right here, in mm

const BRIEF = (inches) => `You plan things made of wood for a beginner with a saw and a drill. Reply with one JSON object:
{"title":"Dog house","about":"one short sentence","outside":true,"steps":[{"title":"three or four words","text":"what to do, one to three short plain sentences"}],"parts":[{"name":"Side","step":1,"l":600,"w":400,"t":18,"lie":"zyx","at":[-300,220,0]}],"tools":["only what goes beyond saw, drill, clamps"],"safety":["one or two short lines"],"notes":["what has to be known, one or two short lines"]}
All numbers are millimetres. x goes to the right, y up from the floor (the lowest piece rests at y 0), z to the front; the thing stands round x 0, z 0. l is the length along the grain, w the width, t the thickness. lie says which way length, width and thickness go: "xzy" lies flat and runs to the right, "yzx" stands up as a side, "xyz" stands on edge and runs to the right. at is the MIDDLE of the piece. Every pair of pieces that is fixed together touches exactly: work out each place from the sizes of its neighbours, and never let two run through each other. One entry for each single piece, also when there are two alike.
Boards are ${inches ? '19' : '18'} thick; posts and beams are ${inches ? '38 x 38, 38 x 89, 89 x 89 or 38 x 140' : '45 x 45, 70 x 70, 45 x 95 or 45 x 145'}; slats are ${inches ? '19 x 38, 19 x 89 or 19 x 140' : '18 x 45, 18 x 95 or 18 x 145'}. Only straight cuts; a sloped roof may be a piece with "turn":[degrees round x, y, z]. Between 4 and 40 pieces, 3 to 8 steps, in the order in which one builds. Sensible for its use: strong legs, a seat at 450, a door that a dog of that size fits through.`;

const num = (v, lo, hi) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, Number(v))) : null);
const line = (v, n = 220) => String(v ?? '').replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

/** What came back, as pieces that can be worked with. @returns { title, …, parts, steps } or null when it is no plan at all */
function read(got) {
  if (!Array.isArray(got?.parts) || !Array.isArray(got?.steps)) return null;
  const steps = got.steps.slice(0, 12).map((s) => ({ title: line(s?.title, 60), text: line(s?.text, 420) })).filter((s) => s.title || s.text), parts = [];
  for (const p of got.parts.slice(0, MOST)) {
    let [l, w, t] = ['l', 'w', 't'].map((k) => num(p?.[k], 3, 6000)), lie = String(p?.lie || '').toLowerCase();
    const at = Array.isArray(p?.at) ? p.at.slice(0, 3).map((v) => num(v, -6000, 6000)) : [];
    if (!l || !w || !t || at.length < 3 || at.some((v) => v === null)) continue;
    if (!LIES.has(lie)) lie = 'xzy';
    if (t > w) ([w, t] = [t, w]), (lie = lie[0] + lie[2] + lie[1]); // the thickness is the smallest of the three
    if (w > l && t > 30) ([l, w] = [w, l]), (lie = lie[1] + lie[0] + lie[2]); // a beam is as long as it is long; a board may well be wider than long
    const turn = Array.isArray(p.turn) && p.turn.some((v) => Math.abs(Number(v)) > 0.4) ? [0, 1, 2].map((i) => num(p.turn[i], -180, 180) || 0) : null;
    parts.push({ name: line(p.name, 40) || 'Piece', step: Math.max(0, Math.min(steps.length - 1, (Math.round(num(p.step, 1, 99) || 1)) - 1)), l, w, t, lie, at, turn });
  }
  if (parts.length < 2 || !steps.length) return null;
  const list = (v) => (Array.isArray(v) ? v : []).slice(0, 4).map((x) => line(x, 160)).filter(Boolean);
  return { title: line(got.title, 48) || 'Building plan', about: line(got.about, 140), outside: !!got.outside, steps, parts, tools: list(got.tools), safety: list(got.safety), notes: list(got.notes) };
}

/** Boards and beams come in certain thicknesses: the one that is nearest. */
function snap(p, sizes) {
  const kinds = [[sizes.board, 'board'], [sizes.thin, 'thin'], ...[sizes.small, sizes.batten, sizes.beam, sizes.post, ...sizes.planks].map((s) => [Math.min(...s), 'stick', s])];
  const fits = kinds.filter(([t]) => Math.abs(t - p.t) <= Math.max(3, t * 0.12)), size = [0, 0, 0];
  if (fits.length) {
    // A slat is as wide as they are sold, if one is nearly so; else it is sawn from a board.
    const stick = fits.find(([, , s]) => s && Math.abs(Math.max(...s) - p.w) <= Math.max(3, Math.max(...s) * 0.05));
    if (stick) Object.assign(p, { t: stick[0], w: Math.max(...stick[2]), stock: 'stick' });
    else Object.assign(p, { t: fits.sort((a, b) => Math.abs(a[0] - p.t) - Math.abs(b[0] - p.t))[0][0], stock: fits.some(([, k]) => k === 'thin') && p.t < 10 ? 'thin' : p.t > 30 ? 'stick' : 'board' });
  } else p.stock = p.t > 30 ? 'stick' : p.t < 10 ? 'thin' : 'board';
  [p.l, p.w, p.t].forEach((v, i) => (size[AX.indexOf(p.lie[i])] = v));
  return Object.assign(p, { size });
}

/** How two rooms lie to each other: on each axis how far they overlap, less than nothing for a gap */
const over = (a, b) => [0, 1, 2].map((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]));
const setSize = (p, k, v) => { p.size[k] = v; p[['l', 'w', 't'][p.lie.indexOf(AX[k])]] = v; };

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Which way the three sides of a piece go, also when it leans */
const axesOf = (p) => { const m = turnBy(p.turn || [0, 0, 0]); return [0, 1, 2].map((k) => m.map((row) => row[k])); };
/** How far two pieces are from each other, leaning ones too: less than nothing is how deep they are in each other. */
function apart(a, b) {
  const [p, q] = [axesOf(a), axesOf(b)], way = [0, 1, 2].map((k) => b.at[k] - a.at[k]), half = (x, axes, n) => axes.reduce((s, v, k) => s + (x.size[k] / 2) * Math.abs(dot(v, n)), 0);
  let far = -Infinity;
  for (const n of [...p, ...q, ...p.flatMap((u) => q.map((v) => cross(u, v)))]) {
    const long = Math.hypot(...n);
    if (long > 0.01) far = Math.max(far, (Math.abs(dot(way, n)) - half(a, p, n) - half(b, q, n)) / long);
  }
  return far;
}
const cornersOf = (p) => { const m = axesOf(p); return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [0, 1, 2].map((k) => p.at[k] + (m[0][k] * x * p.size[0] + m[1][k] * y * p.size[1] + m[2][k] * z * p.size[2]) / 2)))); };
/** The outline round some points on the floor, as [x, z] */
function outline(points) {
  const all = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turns = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const side = (list) => list.reduce((out, p) => { while (out.length > 1 && turns(out.at(-2), out.at(-1), p) <= 0) out.pop(); out.push(p); return out; }, []);
  return [...side(all).slice(0, -1), ...side([...all].reverse()).slice(0, -1)];
}
/** What is held by a wall, a tree or the ground, or leans on something, needs no feet of its own. */
const HELD = /\b(?:(?:on|to|against|from) (?:the|a|an|your) (?:wall|tree|post|fence|door|ceiling|house|branch)|into the (?:wall|ground)|wall[- ]?(?:mounted|shel(?:f|ves)|rack)|hang(?:s|ing)?|hung|swing|gate|fence|railing|trellis|head ?board|peg ?board|ladder|ramp|easel|deck(?:ing)?|lean(?:s|ing)?|frame)\b/i;
// In the steps "the wall" is as a rule one of the dog house, so there it has to be the whole thing that is fixed.
const FIXED = /\b(?:hang|mount|fix|screw|hold|anchor|fasten|lean|bolt) (?:it|the (?:whole|finished|\w+ ?(?:rack|shelf|cabinet|box))(?: thing)?) (?:up\b|(?:on|to|against|from|into) (?:the|a|your) (?:wall|tree|ceiling|ground))/i;
/**
 * What would fall over or break off, in words: its weight has to lie above its feet, and a long piece has to be held by more than its end.
 * @param made what read() gave, for what is said about where it goes
 */
function unsteady(parts, made) {
  const wrong = [], bulk = (p) => p.size[0] * p.size[1] * p.size[2], all = parts.reduce((s, p) => s + bulk(p), 0), feet = parts.flatMap(cornersOf).filter((c) => c[1] < 2).map((c) => [c[0], c[2]]);
  const fixed = HELD.test([made?.title, made?.about, ...(made?.notes || [])].join('. ')) || (made?.steps || []).some((s) => FIXED.test(`${s.title}. ${s.text}`));
  if (!fixed && feet.length > 2) {
    const mid = [0, 1, 2].map((k) => parts.reduce((s, p) => s + p.at[k] * bulk(p), 0) / all), round = outline(feet), room = Math.min(...round.map((a, i) => { const b = round[(i + 1) % round.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]); return long ? ((b[0] - a[0]) * (mid[2] - a[1]) - (b[1] - a[1]) * (mid[0] - a[0])) / long : Infinity; }));
    // Less than two degrees from falling is no better than falling.
    if (!(room > mid[1] * 0.035)) wrong.push(room < 0 ? `it would tip over: its weight is ${Math.round(-room)} mm outside of its feet` : 'it would tip over at a touch: its feet are too close together for its height');
  }
  for (const p of parts) {
    if (p.turn || roomOf(p).min[1] < 1) continue;
    // What misses it by a hair holds it too, once it is screwed on.
    const mine = roomOf(p), by = parts.filter((q) => q !== p && (q.turn ? apart(p, q) < DEEP : over(mine, roomOf(q)).every((v) => v > -SLIP))).map((q) => { const r = roomOf(q); return { turned: !!q.turn, min: r.min.map((v, k) => Math.max(v, mine.min[k])), max: r.max.map((v, k) => Math.min(v, mine.max[k])) }; });
    if (!by.length || by.some((t) => t.turned)) continue;
    const lo = [0, 1, 2].map((k) => Math.min(...by.map((t) => t.min[k]))), hi = [0, 1, 2].map((k) => Math.max(...by.map((t) => t.max[k]))), out = Math.hypot(...[0, 2].map((k) => Math.max(0, lo[k] - p.at[k], p.at[k] - hi[k])));
    if (out > Math.max(200, (hi[1] - lo[1]) * 8)) wrong.push(`${p.name} is held at one end only and would break off`);
  }
  return wrong;
}

/**
 * Puts right what is a little wrong: gaps are closed, pieces that run into each other are cut back, the lowest rests on the floor.
 * @param made what read() gave: whether it hangs on a wall is said there  @returns what is still wrong, in words for whoever wrote it
 */
function mend(parts, made = null) {
  const wrong = [];
  // Written twice in the same place
  for (let i = parts.length - 1; i > 0; i--) if (parts.slice(0, i).some((q) => q.name === parts[i].name && q.at.every((v, k) => Math.abs(v - parts[i].at[k]) < 2) && q.size.every((v, k) => Math.abs(v - parts[i].size[k]) < 2))) parts.splice(i, 1);
  for (let round = 0; round < 4; round++) {
    let moved = false;
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i], b = parts[j];
      if (a.turn || b.turn) continue;
      const [p, q] = [roomOf(a), roomOf(b)], o = over(p, q);
      if (o.some((v) => v <= 0.6)) continue;
      // They run into each other: the one that ends there is cut back, where it goes in least.
      const k = o.indexOf(Math.min(...o)), deep = o[k];
      if (deep > DEEP) continue;
      const cut = [a, b].find((x) => x.lie[2] !== AX[k] && x.size[k] - deep > 20) || null, one = cut || b, other = one === a ? b : a, way = Math.sign(one.at[k] - other.at[k]) || 1;
      if (cut) setSize(one, k, one.size[k] - deep), (one.at[k] += (way * deep) / 2);
      else one.at[k] += way * deep;
      moved = true;
    }
    // Those that hang in the air by a little move to what is nearest.
    const low = Math.min(...parts.map((p) => roomOf(p).min[1]));
    if (Math.abs(low) > 0.6) for (const p of parts) p.at[1] -= low;
    const held = standing(parts);
    for (const p of parts) {
      if (held.has(p)) continue;
      const near = [...held].map((q) => { const o = over(roomOf(p), roomOf(q)), gaps = o.map((v, k) => [v, k]).filter(([v]) => v < 0.6); return gaps.length === 1 ? { q, k: gaps[0][1], far: -gaps[0][0] } : null; }).filter(Boolean).sort((x, y) => x.far - y.far)[0];
      if (!near || near.far > SLIP) continue;
      const { q, k, far } = near, way = Math.sign(q.at[k] - p.at[k]);
      if (p.lie[2] !== AX[k] && far < 8) setSize(p, k, p.size[k] + far), (p.at[k] += (way * far) / 2); // a little longer
      else p.at[k] += way * far;
      held.add(p);
      moved = true;
    }
    if (!moved) break;
  }
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => {
    // Where a sloped roof lies on a wall or a leg stands at a slant, a corner goes into it. That is sawn off, and no mistake.
    const deep = a.turn || b.turn ? -apart(a, b) : Math.min(...over(roomOf(a), roomOf(b)));
    if (deep > (a.turn || b.turn ? 60 : 1)) wrong.push(`${b.name} runs ${Math.round(deep)} mm into ${a.name}`);
  }));
  const held = standing(parts);
  for (const p of parts) if (!held.has(p)) wrong.push(`${p.name} at [${p.at.map(Math.round)}] touches nothing`);
  // Only what holds together can fall over as a whole.
  return wrong.length ? wrong : unsteady(parts, made);
}
/** What stands on the floor, and all that is fixed to it. */
function standing(parts) {
  const held = new Set(parts.filter((p) => roomOf(p).min[1] < 1)), meets = (a, b) => (a.turn || b.turn ? apart(a, b) < DEEP : !!touch(a, b));
  for (let more = true; more;) {
    more = false;
    for (const p of parts) if (!held.has(p) && [...held].some((q) => meets(p, q))) held.add(p), (more = true);
  }
  return held;
}

/** @param made what read() gave, mended  @param o { wood, kind }  @returns a plan like those of pieces.js */
function toPlan(made, o) {
  const b = new Bench({ ...o }), here = [];
  made.steps.forEach((s, i) => {
    b.step(s.title || `Step ${i + 1}`, s.text);
    for (const q of made.parts.filter((p) => p.step === i)) {
      const mid = q.at, from = [0, 0, 0], k = Math.abs(mid[1]) > 0 && q.lie[2] === 'y' ? 1 : [0, 2].sort((x, y) => Math.abs(mid[y]) - Math.abs(mid[x]))[0];
      from[k] = k === 1 ? 1 : Math.sign(mid[k]) || 1;
      const p = b.piece(q.name, { long: q.l, wide: q.w, thick: q.t, lie: q.lie, at: q.at, stock: q.stock, from, turn: q.turn });
      for (const w of here) {
        const t = touch(p, w);
        if (!t || w.stock === 'bought') continue;
        const axis = AX[t.k], [flat, into] = p.lie[2] === axis ? [p, w] : w.lie[2] === axis ? [w, p] : [null, null];
        if (flat) b.join(flat, into, flat.stock === 'thin' ? 'nail' : 'screw');
        else b.join(p.lie[0] === axis ? p : w, p.lie[0] === axis ? w : p, 'pocket', { n: Math.min(2, Math.ceil(Math.min(p.w, w.w) / 40)) });
      }
      here.push(p);
    }
  });
  const rooms = b.parts.map(roomOf), size = [0, 1, 2].map((k) => Math.max(...rooms.map((r) => r.max[k])) - Math.min(...rooms.map((r) => r.min[k])));
  return Object.assign(b.finish({ id: 'own', title: made.title, about: made.about, size, outside: made.outside, tools: made.tools, safety: [...made.safety, 'Wear safety glasses, and unplug a saw before you change its blade.'], notes: made.notes }), { what: 'own', known: false, kept: [], made, order: 'wdh' });
}

/**
 * Makes it wider, higher or deeper without the model: it is cut where only long pieces cross, those get longer, and what lies
 * beyond moves along. So everything still touches. @returns the parts anew, or null when there is no such place
 */
function stretch(parts, k, by) {
  const rooms = parts.map(roomOf), lo = Math.min(...rooms.map((r) => r.min[k])), hi = Math.max(...rooms.map((r) => r.max[k])), marks = [...new Set(rooms.flatMap((r) => [r.min[k], r.max[k]]))].sort((a, b) => a - b), best = [];
  for (let i = 1; i < marks.length; i++) {
    const c = (marks[i - 1] + marks[i]) / 2, over_ = parts.filter((p, n) => rooms[n].min[k] < c && rooms[n].max[k] > c);
    if (marks[i] - marks[i - 1] < 2 || !over_.length || over_.some((p) => p.turn || p.lie[2] === AX[k] || p.size[k] + by < 40)) continue;
    best.push([marks[i] - marks[i - 1] - Math.abs(c - (lo + hi) / 2) * 0.3, c]);
  }
  if (!best.length) return null;
  const c = best.sort((a, b) => b[0] - a[0])[0][1], out = parts.map((p, n) => {
    const q = { ...p, at: [...p.at], size: [...p.size] };
    if (rooms[n].min[k] < c && rooms[n].max[k] > c) setSize(q, k, q.size[k] + by), (q.at[k] += by / 2);
    else if (rooms[n].min[k] >= c) q.at[k] += by;
    return q;
  });
  if (k !== 1) for (const q of out) q.at[k] -= by / 2; // it stays in the middle
  return out;
}

module.exports = { BRIEF, read, snap, mend, toPlan, stretch, standing, apart };
