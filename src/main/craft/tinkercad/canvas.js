'use strict';
// Tinkercad draws all it shows into one picture, so no hole has a name that could be pressed: it has to be hit by its
// pixel. The model sees two or three holes well and names them; from those this file works out where all others are.
// It would rather give no place than a wrong one, since a wire that ends one hole beside is hard to find later.
const { BOARDS, RAIL_ROWS, railStep, hole } = require('./boards');

const SIGHT = 2; // pixels by which a hole may be misjudged
const FINE = 8; // below this distance between two holes a click may land in the next one: at 7 it did, once in some hundred tries
const UPRIGHT = 30; // Tinkercad turns parts in steps of 30 degrees

const mul = ([a, b], [c, d]) => [a * c - b * d, a * d + b * c];
const degrees = ([a, b]) => (Math.atan2(b, a) * 180) / Math.PI;
const offStep = (deg, step) => deg - Math.round(deg / step) * step;

/** Turns, enlarges and moves so that the squares of what is left become least. pairs: [{ u: [x, y], p: [X, Y] }] */
function fitted(pairs, mirrored) {
  // The picture's y runs down, the board's up.
  const from = pairs.map(({ u }) => [u[0], mirrored ? u[1] : -u[1]]), n = pairs.length;
  const mean = (list, i) => list.reduce((s, v) => s + v[i], 0) / n;
  const f = [mean(from, 0), mean(from, 1)], t = [mean(pairs.map((q) => q.p), 0), mean(pairs.map((q) => q.p), 1)];
  let re = 0, im = 0, spread = 0;
  pairs.forEach(({ p }, i) => {
    const [x, y] = [from[i][0] - f[0], from[i][1] - f[1]], [X, Y] = [p[0] - t[0], p[1] - t[1]];
    re += x * X + y * Y;
    im += x * Y - y * X;
    spread += x * x + y * y;
  });
  if (!spread) return null;
  const c = [re / spread, im / spread];
  const put = ([x, y]) => {
    const [a, b] = mul(c, [x - f[0], (mirrored ? y : -y) - f[1]]);
    return [a + t[0], b + t[1]];
  };
  /** The other way round: which place of the board is at this pixel */
  const back = ([X, Y]) => {
    const q = c[0] ** 2 + c[1] ** 2, [a, b] = mul([X - t[0], Y - t[1]], [c[0] / q, -c[1] / q]);
    return [a + f[0], mirrored ? b + f[1] : -(b + f[1])];
  };
  const off = pairs.map(({ u, p }) => { const [x, y] = put(u); return Math.hypot(x - p[0], y - p[1]); });
  /** How far a place may be off, seen the holes were judged as well as SIGHT: more, the further it is from those that were seen. */
  const doubt = ([x, y]) => SIGHT * Math.sqrt(1 / n + ((x - f[0]) ** 2 + ((mirrored ? y : -y) - f[1]) ** 2) / spread);
  return { put, back, doubt, pitch: Math.hypot(...c), turn: degrees(c), mirrored, off, worst: Math.max(...off), rms: Math.sqrt(off.reduce((s, v) => s + v * v, 0) / n), span: Math.sqrt(spread) };
}

/** Which of the seen holes does not go with the others: the one without which all the rest fits. */
function odd(pairs, mirrored) {
  if (pairs.length < 4) return null;
  const tries = pairs.map((q, i) => ({ q, fit: fitted(pairs.filter((_, k) => k !== i), mirrored) })).filter((t) => t.fit).sort((a, b) => a.fit.worst - b.fit.worst);
  return tries[0].fit.worst < tries[0].fit.pitch / 4 && tries[1].fit.worst > 2 * tries[0].fit.worst + 1 ? tries[0].q : null;
}

const round = (p) => p.map((v) => Math.round(v));
const deg = (v) => `${Math.round(v * 10) / 10}`;

/**
 * Where a part lies. @param seen [{ name, u, p }]  @param like the fit of another part on the same canvas, which has the same size of picture
 * @returns { fit } or { trouble: what to do about it }
 */
