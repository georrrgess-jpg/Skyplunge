'use strict';
// The real capture page, including Chromium's canvas and JPEG encoder, on a canvas-only video stream.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');

function setup() {
  const calls = {}, pending = new Map();
  let next = 1;
  window.bobApi = {
    on: (channel, fn) => { calls[channel] = fn; },
    send(channel, reply) {
      if (channel === 'capture:ready') window.ready = true;
      if (channel !== 'capture:reply') return;
      const { id, ok, value } = reply, answer = pending.get(id);
      pending.delete(id);
      if (ok) answer.resolve(structuredClone(value));
      else answer.reject(new Error(value));
    },
  };
  window.request = (method, args = {}) => new Promise((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve, reject });
    calls['capture:call']({ method, id, args });
  });
  const desktop = document.createElement('canvas');
  desktop.width = 1920;
  desktop.height = 1080;
  const context = desktop.getContext('2d', { alpha: false });
  function paint(color) {
    context.fillStyle = color;
    context.fillRect(0, 0, desktop.width, desktop.height);
    context.fillStyle = '#284460';
    context.font = '18px sans-serif';
    for (let y = 100; y < desktop.height; y += 28) {
      context.fillText('Offline sample    ABC 123    '.repeat(8), 40, y);
    }
  }
  paint('#eeeeee');
  let track;
  Object.defineProperty(navigator, 'mediaDevices', { value: {
    async getUserMedia({ video, audio }) {
      if (audio || video?.mandatory?.chromeMediaSourceId !== 'fake') throw new Error('only the synthetic stream is allowed');
      const stream = desktop.captureStream(0);
      [track] = stream.getVideoTracks();
      requestAnimationFrame(() => { paint('#eeeeee'); track.requestFrame(); });
      return stream;
    },
  } });
  window.paint = (color) => new Promise((done) => {
    document.querySelector('video').requestVideoFrameCallback(() => done());
    paint(color);
    track.requestFrame();
  });
  const convert = OffscreenCanvas.prototype.convertToBlob;
  window.encoded = [];
  OffscreenCanvas.prototype.convertToBlob = function (options) {
    encoded.push([this.width, this.height, options.quality]);
    return convert.call(this, options);
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t) {
  const page = await browser.page(t);
  await page.open('capture', 1280, 720, setup);
  await page.evaluate(() => request('open', { sourceId: 'fake', width: 1920, height: 1080 }));
  return page;
}

test('full JPEG encoding and byte cost for unchanged and mixed turns', async (t) => {
  const page = await open(t);
  const runs = await page.evaluate(async () => {
    async function run(modes, defer) {
      encoded.length = 0;
      const start = performance.now();
      let images = 0, grey = 0;
      for (const mode of modes) {
        const { frame, look, plain, bytes } = await request('frame', { w: 1280, h: 720, defer });
        grey += look.byteLength + plain.byteLength;
        if (bytes) images += bytes.byteLength;
        if (mode === 'full' && !bytes) images += (await request('jpeg', { frame })).byteLength;
        if (mode === 'part') images += (await request('part', { frame, x: 70, y: 70, w: 158, h: 78, left: 34, top: 18 })).byteLength;
      }
      return {
        ms: Math.round((performance.now() - start) * 10) / 10, images, grey,
        full: encoded.filter(([, , quality]) => quality === 0.82).length,
        parts: encoded.filter(([, , quality]) => quality === 0.86).length,
      };
    }
    for (const defer of [false, true]) await run(['full', 'part'], defer);
    const results = [];
    const median = (times) => times.sort((a, b) => a.ms - b.ms)[4];
    for (const modes of [['full', 'same', 'same'], ['full', 'part', 'part', 'full']]) {
      const eager = [], deferred = [];
      for (let i = 0; i < 9; i++) {
        eager.push(await run(modes, false));
        deferred.push(await run(modes, true));
      }
      results.push({ eager: median(eager), deferred: median(deferred) });
    }
    await request('close');
    return results;
  });
  t.diagnostic(JSON.stringify(runs));
  assert.deepEqual(runs.map(({ eager }) => [eager.full, eager.parts]), [[3, 0], [4, 2]]);
  assert.deepEqual(runs.map(({ deferred }) => [deferred.full, deferred.parts]), [[1, 0], [2, 2]]);
  for (const { eager, deferred } of runs) {
    assert.equal(deferred.grey, eager.full * 2 * 384 * 216);
    assert.equal(deferred.grey, eager.grey);
    assert.ok(deferred.images > 0 && deferred.images < eager.images);
  }
  assert.deepEqual(page.errors, []);
});

