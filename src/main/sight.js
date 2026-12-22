'use strict';
// How much of the screen the model needs to see. A full picture is the dearest
// part of a step, and most steps change only a corner of it.

const LOOK = { w: 384, h: 216 }; // the small grey copies that pictures are compared by; capture.js makes them
const PATCH = 32; // pictures are paid for in squares of this many pixels, also when only a sliver of one is used
const PER_PATCH = 1.2;
const SEEN = 9; // a grey dot that differs by less than this has not changed

const imageTokens = (w, h) => Math.ceil(Math.ceil(w / PATCH) * Math.ceil(h / PATCH) * PER_PATCH);
/** Close enough to decide by; test/cost-bench.js has a finer one. */
const textTokens = (text) => Math.ceil(text.length / 3.8);

// --- the size of a full picture ------------------------------------------------
const SHARPNESS = 0.65; // picture pixels for each point of the interface: a 24-point button stays 16 pixels wide
const LEAST = 1138 * 640, MOST = 1600 * 900; // OpenAI saw strong clicking at 1440x900 and 1600x900

/**
 * The size to send a screen at. What matters is how big a button ends up, so a
 * screen where Windows enlarges everything can do with fewer pixels.
 * @param points the width of the screen as Windows' own scaling sees it
 */
function pictureSize(width, height, points = width) {
  const area = width * height;
  const scale = Math.min(1, Math.max(Math.sqrt(LEAST / area), Math.min(Math.sqrt(MOST / area), (SHARPNESS * points) / width)));
  const wanted = width * scale;
  if (scale === 1) return { w: Math.round(width), h: Math.round(height) };
  // Of the sizes close by, the one that wastes least on half-used squares.
  let best = null;
  const consider = (w, h) => {
    if (w > width || Math.abs(w - wanted) > wanted * 0.04) return;
    const each = imageTokens(w, h) / (w * h);
    if (!best || each < best.each) best = { w, h, each };
  };
  for (let n = 4; n < 80; n++) {
    consider(n * PATCH, Math.round((n * PATCH * height) / width));
    consider(Math.round((n * PATCH * width) / height), n * PATCH);
  }
  return best ? { w: best.w, h: best.h } : { w: Math.round(wanted), h: Math.round(height * scale) };
}

// --- what changed ----------------------------------------------------------------
const TILE = 8, COLS = LOOK.w / TILE, ROWS = LOOK.h / TILE;
const MOST_PARTS = 3;

const around = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const size = (r) => (r.x1 - r.x0) * (r.y1 - r.y0);

/** Joins the two that fit together best until few enough are left and none overlap. */
function join(rects, most) {
  const list = [...rects];
  for (;;) {
    let best = null;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const extra = size(around(list[i], list[j])) - size(list[i]) - size(list[j]);
        if (!best || extra < best.extra) best = { i, j, extra };
      }
    }
    if (!best || (list.length <= most && best.extra > 0)) return list;
    list[best.i] = around(list[best.i], list[best.j]);
    list.splice(best.j, 1);
  }
}

/** The areas in which two grey copies differ, as parts of 1, or null when they can't be compared. */
function changes(a, b) {
  if (!a || !b || a.length !== LOOK.w * LOOK.h || b.length !== a.length) return null;
  const tiles = new Array(COLS * ROWS).fill(null);
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) <= SEEN) continue;
    const x = i % LOOK.w, y = (i / LOOK.w) | 0, t = ((y / TILE) | 0) * COLS + ((x / TILE) | 0);
    const r = tiles[t] || (tiles[t] = { x0: x, y0: y, x1: x + 1, y1: y + 1 });
    r.x0 = Math.min(r.x0, x);
    r.x1 = Math.max(r.x1, x + 1);
    r.y1 = y + 1;
  }
  // Tiles next to each other, or with one still tile in between, are one change.
  const found = [];
  for (let t = 0; t < tiles.length; t++) {
    if (!tiles[t]) continue;
    let rect = tiles[t];
    tiles[t] = null;
    for (const queue = [t]; queue.length; ) {
      const at = queue.pop(), cx = at % COLS, cy = (at / COLS) | 0;
      for (let y = Math.max(0, cy - 2); y <= Math.min(ROWS - 1, cy + 2); y++) {
        for (let x = Math.max(0, cx - 2); x <= Math.min(COLS - 1, cx + 2); x++) {
          const n = y * COLS + x;
          if (!tiles[n]) continue;
          rect = around(rect, tiles[n]);
          tiles[n] = null;
          queue.push(n);
        }
      }
    }
    found.push(rect);
  }
  const rects = found.length > 40 ? [found.reduce(around)] : join(found, MOST_PARTS);
  return rects.map((r) => ({ x: r.x0 / LOOK.w, y: r.y0 / LOOK.h, w: (r.x1 - r.x0) / LOOK.w, h: (r.y1 - r.y0) / LOOK.h }));
}

// Along the top and the left of a part run numbers, so that places in it are read off in full-screenshot pixels.
const RULER = { left: 34, top: 18 };
const MARGIN = 26; // what lies around a change tells what it belongs to
const LEAST_PART = { w: 158, h: 78 };

/** Cuts for the parts that changed, in screenshot pixels, sized so that no square is half used. */
function cuts(changed, shot) {
  const span = (from, length, least, full, ruler) => {
    const wanted = Math.max(least, length + 2 * MARGIN);
    const n = Math.min(full, Math.ceil((wanted + ruler) / PATCH) * PATCH - ruler);
    return { from: Math.round(Math.max(0, Math.min(full - n, from + length / 2 - n / 2))), n };
  };
  const rects = changed.map((c) => {
    const x = span(c.x * shot.w, c.w * shot.w, LEAST_PART.w, shot.w, RULER.left), y = span(c.y * shot.h, c.h * shot.h, LEAST_PART.h, shot.h, RULER.top);
    return { x0: x.from, y0: y.from, x1: x.from + x.n, y1: y.from + y.n };
  });
  const parts = join(rects, MOST_PARTS).map((r) => ({ x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }));
  return { parts, tokens: parts.reduce((n, p) => n + imageTokens(p.w + RULER.left, p.h + RULER.top), 0) };
}

// --- picture, part or list ----------------------------------------------------------
const WORTH_IT = 0.6; // a part or a list has to be this much cheaper than the full picture
const MOST_IN_A_ROW = 4; // then a full one again, so that nothing small goes unseen for long
const LEAST_NAMES = 5; // a page with fewer named controls draws its own, and takes eyes

/**
 * What to show the model next: 'full', 'part' (only what changed) or 'list' (the controls, in words).
 * @param full   tokens of the full picture
 * @param part   tokens of the changed parts, or null when there is nothing to compare with
 * @param list   { tokens, names } or null
 * @param eyes   true when only the full picture will do
 * @param byName the last commands went by name or keyboard, so the next will probably too
 * @param since  how many times in a row it has had less than a full picture
 */
function choose({ full, part = null, list = null, eyes = false, byName = false, since = 0 }) {
  if (eyes || since >= MOST_IN_A_ROW) return 'full';
  const most = full * WORTH_IT;
  const partly = part !== null && part <= most;
  const named = byName && list && list.names >= LEAST_NAMES && list.tokens <= most;
  if (named && !(partly && part <= list.tokens)) return 'list';
  return partly ? 'part' : 'full';
}

module.exports = { LOOK, RULER, SEEN, imageTokens, textTokens, pictureSize, changes, cuts, choose };
