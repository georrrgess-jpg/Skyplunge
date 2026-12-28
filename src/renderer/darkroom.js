// A window that is never shown: it turns pictures into other formats and sizes, and pages of a PDF into pictures.
// Files come in as bytes and go out as bytes; nothing leaves this PC. Used by main/toolkit/darkroom.js.
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const SIDE = 16000, AREA = 120e6; // dots, as many as a canvas takes without trouble

const canvas = (w, h) => {
  const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), x = c.getContext('2d', { willReadFrequently: false });
  if (!x) throw new Error('large');
  x.imageSmoothingQuality = 'high';
  return [c, x];
};

async function decode(bytes, { turned = true } = {}) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 600));
  if (/<svg[\s>]/i.test(head)) {
    const img = new Image(), url = URL.createObjectURL(new Blob([bytes], { type: 'image/svg+xml' }));
    img.src = url;
    try {
      await img.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
    const w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = Math.max(1, 1600 / Math.max(w, h)); // it has no size of its own that would be worth keeping
    return Object.assign(img, { width: w * k, height: h * k });
  }
  try {
    return await createImageBitmap(new Blob([bytes]), { imageOrientation: turned ? 'from-image' : 'none' });
  } catch {
    throw new Error('unreadable');
  }
}

/** In steps of a half, or thin lines would come and go. */
function sized(img, w, h, back = '') {
  let from = img, fw = img.width, fh = img.height;
  while (fw / 2 > w && fh / 2 > h) {
    const [c, x] = canvas(fw / 2, fh / 2);
    x.drawImage(from, 0, 0, c.width, c.height);
    [from, fw, fh] = [c, c.width, c.height];
  }
  const [c, x] = canvas(w, h);
  if (back) (x.fillStyle = back), x.fillRect(0, 0, c.width, c.height);
  x.drawImage(from, 0, 0, c.width, c.height);
  return c;
}

/** By a quarter, a half or three, clockwise. */
function turned(img, by) {
  if (!(by % 360)) return img;
  const lying = by % 180 !== 0, [c, x] = canvas(lying ? img.height : img.width, lying ? img.width : img.height);
  x.translate(c.width / 2, c.height / 2);
  x.rotate((by * Math.PI) / 180);
  x.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
  img.close?.();
  return c;
}

const bytesOf = async (c, to, quality) => {
  const blob = await c.convertToBlob({ type: TYPES[to], quality });
  if (blob.type !== TYPES[to]) throw new Error('large');
  return new Uint8Array(await blob.arrayBuffer());
};

