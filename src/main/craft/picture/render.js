'use strict';
// From a checked design to its files: a picture for each page and size, a PDF for the printer with real letters and bleed, a layered PSD,
// and a drawing by itself as SVG. What the critic has to know is measured on the way.
const fs = require('fs');
const path = require('path');
const { read, html, photo, measureOf } = require('./page');
const { sizeOf, MM } = require('./sizes');
const { allowed, OWN } = require('./files');
const png = require('./png');
const psd = require('./psd');
const eye = require('./eye');
const kit = require('./kit');
const pictures = require('../pictures');
const stages = require('./stage');

const LOOK = 1400; // pixels along the longer side of what the critic sees
const PSD_MOST = 3600, PNG_MOST = 7400, LAYERS = 24;
const BLEED = 3; // mm
const bad = (text) => Object.assign(new Error(text), { mend: true });
const clean = (s) => s.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50) || 'Design';

const linear = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const light = (d, i) => 0.2126 * linear[d[i]] + 0.7152 * linear[d[i + 1]] + 0.0722 * linear[d[i + 2]];
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** How well each run of words stands out from what is really behind it, by comparing the page with and without words. */
function contrasts(texts, full, bare, k, words) {
  for (const t of texts) {
    Object.assign(t, stands(t.x, t.y, t.w, t.h));
    // A letter is lost when something hides it, and also when only it stands on a ground that is too much like it.
    const short = Math.min(full.w, full.h) / k, least = t.size >= short * 0.045 || (t.weight >= 700 && t.size >= short * 0.034) ? 1.7 : 2.6;
    t.lost = t.contrast < 1.3 ? [] : t.bits.filter(([x, y, w, h]) => { const should = there(x, y, w, h), one = should > 6 && stands(x, y, w, h); return one && (one.count < should * 0.8 || (t.contrast > least * 1.4 && one.contrast < least)); }).map((b) => b[4]);
    delete t.bits;
  }
  /** How many of the points looked at belong to letters. */
  function there(x, y, w, h) {
    let n = 0;
    walk(x, y, w, h, (i) => { if (words.data[i + 3] > 90) n++; });
    return n;
  }
  function walk(x, y, w, h, visit) {
    const x0 = Math.max(0, Math.floor(x * k)), y0 = Math.max(0, Math.floor(y * k)), x1 = Math.min(full.w, Math.ceil((x + w) * k)), y1 = Math.min(full.h, Math.ceil((y + h) * k)), step = Math.max(1, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 60000)));
    for (let j = y0; j < y1; j += step) for (let g = x0; g < x1; g += step) visit((j * full.w + g) * 4);
  }
  function stands(x, y, w, h) {
    const got = [], a = full.data, b = bare.data;
    walk(x, y, w, h, (i) => {
      const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (d > 12) got.push({ d, r: ratio(light(a, i), light(b, i)) });
    });
    // The edges of letters are half-tones: the strongest half of the pixels shows the colour itself.
    got.sort((p, q) => q.d - p.d);
    const core = got.slice(0, Math.max(1, Math.ceil(got.length * 0.5))).map((g) => g.r).sort((p, q) => p - q);
    return { count: got.filter((g) => g.d > 40).length, contrast: got.length < 4 ? 1 : core[Math.floor(core.length / 2)] };
  }
}

