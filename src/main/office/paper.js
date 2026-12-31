'use strict';
// Results as real files, without Office: a Word document with headings, tables, page numbers and sources that can be
// pressed, and an Excel workbook whose figures are figures. Both are zip archives of a few short texts.
const { make } = require('../rules/pages');
const { toBlocks } = require('../markup');
const { amount } = require('../web/result');
const drawings = require('./figures');

const esc = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const INK = '1F2937', SOFT = '6B7280', LINE = 'D7DBE2', SHADE = 'F2F4F7', LINK = '0B5CAD';

/** Whether a column holds figures, which stand on the right. */
const figures = (texts) => texts.some((t) => /\d/.test(t)) && texts.every((t) => !String(t).trim() || /^[-–—]$|^[^\p{L}\d]{0,4}-?[\d.,\s\u00a0]*\d(?:[^\p{L}\d]{0,2}|\s?\p{L}{1,3})$/u.test(String(t).trim()));

const rels = (list) => `${HEAD}<Relationships xmlns="${RELS}">${list.map(([id, type, target, outside]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : `${OFFICE}/${type}`}" Target="${esc(target)}"${outside ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
const types = (list, more = '') => `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${more}<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${list.map(([name, type]) => `<Override PartName="${name}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`).join('')}</Types>`;
const about = (title, at) => `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>Bob</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(at).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`;
const CORE = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';
const day = (at) => new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
const longDate = (d) => (/^\d{4}-\d\d-\d\d$/.test(d || '') ? new Date(`${d}T12:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : d || '');

