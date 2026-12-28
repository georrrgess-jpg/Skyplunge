// A window that is never shown: it turns drawings into pixels and touches
// pictures up, at once and for nothing. It only ever sees pictures as images,
// so nothing inside an SVG can run.
const LARGEST = 4096;

async function open(src) {
  const img = new Image();
  const svg = /^\s*<svg/.test(src);
  if (!svg && !/^data:image\/(?:png|webp|jpeg|gif|bmp|avif)[;,]/.test(src)) throw new Error('not a picture');
  const url = svg ? URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' })) : src;
  img.src = url;
  try {
    await img.decode();
  } finally {
    if (svg) URL.revokeObjectURL(url);
  }
  return img;
}
const sheet = (w, h) => {
  const c = new OffscreenCanvas(Math.max(1, Math.min(LARGEST, Math.round(w))), Math.max(1, Math.min(LARGEST, Math.round(h))));
  return [c, c.getContext('2d', { willReadFrequently: true })];
};
const url = async (c, type = 'image/png', quality = 0.94) => {
  const bytes = new Uint8Array(await (await c.convertToBlob({ type, quality })).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return `data:${type};base64,${btoa(s)}`;
};
const drawn = (img, w = img.naturalWidth, h = img.naturalHeight, back) => {
  const [c, x] = sheet(w, h);
  if (back) (x.fillStyle = back), x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  return [c, x];
};

// Verify the encoded file, not a different rendering of the SVG. Keep the
// decode here so a full-size base64 image needn't cross IPC in both directions.
async function checkedPng(canvas) {
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const bitmap = await createImageBitmap(blob);
  try {
    const k = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const [c, x] = drawn(bitmap, bitmap.width * k, bitmap.height * k);
    const data = new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer);
    return { bytes: new Uint8Array(await blob.arrayBuffer()), sample: { width: c.width, height: c.height, data } };
  } finally {
    bitmap.close();
  }
}

/** Where the picture has most to show, for a crop that keeps it. */
function heart(img, w, h) {
  const k = 160 / Math.max(img.naturalWidth, img.naturalHeight), [c, x] = drawn(img, img.naturalWidth * k, img.naturalHeight * k);
  const { data } = x.getImageData(0, 0, c.width, c.height), across = new Float64Array(c.width), down = new Float64Array(c.height);
  const L = (i) => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  for (let v = 1; v < c.height - 1; v++) for (let u = 1; u < c.width - 1; u++) {
    const i = (v * c.width + u) * 4, max = Math.max(data[i], data[i + 1], data[i + 2]), min = Math.min(data[i], data[i + 1], data[i + 2]);
    // Edges and strong colour attract the eye, and what is near the middle a little more.
    const e = (Math.abs(L(i - 4) - L(i + 4)) + Math.abs(L(i - c.width * 4) - L(i + c.width * 4)) + (max - min) * 0.35) * (1 - 0.35 * Math.hypot(u / c.width - 0.5, v / c.height - 0.5));
    across[u] += e;
    down[v] += e;
  }
  const best = (line, take) => {
    let sum = 0, top = -1, at = 0;
    for (let i = 0; i < line.length; i++) {
      sum += line[i] - (i >= take ? line[i - take] : 0);
      if (i >= take - 1 && sum > top) (top = sum), (at = i - take + 1);
    }
    return at / line.length;
  };
  return [best(across, Math.max(1, Math.round(w * k))) * img.naturalWidth, best(down, Math.max(1, Math.round(h * k))) * img.naturalHeight];
}

