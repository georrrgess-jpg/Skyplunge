'use strict';
// The clipboard is borrowed and given back, and the two never get in each other's way.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Clip } = require('../src/main/clip');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A clipboard that takes `lag` ms for everything, as Windows may. */
function board(lag) {
  let now = 'what I had copied';
  const slow = (fn) => async (...a) => (await sleep(lag), fn(...a));
  const clipboard = {
    now: () => now,
    read: slow(() => [{ types: ['text/plain'], getType: async () => new Blob([now]) }]),
    readText: slow(() => now), writeText: slow((t) => void (now = t)), clear: slow(() => void (now = '')),
    write: slow(async ([item]) => void (now = await item.parts['text/plain'].text())),
  };
  return { clipboard, clip: new Clip({ clipboard, ClipboardItem: class { constructor(parts) { this.parts = parts; } } }) };
}

test('what the user had never lands in the place of what is about to be pasted', async () => {
  // The next paste begins at every moment around the one in which the first is given back.
  await Promise.all(Array.from({ length: 24 }, async (_, i) => {
    const { clipboard, clip } = board(12);
    await clip.put({ text: 'one' });
    clip.pasted();
    const back = clip.giveBack();
    await sleep(300 + i * 6);
    await clip.put({ text: 'two' });
    await sleep(40); // the keys take a moment to arrive
    assert.equal(clipboard.now(), 'two', `after ${300 + i * 6} ms`);
    clip.pasted();
    await back;
    await clip.giveBack();
    assert.equal(clipboard.now(), 'what I had copied', `after ${300 + i * 6} ms`);
  }));
});

test('what the user copies in between stays', async () => {
  const { clipboard, clip } = board(2);
  await clip.put({ text: 'one' });
  clip.pasted();
  await clipboard.writeText('something new');
  await clip.giveBack();
  assert.equal(clipboard.now(), 'something new');
});