function clear(img) {
  const k = Math.min(1, 400 / Math.max(img.width, img.height)), [c, x] = canvas(img.width * k, img.height * k);
  x.drawImage(img, 0, 0, c.width, c.height);
  const { data } = x.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

/** As good as it can be within so many bytes: first the quality goes down to what still looks fine, then the size. */
async function within(img, w, h, to, under, back) {
  for (let k = 1; ; k *= 0.8) {
    const c = sized(img, w * k, h * k, back);
    if (to !== 'png') {
      let low = 0.45, high = 0.92, best = await bytesOf(c, to, high);
      if (best.length <= under) return { c, bytes: best };
      best = await bytesOf(c, to, low);
      if (best.length <= under) {
        for (let i = 0; i < 5; i++) {
          const q = (low + high) / 2, now = await bytesOf(c, to, q);
          if (now.length <= under) (low = q), (best = now);
          else high = q;
        }
        return { c, bytes: best };
      }
    } else {
      const bytes = await bytesOf(c, to);
      if (bytes.length <= under) return { c, bytes };
    }
    if (Math.max(c.width, c.height) < 160) throw new Error('under');
  }
}

let pdfjs = null;
const open = new Map(); // key: the document
async function pdf() {
  return (pdfjs ??= (async () => {
    globalThis.pdfjsWorker = await import('/pdfjs/legacy/build/pdf.worker.min.mjs'); // in this very page: nobody sees it stand still
    return import('/pdfjs/legacy/build/pdf.min.mjs');
  })());
}

const DO = {
  /**
   * @param most on its longer side, or `width`/`height`, or `scale`; `turn` in degrees, clockwise; `to` jpg, png, webp or 'small' for the one that fits it best
   * @returns { bytes, w, h, from: { w, h }, to }
   */
  async picture({ bytes, to, most = 0, width = 0, height = 0, scale = 0, quality = 0.9, under = 0, turn = 0 }) {
    const img = turned(await decode(bytes), turn), W = img.width, H = img.height;
    let k = scale || 1;
    if (most) k = Math.min(1, most / Math.max(W, H));
    let w = W * k, h = H * k;
    if (width || height) [w, h] = width && height ? [width, height] : width ? [width, (H * width) / W] : [(W * height) / H, height];
    const limit = Math.min(1, SIDE / Math.max(w, h), Math.sqrt(AREA / (w * h)));
    [w, h] = [w * limit, h * limit];
    if (to === 'small') to = clear(img) ? 'webp' : 'jpg';
    const back = to === 'jpg' ? '#ffffff' : '';
    const { c, bytes: out } = under ? await within(img, w, h, to, under, back) : await (async (c) => ({ c, bytes: await bytesOf(c, to, quality) }))(sized(img, w, h, back));
    img.close?.();
    return { bytes: out, w: c.width, h: c.height, from: { w: Math.round(W), h: Math.round(H) }, to };
  },
  /** A picture out of a PDF, smaller. @param kind 'raw' for bare dots with n colours each */
  async shrink({ bytes, kind, w, h, n, most, quality }) {
    let img;
    if (kind === 'raw') {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0, k = 0; i < w * h; i++, k += n) {
        data[i * 4] = bytes[k];
        data[i * 4 + 1] = bytes[n === 3 ? k + 1 : k];
        data[i * 4 + 2] = bytes[n === 3 ? k + 2 : k];
        data[i * 4 + 3] = 255;
      }
      img = await createImageBitmap(new ImageData(data, w, h));
    } else img = await decode(bytes, { turned: false });
    const k = Math.min(1, most / Math.max(img.width, img.height)), c = sized(img, img.width * k, img.height * k);
    img.close?.();
    return { bytes: await bytesOf(c, 'jpg', quality), w: c.width, h: c.height };
  },
  async pdfopen({ key, bytes }) {
    const { getDocument, VerbosityLevel } = await pdf();
    let task;
    try {
      task = getDocument({ data: bytes, verbosity: VerbosityLevel.ERRORS, wasmUrl: '/pdfjs/wasm/', standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, isEvalSupported: false, stopAtErrors: false });
      const doc = await task.promise;
      open.set(key, doc);
      return { pages: doc.numPages };
    } catch (e) {
      await task?.destroy().catch(() => {});
      throw new Error(e?.name === 'PasswordException' ? 'locked' : 'unreadable');
    }
  },
  /** @param black places that are painted over before it is packed, in points from the top left  @param crop only this part */
  async pdfpage({ key, page, dpi = 200, to = 'png', quality = 0.9, black = [], most = 8000, crop = null }) {
    const p = await open.get(key).getPage(page), one = p.getViewport({ scale: 1 }), want = dpi / 72;
    const viewport = p.getViewport({ scale: Math.min(want, most / Math.max(one.width, one.height)) });
    const c = Object.assign(document.createElement('canvas'), { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height) });
    // A window that is not shown never paints a frame, which 'display' would wait for.
    await p.render({ canvas: c, canvasContext: c.getContext('2d'), viewport, intent: 'print', background: '#ffffff' }).promise;
    if (black.length) {
      const x = c.getContext('2d'), k = viewport.scale;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = '#000000';
      for (const r of black) x.fillRect(Math.floor(r.x * k), Math.floor(r.y * k), Math.ceil(r.w * k) + 1, Math.ceil(r.h * k) + 1);
    }
    if (crop) {
      const k = viewport.scale, w = Math.max(1, Math.round(crop.w * k)), h = Math.max(1, Math.round(crop.h * k)), [part, x] = canvas(w, h);
      x.drawImage(c, Math.round(crop.x * k), Math.round(crop.y * k), w, h, 0, 0, w, h);
      p.cleanup();
      [c.width, c.height] = [0, 0];
      return { bytes: await bytesOf(part, to, quality), w, h };
    }
    const blob = await new Promise((r) => c.toBlob(r, TYPES[to], quality));
    p.cleanup();
    [c.width, c.height] = [0, 0];
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: Math.ceil(viewport.width), h: Math.ceil(viewport.height) };
  },
  /**
   * One picture out of a PDF, point for point; `bytes` is a PDF with nothing else on it.
   * @param black shapes to paint over (or white, with `light`), `look` shapes to say of whether they are of one color
   * @param to 'jpg', 'gray' for bare points, or 'bits' for eight of them in a byte
   */
  async pdfdots({ bytes, w, h, black = [], look = null, to = 'jpg', light = false }) {
    if (Math.max(w, h) > SIDE || w * h > AREA) throw new Error('large');
    const { getDocument, VerbosityLevel } = await pdf(), task = getDocument({ data: bytes, verbosity: VerbosityLevel.ERRORS, wasmUrl: '/pdfjs/wasm/', isEvalSupported: false, stopAtErrors: true });
    try {
      const p = await (await task.promise).getPage(1), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true });
      if (!x) throw new Error('large');
      await p.render({ canvas: c, canvasContext: x, viewport: p.getViewport({ scale: 1 }), intent: 'print', background: '#ffffff' }).promise;
      x.setTransform(1, 0, 0, 1, 0, 0);
      const shape = (q) => { x.beginPath(); q.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
      if (look) {
        // A JPEG blurs the edge of what was painted, so the outermost points do not count.
        let blank = true;
        for (const q of look) {
          const xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), l = Math.max(0, Math.ceil(Math.min(...xs)) + 3), t = Math.max(0, Math.ceil(Math.min(...ys)) + 3), r = Math.min(w, Math.floor(Math.max(...xs)) - 3), b = Math.min(h, Math.floor(Math.max(...ys)) - 3);
          if (r <= l || b <= t) continue;
          const { data } = x.getImageData(l, t, r - l, b - t);
          let low = 255, high = 0;
          for (let i = 0; i < data.length; i += 4) {
            const px = l + ((i / 4) % (r - l)) + 0.5, py = t + Math.floor(i / 4 / (r - l)) + 0.5;
            if (!q.every(([a, y], k) => { const [a2, y2] = q[(k + 1) % q.length], [a3, y3] = q[(k + 2) % q.length], s = Math.sign((a2 - a) * (y3 - y) - (y2 - y) * (a3 - a)), d = ((a2 - a) * (py - y) - (y2 - y) * (px - a)) / (Math.hypot(a2 - a, y2 - y) || 1); return d * s >= 3; })) continue;
            const v = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
            low = Math.min(low, v), high = Math.max(high, v);
          }
          if (high - low > 14) blank = false;
        }
        return { blank };
      }
      x.fillStyle = light ? '#ffffff' : '#000000';
      x.strokeStyle = x.fillStyle;
      x.lineWidth = 2;
      for (const q of black) shape(q), x.fill(), x.stroke();
      if (to === 'jpg') {
        const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.92));
        return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
      }
      const row = to === 'bits' ? Math.ceil(w / 8) : w, out = new Uint8Array(row * h);
      for (let y = 0; y < h; y += 512) {
        const many = Math.min(512, h - y), { data } = x.getImageData(0, y, w, many);
        for (let j = 0, i = 0; j < many; j++) for (let k = 0; k < w; k++, i += 4) {
          const v = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8, o = (y + j) * row;
          if (to !== 'bits') out[o + k] = v;
          else if (v > 127) out[o + (k >> 3)] |= 128 >> (k & 7);
        }
      }
      return { bytes: out, w, h };
    } finally {
      await task.destroy();
    }
  },
  /** Where each word stands, with y from the top. */
  async pdfwords({ key, page }) {
    const p = await open.get(key).getPage(page), v = p.getViewport({ scale: 1 }), { items } = await p.getTextContent();
    const out = [];
    for (const it of items) {
      if (!it.str?.trim()) continue;
      const [a, b, , , x, y] = it.transform;
      if (Math.abs(b) > Math.abs(a)) continue; // letters that stand on their side
      const [px, py] = v.convertToViewportPoint(x, y);
      out.push({ s: it.str, x: px, y: py, w: it.width, h: it.height || Math.abs(it.transform[3]) });
    }
    p.cleanup();
    return out;
  },
  async pdfclose({ key }) {
    const doc = open.get(key);
    open.delete(key);
    await doc?.loadingTask.destroy();
  },
};

globalThis.bobApi?.on('canvas:darkroom', async ({ job, name, args }) => {
  try {
    if (!Object.hasOwn(DO, name)) throw new Error('unknown');
    bobApi.send('canvas:darkdone', { job, value: await DO[name](args) });
  } catch (e) {
    bobApi.send('canvas:darkdone', { job, error: String(e?.message || e) });
  }
});
globalThis.darkroom = DO; // for the tests
globalThis.bobApi?.send('canvas:darkready');
