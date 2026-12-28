'use strict';
// What a PDF carries along without showing it: who wrote it and with what, older versions, attachments, scripts, small
// pictures of the pages, words behind pictures. All of it is found here, and taken out when something is blacked out.
const { pdfLib } = require('./open');
const { N } = require('./walk');
const { plain, literal } = require('./seek');
const { plain: unpacked } = require('./filters');
const behind = require('./behind');

/** Every dictionary of the file once, with the object it is in. */
function* dicts(context) {
  const { PDFDict, PDFArray, PDFStream } = pdfLib(), seen = new Set();
  for (const [ref, top] of context.enumerateIndirectObjects()) {
    const next = [top];
    while (next.length) {
      const v = next.pop(), d = v instanceof PDFStream ? v.dict : v;
      if (d instanceof PDFDict) { if (seen.has(d)) continue; seen.add(d); yield [d, ref, top]; next.push(...d.values()); }
      else if (d instanceof PDFArray) { if (seen.has(d)) continue; seen.add(d); next.push(...d.asArray()); }
    }
  }
}

/** What is hidden in it. @param bytes the file as it was  @returns { author, title, program, versions, attachments, scripts, notes, layers, previews } */
function details(doc, bytes) {
  const { PDFDict, PDFArray, PDFStream } = pdfLib(), text = (d, k) => { try { return d?.lookup(N(k))?.decodeText?.() || ''; } catch { return ''; } };
  const info = doc.context.lookup(doc.context.trailerInfo.Info), out = { author: text(info, 'Author'), title: text(info, 'Title'), program: text(info, 'Creator') || text(info, 'Producer'), versions: 0, attachments: 0, scripts: 0, previews: 0, layers: 0, writers: 0, data: 0 };
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let ends = 0;
  for (let at = file.indexOf('%%EOF'); at >= 0; at = file.indexOf('%%EOF', at + 5)) ends++;
  // A file that is made to be read from the web has two ends, but only one version.
  const quick = /\/Linearized/.test(file.toString('latin1', 0, 1200));
  out.versions = Math.max(0, ends - (quick ? 2 : 1));
  if (doc.catalog.lookup(N('Metadata')) instanceof PDFStream) out.data++;
  for (const [d] of dicts(doc.context)) {
    if (d.lookup(N('Type')) === N('EmbeddedFile') || (d.has(N('EF')) && !d.has(N('Length')))) out.attachments += d.has(N('EF')) ? 1 : 0;
    if (d.has(N('JS'))) out.scripts++;
    if (d.has(N('Thumb'))) out.previews++;
    if (d.lookup(N('Type')) === N('OCG')) out.layers++;
    if (d.lookup(N('Subtype'))?.decodeText && d.has(N('T')) && d.has(N('Rect')) && !d.has(N('FT')) && d.lookup(N('Subtype')) !== N('Widget')) out.writers++;
  }
  if (doc.catalog.lookup(N('AcroForm'))?.has?.(N('XFA'))) out.data++;
  return out;
}

const ROOT = ['Metadata', 'PieceInfo', 'AF', 'AA', 'OpenAction', 'StructTreeRoot', 'MarkInfo', 'SpiderInfo', 'Threads', 'Perms', 'DSS', 'Collection', 'Legal', 'Requirements', 'Extensions'];
const EVERYWHERE = ['Metadata', 'PieceInfo', 'LastModified', 'AF', 'Thumb', 'StructParent', 'StructParents', 'Alternates', 'OPI', 'WC', 'EF', 'JS', 'RichMediaContent', 'DPart', 'Measure', 'PtData', 'VP'];

/**
 * Takes out what nobody sees.
 * @param told [text] what was blacked out, so that it is nowhere else either  @returns how many other strings had it
 */
function scrub(doc, told = []) {
  const { PDFDict, PDFArray, PDFStream, PDFString, PDFHexString, PDFInvalidObject, PDFName } = pdfLib(), { context, catalog } = doc;
  context.trailerInfo.Info = undefined;
  context.trailerInfo.ID = undefined;
  for (const k of ROOT) catalog.delete(N(k));
  const names = catalog.lookup(N('Names'));
  if (names instanceof PDFDict) for (const k of ['EmbeddedFiles', 'JavaScript', 'AlternatePresentations', 'Renditions', 'URLS', 'IDS', 'Templates']) names.delete(N(k));
  const form = catalog.lookup(N('AcroForm'));
  if (form instanceof PDFDict) form.delete(N('XFA')), form.delete(N('SigFlags'));
  require('./tidy').sweep(doc);
  behind.labels(doc, { always: told.length > 0 });
  behind.photos(doc);
  const has = finder(told);
  let more = told.length ? behind.rename(doc, has) : 0;
  for (const p of doc.getPages()) {
    const list = p.node.lookup(N('Annots'));
    if (!(list instanceof PDFArray)) continue;
    for (let i = list.size() - 1; i >= 0; i--) {
      const a = list.lookup(i), kind = a instanceof PDFDict && a.lookup(N('Subtype'))?.decodeText?.();
      if (['FileAttachment', 'RichMedia', 'Screen', 'Movie', 'Sound', '3D'].includes(kind)) { list.remove(i); continue; }
      // Who wrote a note, and when. In a field the same key is its name.
      // How it looks while it is pressed.
      const look = a instanceof PDFDict && a.lookup(N('AP'));
      if (look instanceof PDFDict) look.delete(N('D')), look.delete(N('R'));
      if (a instanceof PDFDict && kind !== 'Widget' && !a.has(N('FT'))) for (const k of ['T', 'M', 'CreationDate', 'NM']) a.delete(N(k));
    }
  }
  const isText = (v) => v instanceof PDFString || v instanceof PDFHexString, blank = PDFHexString.fromText('');
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (o instanceof PDFInvalidObject) context.delete(ref);
    else if (isText(o) && has(o)) context.assign(ref, blank), more++;
  }
  for (const [d] of dicts(context)) {
    for (const k of EVERYWHERE) if (d.has(N(k))) d.delete(N(k));
    const a = d.lookup(N('S'));
    if (a instanceof PDFName && ['JavaScript', 'Launch', 'SubmitForm', 'ImportData'].includes(a.decodeText())) d.delete(N('S')), d.delete(N('F')), d.delete(N('Win'));
    if (d.lookup(N('FT')) === N('Sig')) d.delete(N('V')); // it would no longer be true, and it holds a name
    const walk = (v, put) => {
      if (isText(v)) { if (has(v)) put(blank), more++; } else if (v instanceof PDFArray) for (let i = 0; i < v.size(); i++) walk(v.get(i), (x) => v.set(i, x));
    };
    if (!d.has(N('Ordering'))) for (const [k, v] of d.entries()) if (!['O', 'U'].includes(k.decodeText())) walk(v, (x) => d.set(k, x)); // what a type is made for is no text of theirs
  }
  return more;
}

