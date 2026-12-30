'use strict';
// Writes a changed copy of a workbook. Only the cells in question, their results and the marks on them are new; every
// other part of the file goes over byte for byte. The original is never opened for writing.
const { book } = require('../rules/pages');
const { attr, tagsOf, relations, read } = require('./book');
const { read: cellAt, spot, name } = require('./refs');
const { write } = require('./formula');
const { UNKNOWN, alike } = require('./calc');

const said = (message) => Object.assign(new Error(message), { said: true });
const esc = (s) => String(s).replace(/[^\t\n\r\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rewrite = (xml, tag, fn) => xml.replace(new RegExp(`<((?:\\w+:)?)${tag}\\b((?:\\s[^>]*?)?)(/?)>`, 'g'), fn);
/** An element without content, closed in either way: <a/> or <a></a>. */
const entry = (tag) => new RegExp(`<(\\w+:)?${tag}\\b([^>]*?)(?:/>|>\\s*</(?:\\w+:)?${tag}>)`, 'g');
const drop = (attrs, ...names) => names.reduce((s, n) => s.replace(new RegExp(`\\s${n}="[^"]*"`), ''), attrs);

/**
 * @param edits Map of cell -> { tree } or { v, day }, @param values Map of cell -> { was, now } with all results that follow
 * @param shows [{ n, dir, lines }] what is no longer hidden, @param log [[sheet, cell, before, after, why]]
 */
function copy(bytes, model, { edits, values, shows = [], log }) {
  const zip = book(bytes), out = {}, wb = relationsRoot(zip), xml = zip.get(wb), links = relations(zip, wb);
  if (zip.names.some((n) => n.startsWith('_xmlsignatures/'))) throw said('This workbook is signed. A changed copy would break the signature, so I leave it as it is.');
  const styles = Object.values(links).find((l) => l.type === 'styles')?.target, marks = styles && zip.get(styles) ? marker(zip.get(styles)) : null;
  for (const [n, sheet] of model.sheets.entries()) {
    const own = [...edits.keys()].filter((c) => c.n === n), cells = [...values.keys()].filter((c) => c.n === n), rows = shows.filter((s) => s.n === n && s.lines);
    if (!own.length && !cells.length && !rows.length) continue;
    out[sheet.part] = patch(zip.get(sheet.part), model, n, edits, values, rows, marks);
  }
  if (marks) out[styles] = marks.done();
  // The list of what was changed, as a sheet of its own at the end.
  const title = free(model.sheets.map((s) => s.name.toLowerCase())), part = nextPart(zip.names, wb), p = /<(\w+:)?workbook\b/.exec(xml)[1] || '', ids = tagsOf(xml, 'sheet').map((a) => Number(attr(a, 'sheetId')) || 0), rel = `rIdBob${Object.keys(links).length + 1}`;
  const r = /xmlns:(\w+)="http:\/\/(?:schemas\.openxmlformats\.org\/officeDocument\/2006|purl\.oclc\.org\/ooxml\/officeDocument)\/relationships"/.exec(xml)?.[1];
  let book1 = xml.replace(new RegExp(`</${p}sheets>`), () => `<${p}sheet name="${esc(title)}" sheetId="${Math.max(0, ...ids) + 1}" ${r ? `${r}:id` : 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id'}="${rel}"/></${p}sheets>`);
  for (const s of shows) if (!s.lines) { let i = -1; book1 = rewrite(book1, 'sheet', (all, pre, attrs, end) => (++i === s.n ? `<${pre}sheet${drop(attrs, 'state')}${end}>` : all)); }
  // Excel works everything out again when it opens the copy.
  const calc = tagsOf(book1, 'calcPr').length > 0;
  book1 = calc ? rewrite(book1, 'calcPr', (_, pre, attrs, end) => `<${pre}calcPr${drop(attrs, 'fullCalcOnLoad')} fullCalcOnLoad="1"${end}>`) : after(book1, p, ['definedNames', 'externalReferences', 'functionGroups', 'sheets'], `<${p}calcPr calcId="0" fullCalcOnLoad="1"/>`);
  out[wb] = book1;
  const relPart = `${wb.split('/').slice(0, -1).join('/')}/_rels/${wb.split('/').at(-1)}.rels`.replace(/^\//, ''), chain = Object.entries(links).find(([, l]) => l.type === 'calcChain');
  out[relPart] = zip.get(relPart).replace(entry('Relationship'), (t, pre, a) => (chain && attr(a, 'Id') === chain[0] ? '' : t)).replace(/<\/(\w+:)?Relationships>/, (t, pre = '') => `<${pre}Relationship Id="${rel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/${part}"/>${t}`);
  out['[Content_Types].xml'] = zip.get('[Content_Types].xml').replace(entry('Override'), (t, pre, a) => (chain && attr(a, 'PartName') === `/${chain[1].target}` ? '' : t)).replace(/<\/(\w+:)?Types>/, (t, pre = '') => `<${pre}Override PartName="/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${t}`);
  if (chain && zip.names.includes(chain[1].target)) out[chain[1].target] = null;
  out[part] = listed(log);
  const done = zip.with(out);
  check(done, model, edits, values, title);
  return { bytes: done, title };
}
function relationsRoot(zip) {
  const root = tagsOf(zip.get('_rels/.rels'), 'Relationship').find((a) => attr(a, 'Type').endsWith('/officeDocument'));
  return root ? attr(root, 'Target').replace(/^\//, '') : 'xl/workbook.xml';
}
function after(xml, p, names, text) {
  for (const n of names) {
    const m = new RegExp(`</${p}${n}>|<${p}${n}\\b[^>]*/>`).exec(xml);
    if (m) return xml.slice(0, m.index + m[0].length) + text + xml.slice(m.index + m[0].length);
  }
  return xml;
}
const free = (names) => { let n = 1, s = 'Changes by Bob'; while (names.includes(s.toLowerCase())) s = `Changes by Bob ${++n}`; return s; };
const nextPart = (names, wb) => { const dir = wb.split('/').slice(0, -1).join('/'); let n = 1; while (names.includes(`${dir}/worksheets/bob${n}.xml`)) n++; return `${dir}/worksheets/bob${n}.xml`.replace(/^\//, ''); };

function patch(xml, model, n, edits, values, rows, marks) {
  const sheet = model.sheets[n], dead = new Set();
  // The first cell of a filled-down formula holds the text for all of them. If it goes, each gets its own.
  for (const c of edits.keys()) if (c.n === n && c.shared !== undefined) dead.add(c.shared);
  const lines = new Set(rows.filter((s) => s.dir === 'r').flatMap((s) => s.lines)), cols = new Set(rows.filter((s) => s.dir === 'c').flatMap((s) => s.lines));
  let row = 0, col = 0;
  const from = /<(?:\w+:)?sheetData\b/.exec(xml).index, to = /<\/(?:\w+:)?sheetData>/.exec(xml)?.index ?? xml.length;
  let head = xml.slice(0, from);
  if (cols.size) head = rewrite(head, 'col', (all, pre, a, end) => {
    const lo = Number(attr(a, 'min')), hi = Number(attr(a, 'max')), some = [...cols].some((c) => c >= lo && c <= hi);
    if (!some) return all;
    const out = [];
    for (let c = lo; c <= hi && c < lo + 400; c++) out.push(`<${pre}col${drop(a, 'min', 'max', ...(cols.has(c) ? ['hidden'] : []))} min="${c}" max="${c}"${end}>`);
    return out.join('');
  });
  const body = xml.slice(from, to).replace(/<((?:\w+:)?)(?:row\b([^>]*)>|c\b((?:\s[^>]*?)?)(?:\/>|>([^]*?)<\/\1c>))/g, (all, pre, line, a, inner = '') => {
    if (line !== undefined) {
      row = Number(attr(line, 'r')) || row + 1;
      col = 0;
      return lines.has(row) ? `<${pre}row${drop(line, 'hidden')}>` : all;
    }
    const p = attr(a, 'r') && cellAt(attr(a, 'r'));
    col = p ? p.c : col + 1;
    const cell = sheet.cells.get(spot(row, col)), edit = cell && edits.get(cell), value = cell && values.get(cell);
    if (!cell || (!edit && !value && !(cell.shared !== undefined && dead.has(cell.shared)))) return all;
    const e = `${pre}`, kind = (v) => (v === null || v === undefined || v === UNKNOWN ? '' : typeof v === 'string' ? ' t="str"' : typeof v === 'boolean' ? ' t="b"' : v.e ? ' t="e"' : ''), plainV = (v) => (v === null || v === undefined || v === UNKNOWN ? '' : `<${e}v>${esc(v.e ?? (typeof v === 'boolean' ? Number(v) : v))}</${e}v>`);
    if (edit) {
      const attrs = marks ? drop(a, 't', 's', 'cm', 'vm') + ` s="${marks.of(edit.s ?? cell.s, edit.day)}"` : drop(a, 't', 'cm', 'vm');
      if (edit.tree) { const v = value?.now ?? UNKNOWN; return `<${e}c${attrs}${kind(v)}><${e}f>${esc(write(edit.tree))}</${e}f>${plainV(v)}</${e}c>`; }
      if (typeof edit.v === 'string') return `<${e}c${attrs} t="inlineStr"><${e}is><${e}t xml:space="preserve">${esc(edit.v)}</${e}t></${e}is></${e}c>`;
      return `<${e}c${attrs}${kind(edit.v)}>${plainV(edit.v)}</${e}c>`;
    }
    const f = cell.shared !== undefined && dead.has(cell.shared) ? `<${e}f>${esc(cell.f)}</${e}f>` : /<(?:\w+:)?f\b[^]*?(?:\/>|<\/(?:\w+:)?f>)/.exec(inner)?.[0] || '';
    const v = value ? value.now : cell.v;
    if (!f) return all;
    return `<${e}c${drop(a, 't')}${kind(v)}>${f}${plainV(v)}</${e}c>`;
  });
  return head + body + xml.slice(to);
}

/** Yellow behind a cell, with everything else about its look as it was. */
function marker(xml) {
  const p = /<(\w+:)?styleSheet\b/.exec(xml)?.[1] || '', fills = new RegExp(`(<${p}fills\\b[^>]*>)([^]*?)(</${p}fills>)`).exec(xml), xfs = new RegExp(`(<${p}cellXfs\\b[^>]*>)([^]*?)(</${p}cellXfs>)`).exec(xml);
  if (!fills || !xfs) return { of: (s) => s, done: () => xml };
  const list = [...xfs[2].matchAll(new RegExp(`<${p}xf\\b[^>]*?/>|<${p}xf\\b[^>]*>[^]*?</${p}xf>`, 'g'))].map((m) => m[0]), fill = (fills[2].match(new RegExp(`<${p}fill\\b`, 'g')) || []).length, made = new Map(), more = [];
  return {
    of(s, day) {
      const key = `${s}:${!!day}`;
      if (!made.has(key)) {
        const was = list[s] || list[0] || `<${p}xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>`;
        made.set(key, list.length + more.length);
        more.push(was.replace(new RegExp(`^<${p}xf\\b((?:\\s[^>]*?)?)(/?)>`), (_, a, end) => `<${p}xf${drop(a, 'fillId', 'applyFill', ...(day ? ['numFmtId', 'applyNumberFormat'] : []))}${day ? ' numFmtId="14" applyNumberFormat="1"' : ''} fillId="${fill}" applyFill="1"${end}>`));
      }
      return made.get(key);
    },
    done() {
      if (!more.length) return xml;
      const count = (head, n) => head.replace(/\scount="\d+"/, '').replace(/>$/, ` count="${n}">`);
      return xml.replace(fills[0], () => `${count(fills[1], fill + 1)}${fills[2]}<${p}fill><${p}patternFill patternType="solid"><${p}fgColor rgb="FFFFE680"/><${p}bgColor indexed="64"/></${p}patternFill></${p}fill>${fills[3]}`).replace(xfs[0], () => `${count(xfs[1], list.length + more.length)}${xfs[2]}${more.join('')}${xfs[3]}`);
    },
  };
}
function listed(log) {
  const cell = (v, i, r) => (typeof v === 'number' ? `<c r="${name(r, i + 1)}"><v>${v}</v></c>` : `<c r="${name(r, i + 1)}" t="inlineStr"><is><t xml:space="preserve">${esc(v ?? '')}</t></is></c>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="16" customWidth="1"/><col min="3" max="4" width="34" customWidth="1"/><col min="5" max="5" width="60" customWidth="1"/></cols><sheetData>${[['Sheet', 'Cell', 'Before', 'After', 'Why'], ...log].map((row, r) => `<row r="${r + 1}">${row.map((v, i) => cell(v, i, r + 1)).join('')}</row>`).join('')}</sheetData></worksheet>`;
}

/** Reads the copy again: what should be new is new, and everything else is as it was. */
function check(bytes, model, edits, values, title) {
  const got = read(bytes, 'xlsx'), wrong = (at) => { throw Object.assign(said('The copy did not come out as it should, so I did not save it.'), { at }); };
  if (got.sheets.length !== model.sheets.length + 1 || got.sheets.at(-1).name !== title) wrong();
  model.sheets.forEach((s, n) => {
    if (s.name !== got.sheets[n].name) wrong();
    for (const [key, c] of s.cells) {
      const x = got.sheets[n].cells.get(key), e = edits.get(c), v = values.get(c);
      if (e) { if (e.tree ? x?.f !== write(e.tree) : !alike(x?.v ?? null, e.v ?? null)) wrong([name(c.r, c.c), x?.f, x?.v, e.v]); continue; }
      if ((x?.f ?? '') !== (c.f ?? '')) { if (!c.tree || !x?.tree || write(c.tree) !== write(x.tree)) wrong([name(c.r, c.c), c.f, x?.f]); }
      const want = v ? (v.now === UNKNOWN ? null : v.now) : c.made ? null : c.v;
      if (!alike(x?.v ?? null, want ?? null) && !(c.made && !v)) wrong([name(c.r, c.c), c.v, want, x?.v]);
    }
  });
}
module.exports = { copy, said };
