'use strict';
// The full index stays on this PC. All locations refer to the exact paragraph
// in the selected version, even when a file has no reliable page boundaries.
const { secretColumn, secretText } = require('../evidence/sensitive');

const NUMBER = /(?<![\p{L}\p{N}])[+$£€¥−-]?\d+(?:[,.]\d+)*(?:\s?%|\b)/gu;
const REFERENCE = /\[[\d,\s–-]+\]|\([^()\n]{0,70}\b(?:19|20)\d\d[a-z]?(?:\s*[,;:][^()\r\n]{1,100})?\)|\b(?:section|appendix|chapter|table|figure|fig\.?|eq\.?|reference)\s+[\dA-Z]+(?:\.\d+)*\b|https?:\/\/[^\s)]+|\b10\.\d{4,9}\/[^\s)]+/gi;
const LEGAL = /\b(?:hereby|warrant(?:ies|y)|indemnif\w*|governing law|liable|liability|shall|pursuant to|jurisdiction|terms (?:and|&) conditions|terms of (?:use|service)|copyright|all rights reserved|legal (?:notice|terms|text)|non-disclosure|whereas|disclaimer|this agreement|confidentiality)\b|[§©]/i;
const QUOTE = /["“”«»„]|(?:^|\s)['‘][^\n]+['’](?=\s|[.,!?]|$)|^\s*>/;
const EQUATION = /(?:^|\s)[=∑∫√]|(?:[A-Za-z\d)]\s*[=≠≈≤≥]\s*\S)|\$\$|\\(?:begin|frac|sum)\b|\d\s*[-+*/^×÷]\s*\d/;
const CLAIM = /\b(?:is|are|was|were|will|must|can|should|shall|may|has|have|means|costs?|requires?|includes?|allows?|exceeds?|equals?|totals?|does|never|always|prohibits?|provides?|increased?|decreased?|supports?)\b/i;
const NEGATIVE = /\b(?:not|never|no|cannot)\b|n['’]t\b/i;
const DOUBT = /\b(?:not|never|no|only|except|unless|must|may|shall|cannot|at least|at most|more than|less than)\b|n['’]t\b/gi;
const stop = new Set('and the this that with have has are for from about where what does did our say else something when how can they their was here will must may also'.split(' '));
const words = (s) => s.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || [];
const count = (s) => words(s).length;
const norm = (s) => words(s.normalize('NFKC').toLowerCase()).join(' ');
const tokens = (s) => [...new Set(norm(s).split(' ').filter((w) => w && !stop.has(w)))];
const cut = (s, n = 180) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
const numbers = (s) => (s.match(NUMBER) || []).map((v) => v.replace(/\s+|,(?=\d{3}(?:\D|$))/g, ''));
const refs = (s) => s.match(REFERENCE) || [];
const qualifiers = (s) => (s.match(DOUBT) || []).map((v) => v.toLowerCase());
const sameValues = (a, b) => a.length === b.length && a.every((v,i) => b[i] === v);

function heading(p, text) {
  if (p.heading) return Math.max(1, Math.min(9, Number(p.heading) || 1));
  if (text.length > 140 || !text) return 0;
  const md = /^(#{1,6})\s/.exec(text);
  if (md) return md[1].length;
  if (/^(?:(?:chapter|part|section|appendix|book)\s+[\p{L}\d.-]+(?:[.:\s–—-]|$)|introduction$|conclusion$|preface$|references$|bibliography$)/iu.test(text) && !/[.!?]$/.test(text)) return 1;
  const num = /^(\d{1,3}(?:\.\d+)*)(?:[.)]|\s)\s*\p{Lu}/u.exec(text);
  if (num && !/[.!?]$/.test(text)) return num[1].split('.').length;
  return /^[A-Z][A-Z '–—-]{5,60}$/.test(text) ? 1 : 0;
}

// A Word table is a run of paragraphs, not a row of tab-separated values.
// When a header may label a secret, omit that whole run before extracting
// vocabulary, claims or snippets. An override can never make it shareable.
function privateRows(paragraphs) {
  const hidden = new Set();
  const table = (p) => p?.table || p?.protection?.toLowerCase() === 'table';
  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i], text = p.text;
    if (table(p)) {
      const first = i;
      let sensitive = false;
      do {
        sensitive ||= secretColumn(paragraphs[i].text.trim());
        i++;
      } while (table(paragraphs[i]));
      if (sensitive) for (let n = first; n < i; ++n) hidden.add(n);
      i--;
    } else if (secretText(text) || p.protection === 'Private value') hidden.add(i);
    else if (text.length < 100 && secretColumn(text.trim().replace(/[:：]$/, ''))) {
      hidden.add(i);
      let next = i + 1;
      while (next < paragraphs.length && !paragraphs[next].text.trim()) next++;
      hidden.add(next);
    }
  }
  return hidden;
}

function protection(p, s, section) {
  if (/[\t\r\n]/.test(p.text)) return 'Internal layout';
  if (p.protected || p.protection || p.table || p.formula) return p.protection || (p.table ? 'Table' : p.formula ? 'Formula' : 'Protected');
  if (section || LEGAL.test(s)) return 'Legal text';
  if (QUOTE.test(s)) return 'Quotation';
  if (EQUATION.test(s)) return 'Formula';
  if (/\S\t+\S|(?:\|[^|\n]+){2}|^\s*\|/.test(s)) return 'Table';
  return '';
}

// Repeated frames are leads, never a verdict on which statement is true.
// Hold dates and units fixed when testing a number so successive annual
// results don't all contradict each other.
function frames(s) {
  const out = [], bare = s.toLowerCase().replace(/[.!?]+$/, '').replace(/^the\s+/, '');
  if (NEGATIVE.test(s) || CLAIM.test(s)) {
    const stem = bare.replace(/cannot|can['’]t/g, 'can').replace(/n['’]t\b/g, '').replace(/\b(?:not|never|no|does|do)\b/g, '')
      .replace(/\b(require|support|allow|contain|include|permit)s\b/g, '$1');
    if (stem.length > 6) out.push(['Polarity', norm(stem), NEGATIVE.test(s) ? 'negative' : 'positive']);
  }
  const nums = [...bare.matchAll(NUMBER)];
  if (nums.length && nums.length <= 8) {
    for (const m of nums) {
      const start = m.index, end = start + m[0].length;
      const key = norm(bare.slice(0, start) + ' VALUE ' + bare.slice(end));
      if (/^(?:19|20)\d{2}$/.test(m[0]) && /\b(?:in|during|since|from|for|by)\s*$/.test(bare.slice(0,start)) && nums.length > 1) continue;
      if (tokens(key).length < 2 || /^(?:chapter|figure|table|page|section|ref|appendix)\s+value\b/.test(key)) continue;
      out.push(['Number', key, numbers(m[0])[0]]);
    }
  }
  const pair = /^(.{2,95}?)\s+(?:means|stands for|is defined as|refers to|is set to|is due (?:on )?|is scheduled for|is located in|is|equals)\s+(.{1,100})$/.exec(bare);
  if (pair && (!nums.length || /\bis (?:due|scheduled for|set to)\b/.test(bare)) && !NEGATIVE.test(s) && !/^(?:it|this|that|there|he|she|which|what|one|we)$/.test(pair[1])) {
    out.push(['Meaning', norm(pair[1]), norm(pair[2])]);
  }
  return out;
}

function build(paragraphs) {
  const ps = [], outline = [], chapters = [], terms = new Map(), values = new Map(), claims = [], references = [], figures = [], conflicts = [];
  const framesSeen = new Map(), seenPairs = new Set(), acronyms = new Map(), frequency = new Map();
  let total = 0, sentences = 0, first = 0, second = 0, questions = 0, upper = 0, locked = 0, legal = 0;
  const ids = new Set(), pages = paragraphs.some((p) => Number(p.page) > 1), hidden = privateRows(paragraphs);
  let chapterDepth = 10;
  for (const p of paragraphs) {
    if (!p.id || ids.has(p.id) || typeof p.text !== 'string') throw Error('The paragraph index is unreadable.');
    ids.add(p.id);
    const s = p.text.trim(), level = hidden.has(ps.length) ? 0 : heading(p, s);
    if (level && level <= legal) legal = 0;
    if (level && LEGAL.test(s)) legal = level;
    const lock = hidden.has(ps.length) ? 'Private value' : protection(p, s, legal), n = count(s);
    if (lock) locked++;
    const i = ps.length;
    ps.push({ id: p.id, text: p.text, page: pages ? Number(p.page) || 1 : 1 + Math.floor(total / 275),
      level, lock, hard: !!p.hard, numbered: !!p.numbered, n, i });
    if (level) {
      chapterDepth = Math.min(chapterDepth, level);
      outline.push({ i, level, label: cut(s, 150) });
      if (s === s.toUpperCase()) upper++;
    }
    total += n;
  }
  if (!total) throw Error('There’s no readable text in that document.');
  let chapter;
  const add = (table, key, i) => {
    if (!table.has(key)) table.set(key, []);
    const list = table.get(key);
    if (list.at(-1) !== i) list.push(i);
  };
  function define(name, meaning, i) {
    const label = name.replace(/^(?:A|An|The)\s+/i, '').trim();
    if (!label || !meaning) return;
    const key = norm(label);
    if (!terms.has(key)) terms.set(key, { label, meaning: cut(meaning.trim(), 180), i, locations: [] });
    const term = terms.get(key);
    if (term.locations.at(-1) !== i) term.locations.push(i);
  }
  for (const p of ps) {
    const { text, level, i, n } = p, s = text.trim();
    if (!chapter || level === chapterDepth || (chapterDepth === 10 && chapter.words >= 3500)) {
      chapter = { i, end: i, label: level ? cut(s, 120) : chapterDepth < 10 ? 'Opening' : 'Part ' + (chapters.length + 1), words: 0 };
      chapters.push(chapter);
      if (chapterDepth === 10) outline.push({ i, label: chapter.label, level: 1 });
    }
    p.chapter = chapters.length - 1;
    chapter.end = i;
    chapter.words += n;
    if (!s || p.lock === 'Private value') continue;
    for (const v of numbers(s)) add(values, v, i);
    for (const m of s.matchAll(/\b[A-Z][A-Z\d-]{1,13}\b/g)) add(acronyms, m[0], i);
    for (const w of tokens(s)) if (w.length > 3 && !/\d/.test(w)) frequency.set(w, (frequency.get(w) || 0) + 1);
    if (level) continue;
    first += (s.match(/\b(?:I|we|our|us|my)\b/gi) || []).length;
    second += (s.match(/\b(?:you|your)\b/gi) || []).length;
    questions += (s.match(/\?/g) || []).length;
    const labels = refs(s);
    if (labels.length) references.push({ i, label: cut([...new Set(labels)].join(' · ')) });
    if (/\b(?:fig(?:ure)?\.?|chart|diagram|plate|illustration)\s*[.:#]?\s*\d+/i.test(s)) figures.push({ i, label: cut(s) });
    for (const line of s.split(/(?<=[.!?])\s+|\n+/)) {
      if (!line) continue;
      sentences++;
      for (const m of line.matchAll(/\b((?:[A-Z][\p{L}-]+\s+){1,8}[A-Z][\p{L}-]+)\s*\(([A-Z][A-Z\d-]{1,13})\)/gu)) {
        define(m[2], m[1].split(' ').slice(-m[2].length).join(' '), i);
      }
      const def = /^["“]?([\p{L}\p{N}][\p{L}\p{N}'’ -]{0,65}?)["”]?(?:\s+(?:means|stands for|is defined as|refers to)\s+|:\s+|\s+[—–]\s+)(.+?)[.?!]?$/iu.exec(line);
      if (def) define(def[1], def[2], i);
      if (!(CLAIM.test(line) || NEGATIVE.test(line) || /\d/.test(line) || def)) continue;
      claims.push({ i, label: cut(line) });
      if (line.length > 800) continue;
      for (const [label, key, value] of frames(line)) {
        const tag = label + ' ' + key, other = framesSeen.get(tag);
        if (!other) { framesSeen.set(tag, { value, i, line: cut(line, 300) }); continue; }
        if (other.value === value || seenPairs.has(other.i + '/' + i)) continue;
        seenPairs.add(other.i + '/' + i);
        conflicts.push({ i: other.i, j: i, label, left: other.line, right: cut(line, 300) });
      }
    }
  }
  for (const [label, locations] of acronyms) {
    if (terms.has(norm(label))) terms.get(norm(label)).locations = locations;
    else if (locations.length > 1) terms.set(norm(label), { i: locations[0], label, meaning: '', locations });
  }
  const byVisits = (a, b) => b.locations.length - a.locations.length || a.i - b.i;
  const recurring = [...values].map(([label, locations]) => ({ label, i: locations[0], locations })).sort(byVisits);
  const style = {
    sentence: Math.round(total / Math.max(1, sentences)), voice: second > first ? 'Direct address' : first ? 'First person' : 'Third person',
    questions, headings: !outline.length || chapterDepth === 10 ? 'Inferred sections' : upper > outline.length / 2 ? 'Mostly capitals' : 'Mixed case',
    vocabulary: [...frequency].sort((a,b) => b[1] - a[1]).slice(0, 10).map(([w]) => w),
  };
  return { ps, outline, chapters, terms: [...terms.values()].sort(byVisits), numbers: recurring, claims, references, figures, conflicts, style,
    summary: { words: total, pages: pages ? ps.reduce((n,p) => Math.max(n,p.page),1) : Math.ceil(total / 275),
      estimated: !pages, paragraphs: ps.length, chapters: chapters.length, locked } };
}

const loc = (map, i) => {
  const p = map.ps[i];
  return { i, page: p.page, chapter: map.chapters[p.chapter].label, excerpt: cut(p.text.trim(), 320), lock: p.lock };
};
const categories = ['outline','terms','numbers','claims','references','figures','conflicts'];
const overview = (map) => ({ ...map.summary, style: map.style, counts: Object.fromEntries(categories.map((k) => [k, map[k].length])) });

// Linked contradictions come first. Otherwise rank by shared subjects, so
// asking about a number still finds the same statement with a different value.
function where(map, query, focus) {
  const needle = query.trim(), source = map.ps[focus];
  const related = new Set();
  const keys = tokens(needle || source?.text.slice(0, 500) || '').slice(0, 12);
  for (const c of map.conflicts) {
    if ((!needle && (!source || c.i === focus || c.j === focus)) ||
        (needle && keys.length && keys.every((w) => (c.left + ' ' + c.right).toLowerCase().includes(w)))) {
      related.add(c.i);
      related.add(c.j);
    }
  }
  const found = [];
  for (const p of map.ps) {
    if (p.i === focus || !p.text.trim() || p.lock === 'Private value') continue;
    const s = p.text.toLowerCase(), exact = needle && s.includes(needle.toLowerCase());
    const n = keys.reduce((v, k) => v + Number(s.includes(k)), 0);
    const hit = related.has(p.i);
    if (hit || exact || (n && n >= Math.ceil(keys.length * 0.45))) {
      found.push({ i: p.i, label: hit ? 'Possible difference' : exact ? 'Exact match' : 'Related passage', score: Number(hit) * 50 + Number(!!exact) * 20 + n });
    }
  }
  return found.sort((a,b) => b.score - a.score || a.i - b.i);
}

function browse(map, { key = 'outline', q = '', offset = 0, focus, index } = {}) {
  q = String(q).trim().slice(0, 240);
  const start = Math.max(0, Math.trunc(Number(offset)) || 0);
  let rows;
  if (key === 'where') rows = where(map, q, Number.isInteger(focus) ? focus : null);
  else if (categories.includes(key)) {
    rows = map[key];
    if (Number.isInteger(index) && rows[index]?.locations) {
      const row = rows[index];
      rows = row.locations.map((i) => ({ i, label: row.label }));
    } else if (key === 'numbers' || key === 'terms') rows = rows.map((r,k) => ({ ...r, index: k }));
    if (q) {
      const needle = q.toLowerCase();
      rows = rows.filter((r) => [r.label,r.meaning,r.left,r.right,...(['claims','numbers','terms'].includes(key) ? [] : [map.ps[r.i].text])]
        .some((s) => s?.toLowerCase().includes(needle)));
    }
  } else throw Error('Choose a section of the map.');
  return { total: rows.length, rows: rows.slice(start, start + 24).map(({ i, j, locations, ...r }) =>
    ({ ...r, at: loc(map, i), other: j == null ? null : loc(map, j), count: locations?.length })) };
}

module.exports = { build, browse, overview, loc, cut, count, numbers, refs, qualifiers, sameValues };