const bare = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}@]/gu, '');
/** @returns (string of the file) => whether one of these texts stands in it, however it is written */
function finder(told) {
  const words = [...new Set(told.map((t) => t.trim()))].map((t) => literal(t)).filter(Boolean);
  // Long numbers are found in any grouping, and as a part of something longer.
  const numbers = [...new Set(told.map(bare))].filter((s) => s.replace(/\D/g, '').length >= 6);
  return (v) => {
    if (!words.length) return false;
    const all = [];
    if (typeof v === 'string') all.push(v);
    else {
      try { all.push(v.decodeText()); } catch {}
      all.push(Buffer.from(v.asBytes()).toString('latin1'));
    }
    for (const s of [...all]) if (/%[\da-f]{2}/i.test(s)) try { all.push(decodeURIComponent(s)); } catch {}
    return all.some((s) => { const p = plain(s), t = numbers.length ? bare(s) : ''; return words.some((r) => ((r.lastIndex = 0), r.test(p))) || numbers.some((n) => t.includes(n)); });
  };
}

/**
 * Looks through the whole file, unpacked, for texts that shall be gone.
 * @param read the streams that were read letter by letter already; there a word may be written in two parts
 * @param also texts that may still stand on a page, but nowhere behind it: in a bookmark, a note or a name
 * @returns [{ where }]
 */
function leftovers(doc, bytes, told, read = new Set(), also = []) {
  const { PDFStream, PDFString, PDFHexString, PDFDict, PDFArray, PDFName } = pdfLib(), out = [], has = finder(told), hasAny = also.length ? finder([...told, ...also]) : has;
  // A name of the file format itself, such as Page, is none of theirs. A long number in a name always is.
  const long = finder(told.filter((t) => t.replace(/\D/g, '').length >= 6)), orders = new Set([...behind.sheets(doc.context)].map(([s]) => s));
  for (const [d, k, key] of behind.called(doc)) if (hasAny((key ? k : d.lookup(k)).decodeText())) out.push({ where: 'a name' });
  // Only signs that can be read count: in packed data any three letters turn up by chance.
  const scan = (b, where) => { for (const s of [b.toString('latin1').replace(/\0/g, ''), b.toString('utf8')]) if (has(s.replace(/[^\x20-\x7e\u00a0-\uffff\n]+/g, '\u0001'))) return void out.push({ where }); };
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFStream && !read.has(o) && o.dict.lookup(N('Subtype')) !== N('Image')) {
      const kind = o.dict.lookup(N('Subtype'))?.decodeText?.() || '';
      let b = null;
      try { b = unpacked(o); } catch {}
      // The shapes of letters are numbers, where a short word means nothing.
      if (b && !/Type1C|OpenType/.test(kind) && !o.dict.has(N('Length1')) && !o.dict.has(N('FunctionType')) && !(o.dict.has(N('N')) && o.dict.has(N('Alternate')))) {
        scan(b, ref.tag);
        // The parts of a word that stand apart, and what is written in other signs: only seen once the orders are taken apart.
        if (orders.has(o) && behind.written(b).some(has)) out.push({ where: ref.tag });
      }
    }
    const next = [o instanceof PDFStream ? o.dict : o];
    while (next.length) {
      const v = next.pop();
      if (v instanceof PDFString || v instanceof PDFHexString) { if (hasAny(v)) out.push({ where: ref.tag }); } else if (v instanceof PDFName) { if (long(v.decodeText())) out.push({ where: ref.tag }); } else if (v instanceof PDFDict) { if (!v.has(N('Ordering'))) next.push(...v.keys(), ...v.values()); }
      else if (v instanceof PDFArray) next.push(...v.asArray());
    }
  }
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let ends = 0;
  for (let at = file.indexOf('%%EOF'); at >= 0; at = file.indexOf('%%EOF', at + 5)) ends++;
  if (ends > 1) out.push({ where: 'an older version' });
  return out;
}

module.exports = { details, scrub, leftovers, finder, dicts };