test('a zoom, a saved picture and a newer ordinary grab cannot change the retained pixels', async (t) => {
  const page = await open(t);
  const result = await page.evaluate(async () => {
    async function sample(bytes, x, y) {
      const image = await createImageBitmap(new Blob([bytes]));
      const ctx = new OffscreenCanvas(1, 1).getContext('2d');
      ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
      image.close();
      return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
    }
    const shot = { w: 1280, h: 720, defer: true };
    await request('ready', shot);
    const first = await request('frame', shot);
    await request('settle', { ready: true, idle: 65, max: 120 });
    // A difference under the settle threshold can still be seen in the actual shot.
    await paint('#ebebeb');
    const second = await request('frame', shot);
    const before = encoded.length;
    await paint('#1057bc');
    await request('ready', shot);
    const now = await request('frame', { w: 1280, h: 720 });
    const crop = await request('crop', { x: 0, y: 0, w: 0.2, h: 0.2 });
    const png = await request('png');
    const old = await request('jpeg', { frame: second.frame });
    const part = await request('part', { frame: second.frame, x: 0, y: 0, w: 158, h: 78, left: 34, top: 18 });
    const evicted = await request('jpeg', { frame: first.frame }).then(() => false, (e) => e.message);
    await request('close');
    return {
      before, evicted, ready: first.ready, greys: [first.look[0], second.look[0], now.look[0]],
      full: await sample(old, 10, 10), part: await sample(part, 44, 28),
      live: await sample(now.bytes, 10, 10), zoom: await sample(crop, 10, 10), png: await sample(png, 10, 10),
    };
  });
  assert.equal(result.before, 0);
  assert.equal(result.ready, true);
  assert.match(result.evicted, /frame is gone/);
  const [first, second, now] = result.greys;
  assert.ok(first > second && second > now + 80, JSON.stringify(result));
  for (const color of [result.full, result.part]) assert.ok(color.every((c) => Math.abs(c - second) < 3), JSON.stringify(result));
  for (const color of [result.live, result.zoom, result.png]) assert.ok(color[2] - color[0] > 140, JSON.stringify(result));
  assert.deepEqual(page.errors, []);
});

test('closing the stream during encoding discards even bytes already being prepared', async (t) => {
  const page = await open(t);
  const error = await page.evaluate(async () => {
    const { frame } = await request('frame', { w: 1280, h: 720, defer: true });
    const convert = OffscreenCanvas.prototype.convertToBlob;
    let finish;
    OffscreenCanvas.prototype.convertToBlob = function (options) {
      const result = convert.call(this, options);
      return new Promise((resolve) => { finish = () => resolve(result); });
    };
    const image = request('jpeg', { frame }).then(() => '', (e) => e.message);
    await request('close');
    finish();
    return image;
  });
  assert.match(error, /closed while encoding/);
  assert.deepEqual(page.errors, []);
});

test('repeated grabs reuse one model canvas and one ordinary canvas', async (t) => {
  const page = await open(t);
  const count = await page.evaluate(async () => {
    let made = 0;
    const Canvas = OffscreenCanvas;
    window.OffscreenCanvas = class extends Canvas {
      constructor(w, h) { super(w, h); made++; }
    };
    for (let i = 0; i < 40; i++) {
      await request('frame', { w: 1280, h: 720, defer: i % 4 !== 0 });
    }
    await request('close');
    return { made, jpeg: encoded.length };
  });
  assert.deepEqual(count, { made: 2, jpeg: 10 });
  assert.deepEqual(page.errors, []);
});