/** Takes off the strips of page that were caught at the edges: rows and columns of a single colour. */
function trimmed({ data, width: w, height: h }) {
  const b = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }, most = Math.round(Math.max(w, h) * 0.06);
  const flat = (i, step, n) => { for (let k = 1; k < n; k++) for (let c = 0; c < 3; c++) if (Math.abs(data[(i + k * step) * 4 + c] - data[i * 4 + c]) > 5) return false; return true; };
  for (let k = 0; k < most && b.x1 - b.x0 > 40 && flat(b.y0 * w + b.x0, w, b.y1 - b.y0); k++) b.x0++;
  for (let k = 0; k < most && b.x1 - b.x0 > 40 && flat(b.y0 * w + b.x1, w, b.y1 - b.y0); k++) b.x1--;
  for (let k = 0; k < most && b.y1 - b.y0 > 40 && flat(b.y0 * w + b.x0, 1, b.x1 - b.x0); k++) b.y0++;
  for (let k = 0; k < most && b.y1 - b.y0 > 40 && flat(b.y1 * w + b.x0, 1, b.x1 - b.x0); k++) b.y1--;
  return { x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
}

/** Pages and programs are flat areas with text on them; a picture has other shades at every step. */
function photoIn(img, area, pointer) {
  const W = img.naturalWidth, H = img.naturalHeight, ax = area.x * W, ay = area.y * H, aw = area.w * W, ah = area.h * H, step = Math.max(6, Math.round(Math.max(aw, ah) / 130)), cols = Math.floor(aw / step), rows = Math.floor(ah / step), fine = 4;
  if (cols < 8 || rows < 8) return null;
  const c = new OffscreenCanvas(cols * fine, rows * fine), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, ax, ay, cols * step, rows * step, 0, 0, c.width, c.height);
  const { data } = x.getImageData(0, 0, c.width, c.height), often = new Map(), key = (i) => ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
  for (let i = 0; i < data.length; i += 4) often.set(key(i), (often.get(key(i)) || 0) + 1);
  // The two or three colours that whole areas of a page are made of.
  const flat = new Set([...often].filter(([, n]) => n > (c.width * c.height) * 0.06).map(([k]) => k)), full = new Uint8Array(cols * rows);
  for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) {
    const seen = new Set();
    let plain = 0;
    for (let b = 0; b < fine; b++) for (let a = 0; a < fine; a++) { const k = key(((v * fine + b) * c.width + u * fine + a) * 4); if (flat.has(k)) plain++; else seen.add(k); }
    full[v * cols + u] = plain < 10 && seen.size > 1 ? 1 : 0;
  }
  // Calm places in a picture, such as its sky, belong to it when there is picture on both sides.
  for (let pass = 0; pass < 2; pass++) for (let v = 1; v < rows - 1; v++) for (let u = 1; u < cols - 1; u++) if (!full[v * cols + u] && ((full[v * cols + u - 1] && full[v * cols + u + 1]) || (full[(v - 1) * cols + u] && full[(v + 1) * cols + u]))) full[v * cols + u] = 1;
  const id = new Int32Array(cols * rows), found = [];
  for (let s = 0; s < full.length; s++) {
    if (!full[s] || id[s]) continue;
    const me = found.length + 1, list = [s], b = { n: 0, x0: cols, y0: rows, x1: 0, y1: 0 };
    id[s] = me;
    while (list.length) {
      const i = list.pop(), u = i % cols, v = (i - u) / cols;
      b.n++;
      (b.x0 = Math.min(b.x0, u)), (b.x1 = Math.max(b.x1, u)), (b.y0 = Math.min(b.y0, v)), (b.y1 = Math.max(b.y1, v));
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = u + du, r = v + dv, j = r * cols + q; if (q >= 0 && r >= 0 && q < cols && r < rows && full[j] && !id[j]) (id[j] = me), list.push(j); }
    }
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    if (w > 7 && h > 7 && b.n > w * h * 0.6 && w * h > cols * rows * 0.03) found.push({ ...b, w, h });
    else found.push(null);
  }
  const at = pointer && { u: ((pointer.x - area.x) / area.w) * cols, v: ((pointer.y - area.y) / area.h) * rows }, all = found.filter(Boolean);
  const best = (at && all.find((b) => at.u >= b.x0 && at.u <= b.x1 + 1 && at.v >= b.y0 && at.v <= b.y1 + 1)) || all.sort((a, b) => b.n - a.n)[0];
  return best ? { x: Math.round(ax + best.x0 * step), y: Math.round(ay + best.y0 * step), w: best.w * step, h: best.h * step } : null;
}

