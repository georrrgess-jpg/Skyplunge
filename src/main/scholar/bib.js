'use strict';
// BibTeX and RIS, written and read here, and a check of somebody's .bib file.
//
//   toBib(works)             the text of a .bib; keys such as lecun2015deep, the same for the same works in any order
//   keysOf(works)            Map of work -> key
//   parseBib(text)           [{ key, kind, fields, work, line }], work in CSL-JSON
//   toRis(works), parseRis(text)
//   checkBib(text, used)     what is wrong in it: [{ key, kind, say }]; used: a .tex text or a list of keys
const { bare, smart, people, when, nth, doiOf } = require('./words');

const KIND = { 'article-journal': 'article', 'article-newspaper': 'article', 'article-magazine': 'article', 'paper-conference': 'inproceedings', chapter: 'incollection', book: 'book', report: 'techreport', thesis: 'phdthesis' };
const plainAscii = (s) => String(s || '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').replace(/[đĐðÐ]/g, 'd').replace(/[ıİ]/g, 'i').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const DULL = /^(?:the|a|an|on|of|in|and|for|to|from|with|by|at|is|are|der|die|das|de|la|le|el|het|een)$/;

function keysOf(works) {
  const base = (w) => {
    const n = people(w.author?.length ? w.author : w.editor)[0], who = plainAscii(n ? n.family || n.literal.split(' ').find((x) => !DULL.test(x.toLowerCase())) : '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const word = plainAscii(bare(w.title)).toLowerCase().split(/[^a-z0-9]+/).find((x) => x.length > 1 && !DULL.test(x)) || '';
    return `${who || 'anon'}${when(w.issued).year || 'nd'}${word}`;
  };
  const groups = new Map(), keys = new Map(), taken = new Set();
  for (const w of works) { const k = base(w); groups.set(k, [...(groups.get(k) || []), w]); }
  for (const [k, list] of groups) {
    // By what they are and not by where they stand, so that a list that is turned round keeps its keys.
    const id = (w) => `${doiOf(w.DOI).toLowerCase()}|${bare(w.title)}|${w.page || ''}`, sorted = [...list].sort((a, b) => (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0));
    sorted.forEach((w, i) => { let key = k; for (let n = i; list.length > 1 || taken.has(key); n++) { key = k + (n < 26 ? String.fromCharCode(97 + n) : `x${n}`); if (!taken.has(key)) break; } taken.add(key); keys.set(w, key); });
  }
  return keys;
}

const TEX = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
const escape = (s) => String(s).replace(/[\\{}&%$#_~^]/g, (c) => TEX[c]).replace(/“/g, '``').replace(/”/g, "''").replace(/‘/g, '`').replace(/’/g, "'").replace(/—/g, '---').replace(/–/g, '--').replace(/\u00a0/g, '~');
const MARK = { i: ['\\emph{', '}'], b: ['\\textbf{', '}'], sub: ['\\textsubscript{', '}'], sup: ['\\textsuperscript{', '}'] };
const marked = (s, one) => String(s).split(/(<\/?(?:i|b|sub|sup)>)/).map((p) => { const m = /^<(\/?)(i|b|sub|sup)>$/.exec(p); return m ? MARK[m[2]][m[1] ? 1 : 0] : one(p); }).join('');

/** A title whose capitals stay: styles make small letters of them. In a title With Every Word in Capitals only what has them inside is sure. */
function title(s) {
  const text = smart(s), words = bare(text).split(/\s+/).slice(1).filter((w) => /^\p{L}{4,}/u.test(w)), loud = words.filter((w) => /^\p{Lu}/u.test(w)).length > words.length / 2 && words.length > 2;
  let first = true;
  return marked(text, (part) => part.split(/(\s+)/).map((w) => {
    if (!w.trim()) return w;
    const start = first, inner = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(w);
    first = /[:.?!]$/.test(w);
    const deep = /^.+\p{Lu}/su.test(inner[2]) && !/^\p{Lu}\p{Ll}+(?:-\p{Lu}\p{Ll}+)+$/u.test(inner[2]), proper = !loud && !start && /^\p{Lu}/u.test(inner[2]);
    return deep || proper || (start && !loud && /:$/.test(w) && inner[2]) ? `${escape(inner[1])}{${escape(inner[2])}}${escape(inner[3])}` : escape(w);
  }).join(''));
}
const who = (list) => people(list).map((n) => (n.literal ? `{${escape(n.literal)}}` : [escape([n.post, n.pre, n.family].filter(Boolean).join(' ')), n.suffix && escape(n.suffix), escape(n.given)].filter(Boolean).join(', '))).join(' and ');
const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function entry(w, key) {
  const d = when(w.issued), text = (s) => (s ? `{${escape(smart(s))}}` : ''), arxiv = /arxiv[:./ ]*(\d{4}\.\d{4,5}|[a-z-]+\/\d{7})/i.exec(`${w.number || ''} ${w.DOI || ''} ${w.URL || ''}`)?.[1], kind = w.type === 'thesis' && /master|bachelor/i.test(w.genre || '') ? 'mastersthesis' : KIND[w.type] || 'misc', box = text(w['container-title']);
  const house = kind === 'techreport' ? 'institution' : /thesis/.test(kind) ? 'school' : 'publisher', authors = who(w.author), editors = who(w.editor);
  const fields = {
    title: w.title && `{${title(w.title)}}`, author: authors && `{${authors}}`, editor: editors && `{${editors}}`,
    [kind === 'article' ? 'journal' : /^in/.test(kind) ? 'booktitle' : 'howpublished']: box || (kind === 'misc' && text(w.number || w.publisher)), // the old styles print nothing else of a preprint
    year: d.year && `{${d.year}}`, month: d.year && d.month && kind !== 'book' && MONTH[d.month - 1], volume: text(w.volume), number: kind !== 'misc' && text(w.issue || w.number),
    version: text(w.version), pages: w.page && `{${escape(String(w.page).replace(/\s*[-–—]+\s*/g, '--')).replace(/-{3,}/g, '--')}}`, edition: text(/^\d+$/.test(w.edition || '') ? nth(w.edition) : String(w.edition || '').replace(/\s*\bed(?:ition|n|\.)?\.?$/i, '')), type: kind === 'techreport' || (kind === 'phdthesis' && !/ph\.?d|doctor/i.test(w.genre || 'phd')) ? text(w.genre) : '',
    [house]: kind !== 'article' && text(w.publisher), address: text(w['publisher-place']), isbn: text(w.ISBN), doi: w.DOI && `{${doiOf(w.DOI)}}`, eprint: arxiv && `{${arxiv}}`, archivePrefix: arxiv && '{arXiv}',
    url: w.URL && !(w.DOI && /doi\.org/.test(w.URL)) && `{${String(w.URL).replace(/[{}\s]/g, encodeURIComponent)}}`, language: w.language && !/^en/i.test(w.language) && text(w.language),
    urldate: w.URL && !w.DOI && w.accessed?.['date-parts']?.[0]?.length === 3 && `{${w.accessed['date-parts'][0].map((x, i) => String(x).padStart(i ? 2 : 4, '0')).join('-')}}`,
  };
  return `@${kind}{${key},\n${Object.entries(fields).filter(([, v]) => v).map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`;
}
function toBib(works, keys = keysOf(works)) { return works.map((w) => entry(w, keys.get(w))).join('\n\n') + (works.length ? '\n' : ''); }

// --- reading -------------------------------------------------------------------------------------------------------------
const ACCENT = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '=': '\u0304', u: '\u0306', '.': '\u0307', '"': '\u0308', r: '\u030a', H: '\u030b', v: '\u030c', d: '\u0323', c: '\u0327', k: '\u0328' };
const LETTER = { ss: 'ß', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', i: 'ı', j: 'ȷ', dh: 'ð', th: 'þ', textendash: '–', textemdash: '—', textquoteright: '’', textquoteleft: '‘', textquotedblleft: '“', textquotedblright: '”', textbackslash: '\u0003', textasciitilde: '\u0004', textasciicircum: '^', ldots: '…', dots: '…', copyright: '©' };
/** What a value of a .bib says, without the commands of LaTeX. */
function untex(s) {
  let t = String(s || '').replace(/\s+/g, ' ');
  t = t.replace(/\\(?:([`'^~=."])\s*|([uvHcdkr])(?:\s+|(?=\{)))(?:\{\s*(\\?[A-Za-z])\s*\}|(\\?[A-Za-z]))/g, (_, a, b, x, y) => { const c = (x || y).replace(/^\\/, ''); return (c + ACCENT[a || b]).normalize('NFC'); });
  for (let i = 0; i < 4; i++) t = t.replace(/\\(?:emph|textit|textsl)\s*\{([^{}]*)\}/g, '<i>$1</i>').replace(/\{\\(?:it|em)\s+([^{}]*)\}/g, '<i>$1</i>').replace(/\\textbf\s*\{([^{}]*)\}/g, '<b>$1</b>').replace(/\\textsubscript\s*\{([^{}]*)\}/g, '<sub>$1</sub>').replace(/\\textsuperscript\s*\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/\\(?:text|textrm|textsc|textsf|texttt|mbox|url|mathrm)\s*\{([^{}]*)\}/g, '$1');
  t = t.replace(/~/g, ' ').replace(/\\([A-Za-z]+)(?:\{\}|\s+|(?![A-Za-z]))/g, (all, w) => LETTER[w] ?? '').replace(/\\([&%$#_{}])/g, (_, c) => ({ '{': '\u0001', '}': '\u0002' }[c] || c)).replace(/[{}]/g, '').replace(/\u0001/g, '{').replace(/\u0002/g, '}');
  return t.replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/\\[-/, ]/g, '').replace(/\u0003/g, '\\').replace(/\u0004/g, '~').replace(/\s+/g, ' ').trim();
}
/** Splits where the words stand outside of all braces. */
function outside(s, re) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (!depth) { re.lastIndex = i; const m = re.exec(s); if (m && m[0]) { out.push(s.slice(from, i)); from = i + m[0].length; i = from - 1; } }
  }
  return [...out, s.slice(from)].map((x) => x.trim()).filter(Boolean);
}
function names(value) {
  return outside(String(value || '').replace(/\s+/g, ' '), /\s+and\s+/iy).filter((s) => !/^others$/i.test(s)).map((s) => {
    if (/^\{.*\}$/s.test(s) && outside(s, /[\s,]+/y).length === 1) return { literal: untex(s) };
    const parts = outside(s, /,/y), split = (words) => { let k = 0; while (k < words.length - 1 && /^[a-z]/.test(words[k])) k++; return [words.slice(0, k), words.slice(k)]; };
    if (parts.length > 1) {
      const [von, last] = split(outside(parts[0], /[\s~]+/y)), given = parts.at(-1);
      return { family: untex(last.join(' ')), given: untex(given), ...(von.length && { 'non-dropping-particle': untex(von.join(' ')) }), ...(parts.length > 2 && { suffix: untex(parts[1]) }) };
    }
    const w = outside(s, /[\s~]+/y);
    if (w.length === 1) return { literal: untex(w[0]) };
    const at = w.findIndex((x, i) => i > 0 && i < w.length - 1 && /^[a-z]/.test(x)), cut = at < 0 ? w.length - 1 : at, [von, last] = split(w.slice(cut));
    return { family: untex(last.join(' ')), given: untex(w.slice(0, cut).join(' ')), ...(von.length && { 'non-dropping-particle': untex(von.join(' ')) }) };
  });
}
const TYPES = { article: 'article-journal', book: 'book', mvbook: 'book', booklet: 'book', inbook: 'chapter', incollection: 'chapter', inproceedings: 'paper-conference', conference: 'paper-conference', proceedings: 'book', phdthesis: 'thesis', mastersthesis: 'thesis', thesis: 'thesis', techreport: 'report', report: 'report', online: 'webpage', electronic: 'webpage', www: 'webpage', dataset: 'dataset', software: 'dataset', unpublished: 'article' };
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && !v.length)));
function workOf(key, kind, f) {
  const date = /^(\d{4})(?:-(\d\d?))?(?:-(\d\d?))?/.exec(untex(f.date || '')), year = date?.[1] || /\d{4}/.exec(untex(f.year || ''))?.[0], months = untex(f.month || '').toLowerCase(), month = Number(date?.[2]) || MONTH.findIndex((m) => months.startsWith(m)) + 1 || (/^\d{1,2}$/.test(months) ? Number(months) : 0);
  const link = (v) => String(v || '').replace(/\\([&%$#_{}~])/g, '$1').replace(/^\\url\{(.*)\}$/, '$1').replace(/[{}\s]/g, ''), url = link(f.url) || /https?:\/\/[^\s}]+/.exec(f.howpublished || '')?.[0] || '', type = TYPES[kind] || (f.eprint ? 'article' : url && !f.doi && !f.publisher ? 'webpage' : 'article');
  const seen = /^(\d{4})-(\d\d)-(\d\d)/.exec(f.urldate || '');
  return clean({
    id: key, type, title: untex([f.title, f.subtitle].filter(Boolean).join(': ')), author: names(f.author), editor: names(f.editor),
    'container-title': untex(f.journal || f.journaltitle || f.booktitle || f.maintitle || (/https?:|\\url/.test(f.howpublished || '') || f.publisher || f.eprint ? '' : f.howpublished)), issued: year && { 'date-parts': [[Number(year), month, Number(date?.[3])].filter(Boolean)] },
    volume: untex(f.volume), issue: type === 'article-journal' ? untex(f.number || f.issue) : '', number: type !== 'article-journal' ? untex(f.number) || (/arxiv/i.test(f.archiveprefix || f.eprinttype || '') && f.eprint ? `arXiv:${untex(f.eprint)}` : '') : '',
    page: untex(f.pages).replace(/\s*–\s*/g, '-'), edition: untex(f.edition).replace(/^(\d+)(?:st|nd|rd|th)$/, '$1'), genre: untex(f.type) || { mastersthesis: 'Master’s thesis', phdthesis: 'PhD thesis' }[kind] || '',
    publisher: untex(f.publisher || f.institution || f.school || f.organization) || (/arxiv/i.test(f.archiveprefix || f.eprinttype || '') ? 'arXiv' : ''), 'publisher-place': untex(f.address || f.location),
    version: untex(f.version), ISBN: untex(f.isbn), ISSN: untex(f.issn), DOI: doiOf(untex(f.doi)) || doiOf(url), URL: url, abstract: untex(f.abstract), language: untex(f.language || f.langid), accessed: seen && { 'date-parts': [seen.slice(1, 4).map(Number)] },
  });
}

/** Reads what programs write and what people type; something broken in one entry leaves the others whole. */
function parseBib(text) {
  const s = String(text || ''), all = [], broken = [], macros = Object.fromEntries(MONTH.map((m) => [m, m]));
  const lineAt = (i) => s.slice(0, i).split('\n').length, entryAt = /@\s*([A-Za-z]+)\s*([{(])/g;
  for (let m; (m = entryAt.exec(s));) {
    const kind = m[1].toLowerCase(), open = m[2], shut = open === '{' ? '}' : ')', from = entryAt.lastIndex;
    let i = from, depth = 0;
    const lineStart = s.lastIndexOf('\n', m.index) + 1;
    if (s.slice(lineStart, m.index).trimStart().startsWith('%')) continue;
    if (kind === 'comment' || kind === 'preamble') { for (; i < s.length && !(s[i] === shut && !depth); i++) { if (s[i] === '\\') i++; else if (s[i] === '{') depth++; else if (s[i] === '}') depth--; } entryAt.lastIndex = i + 1; continue; }
    const blank = () => { for (;;) { while (/\s/.test(s[i] || '')) i++; if (s[i] === '%') while (i < s.length && s[i] !== '\n') i++; else return; } };
    const value = () => {
      const out = [];
      do {
        blank();
        if (s[i] === '#') { i++; blank(); }
        if (s[i] === '{' || s[i] === '"') {
          const q = s[i] === '"', start = ++i;
          for (depth = 0; i < s.length; i++) { if (s[i] === '\\') { i++; continue; } if (q && s[i] === '"' && !depth) break; if (s[i] === '{') depth++; else if (s[i] === '}') { if (!q && !depth) break; depth--; } if (/^\n@\w+\s*\{[^\s=]*,/.test(s.slice(i, i + 60))) return null; }
          if (i >= s.length) return null;
          out.push(s.slice(start, i++));
        } else { const w = /^[^\s,#{}()"]+/.exec(s.slice(i, i + 200))?.[0]; if (!w) return null; i += w.length; out.push(macros[w.toLowerCase()] ?? w); }
        blank();
      } while (s[i] === '#');
      return out.join('');
    };
    let key = '';
    if (kind !== 'string') { const k = /^\s*([^\s,{}()=]*)\s*(,|(?=[})]))/.exec(s.slice(i, i + 400)); if (!k) { broken.push({ key: '', line: lineAt(m.index) }); continue; } key = k[1]; i += k[0].length; }
    const fields = {}, twice = [];
    let bad = false;
    for (;;) {
      blank();
      if (s[i] === ',') { i++; continue; }
      if (s[i] === shut) { i++; break; }
      const f = /^([A-Za-z][\w:+.-]*)\s*=\s*/.exec(s.slice(i, i + 200));
      if (!f) { bad = true; break; }
      i += f[0].length;
      const v = value();
      if (v === null) { bad = true; break; }
      if (fields[f[1].toLowerCase()] !== undefined) twice.push(f[1].toLowerCase());
      fields[f[1].toLowerCase()] = v;
      blank();
      if (s[i] !== ',' && s[i] !== shut) { bad = true; break; }
    }
    if (bad) broken.push({ key, line: lineAt(m.index) }); // the next one begins where the next @ is
    else entryAt.lastIndex = i;
    if (kind === 'string') { for (const [k, v] of Object.entries(fields)) macros[k] = v; continue; }
    if (!bad || Object.keys(fields).length) all.push({ key, kind, fields, twice, line: lineAt(m.index), work: null });
  }
  for (const e of all) { // what is missing may stand in the book it is from
    const from = e.fields.crossref && all.find((x) => x.key.toLowerCase() === e.fields.crossref.trim().toLowerCase());
    e.all = from ? { ...from.fields, ...(from.fields.title && !e.fields.booktitle && { booktitle: from.fields.title }), ...e.fields, title: e.fields.title } : e.fields;
    e.work = workOf(e.key, e.kind, e.all);
  }
  return Object.assign(all, { broken });
}

const RIS = { 'article-journal': 'JOUR', 'article-newspaper': 'NEWS', 'article-magazine': 'MGZN', 'paper-conference': 'CONF', chapter: 'CHAP', book: 'BOOK', report: 'RPRT', thesis: 'THES', webpage: 'ELEC', dataset: 'DATA', article: 'UNPB' };
function toRis(works) {
  const n = (list) => people(list).map((x) => x.literal || [[x.post, x.pre, x.family].filter(Boolean).join(' '), x.given, x.suffix].filter(Boolean).join(', '));
  return works.map((w) => {
    const d = when(w.issued), [sp, ep] = String(w.page || '').split(/\s*[-–—]+\s*/), box = w['container-title'];
    const rows = [['TY', RIS[w.type] || 'GEN'], ['TI', bare(smart(w.title))], ...n(w.author).map((x) => ['AU', x]), ...n(w.editor).map((x) => ['A2', x]), ['T2', box], ['PY', d.year || ''], ['DA', d.year ? [d.year, d.month && String(d.month).padStart(2, '0'), d.day && String(d.day).padStart(2, '0')].map((x) => x || '').join('/') + '/' : ''], ['VL', w.volume], ['IS', w.issue], ['M1', !w.issue && w.number], ['SP', sp], ['EP', ep], ['ET', w.edition], ['M3', w.genre], ['PB', w.publisher], ['CY', w['publisher-place']], ['SN', w.ISBN || w.ISSN], ['DO', doiOf(w.DOI)], ['UR', w.URL], ['AB', bare(w.abstract || '')], ['LA', w.language]];
    return `${rows.filter(([, v]) => v).map(([k, v]) => `${k}  - ${String(v).replace(/\s+/g, ' ').trim()}`).join('\r\n')}\r\nER  - \r\n`;
  }).join('\r\n');
}
function parseRis(text) {
  const out = [];
  let r = null, last = '';
  for (const line of String(text || '').replace(/^\ufeff/, '').split(/\r\n?|\n/)) {
    const m = /^\s*([A-Z][A-Z0-9])  ?-(?: (.*)|)$/.exec(line);
    if (!m) { if (r && last && line.trim()) r[last][r[last].length - 1] += ` ${line.trim()}`; continue; }
    const [, tag, v = ''] = m;
    if (tag === 'TY') { r = { TY: [v.trim()] }; last = ''; } else if (tag === 'ER') { if (r) out.push(r); r = null; } else if (r && v.trim()) { (r[last = tag] ||= []).push(v.trim()); }
  }
  if (r) out.push(r);
  const types = Object.fromEntries(Object.entries(RIS).map(([a, b]) => [b, a])), one = (...v) => v.flat().find(Boolean) || '';
  const person = (s) => { const [family, given, suffix] = s.split(/\s*,\s*/); return given ? clean({ family, given, suffix }) : { literal: s }; };
  return out.map((x, i) => {
    const type = types[x.TY[0]] || { JFULL: 'article-journal', EJOUR: 'article-journal', CPAPER: 'paper-conference', EBOOK: 'book', ECHAP: 'chapter', EDBOOK: 'book', COMP: 'dataset', BLOG: 'webpage' }[x.TY[0]] || 'article', d = one(x.DA, x.PY, x.Y1).split(/[/-]/).slice(0, 3).map(Number), year = Number(/\d{4}/.exec(one(x.PY, x.Y1, x.DA))?.[0]);
    const sp = one(x.SP), ep = one(x.EP);
    return clean({ id: one(x.ID) || `ris${i + 1}`, type, title: one(x.TI, x.T1, x.CT), author: [...(x.AU || []), ...(x.A1 || [])].map(person), editor: [...(x.A2 || []), ...(x.ED || [])].map(person), 'container-title': one(x.T2, x.JO, x.JF, x.JA, x.BT), issued: year && { 'date-parts': [d[0] === year ? d.filter(Boolean) : [year]] }, volume: one(x.VL), issue: one(x.IS), number: one(x.M1), page: ep && ep !== sp && !sp.includes('-') ? `${sp}-${ep}` : sp, edition: one(x.ET), genre: one(x.M3), publisher: one(x.PB), 'publisher-place': one(x.CY), ...(sp !== undefined && type === 'book' ? { ISBN: one(x.SN) } : { ISSN: one(x.SN) }), DOI: doiOf(one(x.DO)) || doiOf(one(x.UR)), URL: one(x.UR), abstract: one(x.AB, x.N2), language: one(x.LA) });
  });
}

const NEEDS = { article: ['author', 'title', 'journal|journaltitle', 'year|date'], book: ['author|editor', 'title', 'publisher', 'year|date'], inbook: ['author|editor', 'title', 'publisher', 'year|date'], incollection: ['author', 'title', 'booktitle', 'publisher', 'year|date'], inproceedings: ['author', 'title', 'booktitle', 'year|date'], conference: ['author', 'title', 'booktitle', 'year|date'], phdthesis: ['author', 'title', 'school|institution', 'year|date'], mastersthesis: ['author', 'title', 'school|institution', 'year|date'], techreport: ['author', 'title', 'institution', 'year|date'], proceedings: ['title', 'year|date'], online: ['title', 'url'], misc: ['title|howpublished|url'] };
/** The keys that a paper cites: \cite, \citep, \parencite and all their sisters. */
function cited(tex) {
  const s = String(tex || '').replace(/(^|[^\\])%.*$/gm, '$1'), out = [];
  for (const m of s.matchAll(/\\(?:no)?[A-Za-z]*cite[A-Za-z]*\*?\s*((?:\[[^\]]*\]\s*)*)((?:\{[^{}]*\}\s*(?:\[[^\]]*\]\s*)*)+)/g)) {
    const groups = [...m[2].matchAll(/\{([^{}]*)\}/g)].map((x) => x[1]);
    for (const g of /cites/i.test(m[0].split('{')[0]) ? groups : groups.slice(0, 1)) out.push(...g.split(',').map((k) => k.trim()).filter(Boolean));
  }
  return [...new Set(out)];
}
function checkBib(text, used = null) {
  const all = parseBib(text), found = [], say = (key, kind, words) => found.push({ key, kind, say: words }), seen = new Map(), dois = new Map(), titles = new Map();
  for (const b of all.broken) say(b.key, 'broken', `${b.key ? `“${b.key}”` : 'The entry'} at line ${b.line} is broken: a brace, a quotation mark or a comma is missing.`);
  for (const e of all) {
    if (!e.key) say('', 'nokey', `The entry at line ${e.line} has no key.`);
    else if (seen.has(e.key.toLowerCase())) say(e.key, 'duplicate', `The key “${e.key}” is there twice, at lines ${seen.get(e.key.toLowerCase())} and ${e.line}.`);
    else seen.set(e.key.toLowerCase(), e.line);
    for (const f of e.twice) say(e.key, 'twice', `“${e.key}” has two ${f} fields. Only one counts.`);
    const missing = (NEEDS[e.kind] || []).filter((n) => !n.split('|').some((f) => (e.all[f] || '').trim() || (f === 'journal' && e.all.eprint))).map((n) => n.split('|')[0]);
    if (missing.length) say(e.key, 'missing', `“${e.key}” has no ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0]}.`);
    const doi = untex(e.fields.doi || '');
    if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) say(e.key, 'doi', doiOf(doi) ? `The DOI of “${e.key}” should be only ${doiOf(doi)}, without the address.` : `The DOI of “${e.key}” can’t be right: ${doi.slice(0, 60)}`);
    if (e.all.author && /[^\s],[^,]*,[^,]*,[^,]*,/.test(e.all.author.replace(/\s+and\s+/g, '\n').split('\n').find((x) => (x.match(/,/g) || []).length > 3) || '')) say(e.key, 'authors', `The authors of “${e.key}” are parted by commas. BibTeX wants “and” between them.`);
    if (e.fields.year && !/^\s*\d{4}\s*$/.test(untex(e.fields.year)) && !/press|forthcoming|n\.?d/i.test(e.fields.year)) say(e.key, 'year', `The year of “${e.key}” is odd: ${untex(e.fields.year).slice(0, 20)}`);
    const d = doiOf(doi).toLowerCase(), t = plainAscii(bare(e.work.title)).toLowerCase().replace(/[^a-z0-9]+/g, ''), twin = (d && dois.get(d)) || (t.length > 12 && titles.get(`${t}|${when(e.work.issued).year}`));
    if (twin && twin.toLowerCase() !== e.key.toLowerCase()) say(e.key, 'same', `“${twin}” and “${e.key}” are the same work.`);
    if (d && !dois.has(d)) dois.set(d, e.key);
    if (t && !titles.has(`${t}|${when(e.work.issued).year}`)) titles.set(`${t}|${when(e.work.issued).year}`, e.key);
  }
  if (used) {
    const keys = Array.isArray(used) ? used : cited(used), have = new Map(all.map((e) => [e.key, e]));
    if (!keys.includes('*')) for (const e of all) if (e.key && !keys.includes(e.key)) say(e.key, 'unused', `“${e.key}” is never cited.`);
    for (const k of keys) if (k !== '*' && !have.has(k)) { const near = [...have.keys()].find((x) => x.toLowerCase() === k.toLowerCase()); say(k, 'unknown', near ? `The paper cites “${k}”, but the key is written “${near}”.` : `The paper cites “${k}”, which isn’t in the file.`); }
  }
  return found;
}

module.exports = { toBib, keysOf, parseBib, toRis, parseRis, checkBib, cited, untex, plainAscii };
