'use strict';
// A type to write with on a PDF. The fourteen that every reader has are used where they can say it; for other letters a font that
// comes with Bob goes into the file, with only the letters that are needed.
const fs = require('fs');
const path = require('path');
const { pdfLib, said } = require('./open');
const { table } = require('./fonts');

const N = (s) => pdfLib().PDFName.of(s);
const FAMILY = { sans: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], serif: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], mono: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] };
const FILES = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
let codes = null;
const ansi = () => (codes ??= new Map(table('WinAnsiEncoding').map((c, i) => [c, i]).filter(([c, i]) => c && i >= 32).reverse()));

// --- a font with a few letters only ---------------------------------------------------------------
const kept = new Map();
/** What is needed of a TrueType file: its tables, and which letter is which drawing. */
function parsed(file) {
  if (kept.has(file)) return kept.get(file);
  const b = fs.readFileSync(file), t = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) { const o = 12 + i * 16; t[b.toString('latin1', o, o + 4)] = b.subarray(b.readUInt32BE(o + 8), b.readUInt32BE(o + 8) + b.readUInt32BE(o + 12)); }
  const map = new Map(), c = t.cmap;
  for (let i = 0; i < c.readUInt16BE(2); i++) {
    const at = c.readUInt32BE(8 + i * 8);
    if (c.readUInt16BE(at) !== 4) continue;
    const n = c.readUInt16BE(at + 6) / 2, u = (k) => c.readUInt16BE(at + k);
    for (let s = 0; s < n; s++) {
      const end = u(14 + s * 2), start = u(16 + n * 2 + s * 2), delta = u(16 + n * 4 + s * 2), off = u(16 + n * 6 + s * 2);
      for (let k = start; k <= end && k < 65535; k++) {
        const p = 16 + n * 6 + s * 2 + off + (k - start) * 2, g = off ? (at + p + 1 < c.length ? u(p) : 0) : k;
        const id = off && !g ? 0 : (g + delta) & 65535;
        if (id && !map.has(k)) map.set(k, id);
      }
    }
  }
  const long = t.head.readInt16BE(50) === 1, count = t.maxp.readUInt16BE(4), metrics = t.hhea.readUInt16BE(34), em = t.head.readUInt16BE(18);
  const at = (g) => (long ? t.loca.readUInt32BE(g * 4) : t.loca.readUInt16BE(g * 2) * 2);
  const out = { t, map, count, em, glyph: (g) => t.glyf.subarray(at(g), at(g + 1)), width: (g) => t.hmtx.readUInt16BE(Math.min(g, metrics - 1) * 4) / em, up: t.hhea.readInt16BE(4) / em, down: t.hhea.readInt16BE(6) / em };
  kept.set(file, out);
  return out;
}
/** The same file with every other drawing empty. */
function few(f, ids) {
  const want = new Set([0, ...ids]);
  for (const g of want) {
    const d = f.glyph(g);
    if (d.length < 10 || d.readInt16BE(0) >= 0) continue;
    // Put together from others: an accent and its letter.
    for (let i = 10, more = true; more;) { const flags = d.readUInt16BE(i); want.add(d.readUInt16BE(i + 2)); i += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0); more = !!(flags & 32); }
  }
  const loca = Buffer.alloc((f.count + 1) * 4), parts = [];
  let size = 0;
  for (let g = 0; g < f.count; g++) {
    loca.writeUInt32BE(size, g * 4);
    if (!want.has(g)) continue;
    const d = f.glyph(g), pad = Buffer.alloc((4 - (d.length % 4)) % 4);
    parts.push(d, pad);
    size += d.length + pad.length;
  }
  loca.writeUInt32BE(size, f.count * 4);
  const head = Buffer.from(f.t.head);
  head.writeInt16BE(1, 50);
  head.writeUInt32BE(0, 8);
  const tables = { 'cvt ': f.t['cvt '], fpgm: f.t.fpgm, glyf: Buffer.concat(parts), head, hhea: f.t.hhea, hmtx: f.t.hmtx, loca, maxp: f.t.maxp, prep: f.t.prep }, names = Object.keys(tables).filter((k) => tables[k]).sort();
  const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] || 0) << 24) | ((b[i + 1] || 0) << 16) | ((b[i + 2] || 0) << 8) | (b[i + 3] || 0))) >>> 0; return s; };
  const top = Buffer.alloc(12 + names.length * 16), body = [], power = 2 ** Math.floor(Math.log2(names.length));
  top.writeUInt32BE(0x00010000, 0); top.writeUInt16BE(names.length, 4); top.writeUInt16BE(power * 16, 6); top.writeUInt16BE(Math.log2(power), 8); top.writeUInt16BE((names.length - power) * 16, 10);
  let from = top.length;
  names.forEach((k, i) => {
    const b = tables[k], o = 12 + i * 16;
    top.write(k, o, 'latin1'); top.writeUInt32BE(sum(b), o + 4); top.writeUInt32BE(from, o + 8); top.writeUInt32BE(b.length, o + 12);
    const pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    body.push(b, pad);
    from += b.length + pad.length;
  });
  const out = Buffer.concat([top, ...body]), h = names.indexOf('head');
  out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, out.readUInt32BE(12 + h * 16 + 8) + 8);
  return out;
}

