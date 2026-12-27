'use strict';
// Drawing with the user's own mouse in a program such as Paint: which lines, in
// which of the program's colours, in which order, and never longer than one
// likes to watch.
const { lab } = require('./colour');

// The colours of Paint by their names, as its buttons are called.
const SWATCHES = [
  ['Black', 0, 0, 0], ['Gray-50%', 127, 127, 127], ['Dark red', 136, 0, 21], ['Red', 237, 28, 36], ['Orange', 255, 127, 39], ['Yellow', 255, 242, 0], ['Green', 34, 177, 76], ['Turquoise', 0, 162, 232], ['Indigo', 63, 72, 204], ['Purple', 163, 73, 164],
  ['White', 255, 255, 255], ['Gray-25%', 195, 195, 195], ['Brown', 185, 122, 87], ['Rose', 255, 174, 201], ['Gold', 255, 201, 14], ['Light yellow', 239, 228, 176], ['Lime', 181, 230, 29], ['Light turquoise', 153, 217, 234], ['Blue-gray', 112, 146, 190], ['Lavender', 200, 191, 231],
].map(([name, ...c]) => ({ name, rgb: c, lab: lab(...c) }));

const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** The button that comes closest; hue counts more than lightness, or everything ends up grey. */
function swatchFor(color) {
  const [l, a, b] = lab(...rgbOf(color));
  if (l < 0.4 && Math.hypot(a, b) < 0.09) return 'Black';
  const strong = Math.hypot(a, b);
  let best = null, d = Infinity;
  for (const s of SWATCHES) {
    const [L, A, B] = s.lab, own = Math.hypot(A, B);
    const e = (l - L) ** 2 + 5 * ((a - A) ** 2 + (b - B) ** 2) + (strong > 0.045 && own < 0.02 ? 0.05 : 0);
    if (e < d) (d = e), (best = s.name);
  }
  return best;
}