const FILTER = {
  darker: (a) => `brightness(${1 - 0.24 * a}) contrast(${1 + 0.04 * a})`, brighter: (a) => `brightness(${1 + 0.2 * a})`,
  vivid: (a) => `saturate(${1 + 0.45 * a}) contrast(${1 + 0.05 * a})`, muted: (a) => `saturate(${Math.max(0.1, 1 - 0.45 * a)})`,
  contrast: (a) => `contrast(${1 + 0.3 * a})`, grey: () => 'grayscale(1) contrast(1.06)', sepia: () => 'sepia(0.85) contrast(1.02)',
  blur: (a) => `blur(${5 * a}px)`, softer: (a) => `blur(${1.2 * a}px) contrast(${1 - 0.06 * a}) brightness(1.03)`,
};
const TINT = { warmer: 'rgb(255, 150, 60)', cooler: 'rgb(70, 140, 255)' };

const DO = {
  /** The pixels, at most `most` on the longer side. @param part { x, y, w, h } of the picture, in its own dots: only that, dot for dot */
  async read({ src, most = 1200, part = null, back }) {
    const img = await open(src);
    if (part) {
      const [c, x] = sheet(part.w, part.h);
      x.drawImage(img, -Math.round(part.x), -Math.round(part.y));
      return { width: c.width, height: c.height, data: new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer) };
    }
    const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight));
    const [c, x] = drawn(img, img.naturalWidth * k, img.naturalHeight * k, back);
    return { width: c.width, height: c.height, data: new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer) };
  },
  /** What a line has left behind: its colour, or 'nothing' on white paper. @param points [[x, y]] from 0 to 1 */
  async mark({ src, points }) {
    const img = await open(src), [c, x] = drawn(img), found = [];
    for (const [u, v] of points) {
      const { data } = x.getImageData(Math.round(u * c.width) - 3, Math.round(v * c.height) - 3, 7, 7);
      let most = 0, rgb = null;
      for (let i = 0; i < data.length; i += 4) {
        const d = 765 - data[i] - data[i + 1] - data[i + 2];
        if (d > most) (most = d), (rgb = [data[i], data[i + 1], data[i + 2]]);
      }
      if (most > 48) found.push(rgb);
    }
    if (found.length < points.length / 2) return 'nothing';
    return [0, 1, 2].map((k) => found.map((f) => f[k]).sort((a, b) => a - b)[found.length >> 1]);
  },
  /** A drawing as a picture file. @param back a colour to lay under it */
  async picture({ src, width, height, type, back, verify = false }) {
    const img = await open(src), [c, x] = sheet(width || img.naturalWidth, height || img.naturalHeight);
    if (back) (x.fillStyle = back), x.fillRect(0, 0, c.width, c.height);
    // Filled, not squeezed: what does not fit falls off evenly.
    const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    return verify ? checkedPng(c) : url(c, type);
  },
  async crop({ src, ratio }) {
    const img = await open(src), W = img.naturalWidth, H = img.naturalHeight;
    const w = Math.round(Math.min(W, H * ratio)), h = Math.round(Math.min(H, W / ratio)), [u, v] = heart(img, w, h), [c, x] = sheet(w, h);
    x.drawImage(img, -Math.min(W - w, Math.max(0, u)), -Math.min(H - h, Math.max(0, v)));
    return url(c);
  },
  /** Several pictures side by side with their numbers, to choose from. */
  async grid({ list, cols: want }) {
    const all = await Promise.all(list.map(open)), cols = want || (all.length === 3 ? 3 : 2), rows = Math.ceil(all.length / cols), gap = 18;
    const k = Math.min(1, 760 / all[0].naturalWidth), w = Math.round(all[0].naturalWidth * k), h = Math.round(all[0].naturalHeight * k);
    const [c, x] = sheet(cols * w + (cols + 1) * gap, rows * h + (rows + 1) * gap);
    x.fillStyle = '#f4f0ea';
    x.fillRect(0, 0, c.width, c.height);
    await document.fonts.load('800 40px Nunito');
    all.forEach((img, i) => {
      const u = gap + (i % cols) * (w + gap), v = gap + Math.floor(i / cols) * (h + gap), r = 30;
      x.save();
      x.beginPath();
      x.roundRect(u, v, w, h, 18);
      x.clip();
      x.fillStyle = '#fff';
      x.fillRect(u, v, w, h);
      x.drawImage(img, u, v, w, h);
      x.restore();
      x.beginPath();
      x.arc(u + r + 16, v + r + 16, r, 0, 7);
      x.fillStyle = 'rgba(28, 18, 48, 0.82)';
      x.fill();
      x.fillStyle = '#fff';
      x.font = '800 36px Nunito, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(String(i + 1), u + r + 16, v + r + 18);
    });
    return url(c, 'image/jpeg');
  },
  /** Two pictures next to each other at the same height, with a word below each. */
  async compare({ left, right, words = ['The original', 'Bob’s drawing'] }) {
    const all = await Promise.all([left, right].map(open)), h = 760, gap = 22, foot = 54, wide = all.map((img) => Math.min(1100, Math.round((h * img.naturalWidth) / img.naturalHeight)));
    const [c, x] = sheet(wide[0] + wide[1] + gap * 3, h + gap + foot);
    x.fillStyle = '#f7f3ec';
    x.fillRect(0, 0, c.width, c.height);
    await document.fonts.load('700 24px Nunito');
    all.forEach((img, i) => {
      const u = gap + i * (wide[0] + gap), k = Math.min(wide[i] / img.naturalWidth, h / img.naturalHeight), w = img.naturalWidth * k, v = img.naturalHeight * k;
      x.save();
      x.beginPath();
      x.roundRect(u + (wide[i] - w) / 2, gap + (h - v) / 2, w, v, 12);
      x.clip();
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, u + (wide[i] - w) / 2, gap + (h - v) / 2, w, v);
      x.restore();
      x.fillStyle = '#5a5262';
      x.font = '700 24px Nunito, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(words[i], u + wide[i] / 2, gap + h + foot / 2 - 2);
    });
    return url(c, 'image/jpeg');
  },
  /**
   * The picture within a window on the screen: the area full of colours and shades that lies under the pointer, or else the largest.
   * @param area, pointer in parts of the picture, 0 to 1 @returns null when there is none to be sure of
   */
  async region({ src, area = { x: 0, y: 0, w: 1, h: 1 }, pointer = null }) {
    const img = await open(src), box = photoIn(img, area, pointer);
    if (!box) return null;
    const [c, x] = sheet(box.w, box.h);
    x.drawImage(img, -box.x, -box.y);
    const at = trimmed(x.getImageData(0, 0, c.width, c.height)), [cut, y] = sheet(at.w, at.h);
    y.drawImage(c, -at.x, -at.y);
    return url(cut);
  },
  async effect({ src, name, amount = 1 }) {
    const img = await open(src), W = img.naturalWidth, H = img.naturalHeight;
    if (name === 'left' || name === 'right') {
      const [c, x] = sheet(H, W);
      x.translate(c.width / 2, c.height / 2);
      x.rotate(name === 'left' ? -Math.PI / 2 : Math.PI / 2);
      x.drawImage(img, -W / 2, -H / 2);
      return url(c);
    }
    const [c, x] = sheet(W, H);
    if (name === 'mirror' || name === 'flop') {
      x.setTransform(name === 'mirror' ? -1 : 1, 0, 0, name === 'mirror' ? 1 : -1, name === 'mirror' ? W : 0, name === 'mirror' ? 0 : H);
      x.drawImage(img, 0, 0);
      return url(c);
    }
    if (Object.hasOwn(FILTER, name)) x.filter = FILTER[name](amount);
    if (name === 'blur' || name === 'softer') x.drawImage(img, -12, -12, W + 24, H + 24); // no pale rim
    x.drawImage(img, 0, 0, W, H);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-atop'; // a clear background stays clear
    if (Object.hasOwn(TINT, name)) {
      const [t, y] = drawn(img, W, H);
      y.globalCompositeOperation = 'soft-light';
      y.fillStyle = TINT[name];
      y.fillRect(0, 0, W, H);
      x.globalAlpha = Math.min(1, 0.62 * amount);
      x.drawImage(t, 0, 0);
    } else if (name === 'sharper') sharpen(x, W, H, 0.55 * amount);
    else if (name === 'pixel') {
      const n = 112 / Math.max(W, H), [s, y] = drawn(img, W * n, H * n);
      few(y, s.width, s.height);
      x.clearRect(0, 0, W, H);
      x.globalCompositeOperation = 'source-over';
      x.imageSmoothingEnabled = false;
      x.drawImage(s, 0, 0, W, H);
    } else if (name === 'halftone') dots(x, W, H);
    else if (name === 'vignette') {
      const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56);
      g.addColorStop(0, 'rgba(20, 8, 30, 0)');
      g.addColorStop(1, 'rgba(20, 8, 30, 0.6)');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
    } else if (name === 'frame') {
      const b = Math.round(Math.min(W, H) * 0.055), [f, y] = sheet(W + b * 2, H + b * 2);
      y.fillStyle = '#fdfbf6';
      y.fillRect(0, 0, f.width, f.height);
      y.drawImage(img, b, b);
      y.strokeStyle = 'rgba(40, 30, 50, 0.22)';
      y.strokeRect(b - 0.5, b - 0.5, W + 1, H + 1);
      return url(f);
    }
    return url(c);
  },
};

