'use strict';
// Takes a plain background out of a picture, on this PC: product photos on white, signatures, logos, drawings. It begins at
// the edges and goes on for as long as the colour stays the same, so that white inside of the thing stays. A picture whose
// edges are of many colours is left alone, as only a model could tell there what is in front.

const NEAR = 26; // so far from the colour of the background a dot still belongs to it
const SOFT = 70; // and up to here it is mixed with it, at the rim of the thing
const PLAIN = 0.93; // so much of the edges has to be of the one colour

/**
 * @param data four bytes for each dot, blue green red alpha as Electron gives them, changed in place (and multiplied by alpha, as it wants them back)
 * @returns the share of the picture that has gone, or 0 when its background is not plain and nothing was changed
 */
function clear(data, w, h) {
  const n = w * h, edge = [];
  if (w < 8 || h < 8 || data.length < n * 4) return 0;
  const step = Math.max(1, Math.floor((2 * (w + h)) / 4000));
  for (let x = 0; x < w; x += step) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += step) edge.push(y * w, y * w + w - 1);
  if (edge.some((i) => data[i * 4 + 3] < 250)) return 0; // it has none any more
  // The colour that most of the edge has: the middle one of each of its three parts
  const part = (o) => edge.map((i) => data[i * 4 + o]).sort((a, b) => a - b)[edge.length >> 1], B = part(0), G = part(1), R = part(2);
  const far = (i) => Math.max(Math.abs(data[i * 4] - B), Math.abs(data[i * 4 + 1] - G), Math.abs(data[i * 4 + 2] - R));
  if (edge.filter((i) => far(i) <= NEAR).length < edge.length * PLAIN) return 0;

  const state = new Uint8Array(n), stack = new Int32Array(n); // 1 is background, 2 the rim
  let top = 0, gone = 0;
  const reach = (i) => {
    if (state[i]) return;
    const d = far(i);
    if (d <= NEAR) (state[i] = 1), (stack[top++] = i), gone++;
    else if (d < SOFT) state[i] = 2;
  };
  for (let x = 0; x < w; x++) reach(x), reach((h - 1) * w + x);
  for (let y = 0; y < h; y++) reach(y * w), reach(y * w + w - 1);
  while (top) {
    const i = stack[--top], x = i % w;
    if (x) reach(i - 1);
    if (x < w - 1) reach(i + 1);
    if (i >= w) reach(i - w);
    if (i < n - w) reach(i + w);
  }
  if (gone < n * 0.03 || gone > n * 0.995) return 0; // hardly anything went, or all of it
  for (let i = 0; i < n; i++) {
    const at = i * 4;
    if (state[i] === 1) data[at] = data[at + 1] = data[at + 2] = data[at + 3] = 0;
    else if (state[i] === 2) {
      // The rim is partly background: how much, and what colour is left without it. Written already multiplied by alpha.
      const a = Math.min(1, Math.max(0.05, (far(i) - NEAR * 0.4) / (SOFT - NEAR * 0.4)));
      for (const [o, back] of [[0, B], [1, G], [2, R]]) data[at + o] = Math.round(Math.max(0, Math.min(255 * a, data[at + o] - back * (1 - a))));
      data[at + 3] = Math.round(255 * a);
    }
  }
  return gone / n;
}

const { isMainThread, parentPort, workerData } = require('worker_threads');
if (!isMainThread && workerData?.job === 'plain background') {
  const { bytes, w, h } = workerData, data = Buffer.from(bytes);
  const gone = clear(data, w, h);
  parentPort.postMessage({ gone, bytes: gone ? data : null });
}

/** The same on a thread of its own, as a photo of today has twelve million dots. @returns the dots, or null */
function clearAside(bytes, w, h) {
  const { Worker } = require('worker_threads');
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { job: 'plain background', bytes, w, h } });
    worker.once('message', (m) => (resolve(m.gone ? Buffer.from(m.bytes) : null), worker.terminate()));
    worker.once('error', reject);
  });
}

module.exports = { clear, clearAside };