const length = (p) => { let n = 0; for (let i = 2; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return n; };
/** Soft bends become round, sharp corners stay. */
function rounded(p, times = 2) {
  for (; times && p.length > 4; times--) {
    const out = [p[0], p[1]], closed = Math.hypot(p[0] - p.at(-2), p[1] - p.at(-1)) < 1;
    for (let i = 2; i < p.length - 2; i += 2) {
      const [ax, ay, bx, by, cx, cy] = p.slice(i - 2, i + 4), ux = bx - ax, uy = by - ay, vx = cx - bx, vy = cy - by;
      if ((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1) < 0.3) out.push(bx, by);
      else out.push(bx - ux * 0.25, by - uy * 0.25, bx + vx * 0.25, by + vy * 0.25);
    }
    p = closed ? out.concat(out[0], out[1]) : out.concat(p.slice(-2));
  }
  return p;
}
const STEP_MS = 5.4, LIFT_MS = 130, PICK_MS = 700;
/** How long the mouse needs for a line. input.stroke goes in steps of 14 pixels and stops at every point, so close points cost as much as far ones. */
const timeFor = (to) => to.reduce((n, p, i) => (i ? n + Math.max(1, Math.ceil(Math.hypot(p.x - to[i - 1].x, p.y - to[i - 1].y) / 14)) : 0), 0) * STEP_MS + LIFT_MS;

const TOUCH = 7; // a gap that the width of the line all but covers
/**
 * Lines of one colour in the order in which a hand would draw them: on to the nearest end, and without
 * lifting where one begins as good as where the last one stopped. Every lift costs as much as a line of 25 steps.
 * @param own jobs, @param same(a, b) whether those two may change places
 */
function flowing(own, same) {
  const rest = [...own], out = [];
  let end = null;
  while (rest.length) {
    let best = 0, turn = false, near = Infinity;
    if (end) for (let i = 0; i < rest.length && same(rest[0], rest[i]); i++) for (const back of [false, true]) {
      const p = rest[i].to.at(back ? -1 : 0), d = Math.hypot(p.x - end.x, p.y - end.y);
      if (d < near - 0.5) (near = d), (best = i), (turn = back);
    }
    const [j] = rest.splice(best, 1), to = turn ? [...j.to].reverse() : j.to, was = out.at(-1);
    if (was && near <= TOUCH) (was.to = was.to.concat(near ? to : to.slice(1))), (was.ms = timeFor(was.to));
    else out.push({ to, ms: j.ms });
    end = to.at(-1);
  }
  return out;
}

/**
 * @param traced from trace.js, made with `hatch`
 * @param lines from trace.js too, of the same picture's lines alone: they become the outlines
 * @param box { x, y, w, h } of the canvas on the screen, in real pixels
 * @param share how much of the time the outlines may take before every colour has had its turn: a photo has more lines than anybody could wait for
 * @returns { steps: [{ swatch, lines: [[{ x, y }]] }], ms, left } `left` counts lines that there was no time for
 */
function plan(traced, box, { seconds = 50, most = 320, colours = true, lines: drawn = null, share = 1 } = {}) {
  const inset = 6, k = Math.min((box.w - inset * 2) / traced.width, (box.h - inset * 2) / traced.height);
  const ox = box.x + (box.w - traced.width * k) / 2, oy = box.y + (box.h - traced.height * k) / 2;
  const put = (p) => {
    const out = [];
    for (let i = 0; i < p.length; i += 2) {
      const to = { x: Math.round(Math.max(box.x + 2, Math.min(box.x + box.w - 3, ox + p[i] * k))), y: Math.round(Math.max(box.y + 2, Math.min(box.y + box.h - 3, oy + p[i + 1] * k))) }, last = out.at(-1);
      if (!last || to.x !== last.x || to.y !== last.y || p.length === 4) out.push(to); // close points stay: they make the mouse go slowly round a bend, or a paint program cuts the corner
    }
    return out;
  };
  const lines = traced.kind === 'lines', jobs = (drawn?.strokes || []).map((s, i) => ({ swatch: colours ? 'Black' : null, p: rounded(s.pts), part: 1, worth: length(s.pts), i }));
  traced.strokes.forEach((s, i) => {
    const swatch = colours ? (lines ? 'Black' : swatchFor(s.color)) : null;
    if (swatch === 'White') return; // the paper is white
    if (s.brush) return colours && jobs.push({ swatch, p: s.pts, part: 0, worth: s.solid ? 1 : s.size, i });
    if (drawn) return;
    if (lines) return jobs.push({ swatch, p: rounded(s.pts), part: 1, worth: length(s.pts), i });
    // Every shape gets its outline; the thin dark ones are the drawing's own lines.
    if (s.pts.length >= 6) jobs.push({ swatch: s.size < 0.004 && colours ? swatch : colours ? 'Black' : null, p: rounded(s.pts.concat(s.pts.slice(0, 2))), part: s.size < 0.0015 && !colours ? 9 : 1, worth: s.size, i });
  });
  // The most important come first when choosing, and find their place again when drawing.
  const chosen = [];
  let ms = 0;
  for (const j of jobs) j.ms = timeFor((j.to = put(j.p)));
  const choose = (some, until, number) => {
    for (const j of some) {
      const c = j.ms + (chosen.some((o) => o.swatch === j.swatch) ? 0 : PICK_MS);
      if (chosen.length >= number || ms + c > until * 1000) { j.over = true; continue; }
      ms += c;
      chosen.push(j);
    }
  };
  jobs.sort((a, b) => (b.part === 1) - (a.part === 1) || b.worth - a.worth);
  const outer = jobs.filter((j) => j.part === 1);
  choose(outer, seconds * share, most * share);
  choose(jobs.filter((j) => j.part !== 1), seconds, most);
  if (share < 1) choose(outer.filter((j) => j.over), seconds, most);
  // Colour first, one felt-tip after the other, larger areas before smaller; the outlines last.
  const steps = [];
  for (const part of [0, 1]) {
    const some = chosen.filter((j) => j.part === part), order = [...new Set(some.sort((a, b) => b.worth - a.worth || a.i - b.i).map((j) => j.swatch))];
    for (const swatch of order) {
      const own = some.filter((j) => j.swatch === swatch).sort((a, b) => (part || lines ? 0 : b.worth - a.worth) || a.i - b.i);
      const drawn = flowing(own, (a, b) => part || lines || b.worth >= a.worth * 0.25);
      steps.push({ swatch, outline: !!part || lines, lines: drawn.map((j) => j.to), ms: drawn.map((j) => j.ms) });
      ms += drawn.reduce((n, j) => n + j.ms, 0) - own.reduce((n, j) => n + j.ms, 0);
    }
  }
  return { steps, ms: Math.round(ms), left: jobs.length - chosen.length };
}

/** Is that really the colour, or still the one before? Told apart by hue, since a small picture of the screen mixes in the paper. */
function rightColour(rgb, swatch) {
  const from = (c) => { const v = c.map((n) => 255 - n), n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
  const want = SWATCHES.find((s) => s.name === swatch);
  if (!want) return true;
  const a = from(rgb), like = (s) => from(s.rgb).reduce((n, v, i) => n + v * a[i], 0);
  return like(want) > 0.965 || SWATCHES.every((s) => like(s) <= like(want) + 0.02);
}

const strong = (name) => { const c = SWATCHES.find((s) => s.name === name)?.rgb; return !!c && Math.max(...c) - Math.min(...c) > 85 && !/^Light/.test(name); };

/**
 * Draws the plan. Stops at once when the user takes the mouse, when another
 * window comes to the front, or when time is up.
 * @param deps stroke(points), pick(name) presses a colour, front() names the window, signal,
 *   mine() throws when the mouse is not where he left it: during a line the input layer watches, between two lines nobody else does,
 *   trust: go on although the colours do not come out right, because no other tool was to be had,
 *   seen(points) the colour that the first line of a colour left on the screen, 'nothing', or null when that cannot be told
 */
async function draw(plan, { stroke, pick, front, seen, signal, mine = () => {}, seconds = 60, trust = false, now = Date.now }) {
  const start = now(), window = front(), limit = seconds * 1000;
  let lines = 0, missing = [], last = null, cut = '', done = 0;
  // What makes it a picture is its lines, so they keep their time however slow the mouse is here.
  const kept = plan.steps.filter((s) => s.outline).reduce((n, s) => n + PICK_MS + s.ms.reduce((a, b) => a + b, 0), 0);
  // A strong colour comes first, as proof that it is a brush that draws here: the dashes around a selection are grey, and pass for black.
  const steps = [...plan.steps], first = steps.findIndex((s) => !s.outline && strong(s.swatch));
  if (seen && first > 0) steps.unshift(...steps.splice(first, 1));
  let proven = trust;
  outer: for (const { swatch, outline, lines: some, ms } of steps) {
    // A palette change is input too. Don't click a new window between
    // colour groups, even if the last stroke landed in the right place.
    if (signal?.aborted) break;
    if (front() !== window) { cut = 'window'; break; }
    const slow = () => (done > 1500 ? Math.max(1, (now() - start) / done) : 1);
    if (!outline && now() - start + (kept + PICK_MS) * slow() > limit) { cut = 'time'; continue; }
    if (swatch && swatch !== last) {
      mine();
      if (await pick(swatch)) last = swatch;
      else {
        missing.push(swatch);
        if (swatch !== 'Black') continue; // rather without this colour than in the wrong one
      }
    }
    done += PICK_MS;
    for (const [i, p] of some.entries()) {
      if (signal?.aborted) break outer;
      if (now() - start > limit * (outline ? 1.2 : 1)) { cut = 'time'; break outer; }
      if (!outline && now() - start + (kept + ms[i]) * slow() > limit) { cut = 'time'; break; }
      if (front() !== window) { cut = 'window'; break outer; }
      mine();
      await stroke(p, signal);
      done += ms[i];
      lines++;
      if (i || !seen) continue;
      // A look at the first line of each colour: nothing there means that it is not a brush that he holds.
      const mark = await seen(p);
      mine();
      if (front() !== window) { cut = 'window'; break outer; }
      if (mark === 'nothing' && !/^Light|^White/.test(swatch || '')) { cut = 'nothing'; lines--; break outer; }
      if (!Array.isArray(mark) || !swatch) continue;
      if (rightColour(mark, swatch)) { proven ||= strong(swatch); continue; }
      if (!(await pick(swatch))) continue;
      await stroke(p, signal);
      if (proven || !strong(swatch)) continue;
      const again = await seen(p);
      mine();
      if (again === 'nothing' || (Array.isArray(again) && !rightColour(again, swatch))) { cut = 'tool'; lines--; break outer; }
      proven = true;
    }
  }
  return { lines, missing, cut, ms: now() - start };
}

/** A photo's soft colours, strengthened: Paint has only twenty, and next to those every shadow would come out grey. */
function vivid({ width, height, data }) {
  const out = Uint8ClampedArray.from(data);
  for (let i = 0; i < out.length; i += 4) {
    const m = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2], light = 255 * (m / 255) ** 0.88;
    for (let c = 0; c < 3; c++) out[i + c] = light + (data[i + c] - m) * 1.5;
  }
  return { width, height, data: out };
}

// For trace.js, so that the areas of a picture are cut out in these colours from the start.
const INKS = SWATCHES.map((s) => s.lab);

module.exports = { INKS, vivid, plan, draw, rightColour, swatchFor, SWATCHES };
