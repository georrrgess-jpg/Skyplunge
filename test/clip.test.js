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

test('what they asked to have there is there when he says so, a table as a table, also where another program looks at the clipboard just then', async () => {
  // Held, it says that it is empty, and takes what it is given without a word, as Windows does.
  for (const [until, html, want] of [[90, '<table><tr><td>Tea</td></tr></table>', ['text/html', 'text/plain']], [90, '', ['text/plain']], [0, '<b>Tea</b>', ['text/html', 'text/plain']]]) {
    const free = Date.now() + until, held = () => Date.now() < free;
    let parts = { 'text/plain': 'old' };
    const clipboard = {
      readText: async () => (held() ? '' : parts['text/plain']), writeText: async (t) => void (held() || (parts = { 'text/plain': t })),
      read: async () => (held() ? [] : [{ types: Object.keys(parts), getType: async (t) => new Blob([parts[t]]) }]),
      write: async ([item]) => { if (!held()) parts = { 'text/plain': await item.parts['text/plain'].text(), 'text/html': await item.parts['text/html'].text() }; },
    };
    const clip = new Clip({ clipboard, ClipboardItem: class { constructor(p) { this.parts = p; } } });
    await clip.leave('Tea', html);
    assert.deepEqual([Object.keys(parts).sort(), parts['text/plain'], parts['text/html'] || ''], [want, 'Tea', html]);
    await clip.giveBack();
    assert.equal(parts['text/plain'], 'Tea', 'it is theirs, and stays');
  }
  const never = new Clip({ clipboard: { readText: async () => '', writeText: async () => {}, write: async () => {} }, ClipboardItem: class {} });
  await assert.rejects(never.leave('Tea', '<b>Tea</b>'), (e) => e.held && /couldn’t copy that\. Another program is holding on to the clipboard/.test(e.message), 'in words that can be said to them');
});