/** What a reader needs to turn the numbers in the text back into letters. */
function meanings(pairs) {
  const hex = (s) => Buffer.from(s, 'utf16le').swap16().toString('hex'), rows = [];
  for (let i = 0; i < pairs.length; i += 100) { const part = pairs.slice(i, i + 100); rows.push(`${part.length} beginbfchar\n${part.map(([id, c]) => `<${id.toString(16).padStart(4, '0')}> <${hex(c)}>`).join('\n')}\nendbfchar`); }
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${rows.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
}

/** Whether the fourteen can write it. */
const common = (text) => [...text].every((c) => ansi().has(c));

/**
 * @param text all that will be written with it
 * @returns { ref, encode(s) => bytes, widthOf(s) in ems, name, ascent, descent }
 */
function typeface(doc, { family = 'sans', bold = false, italic = false } = {}, text = '') {
  const { StandardFontEmbedder, PDFHexString } = pdfLib(), { context } = doc, k = (bold ? 1 : 0) + (italic ? 2 : 0);
  text = text.normalize('NFC');
  if (common(text)) {
    const name = FAMILY[family][k], f = StandardFontEmbedder.for(name);
    const at = `std ${name}`, had = (doc.faces ??= new Map());
    if (!had.has(at)) had.set(at, context.register(context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: name, Encoding: 'WinAnsiEncoding' })));
    return { ref: had.get(at), name, ascent: 0.75, descent: -0.22, encode: (s) => Buffer.from([...s.normalize('NFC')].map((c) => ansi().get(c) ?? 63)), widthOf: (s) => f.widthOfTextAtSize(s.normalize('NFC'), 1) };
  }
  const file = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts', `LiberationSans-${FILES[k]}.ttf`), f = parsed(file), ids = new Map();
  for (const c of text) {
    const id = f.map.get(c.codePointAt(0));
    if (!id) throw said(`I can only write Latin letters, Greek and Cyrillic into a PDF, and “${c}” is none of them`, 'letters');
    ids.set(c, id);
  }
  const name = `${[...Buffer.from(require('crypto').createHash('sha1').update(text).digest().subarray(0, 6))].map((v) => String.fromCharCode(65 + (v % 26))).join('')}+LiberationSans${k ? `-${FILES[k]}` : ''}`;
  const pairs = [...ids].map(([c, id]) => [id, c]).sort((a, b) => a[0] - b[0]), bytes = few(f, ids.values());
  const fontFile = context.register(context.flateStream(new Uint8Array(bytes), { Length1: bytes.length }));
  const desc = context.register(context.obj({ Type: 'FontDescriptor', FontName: name, Flags: 4 | (italic ? 64 : 0), FontBBox: [-544, -303, 1302, 980], ItalicAngle: italic ? -12 : 0, Ascent: Math.round(f.up * 1000), Descent: Math.round(f.down * 1000), CapHeight: 729, StemV: bold ? 140 : 80, FontFile2: fontFile }));
  const child = context.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, CIDToGIDMap: 'Identity', DW: 1000, FontDescriptor: desc, W: pairs.flatMap(([id]) => [id, [Math.round(f.width(id) * 1000)]]) });
  child.set(N('CIDSystemInfo'), context.obj({ Registry: PDFHexString.of(Buffer.from('Adobe').toString('hex')), Ordering: PDFHexString.of(Buffer.from('Identity').toString('hex')), Supplement: 0 }));
  const ref = context.register(context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [context.register(child)], ToUnicode: context.register(context.flateStream(meanings(pairs))) }));
  const id = (c) => ids.get(c) ?? 0;
  return { ref, name, ascent: 0.75, descent: -0.22, encode: (s) => Buffer.concat([...s.normalize('NFC')].map((c) => Buffer.of(id(c) >> 8, id(c) & 255))), widthOf: (s) => [...s.normalize('NFC')].reduce((n, c) => n + f.width(id(c)), 0) };
}

module.exports = { typeface, common, meanings };
