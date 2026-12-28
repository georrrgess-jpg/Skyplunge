'use strict';
// The mouse wheel, with a look at what came of it: over a bar or a picture it does nothing though the page beside it
// could go on, and at the end of a page there is nothing left. Both look the same to whoever only sees the next picture.
const { Aborted, sleep } = require('./input');
const { workIn } = require('./aim');
const { stirred } = require('./again');

const NOTICED_MS = 400; // a page that hears the wheel has moved by then
const SPOT = 90; // pixels about the pointer that may look different because of it
const DOTS = 12, NOTCH = 100; // pixels at 100 percent

/** The screen once it stands still, or after a few looks: a picture lags behind, and would still show the pointer halfway there. */
async function steady(look, bounds, signal) {
  let was = await look();
  for (let i = 0; was && i < 4; i++) {
    await sleep(35);
    if (signal?.aborted) throw new Aborted();
    const now = await look();
    if (!now || !stirred(was, now, bounds)) return now;
    was = now;
  }
  return was;
}

/** @param p where the pointer goes, in physical pixels  @param cmd { amount, horizontal } */
async function turn(bob, p, cmd, { signal, notes, shot }) {
  const { input, uia, screen } = bob, look = () => Promise.resolve(screen.look()).catch(() => null);
  const watched = uia.quiet && screen?.look && shot?.bounds && !cmd.horizontal;
  // The pointer goes there first: its coming, and what lights up under it, is no sign that the page has moved. Nor is its
  // leaving, and the picture may still show it where it was.
  const from = watched ? input.cursor?.() : null;
  if (watched) await input.glide?.(p.x, p.y, signal);
  const spots = [p, from].filter(Boolean).map(({ x, y }) => ({ x, y, w: SPOT, h: SPOT }));
  const was = watched ? await steady(look, shot.bounds, signal) : null;
  await input.scroll(p.x, p.y, cmd.amount, cmd.horizontal, signal);
  if (!was || !cmd.amount) return;
  for (const end = Date.now() + NOTICED_MS; Date.now() < end; ) {
    await sleep(35);
    const now = await look();
    if (signal?.aborted) throw new Aborted();
    if (!now || stirred(was, now, shot.bounds, { except: spots }) > DOTS) return;
  }
  const hwnd = workIn(bob), down = cmd.amount > 0, r = await uia.scrollIn(hwnd, p, cmd.amount * NOTCH * (input.windowInfo?.(hwnd)?.scale || 1));
  if (signal?.aborted) throw new Aborted();
  if (!r?.quiet) return;
  input.mark?.();
  uia.seen = null;
  if (Math.abs(r.to - r.from) > 0.01) notes.push('The wheel did nothing there, so the page was scrolled from the inside.');
  else if (down ? r.to > 99 : r.to < 1) notes.push(`It is at the ${down ? 'end' : 'top'} already, there is nothing more that way.`);
}

module.exports = { turn };
