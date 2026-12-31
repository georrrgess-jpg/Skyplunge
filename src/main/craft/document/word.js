'use strict';
// The same document as a Word file that one can go on writing in: real styles, headings that a table of contents finds, lists
// and clauses that number themselves, boxes that can be ticked, tables, and charts whose figures open in Excel. It follows
// ./page.js block by block, so that both look alike.
const { make: zip } = require('../../rules/pages');
const { runs, plain, GAP } = require('./build');
const { chartXml } = require('../slides/chart');
const { lines } = require('../slides/type');
const { encode } = require('../picture/png');
const { measures, chartOf, cited, labelOf, field, linesOf, linesIn, about, isBill, headings, stretches, beside, signer, esc } = require('./page');

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK = 'http://schemas.openxmlformats.org/package/2006';
const NS = `${W} xmlns:r="${OFFICE}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="w14"`;
const tw = (pt) => Math.round(pt * 20), emu = (pt) => Math.round(pt * 12700), half = (pt) => Math.round(pt * 2);
const rels = (list) => `${HEAD}<Relationships xmlns="${PACK}/relationships">${list.map(([id, type, to, out]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : `${OFFICE}/${type}`}" Target="${esc(to)}"${out ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
const clr = (c) => `<a:srgbClr val="${c.hex}">${c.alpha < 1 ? `<a:alpha val="${Math.round(c.alpha * 100000)}"/>` : ''}</a:srgbClr>`;

/** @param d the model of ./build.js after ./page.js has measured it  @param art { head: PNG for the band or the cover } @returns the file */
function word(d, { art = {}, at = Date.now() } = {}) {
  measures(d);
  const { look: k, size: [PW, PH], lang, head: h, say, base, side, wide, small, tight, type } = d, g = (n) => tw(n * tight), files = {}, links = [], media = [], orders = [];
  let drawings = 0, marks = 0, charts = 0;
  const link = (list, kind, to, out) => { const had = list.findIndex((r) => r[1] === to); return `rId${100 + (had >= 0 ? had : list.push([kind, to, out]) - 1)}`; };

  // --- words ---
  const rpr = ({ b, i, sup, sub, color, size, font, gap, href }) => { const t = `${font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>` : ''}${b === true ? '<w:b/><w:bCs/>' : b === false ? '<w:b w:val="0"/><w:bCs w:val="0"/>' : ''}${i ? '<w:i/><w:iCs/>' : ''}${color || href ? `<w:color w:val="${color || k.accent}"/>` : ''}${size ? `<w:sz w:val="${half(size)}"/><w:szCs w:val="${half(size)}"/>` : ''}${gap ? '<w:shd w:val="clear" w:color="auto" w:fill="FFF1B8"/>' : ''}${sup || sub ? `<w:vertAlign w:val="${sup ? 'superscript' : 'subscript'}"/>` : ''}`; return t ? `<w:rPr>${t}</w:rPr>` : ''; };
  const run = (t, o = {}) => (t === '' ? '' : `<w:r>${rpr(o)}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`);
  const TAB = '<w:r><w:tab/></w:r>', BREAK = '<w:r><w:br/></w:r>';
  /** Markdown as runs; what is missing is marked so that it is not overlooked. */
  function text(t, o = {}) {
    return String(t ?? '').split('\n').map((line) => runs(line, lang).map((r) => {
      const look = { ...o, ...(r.b && { b: true }), ...(r.i && { i: true }), sup: r.sup, sub: r.sub, href: r.href }, got = [];
      let from = 0;
      for (const m of r.text.matchAll(GAP)) { got.push(run(r.text.slice(from, m.index), look), run(m[1], { ...look, gap: true, color: o.color === 'FFFFFF' || o.dark ? '222222' : look.color })); from = m.index + m[0].length; }
      got.push(run(r.text.slice(from), look));
      return r.href ? `<w:hyperlink r:id="${link(links, 'hyperlink', r.href, true)}" w:history="1">${got.join('')}</w:hyperlink>` : got.join('');
    }).join('')).join(BREAK);
  }

  // --- paragraphs and tables ---
  const edge = (n, c, size = 4, space = 0) => `<w:${n} w:val="single" w:sz="${size}" w:space="${space}" w:color="${c}"/>`;
  /** @param o { style, before, after, align, left, hang, right, keep, tabs, num: [list, level], border, fresh, line } in points */
  function para(inner, o = {}) {
    const p = `${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.keep ? '<w:keepNext/>' : ''}${o.fresh ? '<w:pageBreakBefore/>' : ''}${o.num ? `<w:numPr><w:ilvl w:val="${o.num[1]}"/><w:numId w:val="${o.num[0]}"/></w:numPr>` : ''}${o.border ? `<w:pBdr>${o.border}</w:pBdr>` : ''}${o.tabs ? `<w:tabs>${o.tabs.map(([kind, pos, lead]) => `<w:tab w:val="${kind}"${lead ? ` w:leader="${lead}"` : ''} w:pos="${tw(pos)}"/>`).join('')}</w:tabs>` : ''}${o.before !== undefined || o.after !== undefined || o.line ? `<w:spacing${o.before !== undefined ? ` w:before="${g(o.before)}"` : ''}${o.after !== undefined ? ` w:after="${g(o.after)}"` : ''}${o.line ? ` w:line="${tw(o.line)}" w:lineRule="exact"` : ''}/>` : ''}${o.left !== undefined || o.right || o.hang ? `<w:ind${o.left !== undefined ? ` w:left="${tw(o.left)}"` : ''}${o.right ? ` w:right="${tw(o.right)}"` : ''}${o.hang ? ` w:hanging="${tw(o.hang)}"` : ''}/>` : ''}${o.align ? `<w:jc w:val="${o.align}"/>` : ''}${o.section || ''}`;
    return `<w:p>${p ? `<w:pPr>${p}</w:pPr>` : ''}${inner}</w:p>`;
  }
  const NONE = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((n) => `<w:${n} w:val="nil"/>`).join('');
  /** @param widths in points  @param rows [[{ x: paragraphs, fill, borders, valign }]] */
  const table = (widths, rows, { header = false, pad = [0, 0, 0, 0], left = 0, align = '', high = 0 } = {}) => `<w:tbl><w:tblPr><w:tblW w:w="${tw(widths.reduce((a, b) => a + b, 0))}" w:type="dxa"/>${align ? `<w:jc w:val="${align}"/>` : ''}${left ? `<w:tblInd w:w="${tw(left)}" w:type="dxa"/>` : ''}<w:tblBorders>${NONE}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>${['top', 'left', 'bottom', 'right'].map((n, i) => `<w:${n} w:w="${tw(pad[i])}" w:type="dxa"/>`).join('')}</w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((x) => `<w:gridCol w:w="${tw(x)}"/>`).join('')}</w:tblGrid>${rows.map((r, n) => `<w:tr><w:trPr>${high ? '' : '<w:cantSplit/>'}${high ? `<w:trHeight w:val="${tw(high)}" w:hRule="atLeast"/>` : ''}${header && !n ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((cell, i) => `<w:tc><w:tcPr><w:tcW w:w="${tw(widths[i])}" w:type="dxa"/>${cell.borders ? `<w:tcBorders>${cell.borders}</w:tcBorders>` : ''}${cell.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.fill}"/>` : ''}${cell.pad ? `<w:tcMar>${['top', 'left', 'bottom', 'right'].map((s, x) => `<w:${s} w:w="${tw(cell.pad[x])}" w:type="dxa"/>`).join('')}</w:tcMar>` : ''}${cell.valign ? `<w:vAlign w:val="${cell.valign}"/>` : ''}</w:tcPr>${cell.x || para('', { after: 0 })}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
  const GAPLINE = (pt = 6) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.max(20, g(pt))}" w:lineRule="exact"/></w:pPr></w:p>`; // Word wants something between two tables, and room below them

  // --- pictures ---
  const blip = (data, ext) => { const n = media.findIndex((m) => m.data === data); return `rId${900 + (n >= 0 ? n : media.push({ data, ext }) - 1)}`; };
  const picXml = (id, rid, w, hh, crop = '', name = 'Picture') => `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/>${crop}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(w)}" cy="${emu(hh)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  /** Behind the words, measured from the corner of the page. */
  const behind = (data, x, y, w, hh, name = 'Background', ext = 'png') => { const id = ++drawings; return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(w)}" cy="${emu(hh)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${name} ${id}"/><wp:cNvGraphicFramePr/>${picXml(id, blip(data, ext), w, hh, '', name)}</wp:anchor></w:drawing></w:r>`; };
  /** Cut to the shape of its place, as on the page. */
  function crop(i, w, hh) {
    const have = i.w / i.h, want = w / hh, cut = have > want ? [(1 - want / have) / 2, 0] : [0, (1 - have / want) / 2];
    return `<a:srcRect l="${Math.round(cut[0] * 1e5)}" t="${Math.round(cut[1] * 1e5)}" r="${Math.round(cut[0] * 1e5)}" b="${Math.round(cut[1] * 1e5)}"/>`;
  }
  const inlinePic = (i, w, hh, alt = '', cut = true) => { const id = ++drawings; return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(w)}" cy="${emu(hh)}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr/>${picXml(id, blip(i.data, i.ext), w, hh, cut ? crop(i, w, hh) : '')}</wp:inline></w:drawing></w:r>`; };
  const floating = (i, w, hh, to, alt) => { const id = ++drawings; return `<w:r><w:drawing><wp:anchor distT="45720" distB="91440" distL="${to === 'right' ? 200000 : 0}" distR="${to === 'right' ? 0 : 200000}" simplePos="0" relativeHeight="${id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${to}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>40000</wp:posOffset></wp:positionV><wp:extent cx="${emu(w)}" cy="${emu(hh)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(alt)}"/><wp:cNvGraphicFramePr/>${picXml(id, blip(i.data, i.ext), w, hh, crop(i, w, hh))}</wp:anchor></w:drawing></w:r>`; };
  const solid = (hex) => (solid[hex] ||= encode({ w: 4, h: 4, data: Buffer.concat(Array.from({ length: 16 }, () => Buffer.from([...[0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16)), 255]))) }));

  // --- lists: 1 dots, 2 headings and clauses, from 3 on one for each numbered list ---
  const list = (items, w, level = 0, num = 0) => items.map((i) => {
    if (i.text) return para(text(i.parts[0]), { left: 15 * (level + 1), after: 3 });
    if (i.ordered && !num) { num = 3 + orders.length; orders.push(num); }
    const [first, ...rest] = i.parts;
    return para(rest.length ? `${text(first, { b: true })}${run(' ')}${text(rest.join(' '))}` : text(first), { style: 'ListParagraph', num: [i.ordered ? num : 1, Math.min(2, level)] }) + (i.under.length ? list(i.under, w, level + 1) : '');
  }).join('');
  const bookmark = (b, inner) => { const id = ++marks; return `<w:bookmarkStart w:id="${id}" w:name="_Toc${1000 + b.line}"/>${inner}<w:bookmarkEnd w:id="${id}"/>`; };

  const goods = (names, rows, nums, w, { last = null } = {}) => {
    const longest = names.map((_, i) => Math.min(34, Math.max(5, ...[names, ...rows].map((r) => plain(r[i] || '').length * (nums[i] ? 1.15 : 1))))), sum = longest.reduce((a, b) => a + b, 0), widths = longest.map((n) => (n / sum) * w), p = tight * 5;
    const cell = (t, i, o, borders) => ({ x: para(text(t ?? '', o), { style: 'Cell', ...(nums[i] && { align: 'right' }) }), borders, pad: [p, i ? 7 : 0, p, i === names.length - 1 ? (nums[i] ? 9 : 0) : 7] });
    return table(widths, [names.map((t, i) => ({ ...cell(t, i, { b: true, color: k.deep, size: base * 0.84 }, edge('bottom', k.deep, 10)), valign: 'bottom' })), ...rows.map((r) => names.map((_, i) => cell(r[i], i, {}, edge('bottom', k.line)))), ...(last ? [last.map((t, i) => cell(t, i, { b: true }, edge('top', k.deep, 8)))] : [])], { header: true });
  };
  const BLOCK = {
    h: (b) => para(bookmark(b, text(b.text)), { style: `Heading${b.level}`, ...(b.n && { num: [2, b.level - 1] }), ...(b.how.includes('page') && { fresh: true }) }),
    p: (b) => (b.n ? para(text(b.text), { style: 'Clause', num: [2, 1] }) : para(text(b.text))),
    list: (b, w) => (b.bare ? b.items.map((i) => para(text(i.parts.join(' ')), { after: 4 })).join('') : list(b.items, w)),
    rule: () => para('', { border: edge('bottom', k.line, 6), after: 10 }),
    cite: (b) => { const { text: t, by } = cited(b); return para(text(t), { style: 'Quote', ...(by && { keep: true, after: 0 }) }) + (by ? para(text(by, { color: k.soft }), { left: 15, border: edge('left', k.accent, 20, 10), after: 14 }) : ''); },
    table: (b, w) => goods(b.rows[0], b.rows.slice(1), b.nums, w, { last: b.last }) + (b.note ? para(text(b.note), { style: 'Caption', before: 4, after: 10 }) : GAPLINE(12)),
    items: (b, w) => {
      const wideSum = Math.max(200, w * 0.46), p = tight * 3.4;
      return goods(b.head, b.rows, b.nums, w) + GAPLINE(8) + table([wideSum * 0.58, wideSum * 0.42], b.sums.map((s) => { const o = s.total ? { b: true, color: 'FFFFFF', size: base * 1.16 } : s.quiet ? { color: k.soft, size: base * 0.88 } : {}, q = s.total ? tight * 7 : p, fill = s.total ? k.deep : ''; return [{ x: para(text(s.label, o), { style: 'Cell' }), fill, pad: [q, 9, q, 6] }, { x: para(text(s.value, o), { style: 'Cell', align: 'right' }), fill, pad: [q, 6, q, 9] }]; }), { align: 'right' }) + GAPLINE(18);
    },
    note: (b, w) => { const label = labelOf(b, lang), inner = `${label ? para(text(label, { b: true, color: b.kind === 'warning' ? k.ink : k.accent }), { after: 2, keep: true }) : ''}${b.paras.length ? para(text(b.paras.join(' ')), { after: 0 }) : ''}${list(b.items, w)}`; return GAPLINE(8) + table([w], [[{ x: inner, fill: k.panel, borders: edge('left', b.kind === 'warning' ? k.second : k.accent, 24), pad: [9, 13, 10, 13] }]]) + GAPLINE(13); },
    figures: (b, w) => { const long = Math.max(...b.items.map((i) => plain(i.parts[0]).length)), size = long > 9 ? 17 : long > 6 ? 21 : 27; return GAPLINE(6) + table(b.items.map(() => w / b.items.length), [b.items.map((i, n) => ({ x: para(text(i.parts[0], { b: !!k.bold, color: k.accent, size, font: k.head }), { after: 2 }) + para(text(i.parts.slice(1).join(' '), { color: k.soft, size: base * 0.94 }), { after: 0 }), borders: n ? edge('left', k.line, 6) : '', pad: [0, n ? 12 : 0, 0, 12] }))]) + GAPLINE(16); },
    facts: (b, w) => table([w * 0.31, w * 0.69], b.items.map((i) => [{ x: para(text(i.parts[0], { color: k.soft }), { style: 'Cell' }), borders: edge('bottom', k.line), pad: [tight * 4.6, 0, tight * 4.6, 8] }, { x: para(text(i.parts.slice(1).join(' · '), { b: true }), { style: 'Cell' }) + i.under.map((u) => para(text(u.parts.join(' ')), { style: 'Cell' })).join(''), borders: edge('bottom', k.line), pad: [tight * 4.6, 0, tight * 4.6, 0] }])) + GAPLINE(12),
    chart: (b, w) => {
      const e = chartOf(b, d, w), n = ++charts, { xml, book } = chartXml(e, clr), id = ++drawings, rid = link(links, 'chart', `charts/chart${n}.xml`);
      files[`word/charts/chart${n}.xml`] = xml.replace(/typeface="\+m[nj]-lt"/g, `typeface="${k.body}"`);
      files[`word/embeddings/Microsoft_Excel_Sheet${n}.xlsx`] = book;
      files[`word/charts/_rels/chart${n}.xml.rels`] = rels([['rId1', 'package', `../embeddings/Microsoft_Excel_Sheet${n}.xlsx`]]);
      return `${b.fields.title ? para(text(b.fields.title, { b: true, color: k.deep }), { before: 8, after: 5, keep: true }) : ''}${b.fields.y ? para(text(b.fields.y), { style: 'Caption', after: 2, keep: true }) : ''}${para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(w)}" cy="${emu(e.h)}"/><wp:docPr id="${id}" name="Chart ${n}" descr="${esc(e.alt)}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart r:id="${rid}"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, { after: 3, keep: !!(b.fields.source || b.fields.x) })}${b.fields.x ? para(text(b.fields.x), { style: 'Caption', align: 'right', after: 2 }) : ''}${b.fields.source ? para(text(b.fields.source), { style: 'Caption', after: 14 }) : ''}`;
    },
    columns: (b, w) => { const n = b.groups.length, gap = 18, one = (w - gap * (n - 1)) / n; return GAPLINE(6) + table(b.groups.flatMap((_, i) => (i ? [gap, one] : [one])), [b.groups.flatMap((q, i) => [...(i ? [{ x: para('', { after: 0 }) }] : []), { x: para(text(q.head, { b: true, color: k.deep, font: k.head, size: base * 1.04 }), { after: 3, keep: true }) + (q.paras.length ? para(text(q.paras.join(' ')), { after: 2 }) : '') + list(q.items, one), borders: edge('top', k.accent, 16), pad: [8, 0, 0, 0] }])]) + GAPLINE(14); },
    entries: (b, w) => b.items.map((i) => { const [what, where = '', when = ''] = i.parts, said = i.under.filter((u) => u.text), points = i.under.filter((u) => !u.text); return para(`${text(what, { b: true })}${where ? run('  ') + text(where, { color: k.soft }) : ''}${when ? TAB + text(when, { color: k.soft, size: base * 0.92 }) : ''}`, { tabs: [['right', w]], after: said.length || points.length ? 2 : 9, before: 3, keep: !!(said.length || points.length) }) + (said.length ? para(said.map((u) => text(u.parts[0])).join(run(' ')), { after: 3 }) : '') + list(points, w) + (points.length ? GAPLINE(5) : ''); }).join(''),
    steps: (b, w) => stepList(b.items, w) + GAPLINE(6),
    times: (b, w) => { const first = small ? 60 : 98; return GAPLINE(4) + table([first, w - first], b.items.map((i) => [{ x: para(text(i.parts[0], { b: true, color: k.accent }), { style: 'Cell' }), borders: edge('bottom', k.line), pad: [tight * 6.5, 0, tight * 6.5, 8] }, { x: para(`${text(i.parts[1] || '', { b: true })}${i.parts[2] ? run('  ') + text(i.parts.slice(2).join(' · '), { color: k.soft }) : ''}`, { style: 'Cell' }) + list(i.under, w), borders: edge('bottom', k.line), pad: [tight * 6.5, 0, tight * 6.5, 0] }])) + GAPLINE(14); },
    sign: (b, w) => {
      const who = b.items.length ? b.items : [{ parts: [''] }], one = (w - 34) / 2, rows = [];
      for (let i = 0; i < who.length; i += 2) rows.push([who[i], null, who[i + 1]].map((p) => (p ? { x: para('', { before: 26, after: 4, border: edge('bottom', k.ink, 6, 1), keep: true }) + para(text(p.parts[0] || say.signature, { b: true }), { after: 0, keep: true }) + (p.parts[1] ? para(text(p.parts.slice(1).join(', ')), { after: 0, keep: true }) : '') + para('', { before: 14, after: 4, border: edge('bottom', k.ink, 6, 1), keep: true }) + para(text(say.place, { size: base * 0.93 }), { after: 6 }) } : { x: para('', { after: 0 }) })));
      return GAPLINE(10) + table([one, 34, one], rows) + GAPLINE(4);
    },
    // Boxes that Word itself ticks.
    check: (b, w, narrow = false) => {
      if (b.beside) return table([w / 2, w / 2], [b.beside.map((l) => ({ x: l.map((x) => BLOCK.check(x, w / 2, true)).join('') }))]) + GAPLINE(8);
      const box = '<w:sdt><w:sdtPr><w14:checkbox><w14:checked w14:val="0"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent>' + `<w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:eastAsia="MS Gothic" w:hAnsi="MS Gothic" w:hint="eastAsia"/><w:color w:val="${k.accent}"/></w:rPr><w:t>☐</w:t></w:r></w:sdtContent></w:sdt>`;
      const one = (i) => para(`${box}${TAB}${i.parts.length > 1 ? `${text(i.parts[0], { b: true })}${run(' ')}${text(i.parts.slice(1).join(' '))}` : text(i.parts[0])}`, { left: 20, hang: 20, tabs: [['left', 20]], after: 4 }), pair = !narrow && b.items.length > 5 && b.items.every((i) => plain(i.parts.join(' ')).length < 42), mid = Math.ceil(b.items.length / 2);
      return `${b.args[0] ? para(text(b.args[0]), { style: 'Heading3' }) : ''}${pair ? table([w / 2, w / 2], [[{ x: b.items.slice(0, mid).map(one).join('') }, { x: b.items.slice(mid).map(one).join('') }]]) + GAPLINE(8) : b.items.map(one).join('')}`;
    },
    fill: (b, w) => {
      const rows = [], one = (w - 24) / 2, all = b.items.map(field), line = (f, x) => para(`${text(f.label)}${run(' ')}${TAB}`, { tabs: [['right', x, 'underscore']], before: 9, after: 5 }) + Array.from({ length: f.n - 1 }, () => para(TAB, { tabs: [['right', x, 'underscore']], after: 5 })).join('');
      for (let i = 0; i < all.length; i++) { if (all[i].wide || all[i].n > 1 || !all[i + 1] || all[i + 1].wide || all[i + 1].n > 1) rows.push(line(all[i], all[i].wide || all[i].n > 1 ? w : one)); else { rows.push(table([one, 24, one], [[{ x: line(all[i], one) }, { x: '' }, { x: line(all[i + 1], one) }]])); i++; } }
      return rows.map((r, i) => (i && r.startsWith('<w:tbl') && rows[i - 1].startsWith('<w:tbl') ? GAPLINE(1) + r : r)).join('') + GAPLINE(10);
    },
    lines: (b, w) => Array.from({ length: linesOf(b) }, () => para(TAB, { tabs: [['right', w, 'underscore']], before: 6, after: 3 })).join(''),
    recipe: (b, w) => {
      const [title = '', ...rest] = b.args, need = b.items.filter((i) => !i.ordered), how = b.items.filter((i) => i.ordered), left = w * 0.34, gap = 20;
      return `${title ? para(bookmark(b, text(title, { size: base * 1.9 })), { style: 'Heading1' }) : ''}${rest.length ? para(text(rest.join('  ·  '), { color: k.soft })) : ''}${b.paras.length ? para(text(b.paras.join(' '))) : ''}${table([left, gap, w - left - gap], [[{ x: para(text(say.ingredients, { b: true, color: k.accent, font: k.head }), { after: 6 }) + need.map((i, n) => para(i.parts.length > 1 ? `${text(i.parts[0], { b: true })}${run(' ')}${text(i.parts.slice(1).join(' '))}` : text(i.parts[0]), { after: 3, border: edge('between', k.line, 4, 3) })).join(''), fill: k.panel, pad: [12, 13, 10, 13] }, { x: '' }, { x: para(text(say.method, { b: true, color: k.accent, font: k.head }), { after: 6 }) + stepList(how.map((i) => ({ parts: [i.parts.join(' ')], under: [] })), w - left - gap), pad: [12, 0, 0, 0] }]])}${GAPLINE(16)}`;
    },
    picture: (b, w) => {
      const i = d.pictures?.[b.shot];
      if (!i?.data) return '';
      const own = i.svg && i.name !== 'picture', said = [b.fields.caption && text(b.fields.caption), i.credit && run(i.credit)].filter(Boolean).join(run('  ')), cap = said ? para(said, { style: 'Caption', before: 3, after: 12 }) : '', alt = plain(b.fields.caption || i.name || '');
      if (b.place === 'left' || b.place === 'right') return para(floating(i, w * 0.38, w * 0.3, b.place, alt) + (said || ''), said ? { style: 'Caption', after: 0 } : { after: 0 });
      const big = b.place === 'small' ? [w * 0.46, w * 0.26] : [w, w * (d.snug ? 0.37 : 0.42)];
      if (own) { const hh = Math.min(b.place === 'small' ? big[1] : d.wide * 0.3, (big[0] * i.h) / i.w); return para(inlinePic(i, (hh * i.w) / i.h, hh, alt, false), { align: 'center', before: 6, after: 4, keep: !!cap }) + cap; }
      return para(inlinePic(i, big[0], big[1], alt), { before: 6, after: cap ? 0 : 14, keep: !!cap, ...(b.place === 'small' && { align: 'center' }) }) + cap;
    },
    sources: (b) => { const num = 3 + orders.length; orders.push(num); return para(text(b.args[0] || say.sources), { style: 'Heading2', before: 16 }) + b.items.map((i) => para(text(i.parts.join(', '), { size: base * 0.88 }), { style: 'ListParagraph', num: [num, 0] })).join(''); },
    page: () => para('<w:r><w:br w:type="page"/></w:r>', { after: 0 }),
  };
  BLOCK.tip = BLOCK.warning = BLOCK.note;
  /** Steps are a list whose numbers have the colour, the first words of each in bold. */
  function stepList(items, w) {
    const num = 3 + orders.length;
    orders.push(num);
    return items.map((i) => para(i.parts.length > 1 ? `${text(i.parts[0], { b: true })}${BREAK}${text(i.parts.slice(1).join(' '))}` : text(i.parts[0]), { num: [num, 0], left: 26, hang: 26, after: 7 }) + list(i.under, w, 1)).join('');
  }
  const body = (blocks, w) => blocks.map((b, i) => (BLOCK[b.kind](b, w) + (/^(?:list)$/.test(b.kind) && blocks[i + 1]?.kind !== 'h' ? GAPLINE(4) : ''))).join('');

  // --- the head of the first page ---
  const given = (what) => { const i = d.pictures?.[d.shots.findIndex((s) => s.for === what)]; return i?.data ? i : null; }, logo = given('logo'), face = given('head');
  const mark = logo ? para(inlinePic(logo, Math.min(120, (40 * logo.w) / logo.h), Math.min(40, (120 * logo.h) / logo.w), 'Logo', false), { after: 8 }) : '';
  const tall = (t, size, w, bold = false, font = k.body) => (t ? lines(plain(t).replace(GAP, '$1'), w, { font, size, bold }).length * size * 1.22 : 0);
  /** Title, what stands above and below it. @returns { x, h } */
  function titles(w, { color, soft, up, size = d.big, sub = base * 1.24, right = 0, align = '', behindIt = '' }) {
    const o = { ...(right && { right }), ...(align && { align }) }, meta = [h.by, h.date].filter(Boolean).join('  ·  '), dark = color === 'FFFFFF';
    const rows = [h.kicker && [para((h.kicker ? behindIt : '') + text(h.kicker, { b: true, color: up, size: base * 0.9 }), { ...o, after: 5, keep: true }), tall(h.kicker, base * 0.9, w, true) + 5], [para((h.kicker ? '' : behindIt) + text(h.title || '', { color, dark, size }), { ...o, style: 'Title', keep: true }), tall(h.title, size, w, k.bold, k.head) * 0.97], h.sub && [para(text(h.sub, { color: soft, dark, size: sub }), { ...o, style: 'Subtitle', before: 6, after: 0 }), tall(h.sub, sub, w) + 6], meta && [para(text(meta, { color: soft, dark, size: base * 0.92 }), { ...o, before: 8, after: 0 }), tall(meta, base * 0.92, w) + 8]].filter(Boolean);
    return { x: rows.map((r) => r[0]).join(''), h: rows.reduce((n, r) => n + r[1], 0) * 1 };
  }
  let first = '', tint = '';
  if (isBill(type)) {
    const [from, ...more] = linesIn(h.from), right = [logo ? para(inlinePic(logo, Math.min(120, (40 * logo.w) / logo.h), Math.min(40, (120 * logo.h) / logo.w), 'Logo', false), { align: 'right', after: 4 }) : '', from ? para(text(from, { b: true }), { align: 'right', after: 0 }) : '', ...more.map((t) => para(text(t), { align: 'right', after: 0 }))].join('');
    first = table([wide * 0.55, wide * 0.45], [[{ x: para(text(h.title || say[type], { color: k.deep, size: d.big }), { style: 'Title' }) + (h.sub ? para(text(h.sub, { color: k.soft }), { before: 3, after: 0 }) : ''), borders: edge('bottom', k.accent, 24), pad: [0, 0, 14, 0] }, { x: right, borders: edge('bottom', k.accent, 24), pad: [0, 0, 14, 0] }]]) + GAPLINE(20)
      + table([wide * 0.55, wide * 0.2, wide * 0.25], (() => { const facts = about(d), to = linesIn(h.to); return [[{ x: para(text(say.to, { b: true, color: k.accent }), { after: 2 }) + to.map((t, i) => para(text(t, { ...(!i && { b: true }) }), { after: 0 })).join('') }, { x: facts.map(([n]) => para(text(n, { color: k.soft }), { after: 3 })).join('') }, { x: facts.map(([, v]) => para(text(v, { b: true }), { align: 'right', after: 3 })).join('') }]]; })())
      + (h.subject ? para(text(h.subject, { b: true, size: base * 1.1 }), { before: 20, after: 10 }) : GAPLINE(14));
  } else if (type === 'letter') {
    const [name, ...rest] = linesIn(h.from);
    first = mark + para(text(name || '', { b: !!k.bold, color: k.deep, font: k.head, size: 15 }), { after: 3 }) + para(text(rest.join('    '), { color: k.soft }), { border: edge('bottom', k.accent, 12, 9), after: 28 }) + linesIn(h.to).map((t) => para(text(t), { after: 0 })).join('') + (h.date ? para(text(h.date), { before: 20, after: 16 }) : GAPLINE(20)) + (h.subject ? para(text(h.subject, { b: true, size: base * 1.06 }), { after: 13 }) : '');
  } else if (type === 'cv') {
    const contact = linesIn(h.contact).join('     '), w = wide - (face ? 92 : 0), high = d.top + tall(h.title, d.big, w, k.bold, k.head) + (h.sub ? tall(h.sub, base * 1.28, w) + 3 : 0) + (contact ? tall(contact, base * 0.95, w) + 9 : 0) + 22;
    const inner = (extra) => para(extra + text(h.title, { color: 'FFFFFF', dark: true }), { style: 'Title' }) + (h.sub ? para(text(h.sub, { color: k.onDeep[1], dark: true, size: base * 1.28 }), { before: 3, after: 0 }) : '') + (contact ? para(text(contact, { color: 'FFFFFF', dark: true, size: base * 0.95 }), { before: 9, after: 0 }) : '');
    const back = behind(solid(k.deep), 0, 0, PW, high, 'Head');
    first = (face ? table([92, wide - 92], [[{ x: para(back + inlinePic(face, 74, 74, 'Portrait'), { after: 0 }), valign: 'center' }, { x: inner(''), valign: 'center' }]]) : inner(back)) + GAPLINE(22 + 20);
    if (d.sides) tint = behind(solid(k.panel), 0, 0, d.beside, PH, 'Side');
  } else if (d.cover) {
    const back = behind(art.head || solid(k.deep), 0, 0, PW, PH, 'Cover', art.ext), t = titles(wide, { color: 'FFFFFF', soft: 'E8E8E8', up: k.onDeep[1], size: small ? 29 : 40, sub: base * 1.45, behindIt: back });
    first = GAPLINE(Math.max(1, (PH * 0.1 - d.top) / tight)) + mark + t.x + para('<w:r><w:br w:type="page"/></w:r>', { after: 0 });
  } else if (h.title) {
    if (k.top === 'band') {
      const over = PW * 0.36 + 18 - side, w = PW * 0.64 - side - 18, t = titles(w, { color: 'FFFFFF', soft: 'E4E8E6', up: k.onDeep[1], right: over }), least = small ? 130 : 172, high = Math.max(least, t.h + (small ? 46 : 66) + (logo ? 50 : 0)), above = Math.max(0, (high - t.h - (logo ? 50 : 0)) / 2 - d.top);
      d.bandHigh = high;
      const back = art.head ? behind(art.head, 0, 0, PW, high, 'Head', art.ext) : behind(solid(k.deep), 0, 0, PW, high, 'Head');
      first = para(back, { line: Math.max(1, above), after: 0 }) + mark + t.x + GAPLINE((high - d.top - above - t.h + 22) / tight);
    } else {
      const center = k.top === 'center', t = titles(wide, { color: center ? k.deep : k.ink, soft: k.soft, up: k.accent, ...(center && { align: 'center' }), behindIt: k.top === 'block' ? behind(solid(k.accent), 0, d.top + 2 + (h.kicker ? base * 0.9 * 1.22 + 5 : 0) + 3, side * 0.62, small ? 24 : 30, 'Mark') : '' });
      first = mark + (k.top === 'rule' ? para('', { border: edge('top', k.accent, 32, 1), line: 14, after: 0 }) : '') + t.x + (k.top === 'block' ? GAPLINE(20) : para('', { border: center ? `<w:bottom w:val="double" w:sz="4" w:space="1" w:color="${k.accent}"/>` : edge('bottom', k.line, 6, 1), line: 13, after: 18 }));
    }
    if (face && (d.cover || k.top !== 'band')) first += para(inlinePic(face, wide, wide * 0.42, plain(h.title)), { after: 16 });
  }

  // --- all of it ---
  const lead = h.lead ? para(text(h.lead), { style: 'Lead' }) : '', list0 = headings(d);
  const field0 = (kind) => `<w:r><w:fldChar w:fldCharType="${kind}"/></w:r>`, code = (t) => `<w:r><w:instrText xml:space="preserve"> ${t} </w:instrText></w:r>`;
  const toc = d.contents && list0.length > 2 && !d.sides ? para(text(say.contents), { style: 'TOCHeading' }) + list0.map((b, i) => para(`${i ? '' : field0('begin') + code('TOC \\o "1-2" \\h \\z \\u') + field0('separate')}<w:hyperlink w:anchor="_Toc${1000 + b.line}" w:history="1">${run(`${b.n ? `${b.n}  ` : ''}${plain(b.text || b.args[0])}`)}${TAB}${run(String(d.where?.[`h${b.line}`] || ''))}</w:hyperlink>${i === list0.length - 1 ? field0('end') : ''}`, { style: `TOC${b.level || 1}`, tabs: [['right', wide, 'dot']] })).join('') + GAPLINE(14) : '';
  const numbered = !['cv', 'letter'].includes(type) && !isBill(type) && d.pagesSeen !== 1, foot = para(`${text(h.footer || '', { color: k.soft, size: 8 })}${numbered ? `${TAB}${field0('begin')}${code('PAGE')}${field0('separate')}${run('1', { color: k.soft, size: 8.5 })}${field0('end')}` : ''}`, { style: 'Caption', tabs: [['right', wide]], after: 0 });
  const section = (kind = '', cols = 1) => `<w:sectPr>${kind ? '' : `<w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/>${d.cover ? '<w:headerReference w:type="first" r:id="rId5"/><w:footerReference w:type="first" r:id="rId6"/>' : ''}`}${kind ? `<w:type w:val="${kind}"/>` : ''}<w:pgSz w:w="${tw(PW)}" w:h="${tw(PH)}"${PW > PH ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(d.top)}" w:right="${tw(side)}" w:bottom="${tw(d.bottom + 6)}" w:left="${tw(side)}" w:header="${tw(20)}" w:footer="${tw(24)}" w:gutter="0"/><w:cols w:num="${cols}" w:space="${tw(22)}"/>${!kind && d.cover ? '<w:titlePg/>' : ''}</w:sectPr>`;
  let main = '', end = section();
  if (d.sides) {
    const [left, rest] = beside(d), a = d.beside - side - side * 0.5, gap = side * 0.5 + side * 0.7, b = wide - a - gap;
    main = table([a, gap, b], [[{ x: body(left.map((x) => (x.kind === 'list' ? { ...x, bare: true } : x)), a) }, { x: '' }, { x: lead + body(rest, b) }]], { high: 10 }) + GAPLINE(1);
  } else if (d.columns > 1) {
    const parts = stretches(d), one = (wide - 22 * (d.columns - 1)) / d.columns, refs = section().match(/<w:(?:header|footer)Reference[^>]*>/g).join('');
    main = lead + toc;
    let open = main || first; // what stands above the first columns is a section of its own
    if (open && !parts[0]?.wide) main += para('', { line: 1, after: 0, section: section('continuous').replace('<w:sectPr>', `<w:sectPr>${refs}`) });
    parts.forEach((p, i) => { const last = i === parts.length - 1, inner = body(p.list, p.wide ? wide : one); main += inner + (last ? '' : para('', { line: 1, after: 0, section: section('continuous', p.wide ? 1 : d.columns).replace('<w:sectPr>', `<w:sectPr>${!open && !i ? refs : ''}`) })); });
    end = section('continuous', parts.at(-1).wide ? 1 : d.columns);
  } else main = lead + toc + body(d.blocks, wide);
  if (type === 'letter') main += para(text(h.closing || ''), { before: 12, after: 44, keep: true }) + para(text(signer(d)), { after: 0 });

  // --- the files ---
  const st = (id, name, p, r, { basedOn = 'Normal', next = '', type: kind = 'paragraph' } = {}) => `<w:style w:type="${kind}" w:styleId="${id}"><w:name w:val="${name}"/>${basedOn ? `<w:basedOn w:val="${basedOn}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}<w:qFormat/>${p ? `<w:pPr>${p}</w:pPr>` : ''}${r ? `<w:rPr>${r}</w:rPr>` : ''}</w:style>`;
  const sp = (before, after, more = '') => `<w:spacing w:before="${g(before)}" w:after="${g(after)}"${more}/>`, rr = (o) => rpr(o).replace(/<\/?w:rPr>/g, ''), cv = type === 'cv', heads = { font: k.head, b: !!k.bold || true };
  const headingLook = [{ size: base * (cv ? 1.24 : 1.52), color: k.deep }, { size: base * 1.2, color: k.deep }, { size: base * 1.04, color: k.accent }];
  files['word/styles.xml'] = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${k.body}" w:hAnsi="${k.body}" w:eastAsia="${k.body}" w:cs="${k.body}"/><w:color w:val="${k.ink}"/><w:sz w:val="${half(base)}"/><w:szCs w:val="${half(base)}"/><w:lang w:val="${{ en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL' }[lang] || lang}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${g(7.5)}" w:line="${type === 'letter' ? 284 : 280}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
${[1, 2, 3].map((n) => st(`Heading${n}`, `heading ${n}`, `<w:keepNext/><w:keepLines/>${cv && n === 1 ? `<w:pBdr>${edge('bottom', k.line, 6, 3)}</w:pBdr>` : ''}<w:spacing w:before="${g([cv ? 15 : 20, 13, 9][n - 1])}" w:after="${g([cv ? 8 : 6, 4, 3][n - 1])}" w:line="250" w:lineRule="auto"/><w:outlineLvl w:val="${n - 1}"/>`, rr({ ...heads, ...headingLook[n - 1] }), { next: 'Normal' })).join('')}
${st('Title', 'Title', '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>', rr({ font: k.head, b: !!k.bold, size: d.big }), { next: 'Normal' })}${st('Subtitle', 'Subtitle', '<w:spacing w:before="0" w:after="0" w:line="264" w:lineRule="auto"/>', rr({ size: base * 1.24, color: k.soft }), { next: 'Normal' })}
${st('Lead', 'Lead', sp(0, 13), rr({ size: base * 1.18, color: k.deep }), { next: 'Normal' })}${st('Quote', 'Quote', `<w:keepLines/><w:pBdr>${edge('left', k.accent, 20, 10)}</w:pBdr>${sp(14, 14)}<w:ind w:left="${tw(15)}"/>`, rr({ i: true, font: k.head, size: base * 1.24, color: k.deep }))}
${st('ListParagraph', 'List Paragraph', sp(0, 2.8), '')}${st('Caption', 'caption', '', rr({ size: base * 0.84, color: k.soft }))}${st('Clause', 'Clause', sp(0, 7.5), '')}${st('Cell', 'Table Text', '<w:spacing w:before="0" w:after="0"/>', '')}
${st('TOCHeading', 'TOC Heading', sp(0, 6), rr({ ...heads, ...headingLook[0] }))}${st('TOC1', 'toc 1', sp(0, 4), '')}${st('TOC2', 'toc 2', `${sp(0, 3)}<w:ind w:left="${tw(16)}"/>`, rr({ color: k.soft }))}</w:styles>`;
  const lvl = (n, fmt, t, left, hang, r = '', more = '') => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/>${more}<w:lvlText w:val="${t}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${tw(left)}" w:hanging="${tw(hang)}"/></w:pPr>${r ? `<w:rPr>${r}</w:rPr>` : ''}</w:lvl>`, hot = `<w:b/><w:color w:val="${k.accent}"/>`;
  files['word/numbering.xml'] = `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2].map((n) => lvl(n, 'bullet', ['•', '–', '·'][n], 15 * (n + 1), 11, hot)).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>${lvl(0, 'decimal', '%1', 20, 20, `<w:color w:val="${k.accent}"/>`)}${lvl(1, 'decimal', '%1.%2', 30, 30, `<w:color w:val="${k.soft}"/>`)}${lvl(2, 'decimal', '%1.%2.%3', 36, 36, `<w:color w:val="${k.soft}"/>`)}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(0, 'decimal', '%1', 18, 18, hot)}${lvl(1, 'lowerLetter', '%2', 34, 16, hot)}${lvl(2, 'lowerRoman', '%3', 50, 16, hot)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>${orders.map((n) => `<w:num w:numId="${n}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
  files['word/document.xml'] = `${HEAD}<w:document ${NS}><w:body>${first}${main}${end}</w:body></w:document>`;
  const inHead = tint ? media.findIndex((m) => m.data === solid(k.panel)) : -1;
  files['word/header1.xml'] = `${HEAD}<w:hdr ${NS}>${para(tint, { after: 0 })}</w:hdr>`;
  if (inHead >= 0) files['word/_rels/header1.xml.rels'] = rels([[`rId${900 + inHead}`, 'image', `media/image${inHead + 1}.png`]]);
  files['word/footer1.xml'] = `${HEAD}<w:ftr ${NS}>${foot}</w:ftr>`;
  if (d.cover) { files['word/header2.xml'] = `${HEAD}<w:hdr ${NS}>${para('', { after: 0 })}</w:hdr>`; files['word/footer2.xml'] = `${HEAD}<w:ftr ${NS}>${para('', { after: 0 })}</w:ftr>`; }
  files['word/settings.xml'] = `${HEAD}<w:settings ${W}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  media.forEach((m, i) => { files[`word/media/image${i + 1}.${m.ext || 'png'}`] = m.data; });
  files['word/_rels/document.xml.rels'] = rels([['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'header', 'header1.xml'], ['rId4', 'footer', 'footer1.xml'], ...(d.cover ? [['rId5', 'header', 'header2.xml'], ['rId6', 'footer', 'footer2.xml']] : []), ['rId7', 'settings', 'settings.xml'], ...links.map(([kind, to, out], i) => [`rId${100 + i}`, kind, to, out]), ...media.map((m, i) => [`rId${900 + i}`, 'image', `media/image${i + 1}.${m.ext || 'png'}`])]);
  files['docProps/core.xml'] = `${HEAD}<cp:coreProperties xmlns:cp="${PACK}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(plain(h.title || h.subject || say[type] || '').replace(GAP, '$1'))}</dc:title><dc:creator>${esc(plain(h.by || '').replace(GAP, ''))}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(at).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
  const M = 'application/vnd.openxmlformats-officedocument', kinds = { 'word/document.xml': `${M}.wordprocessingml.document.main+xml`, 'word/styles.xml': `${M}.wordprocessingml.styles+xml`, 'word/numbering.xml': `${M}.wordprocessingml.numbering+xml`, 'word/settings.xml': `${M}.wordprocessingml.settings+xml`, 'docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml' };
  const kindOf = (n) => kinds[n] || (/header\d\.xml$/.test(n) ? `${M}.wordprocessingml.header+xml` : /footer\d\.xml$/.test(n) ? `${M}.wordprocessingml.footer+xml` : /charts\/chart\d+\.xml$/.test(n) ? `${M}.drawingml.chart+xml` : '');
  files['_rels/.rels'] = rels([['rId1', 'officeDocument', 'word/document.xml'], ['rId2', `${PACK}/relationships/metadata/core-properties`, 'docProps/core.xml']]);
  return zip({ '[Content_Types].xml': `${HEAD}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/><Default Extension="xlsx" ContentType="${M}.spreadsheetml.sheet"/>${Object.keys(files).filter(kindOf).map((n) => `<Override PartName="/${n}" ContentType="${kindOf(n)}"/>`).join('')}</Types>`, ...files });
}

module.exports = { word };
