'use strict';
// Align reading units locally. A row keeps both originals, plus reversible word edits.
// The numbers on the review list are stable, independent of filters and scrolling.
const { sheets } = require('./sheets');
const { secretColumn, secretText } = require('../evidence/sensitive');

const { gist } = require('./gist');
const { amounts, spans, inSpan } = require('./amounts');

const labels = {
  meaning: 'Meaning', money: 'Money', span: 'Deadline', date: 'Date', number: 'Number',
  removed: 'Removed', added: 'Added', words: 'Wording', moved: 'Moved', layout: 'Layout only',
};
const priority = Object.keys(labels);
const turning = /^(?:not|no|never|neither|nor|none|without|only|unless|except|exclude[ds]?|including|must|may|shall|will|can|cannot|could|should|might|required|optional|prohibited|allowed|before|after|at least|at most|up to|[\p{L}]+n['’]t)$/iu;
const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const day = '\\d{1,2}(?:st|nd|rd|th)?';
const date = new RegExp('\\b(?:(?:' + month + '\\s+' + day + '|' + day + '\\s+' + month + ')(?:,?\\s+\\d{4})?|\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{1,4})\\b', 'iu');
const currency = '(?:\\p{Sc}|\\b(?:USD|EUR|GBP|CAD|AUD|JPY|CNY|INR|CHF|dollars?|euros?|pounds?)\\b)';
const figure = '\\d+(?:[.,]\\d+|[\\u00a0\\u202f ]\\d{3}\\b)*';
const money = new RegExp('(?:[-+−]?' + currency + '\\s*[-+−]?' + figure + '|[-+−]?' + figure + '\\s*' + currency + ')', 'iu');
const token = new RegExp([date.source, money.source, '[-+−]?' + figure + '%?', '\\p{L}[\\p{L}\\p{M}]*(?:[’\\x27]\\p{L}+)*', '\\S'].join('|'), 'giu');
const compact = (s) => s.trim().replace(/\s+/gu, ' ').normalize('NFC');
const words = (s) => s.match(token) || [];

// Check native table runs and adjacent label/value paragraphs in the original
// reading order. Matching, moving or splitting them must preserve that boundary.
function protect(source) {
  const blocks = source.blocks.slice();
  const hide = (i) => { blocks[i] = { ...blocks[i], sensitive: true }; };
  const table = (p) => p && (p.tableRow || /[\t|]/.test(p.text));
  const label = (s) => secretColumn(s.trim().replace(/[:：=]\s*$/, ''));
  for (let i = 0; i < blocks.length; i++) {
    const text = blocks[i].text;
    if (table(blocks[i])) {
      let end = i, sensitive = false;
      while (table(blocks[end])) {
        const line = blocks[end++].text;
        sensitive ||= secretText(line) || line.split(/[\t|]/).some((s) => s.trim() && label(s));
      }
      if (sensitive) for (let j = i; j < end; j++) hide(j);
      i = end - 1;
    } else if (text.length <= 120 && label(text)) {
      hide(i);
      let j = i + 1;
      while (blocks[j] && !blocks[j].text.trim()) j++;
      if (blocks[j]) hide(j);
    } else if (secretText(text)) hide(i);
  }
  return { ...source, blocks };
}

// PDF extraction often joins equally spaced lines, e.g. a heading, a price
// clause and a deadline. Use the starts of paragraphs from the other version
// as likely breaks. Mask the very changes we want to find when matching them.
function reflow(source, peer) {
  if (source.kind !== 'pdf' && !source.blocks.some((p) => p.scan)) return source.blocks;
  const signature = (w) => money.test(w) ? '#money' : date.test(w) ? '#date' :
    turning.test(w) ? '#modal' : /\d/.test(w) || amounts.test(w) ? '#number' : w.toLowerCase();
  const key = (terms, at, count) => terms.slice(at, at + count).join('\0');
  const prefixes = new Map();
  for (const p of peer.blocks) {
    const terms = words(p.text).map(signature);
    if (!terms.length) continue;
    const k = key(terms, 0, 4);
    if (!prefixes.has(k)) prefixes.set(k, new Set());
    prefixes.get(k).add(terms.length);
  }
  const blocks = [];
  for (const p of source.blocks) {
    const tokens = [...p.text.matchAll(token)], terms = tokens.map(([w]) => signature(w));
    const cuts = [0];
    let expected;
    for (let i = 0; i < terms.length; i++) {
      if (i && !/\s/.test(p.text[tokens[i].index - 1])) continue;
      const length = i - cuts.at(-1);
      const end = expected && [length - 1, length, length + 1].some((n) => expected.has(n));
      const boundary = i === 0 || /[.!?;:]$/.test(tokens[i - 1][0]);
      if (!boundary && !end) continue;
      for (let n = Math.min(4, terms.length - i); n > 0; n--) {
        const match = prefixes.get(key(terms, i, n));
        if (!match || (i && n === 1 && (!end || terms[i].startsWith('#')))) continue;
        if (i) cuts.push(i);
        expected = match;
        break;
      }
    }
    if (cuts.length === 1) blocks.push({ ...p, index: blocks.length });
    else cuts.forEach((start, k) => {
      const text = p.text.slice(tokens[start].index, tokens[cuts[k + 1]]?.index).trim();
      blocks.push({ ...p, text, where: p.where + ' · ' + (k + 1), index: blocks.length });
    });
    if (blocks.length > 6000) throw Error('Compare up to 6,000 paragraphs per file.');
  }
  return blocks;
}

function kindOf(left, right, column = '', after = '', before = '') {
  const changed = left + '\n' + right;
  if ([...words(left), ...words(right)].some((w) => turning.test(w)) || /\b(?:at least|at most|up to)\b/i.test(changed)) return 'meaning';
  if (date.test(left) || date.test(right) || (/\d/.test(changed) && /\b(?:date|due|expires?)\b/i.test(column))) return 'date';
  if (money.test(left) || money.test(right) || (/\d/.test(changed) && /\b(?:price|cost|fee|wage|salary|rent|payment|usd|eur|gbp)\b/i.test(column))) return 'money';
  // "Three days" that became "ten days" is a deadline, and so are 30 days that became 30 weeks. In a table the unit
  // can stand in the heading.
  const one = (s) => /^\s*one\s*$/i.test(s); // "one party" that became "either party" is new wording
  const counts = /\p{N}/u.test(changed) || (amounts.test(changed) && !(one(left) && !amounts.test(right) && right.trim()) && !(one(right) && !amounts.test(left) && left.trim()));
  if (spans.test(left) || spans.test(right) || inSpan(left, right, before, after) || (counts && /\((?:minutes|hours|days|weeks|months|years)\)|\b(?:minutes|hours|days|weeks|months|years|notice|deadline)\b/i.test(column))) return 'span';
  return counts ? 'number' : 'words';
}

// A bounded LCS within one paragraph. Token offsets keep the exact whitespace
// for either choice, including insertions at the start and end of a sentence.
function edits(a, b) {
  if (a === b) return [{ a, b }];
  const x = [...a.matchAll(token)], y = [...b.matchAll(token)];
  let first = 0, u = x.length, v = y.length;
  while (first < u && first < v && x[first][0] === y[first][0]) first++;
  while (u > first && v > first && x[u - 1][0] === y[v - 1][0]) { u--; v--; }
  const pairs = [];
  if ((u - first) * (v - first) <= 300000 && u > first && v > first) {
    const stride = v - first + 1, lcs = new Uint16Array((u - first + 1) * stride);
    for (let i = u - 1; i >= first; i--) for (let j = v - 1; j >= first; j--) {
      const z = (i - first) * stride + j - first;
      lcs[z] = x[i][0] === y[j][0] ? lcs[z + stride + 1] + 1 : Math.max(lcs[z + stride], lcs[z + 1]);
    }
    for (let i = first, j = first; i < u && j < v;) {
      const z = (i - first) * stride + j - first;
      if (x[i][0] === y[j][0]) pairs.push([i++, j++]);
      else if (lcs[z + stride] >= lcs[z + 1]) i++;
      else j++;
    }
  }
  const out = [];
  let i = first, j = first;
  const at = (list, k, text) => list[k]?.index ?? text.length;
  const add = (left, right, kind) => { if (left || right) out.push({ a: left, b: right, kind }); };
  add(a.slice(0, at(x, i, a)), b.slice(0, at(y, j, b)));
  for (const [m, n] of [...pairs, [u, v]]) {
    if (m !== i || n !== j) {
      const left = a.slice(at(x, i, a), at(x, m, a)), right = b.slice(at(y, j, b), at(y, n, b));
      add(left, right, kindOf(left, right, '', b.slice(at(y, n, b), at(y, n, b) + 40), b.slice(Math.max(0, at(y, j, b) - 24), at(y, j, b))));
    }
    if (m === u && n === v) break;
    // Coalesce context between edits so the UI need not create a node per word.
    const last = out.at(-1);
    const left = a.slice(x[m].index, at(x, m + 1, a)), right = b.slice(y[n].index, at(y, n + 1, b));
    if (last && !last.kind) { last.a += left; last.b += right; }
    else add(left, right);
    i = m + 1;
    j = n + 1;
  }
  add(a.slice(at(x, u, a)), b.slice(at(y, v, b)));
  if (!out.some((p) => p.kind)) return [{ a, b, kind: 'layout' }];
  // A matched word doesn't own the separator before an insertion or a
  // deletion. For "did not." vs "did." the first edit owns " not", even
  // though the following full stop is common. All unnumbered spans must
  // have identical bytes so accepting an unrelated edit is reversible.
  for (const [index, p] of out.entries()) {
    if (p.kind || p.a === p.b) continue;
    const next = out[index + 1];
    if (next?.kind) {
      const left = p.a.slice(p.a.trimEnd().length), right = p.b.slice(p.b.trimEnd().length);
      if (left !== right) {
        next.a = left + next.a;
        next.b = right + next.b;
        p.a = p.a.trimEnd();
        p.b = p.b.trimEnd();
      }
    }
    if (p.a !== p.b) p.kind = 'layout';
  }
  return out.filter((p) => p.a || p.b);
}

// Anchor identical paragraphs (including repeats), then pair edited passages
// using rare shared words, shared numbers and proximity. Avoid a document-size
// pair matrix and a quadratic scan through repeated headers or boilerplate.
function align(a, b) {
  const index = new Map(), used = new Set(), pairs = new Map();
  const push = (map, key, i) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(i);
  };
  a.forEach((p, i) => push(index, compact(p.text), i));
  b.forEach((p, j) => {
    const list = index.get(compact(p.text));
    if (!list?.length) return;
    const i = list.shift();
    used.add(i);
    pairs.set(j, i);
  });
  const keys = (p) => {
    const terms = words(p.text.toLowerCase()).filter((w) => /[\p{N}\p{L}]/u.test(w)).slice(0, 180);
    return new Set(terms.map((w) => money.test(w) ? '#money' : date.test(w) ? '#date' : /^\d/.test(w) ? '#' + w : w));
  };
  const available = new Map(), byTerm = new Map(), candidates = [];
  a.forEach((p, i) => {
    if (used.has(i)) return;
    const set = keys(p);
    available.set(i, set);
    for (const w of set) push(byTerm, w, i);
  });
  b.forEach((p, j) => {
    if (pairs.has(j)) return;
    const set = keys(p), near = new Set();
    for (const w of set) {
      const hits = byTerm.get(w);
      if (hits?.length <= 48) for (const i of hits) near.add(i);
      if (near.size >= 96) break;
    }
    for (let k = j - 4; k <= j + 4; k++) if (available.has(k)) near.add(k);
    let best = [];
    for (const i of near) {
      const other = available.get(i);
      let hit = 0;
      for (const w of set) if (other.has(w)) hit++;
      let similarity = (2 * hit) / (set.size + other.size || 1);
      if (!hit && i === j && set.size === 1 && other.size === 1 &&
          ((/\d/.test(p.text) && /\d/.test(a[i].text)) || (turning.test(p.text.trim()) && turning.test(a[i].text.trim())))) similarity = 0.6;
      if (similarity < 0.36) continue;
      const score = similarity + 0.095 / (1 + Math.abs(i - j));
      best.push({ i, j, score });
    }
    candidates.push(...best.sort((x, y) => y.score - x.score).slice(0, 4));
  });
  for (const { i, j } of candidates.sort((x, y) => y.score - x.score)) {
    if (used.has(i) || pairs.has(j)) continue;
    used.add(i);
    pairs.set(j, i);
  }
  // The longest increasing subsequence stays put. An added cover page must
  // never turn the rest of the document into a list of moves.
  const tails = [], prev = new Map(), stable = new Set();
  b.forEach((_, j) => {
    if (!pairs.has(j)) return;
    let l = 0, r = tails.length;
    while (l < r) {
      const mid = (l + r) >> 1;
      if (pairs.get(tails[mid]) < pairs.get(j)) l = mid + 1;
      else r = mid;
    }
    prev.set(j, tails[l - 1]);
    tails[l] = j;
  });
  for (let j = tails.at(-1); j != null; j = prev.get(j)) stable.add(j);
  const rows = [];
  let before = 0;
  function removed(end) {
    for (; before < end; before++) if (!used.has(before)) {
      const p = a[before];
      rows.push({ a: p, parts: [{ a: p.text, b: '', kind: 'removed' }] });
    }
  }
  b.forEach((p, j) => {
    const i = pairs.get(j);
    if (i == null) return rows.push({ b: p, parts: [{ a: '', b: p.text, kind: 'added' }] });
    if (stable.has(j)) removed(i);
    const old = a[i], moved = !stable.has(j);
    const parts = edits(old.text, p.text);
    if (!moved && parts.length === 1 && !parts[0].kind && (!!old.head !== !!p.head ||
        (old.page && p.page && old.page !== p.page))) parts[0].kind = 'layout';
    rows.push({ a: old, b: p, parts, moved });
  });
  removed(a.length);
  return rows;
}

function compare(before, after, key) {
  if (!!before.tables !== !!after.tables) throw Error('Choose two spreadsheets, or two documents.');
  const table = before.tables ? sheets(before.tables, after.tables, key, kindOf) : null;
  if (!table) {
    before = protect(before);
    after = protect(after);
  }
  const rows = table ? table.rows : align(reflow(before, after), reflow(after, before));
  const changes = [];
  rows.forEach((r, row) => {
    const add = (p) => {
      if (changes.length === 10000) throw Error('Over 10,000 differences. Compare smaller sections.');
      changes.push({ row, kind: p.kind, label: labels[p.kind], column: p.column, a: p.a.trim(), b: p.b.trim(),
        where: p.where || r.b?.where || r.a?.where, doubt: !!(r.a?.doubt || r.b?.doubt), part: p });
    };
    if (r.moved) {
      const same = r.a.where === r.b.where;
      const location = (p) => same ? p.where + ' · paragraph ' + (p.index + 1) : p.where;
      r.move = { a: location(r.a), b: location(r.b), kind: 'moved' };
      add(r.move);
    }
    for (const part of r.parts) if (part.kind) add(part);
  });
  changes.sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind) || a.row - b.row);
  changes.forEach((c, i) => {
    c.n = c.part.n = i + 1;
    delete c.part;
  });
  const warnings = [...new Set([...(before.warnings || []), ...(after.warnings || []), ...(table?.warnings || [])])];
  return { rows, changes, warnings, gist: gist({ rows, changes }), keys: table?.keys, key: table?.key };
}

module.exports = { compare, edits, kindOf, labels };
