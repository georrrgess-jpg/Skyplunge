'use strict';
// A worksheet as a Word document that can be changed and printed: formulas that Word itself can edit, drawings as pictures,
// lines and boxes to write in, and the answers with their working on pages of their own. It is a zip archive of a few texts,
// see office/paper.js for reports.
const { pathToFileURL } = require('url');
const path = require('path');
const { make } = require('../rules/pages');
const { forPaper, esc } = require('./paper');

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', TWIP = 56.7; // of a millimetre
const INK = '1D2433', SOFT = '5D6678', THIN = 'C9CFDA', MARK = 'A86A00', OWN = '1F4FB0', LETTERS = 'ABCDEFGH';
const mm = (n) => Math.round(n * TWIP), xml = (s) => esc(String(s ?? '').replace(/[\ufffe\uffff]/g, ''));
let maths = null;
const readerOf = async () => (maths ||= await import(pathToFileURL(path.join(__dirname, '..', '..', 'renderer', 'home', 'maths.js')).href));

// --- formulas: the tree of home/maths.js as Word writes them ---
const mrun = (t, plain) => `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${xml(t)}</m:t></m:r>`;
function formula(n) {
  if (!n) return '';
  if (n.text !== undefined) return mrun(n.text, n.tag !== 'mi' || n.upright);
  const [a, b, c] = (n.kids || []).map(formula), e = (x) => `<m:e>${x || mrun('\u200b')}</m:e>`;
  switch (n.tag) {
    case 'mfrac': return `<m:f><m:num>${a}</m:num><m:den>${b || ''}</m:den></m:f>`;
    case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e(a)}</m:rad>`;
    case 'mroot': return `<m:rad><m:deg>${b}</m:deg>${e(a)}</m:rad>`;
    case 'msup': return `<m:sSup>${e(a)}<m:sup>${b}</m:sup></m:sSup>`;
    case 'msub': return `<m:sSub>${e(a)}<m:sub>${b}</m:sub></m:sSub>`;
    case 'msubsup': return `<m:sSubSup>${e(a)}<m:sub>${b}</m:sub><m:sup>${c}</m:sup></m:sSubSup>`;
    case 'munder': return `<m:limLow>${e(a)}<m:lim>${b}</m:lim></m:limLow>`;
    case 'mover': return `<m:limUpp>${e(a)}<m:lim>${b}</m:lim></m:limUpp>`;
    case 'munderover': return `<m:limLow>${e(`<m:limUpp>${e(a)}<m:lim>${c}</m:lim></m:limUpp>`)}<m:lim>${b}</m:lim></m:limLow>`;
    default: return (n.kids || []).map(formula).join('');
  }
}

/** Collects what `rich` and `prose` make, as runs. */
class Piece {
  constructor(tagName) {
    Object.assign(this, { tagName, kids: [], className: '' });
  }
  setAttribute() {}
  append(...kids) {
    this.kids.push(...kids);
  }
}

/**
 * @param o { what: 'sheet' | 'key' | 'both', pictures(list) => [PNG or null], a4 }  @returns the file as a Buffer
 */
async function docx(sheet, { what = 'sheet', pictures = async () => [], a4 = false, at = Date.now() } = {}) {
  const { read, rich, prose } = await readerOf(), s = forPaper(sheet), k = forPaper(sheet, { key: true }), full = (a4 ? 11906 : 12240) - 2 * mm(19), inner = full - mm(10);
  const drawn = what === 'key' ? [] : s.questions.filter((q) => q.figure), shots = new Map((await pictures(drawn.map((q) => q.figure))).map((png, i) => [drawn[i].id, png]));
  const media = [];
  // maths() asks the document for elements; here the formula is read once more from its own words, so only those are kept.
  const doc = { createElement: (t) => new Piece(t), createElementNS: (_, t) => new Piece(t) };
  const props = (m) => [m.b && '<w:b/>', m.i && '<w:i/>', m.color && `<w:color w:val="${m.color}"/>`, m.size && `<w:sz w:val="${m.size}"/><w:szCs w:val="${m.size}"/>`, m.line && '<w:u w:val="single"/>', m.sub && '<w:vertAlign w:val="subscript"/>', m.sup && '<w:vertAlign w:val="superscript"/>'].filter(Boolean).join('');
  const run = (t, m = {}) => (t === '' || t === undefined ? '' : `<w:r>${props(m) ? `<w:rPr>${props(m)}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(t)}</w:t></w:r>`);
  const runs = (kids, m) => kids.map((x) => (typeof x === 'string' ? run(x.replace(/\n/g, ' '), m) : x.omml ? x.omml : runs(x.kids, { ...m, ...(x.tagName === 'strong' && { b: 1 }), ...(x.tagName === 'em' && { i: 1 }), ...(x.tagName === 'sub' && { sub: 1 }), ...(x.tagName === 'sup' && { sup: 1 }) }))).join('');
  /** One line of words with formulas. The formulas are cut out first, since rich() would only hand back their looks. */
  function line(text, m = {}, gap = null) {
    let n = 0;
    return String(text ?? '').split(/(\$\$[^$]{1,400}?\$\$|\$(?!\s)[^$\n]{1,300}?(?<!\s)\$(?!\d))/).map((part, i) => {
      if (i % 2) {
        const [is] = rich(part, { doc });
        if (is?.tagName === 'math') return `<m:oMath>${formula(read(part.replace(/^\$+|\$+$/g, '')))}</m:oMath>`;
      }
      return runs(rich(part, { doc, gap: () => ({ omml: gap ? gap(n++) : run('\u00a0'.repeat(16), { line: 1 }) }) }), m);
    }).join('');
  }
  const para = (body, { style = '', after, before, keep, right, center, left, hang, border, tabs, small } = {}) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${keep ? '<w:keepNext/>' : ''}<w:keepLines/>${border ? `<w:pBdr>${['bottom', 'between'].map((e) => `<w:${e} w:val="single" w:sz="${border}" w:space="1" w:color="${border > 8 ? INK : THIN}"/>`).join('')}</w:pBdr>` : ''}${tabs ? `<w:tabs>${tabs.map(([kind, pos, leader]) => `<w:tab w:val="${kind}"${leader ? ` w:leader="${leader}"` : ''} w:pos="${pos}"/>`).join('')}</w:tabs>` : ''}${after !== undefined || before !== undefined || small ? `<w:spacing${before !== undefined ? ` w:before="${before}"` : ''}${after !== undefined ? ` w:after="${after}"` : ''}${small ? ` w:line="${small}" w:lineRule="exact"` : ''}/>` : ''}${left || hang ? `<w:ind w:left="${left || 0}"${hang ? ` w:hanging="${hang}"` : ''}/>` : ''}${right ? '<w:jc w:val="right"/>' : center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${body}</w:p>`;
  const TAB = '<w:r><w:tab/></w:r>', IN = mm(10);
  const edge = (n, on, color = THIN) => `<w:${n} w:val="${on ? 'single' : 'nil'}" w:sz="4" w:space="0" w:color="${color}"/>`;
  /** A table. @param rows of cells { body, fill }  @param grid whether it has lines */
  const table = (widths, rows, { grid = true, high = 0, indent = IN, keep = true } = {}) => `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblInd w:w="${indent}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => edge(e, grid)).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((r) => `<w:tr><w:trPr><w:cantSplit/>${high ? `<w:trHeight w:val="${high}" w:hRule="atLeast"/>` : ''}</w:trPr>${r.map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${para(c.body, { before: 40, after: 40, keep })}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>${para('', { small: 120, after: 0 })}`;
  const lines = (n) => Array.from({ length: n }, () => para('', { left: IN, small: mm(8.6), after: 0, border: 4 })).join('');
  const answer = (unit) => para(TAB + run('Answer  ', { b: 1 }) + TAB + (unit ? run(' ') + line(unit) : ''), { before: 120, tabs: [['left', full - mm(74)], ['left', full - mm(16), 'underscore']] });

  function picture(q) {
    const png = shots.get(q.id), f = q.figure;
    if (!png) return para(run(`${f.title || 'Drawing'}: `, { b: 1 }) + run((sheet.questions.find((x) => x.id === q.id).figure?.lines || []).join('; ')), { left: IN, keep: true });
    const id = media.push(png), share = Math.min(1, mm(66) / ((inner * f.h) / f.w)), wide = Math.round(Math.min(inner * share, (f.w / 96) * 1440)), high = Math.round((wide * f.h) / f.w), emu = (n) => n * 635;
    return para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(wide)}" cy="${emu(high)}"/><wp:docPr id="${id}" name="Drawing ${id}" descr="${xml(f.title || 'Drawing')}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rPic${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(wide)}" cy="${emu(high)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, { center: true, keep: true });
  }
  const asked = (q, i, gap) => {
    const parts = String(q.q).split(/\n\s*\n/), no = q.number || String(i + 1);
    return parts.map((p, n) => {
      const head = n ? '' : run(no, { b: 1, color: MARK, size: 24 }) + TAB, points = n ? '' : TAB + run(`${q.points} ${q.points === 1 ? 'point' : 'points'}`, { color: SOFT, size: 17 }), own = /^\s*\$\$[^$]+\$\$\s*$/.test(p);
      return own && n ? para(line(p), { center: true, keep: true }) : para(head + line(p, {}, gap) + points, { left: IN, hang: n ? 0 : IN, keep: true, before: n ? 0 : 320, tabs: [['left', IN], ['right', full]] });
    }).join('');
  };
  const bank = (list) => (list?.length ? table([inner], [[{ body: list.map((w) => line(w)).join(run('      ')) }]]) : '');
  function work(q) {
    switch (q.type) {
      case 'choice': case 'many': return q.choices.map((c, i) => para(run(q.type === 'many' ? '☐' : '○', { color: SOFT, size: 26 }) + run(`  ${LETTERS[i]}`, { b: 1, color: SOFT }) + TAB + line(c), { left: IN + mm(13), hang: mm(13), after: 50, keep: i < q.choices.length - 1, tabs: [['left', IN + mm(13)]] })).join('');
      case 'true': return para(run('○', { color: SOFT, size: 26 }) + run('  True') + TAB + run('○', { color: SOFT, size: 26 }) + run('  False'), { left: IN, keep: true, tabs: [['left', IN + mm(40)]] }) + para(run('Because', { color: SOFT, size: 18 }), { left: IN, after: 0, keep: true }) + lines(2);
      case 'short': return lines(q.room);
      case 'gaps': return bank(q.bank);
      case 'match': return table([mm(60), mm(12), inner - mm(72)], q.left.map((l, i) => [{ body: line(l) }, { body: '' }, { body: run(`${LETTERS[i]}   `, { b: 1, color: SOFT }) + line(q.pairs[q.mix[i]]) }]), { high: mm(8) });
      case 'order': return table([mm(12), inner - mm(12)], q.mix.map((n) => [{ body: '' }, { body: line(q.items[n]) }]), { high: mm(8) });
      case 'number': return para('', { small: mm(q.room * 9), after: 0, keep: true }) + answer(q.unit);
      case 'solve': return table([inner], [[{ body: '' }]], { high: mm(q.room * 10) }) + answer('');
      case 'table': { const wide = q.rows[0].length; return table(Array(wide).fill(Math.floor(inner / wide)), [...(q.head.length ? [q.head.map((c) => ({ body: line(c, { b: 1 }), fill: 'F4F5F8' }))] : []), ...q.rows.map((r) => r.map((c) => ({ body: c === null ? '' : line(c) })))], { high: mm(8.5) }); }
      case 'label': return bank(q.bank) + q.sizes.map((_, i) => para(run(`${i + 1}  `, { b: 1, color: MARK }) + TAB, { left: IN, before: 80, after: 40, tabs: [['left', IN + mm(80), 'underscore']] })).join('');
      default: return (q.rubric?.length ? para(run('What counts: ', { b: 1, color: SOFT, size: 18 }) + run(q.rubric.map((r) => `${r.what} (${r.points})`).join('; '), { color: SOFT, size: 18 }), { left: IN, keep: true }) : '') + lines(q.room);
    }
  }
  const gaps = (q) => () => run('\u00a0'.repeat(Math.min(40, Math.max(18, Math.max(...q.sizes) * 2))), { line: 1, color: SOFT });
  const seen = new Set(), reading = (q) => { const t = q.text && !seen.has(q.text) && s.texts[q.text - 1]; seen.add(q.text); return t ? para(run(t.title || 'Read this first'), { style: 'Heading2', before: 360 }) + t.text.split(/\n\s*\n/).map((p) => para(line(p))).join('') : ''; };
  const sheetPart = () => [
    para(run([s.subject, s.kindName].filter(Boolean).join('  ·  '), { b: 1, color: MARK, size: 18 }), { after: 40, keep: true }), para(line(s.title), { style: 'Title', keep: true }),
    para(run('Name ', { color: SOFT }) + TAB + run('   Date ', { color: SOFT }) + TAB + run('   Points ', { color: SOFT }) + TAB + run(` / ${s.points}`, { color: SOFT }), { after: 200, tabs: [['left', Math.round(full * 0.48), 'underscore'], ['left', Math.round(full * 0.74), 'underscore'], ['left', Math.round(full * 0.92), 'underscore']] }),
    para(line([s.intro, s.minutes && `About ${s.minutes} minutes.`].filter(Boolean).join(' '), { color: SOFT }), { border: 12, after: 120 }),
    ...s.questions.map((q, i) => reading(q) + asked(q, i, q.gaps || q.type === 'gaps' ? gaps(q) : null) + (q.note ? para(run(q.note, { color: SOFT, size: 18 }), { left: IN, keep: true }) : '') + (q.figure ? picture(q) : '') + work(q)),
  ].join('');
  const right = (q) => (q.type === 'match' ? q.left.map((l, n) => `${l}: ${LETTERS[q.mix.indexOf(n)]}, ${q.pairs[n]}`) : q.type === 'order' ? q.items.map((x, n) => `${n + 1}. ${x}`) : q.fill.length > 1 ? q.fill.map((a, n) => `${n + 1}. ${a}`) : q.key.split(/\n\s*\n/));
  const keyPart = () => [
    para(run([k.subject, 'Answer key'].filter(Boolean).join('  ·  '), { b: 1, color: MARK, size: 18 }), { after: 40, keep: true }), para(line(k.title), { style: 'Title', keep: true }), k.note && para(run(k.note, { color: SOFT }), { border: 12 }),
    ...k.questions.map((q, i) => [
      ...right(q).map((r, n) => para((n ? '' : run(q.number || String(i + 1), { b: 1, color: MARK, size: 24 }) + TAB) + line(r, q.type === 'write' ? {} : { b: 1, color: OWN }), { left: IN, hang: n ? 0 : IN, before: n ? 0 : 240, after: 60, keep: true, tabs: [['left', IN]] })),
      q.because && para(line(q.because), { left: IN, after: 60 }),
      ...q.steps.map((x, n) => para(run(`${n + 1}`, { color: MARK, b: 1, size: 18 }) + TAB + line(x.do) + (x.why ? run('   ') + line(x.why, { color: SOFT, size: 18 }) : ''), { left: IN + mm(6), hang: mm(6), after: 40, tabs: [['left', IN + mm(6)]] })),
      q.rubric && para(run('What counts: ', { b: 1, color: SOFT, size: 18 }) + run(q.rubric.map((r) => `${r.what} (${r.points})`).join('; '), { color: SOFT, size: 18 }), { left: IN, after: 40 }),
      q.mistake && para(run('Common mistake: ', { b: 1, color: SOFT, size: 18 }) + line(q.mistake, { color: SOFT, size: 18 }), { left: IN, after: 40 }), q.unsure && para(run('Not checked: compare this one with your class.', { color: SOFT, size: 18 }), { left: IN }),
    ].filter(Boolean).join('')),
  ].filter(Boolean).join('');

  const body = [what !== 'key' && sheetPart(), what === 'both' && '<w:p><w:r><w:br w:type="page"/></w:r></w:p>', what !== 'sheet' && keyPart()].filter(Boolean).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
  const REL = 'http://schemas.openxmlformats.org/package/2006/relationships', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', type = (part, t) => `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-${t}+xml"/>`;
  const field = (name) => ['begin', 'separate', 'end'].map((f) => `<w:r><w:rPr><w:color w:val="${SOFT}"/><w:sz w:val="17"/></w:rPr>${f === 'separate' ? `<w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r>` : ''}<w:fldChar w:fldCharType="${f}"/></w:r>${f === 'separate' ? run('1', { color: SOFT, size: 17 }) : ''}`).join('');
  return make({
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${type('/word/document.xml', 'officedocument.wordprocessingml.document.main')}${type('/word/styles.xml', 'officedocument.wordprocessingml.styles')}${type('/word/footer1.xml', 'officedocument.wordprocessingml.footer')}${type('/docProps/core.xml', 'package.core-properties')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="${a4 ? 11906 : 12240}" w:h="${a4 ? 16838 : 15840}"/><w:pgMar w:top="${mm(18)}" w:right="${mm(19)}" w:bottom="${mm(18)}" w:left="${mm(19)}" w:header="600" w:footer="560" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:color w:val="${INK}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="200" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:b/><w:sz w:val="42"/><w:szCs w:val="42"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style></w:styles>`,
    'word/footer1.xml': `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${full}"/></w:tabs></w:pPr>${run(s.title.replace(/[$*]/g, ''), { color: SOFT, size: 17 })}${TAB}${field('PAGE')}</w:p></w:ftr>`,
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/footer" Target="footer1.xml"/>${media.map((_, i) => `<Relationship Id="rPic${i + 1}" Type="${OFFICE}/image" Target="media/${i + 1}.png"/>`).join('')}</Relationships>`,
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(s.title)}</dc:title><dc:creator>Bob</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(at).toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`,
    ...Object.fromEntries(media.map((png, i) => [`word/media/${i + 1}.png`, png])),
  });
}

module.exports = { docx };