function place(seen, { like = null, what = 'the board' } = {}) {
  if (!seen.length) return { trouble: `nothing of ${what} is known: give two or three holes far apart, such as a1=X,Y j1=X,Y a30=X,Y` };
  const spot = new Set(seen.map((s) => s.u.join()));
  if (spot.size < 2) {
    if (!like) return { trouble: `one hole does not tell how large ${what} is: give a second and a third, far from the first` };
    // Drawn on the same canvas, so as large as the other part; that it is not turned is seen in the picture.
    const [{ u, p }] = seen, k = like.pitch;
    const put = ([x, y]) => [p[0] + (x - u[0]) * k, p[1] - (y - u[1]) * k];
    return { fit: { put, back: ([X, Y]) => [u[0] + (X - p[0]) / k, u[1] - (Y - p[1]) / k], doubt: ([x, y]) => SIGHT + (SIGHT * Math.hypot(x - u[0], y - u[1])) / Math.max(1, like.span), pitch: k, turn: 0, mirrored: false, off: [0], worst: 0, rms: 0, span: 0, lent: true } };
  }
  const [o, e] = [seen[0].u, seen.find((s) => s.u.join() !== seen[0].u.join()).u];
  const line = seen.every(({ u }) => Math.abs((u[0] - o[0]) * (e[1] - o[1]) - (u[1] - o[1]) * (e[0] - o[0])) < 1e-6);
  const usual = fitted(seen, false), other = fitted(seen, true);
  // Holes in one line look the same in a mirror: then the board is taken to lie as Tinkercad draws it.
  // Two holes always fit, so there the angle tells which way round it is, as parts are turned in steps.
  const wrong = (f) => (seen.length > 2 && !line ? f.worst : Math.abs(offStep(f.turn, 90)));
  const flat = seen.every(({ u }) => u[1] === seen[0].u[1]) || seen.every(({ u }) => u[0] === seen[0].u[0]);
  const fit = flat || wrong(usual) <= wrong(other) + (seen.length > 2 ? 1 : 0) ? usual : other;
  const far = Math.max(...seen.flatMap((a) => seen.map((b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]))));
  if (fit.pitch < 1.5) return { trouble: `the holes that were given for ${what} lie on top of each other: look again`, fit };
  if (fit.worst > fit.pitch / 3) {
    const bad = odd(seen, fit.mirrored);
    return { trouble: `the holes given for ${what} do not fit together (${Math.round(fit.worst)} pixels off, holes are ${deg(fit.pitch)} apart)${bad ? `: ${bad.name} seems to be wrong` : ''}. Zoom, count again and give them anew`, fit };
  }
  if (fit.pitch < FINE) return { trouble: `the holes are only ${deg(fit.pitch)} pixels apart, too fine to hit: zoom in with the wheel over the board (scroll X Y -3) until they are 10 or more apart, then give the holes anew`, fit };
  // Two holes always fit, even when one was miscounted. Then only a strange angle gives it away.
  const lean = offStep(fit.turn, UPRIGHT);
  if ((seen.length < 3 || line) && far * Math.sin((Math.abs(lean) * Math.PI) / 180) > 5.5) return { trouble: `${what} would lie at an angle of ${deg(-fit.turn)} degrees, so one of these holes may be miscounted: give a third one, away from the line between them`, fit };
  return { fit };
}

/** The place of a rail hole, from one that was seen on that side. Its sign and where the rail begins differ, so neither is guessed for a click. */
function rail({ side, sign, n }, known, board) {
  const seen = known.filter((k) => k.side === side), rows = RAIL_ROWS[side], away = side === 't' ? 1 : -1;
  const from = seen.find((k) => k.sign === sign) || seen[0];
  if (!from) return { u: [BOARDS[board].first - 1 + railStep(n), rows[0] + away * 0.5], sure: false };
  if (from.sign === sign) return { u: [from.u[0] + railStep(n) - railStep(from.n), from.u[1]], sure: true };
  const inner = Math.abs(from.u[1] - rows[0]) < 0.35, outer = Math.abs(from.u[1] - rows[1]) < 0.35;
  return inner || outer ? { u: [from.u[0] + railStep(n) - railStep(from.n), from.u[1] + (inner ? away : -away)], sure: true } : { u: [from.u[0] + railStep(n) - railStep(from.n), from.u[1]], sure: false };
}

