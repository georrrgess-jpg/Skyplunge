'use strict';
// Whether a browser is still fetching the page that was just asked for. It tells nobody, but as long as it does, a
// wheel turns in the tab while the old page stands still below. Both can be told from the small grey copies of the
// screen. Without this, a click on a link seems to be over at once: the link looks different, and nothing moves.
const { sleep } = require('./input');

const COLS = 384; // of a grey copy, see look() in capture.js
const TABS = 44, BARS = 100, FOOT = 32; // the row of tabs, all that is above the page, and the corner where a browser writes where a link goes
const EDGE = 10; // the frame of the window
const MORE_BARS = 160; // with bookmarks and a message of the browser, which are no page either
const BESIDE = 130, ABOVE = 36; // so far around the pointer things look different only because it is there
const SHOWN = 60; // dots; what is less may be a ticked box
const LOOK_MS = 60, TURNS_MS = 260, LONGEST_MS = 2500; // a wheel seems to stand still now and then

/** How many dots differ by more than `least` inside `box`, but not close to `spots`. All of these are in real pixels. */
function dots(a, b, bounds, box, least, spots = [], scale = 1) {
  const rows = a.length / COLS, w = bounds.width / COLS, h = bounds.height / rows, far = (s, x, y) => Math.abs(x - s.x) > BESIDE * scale || Math.abs(y - s.y) > ABOVE * scale;
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) <= least) continue;
    const x = bounds.x + ((i % COLS) + 0.5) * w, y = bounds.y + (Math.floor(i / COLS) + 0.5) * h;
    if (x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h && spots.every((s) => far(s, x, y))) n++;
  }
  return n;
}

/** A copy that is all of the shade that the page has the most of: what differs from it is what there is to see. */
function empty(now, bounds, page) {
  const often = new Uint32Array(256), rows = now.length / COLS, w = bounds.width / COLS, h = bounds.height / rows, most = Math.max;
  const from = most(0, Math.ceil((page.x - bounds.x) / w)), top = most(0, Math.ceil((page.y - bounds.y) / h)), to = Math.min(COLS, (page.x + page.w - bounds.x) / w - 1), end = Math.min(rows, (page.y + page.h - bounds.y) / h - 1);
  for (let y = top; y < end; y++) for (let x = from; x < to; x++) often[now[y * COLS + x]]++;
  return new Uint8Array(now.length).fill(often.indexOf(most(...often)));
}

/**
 * Waits as long as a wheel turns and the page is still the old one, or an empty one.
 * @param was    the grey copy from before it was asked for, made like those of `look`; null for a page in a tab of its own, which is empty at first
 * @param look   () => how it is now
 * @param area   the browser: { x, y, w, h }, and `bounds` the screen as it is in a picture, both in real pixels
 * @param spots  where the pointer was and is
 * @returns whether there was a wheel
 */
async function loading({ was, look, bounds, area, scale = 1, spots = [], over = () => false }) {
  const tabs = { x: area.x, y: area.y, w: area.w, h: TABS * scale }, above = (was ? BARS : MORE_BARS) * scale, edge = EDGE * scale;
  const page = { x: area.x + edge, y: area.y + above, w: area.w - 2 * edge, h: area.h - above - FOOT * scale };
  let last = await look(), turned = Date.now(), waited = false;
  for (const end = turned + LONGEST_MS; last && (!was || last.length === was.length) && !over() && Date.now() < end; ) {
    if (dots(was || empty(last, bounds, page), last, bounds, page, 9, was ? spots : [], scale) > SHOWN) break;
    await sleep(LOOK_MS);
    const now = await look();
    if (now?.length === last.length && dots(last, now, bounds, tabs, 4) >= 2) (turned = Date.now()), (waited = true);
    else if (Date.now() - turned > TURNS_MS) break;
    last = now;
  }
  return waited;
}

module.exports = { loading, dots };