// --- Word --------------------------------------------------------------------------------------------------------------
const style = (id, name, { next = 'Normal', size, bold, color, before = 0, after = 0, keep, level, caps } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="${next}"/><w:qFormat/><w:pPr>${keep ? '<w:keepNext/><w:keepLines/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/>${level === undefined ? '' : `<w:outlineLvl w:val="${level}"/>`}</w:pPr><w:rPr>${bold ? '<w:b/>' : ''}${caps ? '<w:caps/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : ''}</w:rPr></w:style>`;
const STYLES = `${HEAD}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:color w:val="${INK}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="271" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${style('Title', 'Title', { size: 44, bold: true, after: 60, keep: true })}${style('Subtitle', 'Subtitle', { size: 20, color: SOFT, after: 280 })}${style('Lead', 'Lead', { size: 25, after: 240 })}${[1, 2, 3].map((n) => style(`Heading${n}`, `heading ${n}`, { size: [30, 25, 22][n - 1], bold: true, before: [340, 260, 200][n - 1], after: 100, keep: true, level: n - 1 })).join('')}<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="70"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="400" w:right="400"/></w:pPr><w:rPr><w:i/><w:color w:val="${SOFT}"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Cell"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="50" w:after="50" w:line="252" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${LINK}"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`;

const lists = (fresh) => {
  const levels = (kind) => [0, 1, 2].map((n) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${kind === 'ul' ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][n]}"/><w:lvlText w:val="${kind === 'ul' ? ['•', '–', '·'][n] : `%${n + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (n + 1)}" w:hanging="300"/></w:pPr></w:lvl>`).join('');
  return `${HEAD}<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${levels('ul')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels('ol')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${Array.from({ length: fresh }, (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
};

/**
 * A report as a Word document.
 * @param text Markdown  @param lead the answer in one sentence, which stands large at the top
 * @param pictures [{ file, caption, at: 'top' | 'end' | '' }], see ./figures.js
 * @param sources [{ url, title, date }]  @param bare only the text, as for a letter  @returns the file as a Buffer
 */
function docx({ title, lead = '', text = '', sources = [], at = Date.now(), note = '', bare = false, a4 = false, pictures = [] }) {
  const links = []; // addresses, one relationship each
  let numbered = 0;
  const target = (url) => `rId${(links.includes(url) ? links.indexOf(url) : links.push(url) - 1) + 10}`;
  const run = (t, m = {}) => (t ? `<w:r>${m.b || m.i || m.code || m.href ? `<w:rPr>${m.href ? '<w:rStyle w:val="Hyperlink"/>' : ''}${m.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : ''}${m.b ? '<w:b/>' : ''}${m.i ? '<w:i/>' : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : '');
  /** Pieces that look the same become runs; those of a link stand in it. */
  function runs(words, marks = []) {
    const edges = [...new Set([0, words.length, ...marks.flatMap((m) => [m.from, m.to])])].sort((a, b) => a - b);
    return edges.slice(1).map((to, i) => {
      const from = edges[i], here = Object.assign({}, ...marks.filter((m) => m.from <= from && m.to >= to).map(({ b, i: it, code, href }) => ({ ...(b && { b }), ...(it && { i: it }), ...(code && { code }), ...(href && { href }) })));
      const r = run(words.slice(from, to), here);
      return here.href && /^https?:/.test(here.href) ? `<w:hyperlink r:id="${target(here.href)}" w:history="1">${r}</w:hyperlink>` : r;
    }).join('');
  }
  const para = (inner, look = '', more = '') => `<w:p>${look || more ? `<w:pPr>${look ? `<w:pStyle w:val="${look}"/>` : ''}${more}</w:pPr>` : ''}${inner}</w:p>`;
  function table({ rows, marks, head }) {
    const wide = Math.max(...rows.map((r) => r.length)), body = head ? rows.slice(1) : rows, right = Array.from({ length: wide }, (_, n) => n > 0 && figures(body.map((r) => r[n] || '')));
    const longest = Array.from({ length: wide }, (_, n) => Math.min(46, Math.max(6, ...rows.map((r) => (r[n] || '').length)))), sum = longest.reduce((a, b) => a + b, 0), widths = longest.map((n) => Math.round((n / sum) * (a4 ? 9026 : 9360)));
    const row = (r, i) => `<w:tr><w:trPr><w:cantSplit/>${head && !i ? '<w:tblHeader/>' : ''}</w:trPr>${widths.map((w, n) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head && !i ? `<w:shd w:val="clear" w:color="auto" w:fill="${SHADE}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${para(runs(r[n] || '', [...(marks?.[i]?.[n] || []), ...(head && !i && r[n] ? [{ from: 0, to: r[n].length, b: true }] : [])]), 'Cell', right[n] ? '<w:jc w:val="right"/>' : '')}</w:tc>`).join('')}</w:tr>`;
    const edge = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="${LINE}"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${edge('top')}${edge('bottom')}${edge('insideH')}</w:tblBorders><w:tblCellMar><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map(row).join('')}</w:tbl>${para('', '', '<w:spacing w:after="60"/>')}`;
  }
  // The highest heading of the text becomes the first level, whatever it was written with.
  const read = toBlocks(text), same = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), blocks = !bare && read[0]?.kind === 'h' && same(read[0].text) === same(title) ? read.slice(1) : read, top = Math.min(...blocks.filter((b) => b.kind === 'h').map((b) => b.level), 6);
  const one = (b) => {
    if (b.kind === 'table') return table(b);
    if (b.kind === 'h') return para(runs(b.text, b.marks), `Heading${Math.min(3, b.level - top + 1)}`);
    if (b.kind === 'hr') return para('', '', `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="${LINE}"/></w:pBdr>`);
    if (b.kind === 'li') {
      if (b.tag === 'ol' && b.first) numbered++;
      return para(runs(b.text, b.marks), 'ListParagraph', `<w:numPr><w:ilvl w:val="${Math.min(2, b.level - 1)}"/><w:numId w:val="${b.tag === 'ul' ? 1 : Math.max(1, numbered) + 1}"/></w:numPr>`);
    }
    return para(runs(b.text, b.marks), b.kind === 'quote' ? 'Quote' : '');
  };
  const drawn = drawings.figures(pictures, blocks, { room: a4 ? 6.27 : 6.5 });
  const from = sources.length ? [para(run('Sources'), 'Heading1'), ...(numbered++, sources.map((s) => {
    const name = s.title || s.url, host = URL.canParse(s.url) ? new URL(s.url).host.replace(/^www\./, '') : '', rest = [host && !name.includes(host) ? host : '', longDate(s.date)].filter(Boolean).join(', ');
    return para(runs(`${name}${rest ? `, ${rest}` : ''}`, [{ from: 0, to: name.length, href: s.url }]), 'ListParagraph', `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numbered + 1}"/></w:numPr>`);
  }))] : [];
  const body = [!bare && para(run(title), 'Title'), !bare && para(run([day(at), note].filter(Boolean).join('  ·  ')), 'Subtitle'), lead && para(run(lead), 'Lead'), drawn.behind(-1), ...blocks.map((b, i) => one(b) + drawn.behind(i)), ...from].filter(Boolean).join('');
  const field = (name) => `<w:r><w:rPr><w:color w:val="${SOFT}"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${SOFT}"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  return make({
    '[Content_Types].xml': types([['/word/document.xml', 'officedocument.wordprocessingml.document.main'], ['/word/styles.xml', 'officedocument.wordprocessingml.styles'], ['/word/numbering.xml', 'officedocument.wordprocessingml.numbering'], ['/word/footer1.xml', 'officedocument.wordprocessingml.footer'], ['/docProps/core.xml', 'package.core-properties']], drawn.types),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'word/document.xml'], ['rId2', CORE, 'docProps/core.xml']]),
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="${a4 ? 11906 : 12240}" w:h="${a4 ? 16838 : 15840}"/><w:pgMar w:top="1300" w:right="1440" w:bottom="1200" w:left="1440" w:header="700" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': STYLES,
    'word/numbering.xml': lists(numbered + 1),
    'word/footer1.xml': `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${field('PAGE')}</w:p></w:ftr>`,
    'word/_rels/document.xml.rels': rels([['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footer', 'footer1.xml'], ...drawn.rels, ...links.map((u, i) => [`rId${i + 10}`, 'hyperlink', u, true])]),
    'docProps/core.xml': about(title, at),
    ...drawn.files,
  });
}

// --- Excel ---------------------------------------------------------------------------------------------------------------
const letters = (n) => (n > 26 ? letters(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26));
const SIGNS = { $: '"$"#,##0.00', '€': '#,##0.00\\ "€"', '£': '"£"#,##0.00', '¥': '"¥"#,##0', '₹': '"₹"#,##0.00' };
/** How a column is to be shown when all of it are figures of one kind: { format, of(text) => number }, or null for text. */
function kindOf(texts) {
  const all = texts.map((t) => String(t ?? '').trim()), some = all.filter((t) => t && !/^[-–—]$|^n\/?a$/i.test(t));
  if (!some.length || some.length < all.length / 2) return null;
  if (some.every((t) => /^(?:19|20)\d\d-[01]\d-[0-3]\d$/.test(t))) return { format: 'yyyy-mm-dd', of: (t) => Math.round(Date.parse(`${t}T00:00Z`) / 86400e3) + 25569 };
  if (some.some((t) => /^0\d/.test(t))) return null; // an article number keeps its zeros
  if (some.every((t) => /^-?[\d.,]+\s?%$/.test(t))) return { format: some.some((t) => /[.,]\d/.test(t)) ? '0.0%' : '0%', of: (t) => amount(t) / 100 };
  const sign = /[$€£¥₹]/.exec(some[0])?.[0];
  if (sign && some.every((t) => t.includes(sign) && /^[^\p{L}]*$/u.test(t) && !/\d\s*[-–—/]\s*[$€£¥₹]?\d/.test(t))) return { format: some.some((t) => /[.,]\d\d(?!\d)/.test(t)) || sign === '¥' ? SIGNS[sign] : SIGNS[sign].replace('.00', ''), of: amount };
  if (!some.every((t) => /^-?\d[\d.,\s\u00a0]*$/.test(t)) || some.some((t) => t.replace(/\D/g, '').length > 15)) return null;
  if (some.every((t) => /^(?:19|20)\d\d$/.test(t))) return { format: '0', of: Number }; // years have no comma
  return { format: some.some((t) => amount(t) % 1) ? '#,##0.0#' : '#,##0', of: amount };
}

/** Rows as a workbook that looks finished: a head that stays in view, a filter, columns as wide as they need to be, figures that count. */
function xlsx({ title, table, sources = [], at = Date.now() }) {
  const { head } = table, wide = Math.max(head.length, ...table.rows.map((r) => r.cells.length)), kinds = Array.from({ length: wide }, (_, n) => (n || table.rows.every((r) => !r.href) ? kindOf(table.rows.map((r) => r.cells[n])) : null));
  const named = head.some(Boolean), formats = [...new Set(kinds.filter(Boolean).map((k) => k.format))], links = [];
  const text = (ref, v, s = 0) => (v === '' || v === null || v === undefined ? (s ? `<c r="${ref}" s="${s}"/>` : '') : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v).slice(0, 32000))}</t></is></c>`);
  const first = named ? 2 : 1, body = table.rows.map((r, i) => `<row r="${i + first}">${Array.from({ length: wide }, (_, n) => {
    const ref = `${letters(n + 1)}${i + first}`, v = r.cells[n] ?? '', k = kinds[n], x = k ? k.of(String(v).trim()) : NaN;
    if (!n && r.href) links.push([ref, r.href]);
    return Number.isFinite(x) ? `<c r="${ref}" s="${4 + formats.indexOf(k.format)}"><v>${x}</v></c>` : text(ref, v, !n && r.href ? 2 : 0);
  }).join('')}</row>`).join('');
  const widths = Array.from({ length: wide }, (_, n) => Math.min(60, Math.max(8, ...[head[n] || '', ...table.rows.slice(0, 200).map((r) => r.cells[n] || '')].map((t, i) => String(t).length * (i ? 1.05 : 1.2) + 3))));
  const last = `${letters(wide)}${table.rows.length + first - 1}`, X = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const sheet = (cols, rows, more, view = '') => `${HEAD}<worksheet ${X}><sheetViews><sheetView workbookViewId="0">${view}</sheetView></sheetViews><cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${more}</worksheet>`;
  const pressed = (list) => (list.length ? `<hyperlinks>${list.map(([ref], i) => `<hyperlink ref="${ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''), linked = (list) => rels(list.map(([, url], i) => [`rId${i + 1}`, 'hyperlink', url, true]));
  const name = (t) => esc(String(t).replace(/[[\]*?/\\:']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).trim() || 'Table');
  const mine = sources.map((s, i) => [`A${i + 2}`, s.url]);
  const files = {
    '[Content_Types].xml': types([['/xl/workbook.xml', 'officedocument.spreadsheetml.sheet.main'], ['/xl/styles.xml', 'officedocument.spreadsheetml.styles'], ['/xl/worksheets/sheet1.xml', 'officedocument.spreadsheetml.worksheet'], ...(sources.length ? [['/xl/worksheets/sheet2.xml', 'officedocument.spreadsheetml.worksheet']] : []), ['/docProps/core.xml', 'package.core-properties']]),
    '_rels/.rels': rels([['rId1', 'officeDocument', 'xl/workbook.xml'], ['rId2', CORE, 'docProps/core.xml']]),
    'xl/workbook.xml': `${HEAD}<workbook ${X}><sheets><sheet name="${name(title)}" sheetId="1" r:id="rId1"/>${sources.length ? `<sheet name="${name(title).toLowerCase() === 'sources' ? 'From' : 'Sources'}" sheetId="2" r:id="rId2"/>` : ''}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ...(sources.length ? [['rId2', 'worksheet', 'worksheets/sheet2.xml']] : []), ['rId3', 'styles', 'styles.xml']]),
    'xl/styles.xml': `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF${INK}"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF${LINK}"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${SHADE}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF${LINE}"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${4 + formats.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>${formats.map((_, i) => `<xf numFmtId="${164 + i}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': sheet(widths, `${named ? `<row r="1">${Array.from({ length: wide }, (_, n) => text(`${letters(n + 1)}1`, head[n] || '', kinds[n] ? 3 : 1)).join('')}</row>` : ''}${body}`, `${named && table.rows.length > 1 ? `<autoFilter ref="A1:${last}"/>` : ''}${pressed(links)}`, named ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''),
    'docProps/core.xml': about(title, at),
  };
  if (links.length) files['xl/worksheets/_rels/sheet1.xml.rels'] = linked(links);
  if (sources.length) {
    files['xl/worksheets/sheet2.xml'] = sheet([60, 16, 70], `<row r="1">${['Source', 'Date', 'Address'].map((t, n) => text(`${letters(n + 1)}1`, t, 1)).join('')}</row>${sources.map((s, i) => `<row r="${i + 2}">${text(`A${i + 2}`, s.title || s.url, 2)}${text(`B${i + 2}`, s.date || '')}${text(`C${i + 2}`, s.url)}</row>`).join('')}`, pressed(mine));
    files['xl/worksheets/_rels/sheet2.xml.rels'] = linked(mine);
  }
  return make(files);
}

module.exports = { docx, xlsx, figures };
