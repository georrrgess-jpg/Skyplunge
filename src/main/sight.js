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
// As sharp as in version 1.3.0, whose clicks have proven themselves: smaller ones
// are cheaper, but nobody has tested yet whether he still reads and hits as well.
const LONG = 1280, LONG_LARGE = 1600; // the longer side; the second for screens with more than 2000 pixels
const LESS = 0.99, MORE = 1.04; // how far from that it may be

/** The size to send a screen at: of those close by, the one that costs least. */
function pictureSize(width, height) {
  const long = Math.max(width, height), wanted = Math.min(1, (long > 2000 ? LONG_LARGE : LONG) / long);
  let best = null;
  const consider = (scale) => {
    if (scale > 1 || scale < wanted * LESS || scale > wanted * MORE) return;
    const w = Math.round(width * scale), h = Math.round(height * scale), tokens = imageTokens(w, h);
    if (!best || tokens < best.tokens || (tokens === best.tokens && w > best.w)) best = { w, h, tokens };
  };
  consider(wanted);
  for (let n = 4; n * PATCH <= long; n++) [width, height].forEach((side) => consider((n * PATCH) / side));
  return { w: best.w, h: best.h };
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

// --- the whole picture or a part of it -----------------------------------------------
const WORTH_IT = 0.6; // parts have to be this much cheaper than the full picture
const MOST_IN_A_ROW = 4; // then a full one again, so that nothing small goes unseen for long

/**
 * Whether what changed is enough to show, or the full picture is needed.
 * @param full   tokens of the full picture
 * @param part   tokens of the changed parts
 * @param eyes   true when only the full picture will do
 * @param since  how many times in a row it has had less than a full picture
 */
const enough = ({ full, part, eyes = false, since = 0 }) => !eyes && since < MOST_IN_A_ROW && part <= full * WORTH_IT;

/**
 * A place that was read off a part in the part's own pixels, by mistake.
 * @returns { places, sound }: where that is in the full screenshot, for each part it may have been
 *   read off, and whether it is a sound place as it stands, within one of the parts
 */
function readOff(parts, x, y) {
  const within = (p, dx, dy, slack) => x - dx >= -slack && y - dy >= -slack && x - dx <= p.w + slack && y - dy <= p.h + slack;
  const others = parts.filter((p) => !within(p, p.x, p.y, 12));
  const places = others.filter((p) => within(p, RULER.left, RULER.top, 0)).map((p) => ({ x: p.x + x - RULER.left, y: p.y + y - RULER.top }));
  return { places, sound: others.length < parts.length };
}

module.exports = { LOOK, RULER, SEEN, imageTokens, textTokens, pictureSize, changes, cuts, enough, readOff };
