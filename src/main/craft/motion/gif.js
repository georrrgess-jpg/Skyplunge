'use strict';
// Writes a GIF that goes round for ever: one palette for the whole film, so that nothing flickers, and of each picture only what
// has changed. Needs no other program, so a moving picture is a real file on every PC.
//
// It is a matter of seconds, in which he could hear nobody and stop for nobody: `beside` does it in a worker of its own.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const png = require('../picture/png');

/** The 255 colours that serve all pictures best (median cut). @param frames [{ data }] RGBA */
function palette(frames, most = 255) {
  const seen = new Map();
  for (const { data } of frames) for (let i = 0; i < data.length; i += 4) { const k = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3), had = seen.get(k); if (had) { had[0]++; had[1] += data[i]; had[2] += data[i + 1]; had[3] += data[i + 2]; } else seen.set(k, [1, data[i], data[i + 1], data[i + 2]]); }
  const all = [...seen.values()].map(([n, r, g, b]) => ({ n, c: [r / n, g / n, b / n] }));
  const box = (list) => { const lo = [255, 255, 255], hi = [0, 0, 0]; let n = 0; for (const p of list) { n += p.n; for (let k = 0; k < 3; k++) { if (p.c[k] < lo[k]) lo[k] = p.c[k]; if (p.c[k] > hi[k]) hi[k] = p.c[k]; } } const d = hi.map((h, k) => (h - lo[k]) * [1, 1.3, 0.8][k]), wide = Math.max(...d); return { list, wide, axis: d.indexOf(wide), worth: wide * Math.sqrt(n) }; };
  const boxes = [box(all)];
  while (boxes.length < most) {
    boxes.sort((a, b) => b.worth - a.worth);
    const b = boxes[0];
    if (b.list.length < 2 || b.wide < 1) break;
    b.list.sort((p, q) => p.c[b.axis] - q.c[b.axis]);
    const half = b.list.reduce((n, p) => n + p.n, 0) / 2; let i = 0, sum = 0;
    while (i < b.list.length - 1 && sum + b.list[i].n <= half) sum += b.list[i++].n;
    i = Math.max(1, i);
    boxes.splice(0, 1, box(b.list.slice(0, i)), box(b.list.slice(i)));
  }
  return { colours: boxes.map(({ list }) => { const n = list.reduce((s, p) => s + p.n, 0); return [0, 1, 2].map((k) => Math.round(list.reduce((s, p) => s + p.c[k] * p.n, 0) / n)); }), rich: seen.size > 900 };
}

/** The packing that GIF knows. */
function lzw(px, bits) {
  const out = [], clear = 1 << bits, end = clear + 1; let size = bits + 1, next = end + 1, acc = 0, n = 0, dict = new Map(), block = [];
  const byte = (b) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } }, put = (code) => { acc |= code << n; n += size; while (n >= 8) { byte(acc & 255); acc >>>= 8; n -= 8; } };
  put(clear);
  let was = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = was * 256 + px[i], had = dict.get(key);
    if (had !== undefined) { was = had; continue; }
    put(was);
    if (next < 4096) { dict.set(key, next); if (next === 1 << size && size < 12) size++; next++; } else { put(clear); dict = new Map(); size = bits + 1; next = end + 1; }
    was = px[i];
  }
  put(was); put(end);
  if (n) byte(acc & 255);
  if (block.length) out.push(block.length, ...block);
  return Buffer.from([bits, ...out, 0]);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.47) * 9);
/** @param frames [{ w, h, data: RGBA }], all of one size  @param fps up to 50  @returns the file */
function encode(frames, { fps = 20 } = {}) {
  const { w, h } = frames[0], some = frames.filter((_, i) => i % Math.max(1, Math.floor(frames.length / 24)) === 0), { colours, rich } = palette(some), near = new Int16Array(32768 * 1).fill(-1), none = 255;
  const find = (r, g, b) => { const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3); if (near[k] >= 0) return near[k]; let best = 0, d = 1e9; for (let i = 0; i < colours.length; i++) { const c = colours[i], x = (c[0] - r) ** 2 + 1.7 * (c[1] - g) ** 2 + 0.7 * (c[2] - b) ** 2; if (x < d) { d = x; best = i; } } return (near[k] = best); };
  const u16 = (v) => [v & 255, v >> 8], parts = [Buffer.from([...Buffer.from('GIF89a'), ...u16(w), ...u16(h), 0xf7, 0, 0]), Buffer.from(Array.from({ length: 256 }, (_, i) => colours[i] || [0, 0, 0]).flat()), Buffer.from([0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0])];
  let old = null, late = 0;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  frames.forEach(({ data }, f) => {
    const px = new Uint8Array(w * h);
    for (let i = 0, p = 0; p < px.length; i += 4, p++) { const b = rich ? BAYER[(p % w & 3) + ((Math.floor(p / w) & 3) << 2)] : 0; px[p] = find(clamp(data[i] + b), clamp(data[i + 1] + b), clamp(data[i + 2] + b)); }
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    if (!old) [x0, y0, x1, y1] = [0, 0, w - 1, h - 1]; else for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) if (px[p] !== old[p]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) [x0, y0, x1, y1] = [0, 0, 0, 0];
    const W = x1 - x0 + 1, H = y1 - y0 + 1, cut = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = (y + y0) * w + x + x0; cut[y * W + x] = old && old[p] === px[p] ? none : px[p]; }
    // Hundredths of a second: what is left over goes to the next picture, so that the length is right.
    const due = ((f + 1) * 100) / fps, hold = Math.round(due - late); late += hold;
    parts.push(Buffer.from([0x21, 0xf9, 4, old ? 5 : 4, ...u16(hold), none, 0, 0x2c, ...u16(x0), ...u16(y0), ...u16(W), ...u16(H), 0]), lzw(cut, 8));
    old = px;
  });
  return Buffer.concat([...parts, Buffer.from([0x3b])]);
}

const MEMORY = 2048; // megabytes; the whole film is unpacked there
/** The same from pictures as they come from the window, without holding anybody up. @param pngs the PNG files, one for each frame */
function beside(pngs, { fps = 20, signal = null } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    const w = new Worker(__filename, { workerData: { bobGif: { pngs, fps } }, resourceLimits: { maxOldGenerationSizeMb: MEMORY } });
    const off = () => over(new Error('stopped')), over = (error, file) => { signal?.removeEventListener('abort', off); w.terminate(); error ? reject(error) : resolve(file); };
    signal?.addEventListener('abort', off, { once: true });
    w.once('message', (m) => (m.error ? over(new Error(m.error)) : over(null, Buffer.from(m.file))));
    w.once('error', over);
    w.once('exit', () => over(new Error('the GIF could not be written')));
  });
}

if (!isMainThread && workerData?.bobGif) {
  const { pngs, fps } = workerData.bobGif;
  try { parentPort.postMessage({ file: encode(pngs.map((p) => png.decode(Buffer.from(p.buffer, p.byteOffset, p.byteLength))), { fps }) }); } catch (e) { parentPort.postMessage({ error: e.message }); }
}

module.exports = { encode, beside, palette };
