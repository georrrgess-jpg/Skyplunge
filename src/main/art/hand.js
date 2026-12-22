'use strict';
// Drawing with the user's own mouse in a program such as Paint: which lines, in
// which of the program's colours, in which order, and never longer than one
// likes to watch.
const { lab } = require('./colour');

// The colours of Paint by their names, as its buttons are called.
const SWATCHES = [
  ['Black', 0, 0, 0], ['Gray-50%', 127, 127, 127], ['Dark red', 136, 0, 21], ['Red', 237, 28, 36], ['Orange', 255, 127, 39], ['Yellow', 255, 242, 0], ['Green', 34, 177, 76], ['Turquoise', 0, 162, 232], ['Indigo', 63, 72, 204], ['Purple', 163, 73, 164],
  ['White', 255, 255, 255], ['Gray-25%', 195, 195, 195], ['Brown', 185, 122, 87], ['Rose', 255, 174, 201], ['Gold', 255, 201, 14], ['Light yellow', 239, 228, 176], ['Lime', 181, 230, 29], ['Light turquoise', 153, 217, 234], ['Blue-gray', 112, 146, 190], ['Lavender', 200, 191, 231],
].map(([name, ...c]) => ({ name, lab: lab(...c) }));

const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** The button that comes closest; hue counts more than lightness, or everything ends up grey. */
function swatchFor(color) {
  const [l, a, b] = lab(...rgbOf(color)), strong = Math.hypot(a, b);
  let best = null, d = Infinity;
  for (const s of SWATCHES) {
    const [L, A, B] = s.lab, own = Math.hypot(A, B);
    const e = (l - L) ** 2 + 5 * ((a - A) ** 2 + (b - B) ** 2) + (strong > 0.045 && own < 0.02 ? 0.05 : 0);
    if (e < d) (d = e), (best = s.name);
  }
  return best;
}

const length = (p) => { let n = 0; for (let i = 2; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return n; };
const PX_A_SECOND = 2600, LIFT_MS = 130, PICK_MS = 700;

/**
 * @param traced from trace.js, made with `hatch`
 * @param box { x, y, w, h } of the canvas on the screen, in real pixels
 * @returns { steps: [{ swatch, lines: [[{ x, y }]] }], ms, left } `left` counts lines that there was no time for
 */
function plan(traced, box, { seconds = 50, most = 320, colours = true } = {}) {
  const inset = 6, k = Math.min((box.w - inset * 2) / traced.width, (box.h - inset * 2) / traced.height);
  const ox = box.x + (box.w - traced.width * k) / 2, oy = box.y + (box.h - traced.height * k) / 2;
  const put = (p) => {
    const out = [];
    for (let i = 0; i < p.length; i += 2) out.push({ x: Math.round(Math.max(box.x + 2, Math.min(box.x + box.w - 3, ox + p[i] * k))), y: Math.round(Math.max(box.y + 2, Math.min(box.y + box.h - 3, oy + p[i + 1] * k))) });
    return out;
  };
  const cost = (p) => (length(p) * k) / PX_A_SECOND * 1000 + LIFT_MS;
  const lines = traced.kind === 'lines', jobs = [];
  traced.strokes.forEach((s, i) => {
    const swatch = colours ? (lines ? 'Black' : swatchFor(s.color)) : null;
    if (swatch === 'White') return; // the paper is white
    if (s.brush) return colours && jobs.push({ swatch, p: s.pts, part: 0, worth: s.size, i });
    if (lines) return jobs.push({ swatch, p: s.pts, part: 1, worth: length(s.pts), i });
    // Every shape gets its outline; the thin dark ones are the drawing's own lines.
    if (s.pts.length >= 6) jobs.push({ swatch: s.size < 0.004 && colours ? swatch : colours ? 'Black' : null, p: s.pts.concat(s.pts.slice(0, 2)), part: s.size < 0.0015 && !colours ? 9 : 1, worth: s.size, i });
  });
  // The most important come first when choosing, and find their place again when drawing.
  const chosen = [];
  let ms = 0;
  for (const j of jobs.sort((a, b) => (b.part === 1) - (a.part === 1) || b.worth - a.worth)) {
    const c = cost(j.p) + (chosen.some((o) => o.swatch === j.swatch) ? 0 : PICK_MS);
    if (chosen.length >= most || ms + c > seconds * 1000) continue;
    ms += c;
    chosen.push(j);
  }
  // Colour first, one felt-tip after the other, larger areas before smaller; the outlines last.
  const steps = [];
  for (const part of [0, 1]) {
    const some = chosen.filter((j) => j.part === part), order = [...new Set(some.sort((a, b) => b.worth - a.worth || a.i - b.i).map((j) => j.swatch))];
    for (const swatch of order) {
      const own = some.filter((j) => j.swatch === swatch).sort((a, b) => (part || lines ? 0 : b.worth - a.worth) || a.i - b.i);
      steps.push({ swatch, lines: own.map((j) => put(j.p)) });
    }
  }
  return { steps, ms: Math.round(ms), left: jobs.length - chosen.length };
}

/**
 * Draws the plan. Stops at once when the user takes the mouse (the input layer
 * throws then), when another window comes to the front, or when time is up.
 * @param deps stroke(points), pick(name) presses a colour, front() names the window, signal
 */
async function draw(plan, { stroke, pick, front, signal, seconds = 60, now = Date.now }) {
  const start = now(), window = front();
  let lines = 0, missing = [], last = null, cut = '';
  outer: for (const { swatch, lines: some } of plan.steps) {
    if (swatch && swatch !== last) {
      if (await pick(swatch)) last = swatch;
      else {
        missing.push(swatch);
        if (swatch !== 'Black') continue; // rather without this colour than in the wrong one
      }
    }
    for (const p of some) {
      if (signal?.aborted) break outer;
      if (now() - start > seconds * 1000) { cut = 'time'; break outer; }
      if (front() !== window) { cut = 'window'; break outer; }
      await stroke(p, signal);
      lines++;
    }
  }
  return { lines, missing, cut, ms: now() - start };
}

module.exports = { plan, draw, swatchFor, SWATCHES };
