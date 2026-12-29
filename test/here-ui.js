'use strict';
// Offline Chromium with a fake preload. Exercise the real overlay, drawing
// code and PNG encoder without looking at a desktop or registering hotkeys.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');

function bridge() {
  const handlers = {};
  window.draw = (data) => handlers.draw.forEach((fn) => fn({ op: 'here', ...data }));
  window.bobApi = {
    ease: { motion: 'less', text: 1 },
    on: (event, fn) => (handlers[event] ||= []).push(fn),
    send(event, data) {
      if (event === 'overlay:ready') window.ready = true;
      if (event === 'overlay:here') window.saved = data;
    },
  };
}

test('all seven marks are click-through, respect reduced motion and share the same PNG renderer', async (t) => {
  const browser = launch();
  const page = await browser.page(t);
  t.after(() => browser.close());
  await page.open('overlay', 1000, 700, bridge);
  const result = await page.evaluate(async () => {
    const s = { n: 1, total: 5, mode: 'say', text: 'Without that week, the difference is smaller.', label: 'Without that week',
      keys: ['Right', 'Left', 'Up', 'Down', 'Escape'], box: { x: 150, y: 180, w: 108, h: 32 },
      to: { x: 545, y: 246, w: 120, h: 40 }, also: [] };
    const seen = [], labels = [];
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) { labels.push(args[0]); return text.apply(this, args); };
    for (const mark of ['ring', 'arrow', 'number', 'bracket', 'underline', 'dim', 'line']) {
      draw({ ...s, mark });
      const c = document.getElementById('here'), ctx = c.getContext('2d');
      const data = ctx.getImageData(4, 100, 310, 135).data;
      seen.push({ mark, pointer: getComputedStyle(c).pointerEvents, anim: c.getAnimations().length, painted: data.some((n, i) => i % 4 === 3 && n > 25) });
    }
    const image = document.createElement('canvas');
    image.width = 840;
    image.height = 500;
    const c = image.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, image.width, image.height);
    draw({ ...s, mark: 'line', png: image.toDataURL(), id: 'save' });
    draw({ off: true });
    return { seen, labels, gone: !document.getElementById('here') };
  });
  for (const mark of result.seen) {
    assert.equal(mark.pointer, 'none');
    assert.equal(mark.anim, 0);
    assert.ok(mark.painted, mark.mark);
  }
  assert.ok(result.labels.includes('Added · Without that week'));
  assert.ok(result.gone);
  await page.waitFor(() => !!window.saved);
  const saved = await page.evaluate(async () => {
    const image = await createImageBitmap(new Blob([window.saved.bytes]));
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(190, 170, 420, 120).data;
    return [window.saved.id, c.width, c.height, data.some((v) => v < 128)];
  });
  assert.deepEqual(saved, ['save', 840, 500, true]);
  assert.deepEqual(page.errors, []);
});