/**
 * Where holes are on the screen.
 * @param seen [[name, x, y]] in the pixels of the full screenshot  @param want names  @param board 'small' | 'mini' | 'full'
 * @returns { at: { name: [x, y] }, about: { name: [x, y] }, notes: [text], fits: { board, uno } }. What could not be placed well is not in `at`.
 */
function locate({ board = 'small', seen, want = [] }) {
  const notes = [], groups = { board: [], uno: [] }, rails = [], bad = [];
  for (const [name, x, y] of seen) {
    const h = hole(name, board);
    if (!h) bad.push(name);
    else if (h.rail) rails.push({ ...h.rail, name: h.name, p: [x, y] });
    else groups[h.part].push({ name: h.name, u: h.at, p: [x, y] });
  }
  if (bad.length) notes.push(`${bad.join(', ')}: no such hole on a ${BOARDS[board].called}${board === 'mini' ? ', which has no rails' : ''}.`);
  const fits = {}, troubles = {};
  for (const part of ['board', 'uno'].filter((p) => groups[p].length)) {
    const r = place(groups[part], { like: part === 'uno' ? fits.board : null, what: part === 'uno' ? 'the Uno' : 'the board' });
    if (r.trouble) troubles[part] = r.trouble;
    else fits[part] = r.fit;
  }
  if (!fits.board && fits.uno && groups.board.length === 1) { // one hole of the board is enough once the Uno is known
    const r = place(groups.board, { like: fits.uno });
    if (r.fit && !r.trouble) (fits.board = r.fit), delete troubles.board;
  }
  if (fits.board && fits.uno && !fits.uno.lent && Math.abs(fits.uno.pitch / fits.board.pitch - 1) > 0.12) {
    troubles.uno = `the Uno would be ${Math.round((100 * fits.uno.pitch) / fits.board.pitch)}% of the size of the board, so one of its pins was mistaken: give two or three of its pins again`;
    delete fits.uno;
  }
  const known = [];
  for (const r of rails) {
    if (!fits.board) continue;
    const u = fits.board.back(r.p), dist = r.side === 't' ? u[1] - 11 : -u[1];
    if (dist < 2 || dist > 5.6) notes.push(`${r.name} is not where a rail is: is it the ${r.side === 't' ? 'top' : 'bottom'} one?`);
    else known.push({ ...r, u });
  }
  const at = {}, about = {}, unsure = new Set();
  for (const name of new Set(want)) {
    const h = hole(name, board);
    if (!h) { notes.push(`${name}: no such hole.`); continue; }
    const fit = fits[h.part];
    if (!fit) { troubles[h.part] ||= h.part === 'uno' ? 'nothing of the Uno is known: give two pins far apart, such as uno.13=X,Y uno.0=X,Y uno.A5=X,Y' : place([]).trouble; continue; }
    const r = h.rail ? rail(h.rail, known, board) : { u: h.at, sure: true };
    if (!r.sure) { about[name] = round(fit.put(r.u)); unsure.add(h.rail.side); continue; }
    // Within this the click still ends in the right hole, and not in the next one.
    if (fit.doubt(r.u) > fit.pitch * 0.45) { notes.push(`${name} is too far from the holes you gave to be sure: give one that is nearer to it.`); continue; }
    at[name] = round(fit.put(r.u));
  }
  for (const s of unsure) notes.push(`For the ${s === 't' ? 'top' : 'bottom'} rails give one hole of them as well, with its sign: ${s === 't' ? '+t1' : '+b1'}=X,Y is the first hole from the left on the red line. Until then their places are only about right: zoom there, do not click.`);
  if (fits.board && groups.board.length === 2 && Object.keys(at).length) notes.push('Two holes always fit, even when one was miscounted: a third, away from the line between them, would prove it.');
  for (const t of Object.values(troubles)) notes.push(`${t[0].toUpperCase()}${t.slice(1)}.`);
  return { at, about, notes, fits };
}

/** How far to drag a part so that a leg seen at `leg` comes to lie on `to`. */
const shift = (leg, to) => [Math.round(to[0] - leg[0]), Math.round(to[1] - leg[1])];

module.exports = { fitted, place, locate, shift, FINE, SIGHT };
