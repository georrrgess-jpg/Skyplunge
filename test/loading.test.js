'use strict';
// A click on a link: the link looks different, a wheel turns in the tab, and the old page stands still until the new one comes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sleep } = require('./rig');
const { loading } = require('../src/main/loading');

const W = 384, H = 216, screen = { x: 0, y: 0, width: 1920, height: 1080 }, full = { x: 0, y: 0, w: 1920, h: 1080 };
/** A browser that fills the screen. Everything is in real pixels, five to a dot. */
function browser() {
  const from = Date.now(), parts = [], ms = () => Date.now() - from;
  const look = async () => {
    const out = new Uint8Array(W * H).fill(230);
    for (const p of parts) {
      if (ms() < (p.from ?? 0) || ms() >= (p.to ?? Infinity)) continue;
      for (let y = Math.floor(p.y / 5); y < (p.y + p.h) / 5; y++) for (let x = Math.floor(p.x / 5); x < (p.x + p.w) / 5; x++) out[y * W + x] = typeof p.shade === 'function' ? p.shade(ms(), x) : p.shade;
    }
    return out;
  };
  return { parts, look, ms };
}
const HOVER = { x: 300, y: 500, w: 200, h: 50, shade: 200 }, POINTER = { x: 400, y: 525 };
const WHEEL = { x: 20, y: 12, w: 16, h: 16, shade: (ms, x) => 150 + ((Math.floor(ms / 17) * 5 + x) % 7) * 12 };
const wait = async (b, was, more = {}) => {
  const from = Date.now(), waited = await loading({ was, look: b.look, bounds: screen, area: full, spots: [POINTER], ...more });
  return { waited, ms: Date.now() - from };
};

test('he waits for the page as long as the wheel turns, and not longer', async () => {
  const b = browser(), was = await b.look();
  b.parts.push(HOVER, { ...WHEEL, to: 900 }, { x: 0, y: 100, w: 1920, h: 900, shade: 60, from: 700 });
  const { waited, ms } = await wait(b, was);
  assert.ok(waited);
  assert.ok(b.ms() >= 700 && ms < 1000, `${ms}`);
});

test('without a wheel it is over in a moment, and at once when there is something to see', async () => {
  const b = browser(), was = await b.look();
  b.parts.push(HOVER, { x: 0, y: 1060, w: 500, h: 20, shade: 90 }); // the address of the link, in the corner
  const quiet = await wait(b, was);
  assert.ok(!quiet.waited && quiet.ms >= 200 && quiet.ms < 600, `${quiet.ms}`);
  b.parts.push(WHEEL, { x: 600, y: 300, w: 300, h: 200, shade: 60 }); // a menu
  const menu = await wait(b, was);
  assert.ok(!menu.waited && menu.ms < 60, `${menu.ms}`);
});

test('a wheel that never stops turning, a stop, and another screen', async () => {
  const b = browser(), was = await b.look();
  b.parts.push(WHEEL);
  let halted = false;
  setTimeout(() => (halted = true), 400);
  const { ms } = await wait(b, was, { over: () => halted });
  assert.ok(ms >= 380 && ms < 700, `${ms}`);
  assert.equal((await wait(b, new Uint8Array(100))).waited, false);
  const all = await wait(b, was);
  assert.ok(all.waited && all.ms >= 2400 && all.ms < 3000, `${all.ms}`);
  await sleep(0);
});

test('a page in a tab of its own is empty at first, and that is no page yet', async () => {
  const b = browser();
  b.parts.push(WHEEL, { x: 200, y: 300, w: 900, h: 300, shade: 60, from: 600 });
  const { waited, ms } = await wait(b, null);
  assert.ok(waited && b.ms() >= 600 && ms < 900, `${ms}`);
  assert.ok((await wait(b, null)).ms < 60, 'there is something on it');
  const plain = browser(); // nothing is on it, and nothing comes
  const { ms: gone } = await wait(plain, null);
  assert.ok(gone >= 200 && gone < 600, `${gone}`);
});
