'use strict';
// The formatting of a copied text in a few marks the model can keep: **bold**, *slanted*, underlined, struck
// out, links, lists and tables. ../markup.js turns them back. Everything else about how it looks is left to the program.

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, name) => {
  const code = d ? Number(d) : x ? parseInt(x, 16) : 0;
  return code && code < 0x110000 ? String.fromCodePoint(code) : ENTITY[name?.toLowerCase()] ?? all;
});
const styleOf = (attrs) => /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs)?.slice(1).find(Boolean)?.replace(/&quot;/g, "'") || '';
const BLOCKS = /^(?:p|div|h[1-6]|blockquote|pre|tr|section|article|table)$/;

/**
 * @param html as a program puts it on the clipboard
 * @returns { text, marked, font, pictures: how many are in it } with the marks in `text`; `marked` when there are any, `font` the style it begins in; or null
 */
function toMarks(html) {
  let s = String(html || '');
  const whole = s, cut = /<!--\s*StartFragment\s*-->([^]*?)<!--\s*EndFragment\s*-->/i.exec(s);
  s = cut ? cut[1] : /<body[^>]*>([^]*)<\/body>/i.exec(s)?.[1] ?? s;
  s = s.replace(/<!\[if !supportLists\]>[^]*?<!\[endif\]>/gi, '<x-item>').replace(/<!--[^]*?-->/g, '').replace(/<(style|script|head|title)\b[^]*?<\/\1>/gi, '').replace(/<!\[[^>]*>/g, '').replace(/<\/?o:p>/gi, '');
  const open = []; // tags that are open, each with what it adds
  let out = '', marked = false, font = '', at = 0, inPre = 0, pictures = 0, row = null;
  const line = () => out && !/\n$/.test(out) && (out = `${out.replace(/ +$/, '')}\n`);
  /** The marks go right around the words, never around a space. */
  const wrap = (from, before, after) => {
    const inner = out.slice(from), [, lead, core, trail] = /^(\s*)([^]*?)(\s*)$/.exec(inner);
    if (!core || /\n/.test(core)) return;
    out = `${out.slice(0, from)}${lead}${before}${core}${after}${trail}`;
    marked = true;
  };
  const tag = /<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  const words = (raw) => {
    let t = decode(raw);
    if (!inPre) t = t.replace(/[ \t\r\n]+/g, ' ');
    if (!t) return;
    if (!inPre && /(?:^|\s)$/.test(out)) t = t.replace(/^ +/, '');
    out += t.replace(/\u00a0/g, ' ');
  };
  for (let m; (m = tag.exec(s)); ) {
    words(s.slice(at, m.index));
    at = tag.lastIndex;
    const name = m[2].toLowerCase(), closing = !!m[1];
    if (name === 'img') {
      const alt = decode(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3])?.slice(1).find(Boolean) || '');
      if (/^\p{Extended_Pictographic}/u.test(alt) && alt.length < 12) out += alt; // chats show their smileys as pictures
      else if (!/\b(?:width|height)\s*=\s*["']?[01]["'\s>]/i.test(m[3])) pictures++;
    } else if (name === 'br') out += '\n';
    else if (name === 'x-item') (line(), (out += '- '), (marked = true));
    else if (/^(?:img|hr|meta|link|input|col|wbr)$/.test(name) || /\/\s*$/.test(m[3])) continue;
    else if (!closing) {
      const style = styleOf(m[3]), o = { name, from: out.length };
      if (!font && /font-(?:family|size)|(?:^|;)\s*color/i.test(style)) font = pickFont(style);
      const weight = /font-weight\s*:\s*(\w+)/i.exec(style)?.[1];
      o.bold = weight ? /^(?:bold|bolder|[6-9]00)$/i.test(weight) : /^(?:b|strong)$/.test(name);
      o.slanted = /font-style\s*:\s*normal/i.test(style) ? false : /^(?:i|em)$/.test(name) || /font-style\s*:\s*italic/i.test(style);
      const line2 = /text-decoration(?:-line)?\s*:\s*([^;]+)/i.exec(style)?.[1] || '';
      o.under = name === 'u' || (/underline/i.test(line2) && name !== 'a' && !open.some((x) => x.name === 'a'));
      o.struck = /^(?:s|strike|del)$/.test(name) || /line-through/i.test(line2);
      if (open.some((x) => x.under)) o.under = false;
      if (open.some((x) => x.struck)) o.struck = false;
      if (open.some((x) => x.bold)) o.bold = false;
      if (open.some((x) => x.slanted)) o.slanted = false;
      if (name === 'a') o.href = decode(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[3])?.slice(1).find(Boolean) || '');
      if (name === 'pre') inPre++;
      if (/^(?:ul|ol)$/.test(name)) (line(), (o.count = 0));
      if (name === 'li') {
        line();
        const lists = open.filter((x) => /^(?:ul|ol)$/.test(x.name)), list = lists.at(-1);
        out += `${'  '.repeat(Math.max(0, lists.length - 1))}${list?.name === 'ol' ? `${++list.count}.` : '-'} `;
        marked = true;
      } else if (BLOCKS.test(name) && !open.some((x) => x.name === 'li' && x.from === out.length)) !/(?:^|\n)\s*(?:-|\d+\.) $/.test(out) && line();
      if (/^h[1-6]$/.test(name)) ((out += `${'#'.repeat(Number(name[1]))} `), (marked = true));
      if (name === 'tr') row = { cells: [], from: out.length, head: true };
      if (name === 'td' && row) row.head = false;
      o.from = out.length;
      open.push(o);
    } else {
      const i = open.map((x) => x.name).lastIndexOf(name);
      if (i < 0) continue;
      for (const o of open.splice(i).reverse()) {
        if (o.name === 'pre') inPre--;
        if (o.under) wrap(o.from, '<u>', '</u>');
        if (o.struck) wrap(o.from, '~~', '~~');
        if (o.slanted) wrap(o.from, '*', '*');
        if (o.bold) wrap(o.from, '**', '**');
        if (o.href && /^(?:https?:|mailto:)[^\s)]+$/i.test(o.href)) wrap(o.from, '[', `](${o.href})`);
        if ((o.name === 'td' || o.name === 'th') && row) {
          row.cells.push(out.slice(o.from).trim().replace(/\s*\n\s*/g, ' ').replace(/\|/g, '/'));
          out = out.slice(0, row.from);
        }
        if (o.name === 'tr' && row) {
          out = `${out.slice(0, row.from)}| ${row.cells.join(' | ')} |\n${row.head && row.cells.length > 1 ? `|${' --- |'.repeat(row.cells.length)}\n` : ''}`;
          marked = true;
          row = null;
        }
        if (BLOCKS.test(o.name) || o.name === 'li' || /^(?:ul|ol)$/.test(o.name)) line();
      }
    }
  }
  words(s.slice(at));
  if (!font) font = pickFont(/p\.MsoNormal[^{]*\{([^}]*)\}/i.exec(whole)?.[1] || '');
  return { text: out.replace(/[ \t]+\n/g, '\n').replace(/^\n+|\n+$/g, ''), marked, font, pictures };
}

