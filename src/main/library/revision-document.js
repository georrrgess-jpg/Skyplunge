'use strict';
// Read Word's final view, or the view with only our new changes rejected. Fields,
// citations and range markers can span paragraphs, so inspect the whole story.
const { check, child, val, walk } = require('./revision-xml');

const LEGAL = /§|©|\b(?:shall|hereby|herein(?:after)?|hereto|thereof|whereas|pursuant to|notwithstanding|indemnif\w*|liable|liabilit(?:y|ies)|warrant(?:y|ies)|governing law|all rights reserved|copyright|contract(?:ual)?|agreement|terms (?:and|&) conditions|terms of (?:service|use)|non.?disclosure|legal (?:notice|text|clause|terms)|disclaimer|confidentiality|statutory|jurisdiction|force majeure|breach of|hold harmless|(?:section|article|clause)\s+(?:\d+|[ivxlc]+\b))\b/i;
const LEGAL_TITLE = /^(?:legal(?: (?:terms|notice|disclaimer))?|(?:\w+ ){0,4}(?:agreement|contract)|terms (?:and|&) conditions|liability|copyright|privacy policy|terms of (?:service|use))\s*[:.]?$/i;
const FORMULA = /[=±×÷≠≤≥∑∫√∞≈∂∏∇∝∈∴∧∨⊆∪∩]|\\(?:frac|sqrt|sum|begin|left|mathbf|int)\b|\$\$|\$[^$\r\n]+\$|(?:\d|[a-z])\s*[\^*/+−]\s*(?:\d|[a-z]\b)|\d\s*-\s*\d|\b(?:SUM|COUNTIF|AVERAGE|VLOOKUP|IF|MAX|MIN|SIN|COS|LOG)\s*\(/i;
const QUOTE = /["“”„«»「」『』‹›]|(?:^|[\s([{])['‘’]\S|\S['’](?:[.,!?)]|$)|^\s*>/;
const MATH = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const range = /^(w:(?:bookmark|commentRange|perm|moveFromRange|moveToRange|customXml\w+Range))(Start|End)$/;

function stylesOf(styles) {
  const stylesById = new Map(), cache = new Map();
  let normal;
  for (const n of styles?.children || []) {
    if (n.name !== 'w:style') continue;
    const id = n.attrs['w:styleId'];
    if (!id) continue;
    stylesById.set(id, n);
    if (n.attrs['w:type'] === 'paragraph' && /^(?:1|true|on)$/.test(n.attrs['w:default'])) normal = id;
  }
  return (id = normal) => {
    if (cache.has(id)) return cache.get(id);
    const names = [], seen = new Set();
    let outline, numbered = false, notation = false;
    for (let key = id; key && !seen.has(key); ) {
      check(seen.size < 64);
      seen.add(key);
      const n = stylesById.get(key), p = child(n, 'w:pPr');
      names.push(key, val(n, 'w:name') || '');
      outline ??= val(p, 'w:outlineLvl');
      numbered ||= !!child(p, 'w:numPr');
      notation ||= /^(?:super|sub)script$/.test(val(child(n, 'w:rPr'),'w:vertAlign'));
      key = val(n, 'w:basedOn');
    }
    const style = { names: names.join(' '), outline, numbered, notation };
    cache.set(id, style);
    return style;
  };
}

function heading(outline, names) {
  if (outline !== undefined) return /^[0-8]$/.test(outline) ? Number(outline) + 1 : 0;
  const level = /(?:^|\s)(?:heading|überschrift|titre|encabezado|titolo)\s*([1-9])(?:\s|$)/i.exec(names);
  return level ? Number(level[1]) : /\btitle\b/i.test(names) ? 1 : 0;
}

function protectText(state, text, style, level) {
  const s = text.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g, '').trim();
  const label = s.replace(/^#+\s*/, '');
  if (level && level <= state.sectionLevel) state.section = '';
  if (LEGAL_TITLE.test(label) || /^(?:references|works cited|bibliography|endnotes|footnotes|sources)\s*:?$/i.test(label)) {
    state.section = LEGAL_TITLE.test(label) ? 'legal text' : 'references';
    state.sectionLevel = level || 1;
  }
  const inside = state.quoted || state.single;
  for (const q of s.match(/["“”«»「」『』]/g) || []) {
    if (q === '"') state.quoted = !state.quoted;
    else state.quoted = /[“«「『]/.test(q);
  }
  for (const q of s.match(/(?:^|[\s([{])['‘](?=\S)|\S['’](?=[\s,.)!?]|$)/gu) || []) {
    state.single = /^(?:[\s([{])?['‘]$/.test(q);
  }
  if (state.section) return state.section;
  if (LEGAL.test(s) || /legal|contract|disclaimer|copyright/i.test(style)) return 'legal text';
  if (inside || QUOTE.test(s) || /quot(?:e|ation)|citation|bibliography/i.test(style)) return 'quotation';
  if (FORMULA.test(s) || /[⁰¹²³⁴⁵⁶⁷⁸⁹]|\\[([]/.test(text) || /formula|math|equation/i.test(style)) return 'formula';
  if (/\||\S\t+\S/.test(s)) return 'table';
  return '';
}

// Only direct runs of text can be split without moving an object, losing a field,
// changing the destination of a hyperlink or changing a section boundary.
function structural(n, direct, inTable, inRange) {
  if (inTable) return 'table';
  if (!direct) return 'embedded content';
  if (inRange) return 'reference or field';
  if (n.text.trim()) return 'unsupported layout';
  const props = child(n, 'w:pPr');
  if (props && (props !== n.children[0] || child(props, 'w:sectPr'))) return 'section boundary';
  for (const c of n.children) {
    if (c === props) continue;
    if (c.uri === MATH) return 'formula';
    if (c.name !== 'w:r' || c.text.trim()) return 'reference or layout';
    const format = child(c, 'w:rPr');
    if (format && c.children[0] !== format) return 'run formatting';
    for (const item of c.children) {
      if (item === format) continue;
      // Flattening a line break or tab changes the authored layout even if
      // the resulting words look identical. These are never soft overrides.
      if (item.name === 'w:t' && !item.children.length && !/[\t\r\n]/.test(item.text)) continue;
      return 'reference or layout';
    }
  }
  return '';
}

function paragraphs(doc, rejectAbove = Infinity) {
  const list = [], styleOf = stylesOf(doc.styles);
  const state = { page: 1, fields: 0, ranges: new Set(), quoted: false, section: '', sectionLevel: 0 };
  const rendered = doc.xml.includes('<w:lastRenderedPageBreak');
  const reject = (n) => Number(n.attrs['w:id']) > rejectAbove;
  const hide = (n) => n.name === 'w:del' || n.name === 'w:moveFrom' ? !reject(n) : reject(n);
  function track(n) {
    const mark = range.exec(n.name);
    if (mark) {
      const key = mark[1] + ':' + n.attrs['w:id'];
      if (mark[2] === 'Start') state.ranges.add(key);
      else state.ranges.delete(key);
    }
    if (n.name === 'w:fldChar') {
      const type = n.attrs['w:fldCharType'];
      if (type === 'begin') state.fields++;
      if (type === 'end') state.fields--;
    }
  }
  function paragraph(n, direct, inTable, index) {
    const props = child(n, 'w:pPr'), markProps = child(props, 'w:rPr');
    const mark = child(markProps, 'w:del') || child(markProps, 'w:ins');
    const style = val(props, 'w:pStyle'), inherited = styleOf(style);
    const level = heading(val(props, 'w:outlineLvl') ?? inherited.outline, inherited.names);
    const before = child(props, 'w:pageBreakBefore');
    if (!rendered && list.length && before && !/^(?:0|off|false)$/.test(before.attrs['w:val'])) state.page++;
    let text = '', page = state.page, hard = structural(n, direct, inTable, state.fields || state.ranges.size);
    if (inherited.notation) hard ||= 'formula';
    function visit(c) {
      track(c);
      if (/^w:(?:del|ins|moveFrom|moveTo)$/.test(c.name)) {
        hard ||= 'existing revision';
        if (hide(c)) return;
      }
      if (c.name === 'w:pPr' || c.name === 'w:rPr') {
        for (const pr of walk(c)) {
          if ((pr.name === 'w:vertAlign' && /^(?:super|sub)script$/.test(pr.attrs['w:val'])) ||
              (pr.name === 'w:rStyle' && styleOf(pr.attrs['w:val']).notation)) hard ||= 'formula';
          if (/^w:(?:del|ins|.*Change|vanish|webHidden|specVanish|moveFrom|moveTo|sectPr)$/.test(pr.name)) hard ||= 'protected formatting';
        }
        return;
      }
      if (c.name === 'w:p') return; // a text box is a different story
      if (c.name === 'w:t' || c.name === 'w:delText' || (c.uri === MATH && c.name.endsWith(':t'))) text += c.text;
      if (c.name === 'w:tab') text += '\t';
      if (c.name === 'w:cr' || (c.name === 'w:br' && c.attrs['w:type'] !== 'page')) text += '\n';
      if (c.name === 'w:lastRenderedPageBreak' || (!rendered && c.name === 'w:br' && c.attrs['w:type'] === 'page')) {
        state.page++;
        if (!text) page = state.page;
      }
      for (const item of c.children) visit(item);
    }
    for (const c of n.children) visit(c);
    if (mark && hide(mark) && !text) return;
    const soft = protectText(state, text, inherited.names, level);
    const protection = hard || soft;
    const numbered = inherited.numbered || !!child(props, 'w:numPr');
    const info = { id: 'p' + (list.length + 1), text, protected: !!protection, protection, hard: !!hard, numbered, heading: level, page, style: style || '' };
    list.push({ info, node: n, direct, hard, numbered, index, openRange: !!(state.fields || state.ranges.size) });
    check(list.length <= 50000, 'There are too many paragraphs to revise safely.');
  }
  function scan(n, direct, table, index) {
    if (n.name === 'w:p') return paragraph(n, direct, table, index);
    track(n);
    if (/^w:(?:del|ins|moveFrom|moveTo)$/.test(n.name) && hide(n)) return;
    for (const c of n.children) scan(c, false, table || n.name === 'w:tbl', index);
  }
  doc.body.children.forEach((c, i) => scan(c, true, false, i));
  return list;
}

module.exports = { paragraphs };
