'use strict';
// The whole way of blacking out: take it out, take out what is hidden, write the file anew, read it again with two readers and
// look whether anything is left. A page where that is not sure becomes a picture with the places painted over.
const { open, save, pdfLib, said } = require('./open');
const { Eraser, covered, meet, corners, onPicture } = require('./blackout');
const { Walker, every, N } = require('./walk');
const { scrub, leftovers } = require('./scrub');
const { find, lettersOf, textOf } = require('./find');
const { notes, takeOff } = require('./notes');
const { wiped, about } = require('./dots');
const { frame } = require('./frame');
const { number } = require('./content');
const { sweep } = require('./tidy');
const { second } = require('./second');

const DPI = 200;

/** What is seen of a page, as one picture and nothing else. */
async function picture(doc, page, ask, key, nr, places) {
  const { PDFRawStream } = pdfLib(), { context } = doc, f = frame(page);
  const got = await ask('pdfpage', { key, page: nr, dpi: DPI, to: 'jpg', quality: 0.88, black: places.map((r) => f.rectToView(r)) });
  const dict = context.obj({ Type: 'XObject', Subtype: 'Image', Width: got.w, Height: got.h, BitsPerComponent: 8, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode' });
  const ref = context.register(PDFRawStream.of(dict, new Uint8Array(got.bytes))), [a, b, c, d, e, g] = f.upright();
  page.node.set(N('Contents'), context.register(context.flateStream(`q ${[a * f.w, b * f.w, c * f.h, d * f.h, e, g].map(number).join(' ')} cm /Page Do Q`)));
  page.node.set(N('Resources'), context.obj({ XObject: { Page: ref } }));
  const all = notes(page), go = all.filter((n) => !(n.kind === 'Link' && !places.some((r) => n.rect.x0 < r.x1 && n.rect.x1 > r.x0 && n.rect.y0 < r.y1 && n.rect.y1 > r.y0)));
  if (go.length) takeOff(doc, page, go);
  for (const k of ['Group', 'Trans', 'AA', 'B']) page.node.delete(N(k));
}

/** Reads the new file and looks at each place again. @returns { pages: Map(number => why), left: [where] } */
async function check(bytes, { password, places, told, also = [], pictures, ask }) {
  const doc = await open(bytes, 'the copy', { password, need: 'own' }), walker = new Walker(doc), pages = doc.getPages(), bad = new Map();
  for (const [nr, rects] of places) {
    const node = walker.page(pages[nr - 1]);
    if (!pictures.has(nr)) for (const g of every(node, 'glyphs')) if (rects.some((r) => covered(g.quad, r))) { bad.set(nr, 'letters were left there'); break; }
    for (const im of every(node, 'images')) {
      const hit = rects.filter((r) => meet(im.quad, corners(r)));
      if (!hit.length || !im.stream) { if (hit.length) bad.set(nr, 'a picture was left there'); continue; }
      const list = [im.stream, ...['SMask', 'Mask'].map((k) => im.stream.dict.lookup(N(k))).filter((s) => s?.dict)];
      for (const s of list) {
        const a = about(s.dict), polys = hit.map((r) => onPicture(im.ctm, r, a.w, a.h)).filter(Boolean).map((q) => shrunk(q));
        if (!(await wiped(doc.context, s, polys.filter(Boolean), ask).catch(() => false))) bad.set(nr, 'a part of a picture was left there');
      }
    }
  }
  const want = { kinds: [], texts: told.map((text) => ({ text })) };
  if (told.length) {
    const other = await second(bytes, password);
    if (!other) throw said('another reader could not open the copy, so I have not saved it', 'left');
    try {
      for (const p of (await find(doc, want, { theirs: (n) => other.items(n), walker })).places) if (!pictures.has(p.page)) bad.set(p.page, 'the words can still be found on it');
    } finally {
      await other.close();
    }
  }
  const same = also.length ? (await find(doc, { kinds: [], texts: also.map((text) => ({ text })) }, { walker })).places.map((p) => p.page) : [];
  return { pages: bad, left: leftovers(doc, bytes, told, walker.seen, also), same: [...new Set(same)] };
}
/** The words that lie under places which were drawn by hand, line by line. A short one says too little to look for it elsewhere. */
function under(doc, places) {
  const walker = new Walker(doc), pages = doc.getPages(), out = new Set();
  for (const p of places) {
    walker.budget = 3e6;
    const { list } = lettersOf(walker, pages[p.page - 1]);
    for (const r of p.rects) for (const line of textOf(list.filter((g) => covered(g.quad, r))).split(/[\n\t]+/)) {
      const t = line.replace(/\s+/g, ' ').trim();
      if (t.replace(/[^\p{L}\p{N}]/gu, '').length > 3) out.add(t.slice(0, 200));
    }
  }
  return [...out];
}
/** A little smaller, since the edge of a point may belong to both sides. */
function shrunk(q) {
  const cx = q.reduce((n, p) => n + p[0], 0) / 4, cy = q.reduce((n, p) => n + p[1], 0) / 4, far = Math.min(Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]), Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1]));
  if (far < 3) return null;
  const k = 1 - 1.5 / far;
  return q.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}