/** The layers of what is on the stage now, each only as large as it is. */
async function layered(stage, { w, h }, scale) {
  const list = await stage.ask(eye.call(eye.layers, LAYERS)), out = [], W = Math.round(w * scale), H = Math.round(h * scale);
  for (const [n, l] of list.entries()) {
    await stage.ask(eye.call(eye.only, n));
    if (!n) { out.push({ ...l, x: 0, y: 0, image: png.decode(await stage.shot({ scale })) }); continue; }
    // A small look first says where the layer is, so that only that part is fetched in full size.
    const k = Math.min(1, 700 / Math.max(w, h)), small = png.decode(await stage.shot({ scale: k, clear: true })), { data } = small;
    let x0 = small.w, y0 = small.h, x1 = -1, y1 = -1;
    for (let y = 0; y < small.h; y++) for (let x = 0; x < small.w; x++) if (data[(y * small.w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) continue;
    const px = (v, most) => Math.max(0, Math.min(most, v)), X = px(Math.floor(((x0 - 1) / k) * scale), W), Y = px(Math.floor(((y0 - 1) / k) * scale), H), cw = px(Math.ceil(((x1 + 2) / k) * scale), W) - X, ch = px(Math.ceil(((y1 + 2) / k) * scale), H) - Y;
    out.push({ ...l, x: X, y: Y, image: png.decode(await stage.shot({ scale, clear: true, part: [X / scale, Y / scale, cw / scale, ch / scale] })) });
  }
  await stage.ask(eye.call(eye.only, -1));
  return { layers: out, W, H };
}

/** Pages for the printer: the real page in the middle, and round it what the knife may cut into, mirrored from the edge. */
async function forPrint(pages) {
  const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js'), doc = await PDFDocument.create(), pt = (mm) => (mm / 25.4) * 72, b = pt(BLEED);
  for (const { pdf, image, size } of pages) {
    const [w, h] = size.mm.map(pt), page = doc.addPage([w + 2 * b, h + 2 * b]), n = Math.round((BLEED / size.mm[0]) * image.w), { w: iw, h: ih } = image;
    const put = async (x, y, cw, ch, flip, at) => { const im = await doc.embedPng(png.encode(png.cut(image, x, y, cw, ch, flip))); page.drawImage(im, { x: at[0], y: at[1], width: at[2], height: at[3] }); };
    const X = { flipX: true }, Y = { flipY: true }, XY = { flipX: true, flipY: true };
    await put(0, 0, n, ih, X, [0, b, b, h]); await put(iw - n, 0, n, ih, X, [w + b, b, b, h]);
    await put(0, 0, iw, n, Y, [b, h + b, w, b]); await put(0, ih - n, iw, n, Y, [b, 0, w, b]);
    await put(0, 0, n, n, XY, [0, h + b, b, b]); await put(iw - n, 0, n, n, XY, [w + b, h + b, b, b]);
    await put(0, ih - n, n, n, XY, [0, 0, b, b]); await put(iw - n, ih - n, n, n, XY, [w + b, 0, b, b]);
    const [inner] = await doc.embedPdf(pdf, [0]);
    page.drawPage(inner, { x: b, y: b, width: w, height: h });
    page.setTrimBox(b, b, w, h);
    page.setBleedBox(0, 0, w + 2 * b, h + 2 * b);
  }
  doc.setCreator('Bob');
  return Buffer.from(await doc.save());
}

/**
 * @param o { whole: with all its files, or only what it takes to judge it, which is ten times as quick; source, title, options: { size, also, files }, dir, signal, step(text), known: all that was said, for which files may be read }
 * @returns { files, pictures, facts, notes, seen: what was measured, for ../../critic/measures/picture.js }
 */
async function render({ source, title, options = {}, dir, signal, step = () => {}, known = '', whole = true, ctx = null, ask = null }) {
  const design = read(source), files = [], notes = [], seen = [], shown = [], printed = [];
  if (design.wrong.length) throw bad(design.wrong.join('\n'));
  const photos = design.images.map((src) => {
    if (!allowed(src, { known, dirs: [...OWN, dir] })) throw bad(`“${src}” is no picture that they have named. Use only whole paths that were given to you; without one, work with type, colour and drawn shapes.`);
    if (!fs.existsSync(src)) throw bad(`There is no file “${src}”. Do without it.`);
    return photo(src);
  });
  // Free photographs. One that can’t be had becomes a drawing, and where nothing can be drawn the designer is told.
  const freed = [], tells = [];
  if (design.wants.length) {
    const page = design.pages[0].attrs, tone = kit.PALETTES[page.palette || 'mono'], got = await pictures.gather(design.wants.map((line) => ({ line: `photo: ${line}`, w: 4, h: 3 })), { ctx, ask, signal, step, dir, ...(/^#[\da-f]{6}$/i.test(tone[0]) ? { paper: tone[0], spot: tone[2] } : {}) });
    const none = design.wants.filter((_, i) => !got.got[i]);
    if (none.length) throw bad(`There is no photo and no drawing of “${none.join('”, “')}”. Do without: let type, shape and colour carry it, or draw it as SVG.`);
    tells.push(...got.tells);
    for (const g of got.got) freed.push({ url: pictures.address(g), credit: g.credit });
    notes.push(...freed.filter((f) => f.credit).map((f) => `Photo: ${f.credit}`));
  }
  const extra = String(options.also || '').split(/\s*[+,]\s*|\s+and\s+/).filter(Boolean).map((s) => { const z = sizeOf(s); if (!z) throw bad(`options also: there is no size “${s}”.`); return z; }).slice(0, 6);
  const want = new Set(String(options.files || '').toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const jobs = design.pages.flatMap((page, i) => { const own = sizeOf(page.attrs.size) || sizeOf(options.size) || sizeOf('portrait'); return [{ page, i, size: own, main: true }, ...extra.filter((z) => z.name !== own.name).map((size) => ({ page, i, size, main: false }))]; });
  const stage = await stages.open({ signal });
  const save = (name, data, what) => { const file = path.join(dir, name); fs.writeFileSync(file, data); files.push({ path: file, what }); return file; };
  const base = clean(title), many = design.pages.length > 1;
  const nameOf = (j) => `${base}${many ? ` ${clean(j.page.attrs.name || String(j.i + 1)).toLowerCase()}` : ''}${j.main ? '' : ` ${j.size.name}`}`;
  try {
    for (const j of jobs) {
      if (signal?.aborted) throw new Error('stopped');
      const m = measureOf(j.size), long = Math.max(m.w, m.h), scale = Math.min(m.scale, PNG_MOST / long);
      step(jobs.length > 1 ? `Rendering ${nameOf(j)}` : 'Rendering it');
      await stage.show(html(design, j.page, j.size, photos, freed), m);
      await stage.ask(eye.call(eye.settle));
      const found = await stage.ask(eye.call(eye.look)), k = Math.min(1, 1600 / long);
      const full = png.decode(await stage.shot({ scale: k }));
      await stage.ask(eye.call(eye.wordless, true));
      const bare = png.decode(await stage.shot({ scale: k }));
      await stage.ask(eye.call(eye.wordless, false));
      await stage.ask(eye.call(eye.wordy, true));
      const words = png.decode(await stage.shot({ scale: k, clear: true }));
      await stage.ask(eye.call(eye.wordy, false));
      contrasts(found.texts, full, bare, k, words);
      seen.push({ ...found, page: nameOf(j), size: j.size, scale: m.scale, tones: tonesOf(bare) });
      const shot = path.join(dir, `look-${shown.length + 1}.png`);
      fs.writeFileSync(shot, await stage.shot({ scale: Math.min(2, LOOK / long) }));
      shown.push({ file: shot, w: m.w, h: m.h });
      if (!whole) continue;
      const picture = await stage.shot({ scale }), dpi = j.size.mm ? Math.round((scale / m.scale) * 300) : 0;
      save(`${nameOf(j)}.png`, dpi ? png.withDpi(picture, dpi) : picture, `${Math.round(m.w * scale)} x ${Math.round(m.h * scale)} pixels${dpi ? `, ${dpi} dpi` : ''}`);
      if (want.has('jpg') || want.has('jpeg') || picture.length > 5e6) save(`${nameOf(j)}.jpg`, await stage.shot({ scale, jpeg: 92 }), 'smaller, for sending and uploading');
      if (j.main && (j.size.mm || want.has('pdf'))) printed.push({ size: j.size, m, image: j.size.mm ? png.decode(picture) : null, pdf: await stage.pdf() });
      const own = j.main && (want.has('svg') || /^(?:logo|icon)$/.test(j.size.name) || /^\s*<svg\b[^]*<\/svg>\s*$/.test(j.page.html)) ? await stage.ask(eye.call(eye.drawing)) : null;
      if (own) save(`${nameOf(j)}.svg`, drawn(own), 'sharp at every size');
      else if (want.has('svg') && j.main) notes.push('SVG is only possible when the page holds one <svg> and nothing else.');
      if (j.main && j.i < 4 && !want.has('nopsd')) {
        step('Putting it into layers');
        const s = Math.min(m.scale, PSD_MOST / long), { layers, W, H } = await layered(stage, m, s);
        if (layers.length) save(`${nameOf(j)} layers.psd`, psd.write({ w: W, h: H, dpi: j.size.mm ? Math.round((s / m.scale) * 300) : 72, layers, whole: s === scale ? png.decode(picture) : png.decode(await stage.shot({ scale: s })) }), `${layers.length} layers, for Photoshop, GIMP or Photopea`);
      }
    }
    if (printed.length) {
      const paper = printed.every((p) => p.size.mm);
      save(`${base}${paper ? ' for print' : ''}.pdf`, paper ? await forPrint(printed) : await joined(printed), paper ? `for the printer, with ${BLEED} mm bleed` : 'PDF');
    }
    const looks = shown.length > 1 ? [await sheet(stage, shown, dir)] : [shown[0].file], first = jobs[0].size;
    if (!whole) files.push({ path: looks[0], what: 'a first look' });
    files.sort((a, b) => rank(a.path) - rank(b.path));
    return { files, pictures: looks, facts: { size: first.mm ? `${first.mm.join(' x ')} mm` : `${first.w} x ${first.h}`, ...(jobs.length > 1 ? { pictures: jobs.length } : {}) }, notes, tells, seen, known };
  } catch (e) {
    if (signal?.aborted) throw new Error('stopped');
    throw e;
  } finally { await stage.close(); }
}
const rank = (f) => ['.png', '.jpg', '.pdf', '.svg', '.psd'].indexOf(path.extname(f));

/** What there is besides words, in 12 fields across and as many as fit down: how much goes on in each. */
function tonesOf({ w, h, data }) {
  const cols = 12, rows = Math.max(3, Math.round((h / w) * cols)), busy = Array(cols * rows).fill(0), n = Array(cols * rows).fill(0);
  for (let y = 1; y < h; y += 2) for (let x = 1; x < w; x += 2) { const i = (y * w + x) * 4, at = Math.floor((y / h) * rows) * cols + Math.floor((x / w) * cols), l = data[i] + data[i + 1] + data[i + 2]; n[at]++; if (Math.abs(l - data[i - 4] - data[i - 3] - data[i - 2]) > 36 || Math.abs(l - data[i - w * 4] - data[i - w * 4 + 1] - data[i - w * 4 + 2]) > 36) busy[at]++; }
  return { cols, rows, busy: busy.map((b, i) => Math.round((b / (n[i] || 1)) * 100) / 100) };
}

/** Several pages beside each other, for one look at all of them. */
async function sheet(stage, shown, dir) {
  const H = 640, wide = shown.map((s) => Math.round((s.w / s.h) * H)), max = 1500, rows = [[]];
  let at = 0;
  shown.forEach((s, i) => { const w = Math.min(wide[i], max); if (at + w > max && rows.at(-1).length) (rows.push([]), (at = 0)); rows.at(-1).push({ ...s, w }); at += w + 24; });
  const W = Math.max(...rows.map((r) => r.reduce((n, s) => n + s.w + 24, 24))), T = rows.length * (H + 24) + 24;
  await stage.show(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{margin:0;background:#8d8d92;padding:12px}div{display:flex}img{margin:12px;height:${H}px}</style>${rows.map((r) => `<div>${r.map((s) => `<img style="width:${s.w}px;height:auto;max-height:${H}px;object-fit:contain" src="data:image/png;base64,${fs.readFileSync(s.file).toString('base64')}">`).join('')}</div>`).join('')}`, { w: W, h: T });
  await stage.ask(eye.call(eye.settle));
  const file = path.join(dir, 'look-all.png');
  fs.writeFileSync(file, await stage.shot({ scale: Math.min(1, 1600 / Math.max(W, T)) }));
  return file;
}

async function joined(pages) {
  if (pages.length === 1) return pages[0].pdf;
  const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js'), doc = await PDFDocument.create();
  for (const { pdf } of pages) { const from = await PDFDocument.load(pdf); doc.addPage((await doc.copyPages(from, [0]))[0]); }
  return Buffer.from(await doc.save());
}

/** The drawing with its typefaces inside, so that it looks the same elsewhere. */
function drawn({ svg }) {
  const used = kit.faces(svg.replace(/&quot;/g, '"'));
  return `<?xml version="1.0" encoding="UTF-8"?>\n${used ? svg.replace(/^(<svg[^>]*>)/, `$1<style>${used}</style>`) : svg}\n`;
}

module.exports = { render, contrasts, BLEED, MM };