/** Font, size and colour alone, and nothing that could be more than that. */
function pickFont(style) {
  const out = [];
  for (const name of ['font-family', 'font-size', 'color']) {
    const v = new RegExp(`(?:^|;|\\s)${name}\\s*:\\s*([^;}]+)`, 'i').exec(style)?.[1].trim().replace(/"/g, "'");
    if (v && /^[\w\s,.'#()%-]{1,120}$/.test(v) && !/url|expression|inherit|windowtext/i.test(v)) out.push(`${name}:${v}`);
  }
  return out.join(';');
}

/** The letters alone, to see whether two texts say the same. */
const squash = (s) => String(s || '').replace(/[\s\u200b\ufeff\ufffc]+/g, '');
/** A text without its marks. */
const unmarked = (s) => s.replace(/<\/?u>|~~/g, '').replace(/^\|(?: ?-{3,} ?\|)+\n?/gm, '').replace(/^\| (.*) \|$/gm, (_, c) => c.replace(/ \| /g, '\t')).replace(/\[([^\]]+)\]\((?:https?:|mailto:)[^)]+\)/g, '$1').replace(/\*\*(?=\S)(.+?)\*\*/g, '$1').replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1$2').replace(/^#{1,6} /gm, '');

module.exports = { toMarks, squash, unmarked };
