'use strict';
// What can be taken along from a reference board: one picture, all of it as a Word document, and the credits, which go
// wherever the pictures go. The licences ask for the name, the licence and where it is from.
const { make } = require('../rules/pages');

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const xml = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const shown = (url) => String(url || '').replace(/^https:\/\/(?:www\.)?/, '').replace(/\/$/, '');

/** The credit of a picture in one line: "Red fox, by Jane Doe, CC BY 4.0, from Wikimedia Commons". */
const credit = (x) => `${x.title}, by ${x.author.replace(/^Unknown author$/, 'an unknown author')}, ${x.licence}, from ${x.from}`;
/** The same with the address, for a line under a board: short where its collection has a short one. */
const line = (x, n) => ({ n, title: x.title, by: x.author, licence: x.licence, from: x.from, url: shown(x.short || x.page) });

/** What a data address holds. */
const bytes = (image) => { const m = /^data:image\/(\w+);base64,(.+)$/s.exec(image); return m && { ext: m[1] === 'jpeg' ? 'jpg' : m[1], data: Buffer.from(m[2], 'base64') }; };

const TYPE = 'application/vnd.openxmlformats-', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${OFFICE}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"`;
const INK = '1B1C20', SOFT = '6B6E78', LINK = '1D5FB8', TWIP = 635; // a twentieth of a point in the units of pictures
const run = (text, { size = 20, color = INK, b } = {}) => `<w:r><w:rPr>${b ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;

/**
 * @param items [{ image, w, h, title, author, licence, licencePage, page, from }], w and h of the picture itself
 * @returns a Word document: the first picture across the page, the others two by two, each with its credit and links
 */
function docx({ title, note = '', items, a4 = false, at = Date.now() }) {
  const page = a4 ? [11906, 16838] : [12240, 15840], edge = 1080, wide = page[0] - edge * 2, gap = 280, half = Math.floor((wide - gap) / 2), links = [], media = [];
  const link = (url, text) => {
    if (!url) return run(text, { size: 17, color: SOFT });
    const n = links.includes(url) ? links.indexOf(url) : links.push(url) - 1;
    return `<w:hyperlink r:id="rLink${n + 1}">${run(text, { size: 17, color: LINK })}</w:hyperlink>`;
  };
  const picture = (x, room, most) => {
    const file = bytes(x.image), id = media.push(file), k = Math.min(room / x.w, most / x.h), w = Math.round(x.w * k) * TWIP, h = Math.round(x.h * k) * TWIP;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${xml(x.title)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${id}.${file.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rPic${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const para = (body, { after = 60, keep = false } = {}) => `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="0" w:after="${after}"/></w:pPr>${body}</w:p>`;
  const block = (x, room, most) => para(picture(x, room, most), { keep: true }) + para(run(x.title, { size: 19, b: 1 }), { after: 10, keep: true }) + para(`${x.author === 'Unknown author' ? run('Unknown author', { size: 17, color: SOFT }) : link(x.authorPage, x.author)}${run('  ·  ', { size: 17, color: SOFT })}${link(x.licencePage, x.licence)}${run('  ·  ', { size: 17, color: SOFT })}${link(x.page, x.from)}`, { after: 240 });
  const cell = (body, w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${body || para('')}</w:tc>`;
  const usable = items.filter((x) => x.image && bytes(x.image) && ['jpg', 'png', 'gif', 'bmp'].includes(bytes(x.image).ext)), [first, ...rest] = usable, rows = [];
  for (let i = 0; i < rest.length; i += 2) rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(block(rest[i], half, 5200), half + gap)}${cell(rest[i + 1] && block(rest[i + 1], half, 5200), half)}</w:tr>`);
  const none = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => `<w:${e} w:val="nil"/>`).join('');
  const table = rows.length ? `<w:tbl><w:tblPr><w:tblW w:w="${wide}" w:type="dxa"/><w:tblBorders>${none}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="${0}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${half + gap}"/><w:gridCol w:w="${half}"/></w:tblGrid>${rows.join('')}</w:tbl>` : '';
  const body = para(run(title, { size: 44, b: 1 }), { after: note ? 40 : 200 }) + (note ? para(run(note, { size: 21, color: SOFT }), { after: 240 }) : '') + (first ? block(first, wide, 6200) : '') + table + para(run('Each picture has the license that stands under it. Name its author when you use it.', { size: 16, color: SOFT }), { after: 0 });
  const part = (name, type) => `<Override PartName="${name}" ContentType="${TYPE}${type}+xml"/>`;
  const file = make({
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/>${part('/word/document.xml', 'officedocument.wordprocessingml.document.main')}${part('/word/styles.xml', 'officedocument.wordprocessingml.styles')}${part('/docProps/core.xml', 'package.core-properties')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${REL}/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/document.xml': `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="${page[0]}" w:h="${page[1]}"/><w:pgMar w:top="${edge}" w:right="${edge}" w:bottom="${edge}" w:left="${edge}" w:header="600" w:footer="560" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`,
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/>${media.map((f, i) => `<Relationship Id="rPic${i + 1}" Type="${OFFICE}/image" Target="media/${i + 1}.${f.ext}"/>`).join('')}${links.map((u, i) => `<Relationship Id="rLink${i + 1}" Type="${OFFICE}/hyperlink" Target="${xml(u)}" TargetMode="External"/>`).join('')}</Relationships>`,
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>Bob</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(at).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`,
    ...Object.fromEntries(media.map((f, i) => [`word/media/${i + 1}.${f.ext}`, f.data])),
  });
  return { file, count: usable.length };
}

module.exports = { docx, credit, line, bytes };
