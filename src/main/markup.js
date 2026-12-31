'use strict';
// Turns what the model writes into what office programs paste: headings, lists
// and tables as real formatting, and rows of cells for spreadsheets.

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function inline(text) {
  const kept = []; // code and links are finished pieces that nothing else may touch
  const keep = (html) => `\u0001${kept.push(html) - 1}\u0001`;
  const put = (s) => {
    while (/\u0001\d+\u0001/.test(s)) s = s.replace(/\u0001(\d+)\u0001/g, (_, i) => kept[i]); // code inside a link
    return s;
  };
  return put(escapeHtml(text.replace(/\u0001/g, ''))
    .replace(/`([^`]+)`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/\[([^\]]{1,500})\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_, label, url) => keep(`<a href="${url}">${label}</a>`))
    .replace(/\*\*(?=\S)(.+?\S|\S)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1<i>$2</i>'));
}

const plainInline = (t) => t.replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]{1,500})\]\(([^)]+)\)/g, '$1 ($2)').replace(/\*\*(?=\S)(.+?\S|\S)\*\*/g, '$1').replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1$2');
const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
/** "## Title ##" as [, '##', 'Title']. The end is taken off by hand: as one pattern, a long row of # held Bob up for seconds. */
function headingOf(line) {
  const m = /^(#{1,6})\s+(.*)$/.exec(line);
  if (!m) return null;
  let end = m[2].length;
  while (end && m[2][end - 1] === '#') end--;
  return [m[0], m[1], m[2].slice(0, end).trimEnd()];
}
const RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const ITEM = /^(\s*)(?:([-*•])|(\d{1,3})[.)])\s+(.*)$/;

/** @returns { html, text } for the clipboard */
function toRich(source) {
  const lines = source.replace(/\r/g, '').split('\n');
  const html = [], text = [], open = []; // open lists: { tag, depth }
  const closeLists = (depth = -1) => {
    while (open.length && open.at(-1).depth > depth) html.push(`</li></${open.pop().tag}>`);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const item = ITEM.exec(line);
    if (item) {
      const depth = Math.floor(item[1].replace(/\t/g, '  ').length / 2), tag = item[2] ? 'ul' : 'ol';
      closeLists(depth);
      const top = open.at(-1);
      if (top && top.depth === depth && top.tag !== tag) html.push(`</li></${open.pop().tag}>`);
      if (open.at(-1)?.depth === depth) html.push('</li>');
      else {
        open.push({ tag, depth });
        html.push(tag === 'ol' && item[3] !== '1' ? `<ol start="${item[3]}">` : `<${tag}>`);
      }
      html.push(`<li>${inline(item[4])}`);
      text.push(`${item[1]}${item[2] ? '•' : `${item[3]}.`} ${plainInline(item[4])}`);
      continue;
    }
    closeLists();
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const head = rows.length > 1 && RULE.test(rows[1]);
      const body = rows.filter((r) => !RULE.test(r)).map(cells);
      html.push(`<table border="1" style="border-collapse:collapse">${body.map((r, k) => `<tr>${r.map((c) => (head && !k ? `<th style="padding:4px 8px;text-align:left">${inline(c)}</th>` : `<td style="padding:4px 8px">${inline(c)}</td>`)).join('')}</tr>`).join('')}</table>`);
      text.push(...body.map((r) => r.map(plainInline).join('\t')));
      continue;
    }
    const h = headingOf(line);
    if (h) html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) html.push('<hr>');
    else if (/^>\s?/.test(line)) html.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`);
    else if (line.trim()) html.push(`<p>${inline(line)}</p>`);
    text.push(h ? plainInline(h[2]) : plainInline(line.replace(/^>\s?/, '')));
  }
  closeLists();
  return { html: html.join(''), text: text.join('\n') };
}

const UNESCAPE = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"' };
/** A line as { text, marks: [{ from, to, b, i, code, href }] }, for programs that take text and its look one after the other. */
function toMarks(line) {
  const open = [], marks = [];
  let text = '';
  for (const [, tag, letters] of inline(line).matchAll(/(<[^>]*>)|([^<]+)/g)) {
    if (letters) text += letters.replace(/&(?:amp|lt|gt|quot);/g, (e) => UNESCAPE[e]);
    else if (tag[1] === '/') {
      const m = open.pop();
      if (m && text.length > m.from) marks.push({ ...m, to: text.length });
    } else open.push({ from: text.length, ...(/^<a href="(.*)">$/.test(tag) ? { href: /"(.*)"/.exec(tag)[1].replace(/&amp;/g, '&') } : { [tag.slice(1, -1)]: true }) });
  }
  return { text, marks };
}

/** The same source as toRich takes, as paragraphs and tables: [{ kind: 'p' | 'h' | 'li' | 'quote' | 'hr' | 'table', text, marks, level, tag, first, rows, head }], where the marks of a table are those of each cell of each row */
function toBlocks(source) {
  const out = [], lines = source.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], item = ITEM.exec(line), h = headingOf(line), last = out.at(-1);
    if (item) {
      const level = Math.floor(item[1].replace(/\t/g, '  ').length / 2) + 1, tag = item[2] ? 'ul' : 'ol';
      out.push({ kind: 'li', tag, level, first: !(last?.kind === 'li' && (last.tag === tag || level > 1)), ...toMarks(item[4]) });
    } else if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const all = rows.filter((r) => !RULE.test(r)).map((r) => cells(r).map((c) => toMarks(c.replace(/[\t\n]/g, ' '))));
      out.push({ kind: 'table', head: rows.length > 1 && RULE.test(rows[1]), rows: all.map((r) => r.map((c) => c.text)), marks: all.map((r) => r.map((c) => c.marks)) });
    } else if (h) out.push({ kind: 'h', level: h[1].length, ...toMarks(h[2]) });
    else if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) out.push({ kind: 'hr', text: '', marks: [] });
    else if (/^>\s?/.test(line)) out.push({ kind: 'quote', ...toMarks(line.replace(/^>\s?/, '')) });
    else if (line.trim()) out.push({ kind: 'p', ...toMarks(line) });
  }
  return out;
}

/** Rows for a spreadsheet: tabs between cells, or | when there are no tabs. */
function toCells(source) {
  const rows = source.replace(/\r/g, '').replace(/(?<!\n)\n+$/, '').split('\n').filter((r) => !(r.includes('|') && RULE.test(r)));
  return rows.map((r) => (r.includes('\t') || !/\s\|\s|^\|.*\|$/.test(r) ? r : cells(r).join('\t'))).join('\n');
}

const RANGE = /^(?:(?:'[^']+'|[\p{L}\p{N}_ ]+)!)?\$?[a-z]{1,3}\$?\d{1,7}(?::\$?[a-z]{1,3}\$?\d{1,7})?$/iu;
const COLUMNS = /^(?:\$?[a-z]{1,3}:\$?[a-z]{1,3}|\$?\d{1,7}:\$?\d{1,7})$/i; // B:D, 3:5
const isRange = (s) => RANGE.test(s) || COLUMNS.test(s);
const isCell = (s) => RANGE.test(s);

module.exports = { toRich, toBlocks, toCells, isRange, isCell };