/**
 * @param places [{ page, rects, own }] in the points of the page, `own` when it was drawn by hand  @param told the texts that shall be nowhere any more
 * @param ask the hidden page
 * @returns { bytes, pictures: [{ page, why }], letters, others, words, same } `words` lay under what was drawn by hand, and also stand on the pages `same`
 */
async function erase(bytes, { name = 'that PDF', password = '', places, told = [], ask, report = () => {} }) {
  const by = new Map(), pictures = new Map();
  for (const p of places) by.set(p.page, [...(by.get(p.page) || []), ...p.rects]);
  let key = '', others = 0;
  const own = places.filter((p) => p.own), also = own.length ? under(await open(bytes, name, { password }), own) : [];
  try {
    for (let round = 0; round < 3; round++) {
      const doc = await open(bytes, name, { password }), pages = doc.getPages();
      const eraser = new Eraser(doc, ask);
      // Read first and change later: the same picture or form may be used on several pages.
      for (const [i, page] of pages.entries()) {
        report(i, pages.length);
        const rects = by.get(i + 1);
        eraser.walker.budget = 3e6;
        if (!rects) {
          if (!pictures.has(i + 1) && !eraser.rest(page) && told.length) pictures.set(i + 1, 'its orders make no sense, so I could not look through them');
          if (!pictures.has(i + 1)) continue;
        } else if (!pictures.has(i + 1)) {
          const { unsure } = await eraser.page(page, rects);
          if (unsure.length) pictures.set(i + 1, unsure[0]);
        }
        if (!pictures.has(i + 1)) continue;
        if (!key) {
          key = `erase-${process.pid}-${Date.now()}`;
          const bare = password || doc.lock ? await save(Object.assign(await open(bytes, name, { password }), { lock: null })) : bytes;
          await ask('pdfopen', { key, bytes: bare });
        }
        await picture(doc, page, ask, key, i + 1, rects || []);
      }
      others = scrub(doc, [...told, ...also]);
      sweep(doc);
      const out = await save(doc), seen = await check(out, { password, places: by, told, also, pictures, ask });
      const more = [...seen.pages].filter(([n]) => !pictures.has(n));
      if (!more.length && !seen.left.length && !seen.pages.size) return { bytes: out, pictures: [...pictures].map(([page, why]) => ({ page, why })).sort((a, b) => a.page - b.page), letters: eraser.letters, others, words: also, same: seen.same };
      // Once more, with these pages as pictures. If it stands somewhere else, with every page that was touched.
      for (const [n, why] of more) pictures.set(n, why);
      if (!more.length) {
        if (round) throw said(`Something of it is still in “${name}”, and I can’t take it out for sure. So I have made no copy`, 'left');
        for (const n of by.keys()) if (!pictures.has(n)) pictures.set(n, 'something of it was still in the file');
      }
    }
    throw said(`I could not take it out of “${name}” for sure, so I have not saved a copy`, 'left');
  } finally {
    if (key) await ask('pdfclose', { key }).catch(() => {});
  }
}

module.exports = { erase, check, picture };
