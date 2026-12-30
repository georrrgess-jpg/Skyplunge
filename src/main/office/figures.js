'use strict';
// Pictures in a Word document: where each stands in the text, how large it may be, and the parts of the file that it needs.
// A render of what an essay is about belongs behind its first paragraph, not at the end where nobody looks.
const fs = require('fs');

const EMU = 9525, INCH = 914400; // Word's own measure: so many for a pixel, so many for an inch
const HIGH = 4.3 * INCH;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** @returns { w, h, ext } from the bytes themselves, or null for what is no picture that Word shows */
function sizeOf(data) {
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return { ext: 'png', w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
  if (data.length > 10 && data.toString('latin1', 0, 3) === 'GIF') return { ext: 'gif', w: data.readUInt16LE(6), h: data.readUInt16LE(8) };
  if (data[0] !== 0xff || data[1] !== 0xd8) return null;
  for (let at = 2; at + 9 < data.length;) {
    if (data[at] !== 0xff) return null;
    const kind = data[at + 1], long = data.readUInt16BE(at + 2);
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return { ext: 'jpg', h: data.readUInt16BE(at + 5), w: data.readUInt16BE(at + 7) };
    at += 2 + long;
  }
  return null;
}

/** @param list [{ file, caption }] or [{ data, caption }]  @returns those that can be shown, each with its size */
function load(list = []) {
  return list.slice(0, 12).flatMap(({ file, data = null, caption = '', at = '' }) => {
    try {
      const bytes = data || fs.readFileSync(file), size = sizeOf(bytes);
      return size && size.w > 0 && size.h > 0 ? [{ data: bytes, caption, at, ...size }] : [];
    } catch { return []; }
  });
}

/** Behind which block each picture stands: -1 is before all. The first follows the first paragraph, others one section each. */
function places(pictures, blocks) {
  const plain = blocks.map((b, i) => (b.kind === 'p' || b.kind === undefined ? i : -1)).filter((i) => i >= 0), heads = blocks.map((b, i) => (b.kind === 'h' ? i : -1)).filter((i) => i > 0);
  const starts = [plain[0] ?? -1, ...heads.map((h) => plain.find((i) => i > h && !heads.some((x) => x > h && x < i))).filter((i) => i !== undefined && i !== plain[0])];
  return pictures.map((p, n) => (p.at === 'top' ? -1 : p.at === 'end' ? blocks.length - 1 : starts[n] ?? blocks.length - 1));
}

/** One picture with its caption as paragraphs of Word. @param room how wide the text is, in inches */
function drawn({ w, h, caption }, n, room) {
  const scale = Math.min(1, (room * INCH) / (w * EMU), HIGH / (h * EMU)), cx = Math.round(w * EMU * scale), cy = Math.round(h * EMU * scale), name = esc(caption || `Picture ${n}`);
  const picture = `<w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${name}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdP${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>`;
  const under = caption ? `<w:p><w:pPr><w:spacing w:after="200"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:i/><w:color w:val="6B7280"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${name}</w:t></w:r></w:p>` : '';
  return `<w:p><w:pPr>${caption ? '<w:keepNext/>' : ''}<w:spacing w:before="140" w:after="${caption ? 60 : 200}"/><w:jc w:val="center"/></w:pPr><w:r>${picture}</w:r></w:p>${under}`;
}

/** @returns { behind(index) => what stands behind this block, files, rels: [[id, type, target]], types: endings with their kind } */
function figures(list, blocks, { room = 6.5 } = {}) {
  const pictures = load(list), where = places(pictures, blocks);
  return {
    behind: (i) => pictures.map((p, n) => (where[n] === i ? drawn(p, n + 1, room) : '')).join(''),
    files: Object.fromEntries(pictures.map((p, n) => [`word/media/picture${n + 1}.${p.ext}`, p.data])),
    rels: pictures.map((p, n) => [`rIdP${n + 1}`, 'image', `media/picture${n + 1}.${p.ext}`]),
    types: [...new Set(pictures.map((p) => p.ext))].map((ext) => `<Default Extension="${ext}" ContentType="${TYPES[ext]}"/>`).join(''),
  };
}

/** The same for a page that is printed. */
const shown = (list) => load(list).map((p) => ({ at: p.at, html: `<figure><img src="data:${TYPES[p.ext]};base64,${p.data.toString('base64')}" alt="${esc(p.caption)}">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>` }));

module.exports = { figures, shown, places, sizeOf };