function sharpen(x, W, H, a) {
  const from = x.getImageData(0, 0, W, H), to = x.createImageData(W, H), s = from.data, d = to.data;
  d.set(s);
  for (let v = 1; v < H - 1; v++) for (let u = 1; u < W - 1; u++) for (let k = 0, i = (v * W + u) * 4; k < 3; k++) d[i + k] = s[i + k] + a * (4 * s[i + k] - s[i + k - 4] - s[i + k + 4] - s[i + k - W * 4] - s[i + k + W * 4]);
  x.putImageData(to, 0, 0);
}
/** A palette as small as an old console's, with the mixing pattern of those days. */
function few(x, W, H) {
  const im = x.getImageData(0, 0, W, H), d = im.data, M = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const t = (M[(((p / W) | 0) % 4) * 4 + ((p % W) % 4)] / 16 - 0.47) * 26;
    for (let k = 0; k < 3; k++) d[i + k] = Math.round((d[i + k] + t) / 42.5) * 42.5;
    d[i + 3] = d[i + 3] > 127 ? 255 : 0;
  }
  x.putImageData(im, 0, 0);
}
/** Printed dots in the darker parts, as in a comic. */
function dots(x, W, H) {
  const step = Math.max(6, Math.round(Math.max(W, H) / 150)), im = x.getImageData(0, 0, W, H).data;
  x.fillStyle = 'rgba(30, 15, 60, 0.5)';
  for (let v = 0, row = 0; v < H; v += step, row++) for (let u = row % 2 ? step / 2 : 0; u < W; u += step) {
    const i = ((v | 0) * W + (u | 0)) * 4, l = (im[i] * 0.3 + im[i + 1] * 0.59 + im[i + 2] * 0.11) / 255;
    if (l > 0.72) continue;
    x.beginPath();
    x.arc(u, v, step * 0.52 * Math.sqrt(0.75 - l), 0, 7);
    x.fill();
  }
}

bobApi.on('canvas:easel', async ({ job, name, args }) => {
  try {
    if (!Object.hasOwn(DO, name)) throw new Error('unknown');
    bobApi.send('canvas:easeldone', { job, value: await DO[name](args) });
  } catch (e) {
    bobApi.send('canvas:easeldone', { job, error: e.message });
  }
});
bobApi.send('canvas:easelready');
