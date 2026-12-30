'use strict';
// Compare the telling words of every pair, whatever the files are called and wherever they stand in the list.
// No text or similarity matrix is saved.
const path = require('node:path');
const { secretColumn } = require('../evidence/sensitive');
const { isDelicate } = require('../memory/secrets');
const { reads, connect } = require('./imports');
const CLOSE = 1.55; // from here on two items count as linked
const ignore = new Set(('about after again also and are been before being can could did does for from had has have her here him his how into its just like may more most not now one only other our out over she should than that the their them then there these they this through was were what when where which who will with would you your ' +
  'notes note copy new final document files file chapter page www https http com html pdf txt docx const function import export return require class default from null true false module var let undefined async await public private static self void def int string else').split(' '));
const lower = (s) => s.normalize('NFKC').toLowerCase();
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const byScore = (a, b) => b[1] - a[1] || compare(a[0], b[0]);
const trim = (s, n) => s.replace(/\s+/g, ' ').trim().slice(0, n);
const base = (s) => s.replace(/\.[a-z0-9]{1,8}$/i, '');

function terms(row) {
  const map = new Map();
  const add = (w, n) => map.set(w, Math.min(6, (map.get(w) || 0) + n));
  const words = (s, title) => {
    const text = s.replace(/([a-z])([A-Z])/g, '$1 $2');
    for (const raw of text.match(/[\p{L}][\p{L}\p{N}]*/gu) || []) {
      if (raw.length < 3 || raw.length > 32) continue;
      const w = lower(raw);
      if (!ignore.has(w)) add(w, title ? 3 : /^\p{Lu}/u.test(raw) ? 1.6 : 1);
    }
  };
  words(base(row.title), true);
  words(row.text.slice(0, 12000), false);
  for (const m of row.text.matchAll(/https?:\/\/[^\s<>"')\]]{3,300}|(?:19|20)\d\d[-/.]\d\d?[-/.]\d\d?|\b\d\d?[-/.]\d\d?[-/.](?:19|20)\d\d\b|@[\p{L}\d_]+/giu)) add('#' + lower(m[0]).replace(/[.,]$/, ''), 5);
  return new Map([...map].sort(byScore).slice(0, 72));
}

// Names between brackets, addresses and names of files. A bare name shared by two files is ambiguous and must never
// make either appear to be meant. What source files say of one another is read by ./imports.js.
function mentions(rows, link) {
  const exact = new Map(), names = new Map();
  const alias = (m, s, i) => m.set(s, m.has(s) && m.get(s) !== i ? null : i);
  rows.forEach((r, i) => {
    const at = lower(r.relative || r.title).replaceAll('\\', '/');
    for (const s of [at, base(at), at.replace(/\/index\.\w+$/, '')]) {
      alias(exact, s, i);
      alias(names, path.posix.basename(s), i);
    }
    if (r.url) alias(exact, lower(r.url), i);
  });
  rows.forEach((r, i) => {
    const dir = path.posix.dirname(lower(r.relative || r.title).replaceAll('\\', '/')), code = r.kind === 'Code';
    const missing = new Set(), edges = new Set();
    const mention = (value, explicit) => {
      const s = lower(value).replaceAll('\\', '/').replace(/[?#].*$/, '');
      let j = exact.get(lower(value)) ?? exact.get(path.posix.join(dir, s));
      if (j == null && !/^\.\.?\//.test(s)) j = names.get(s);
      if (j == null) {
        if (explicit && missing.size < 4) missing.add(value.slice(0, 80));
      } else if (j !== i && !edges.has(j)) {
        edges.add(j);
        link(i, j, 9);
      }
    };
    // In source code two brackets are a list within a list.
    for (const m of r.text.matchAll(/\[\[([^\]|\n]{1,140})(?:\|[^\]\n]*)?\]\]|https?:\/\/[^\s<>"')\]]{3,300}|(?<![\p{L}\d_+-])[\p{L}\d_+-]{1,160}\.[a-z]{1,8}\b/giu)) if (!code || !m[1]) mention(m[1] || m[0], !!m[1]);
    r.missing = [...missing];
  });
}

/** What source files import, as links. @returns the numbers of those that something uses, or of which nobody can tell */
function references(rows, link, project) {
  const own = rows.map((r, i) => i).filter((i) => rows[i].kind === 'Code');
  const files = own.map((i) => { const at = (rows[i].relative || rows[i].title).replaceAll('\\', '/'); return { at, reads: rows[i].reads || reads(rows[i].text, at) }; });
  const { used, links, missing } = connect(files, project);
  for (const [a, b] of links) link(own[a], own[b], 16);
  own.forEach((i, k) => { rows[i].missing = missing[k].map((s) => s.slice(0, 80)); });
  return new Set([...used].map((k) => own[k]));
}

/**
 * Groups whose items are alike on the whole, not only each to the next one: a chain of neighbours would
 * put a large folder into a single heap. An item joins a group while it is linked to it by more than CLOSE for each
 * member there, so that a group can only be as large as its links are many. The same files always give the same groups.
 * @param pull how much two of them belong together, n × n  @returns the group of each
 */
function cluster(pull, n) {
  const strength = new Float64Array(n), of = Int32Array.from({ length: n }, (_, i) => i);
  // Nearly every two files share some everyday word. That counts for nothing here and takes time.
  let near = Array.from({ length: n }, (_, i) => { const l = []; for (let j = 0; j < n; j++) if (pull[i * n + j] >= CLOSE / 5) l.push(j), (strength[i] += pull[i * n + j]); return Int32Array.from(l); });
  let size = new Float64Array(n).fill(1), m = n, w = pull, order = [...of].sort((a, b) => strength[b] - strength[a] || a - b);
  for (let level = 0; level < 12; level++) {
    const home = Int32Array.from({ length: m }, (_, i) => i), held = Float64Array.from(size), to = new Float64Array(m);
    let moved = false;
    for (let round = 0, again = true; again && round < 20; round++) {
      again = false;
      for (const i of order) {
        to.fill(0);
        for (const j of near[i]) to[home[j]] += w[i * m + j];
        const was = home[i];
        held[was] -= size[i];
        let best = was, gain = to[was] - CLOSE * size[i] * held[was];
        for (let c = 0; c < m; c++) if (to[c]) { const g = to[c] - CLOSE * size[i] * held[c]; if (g > gain + 1e-6) { best = c; gain = g; } }
        held[best] += size[i];
        if (best !== was) { home[i] = best; again = moved = true; }
      }
    }
    if (!moved) break;
    // The groups are the items of the next round.
    const number = new Map(), next = home.map((c) => { if (!number.has(c)) number.set(c, number.size); return number.get(c); }), k = number.size, sums = new Float64Array(k * k), sizes = new Float64Array(k);
    for (let i = 0; i < m; i++) { sizes[next[i]] += size[i]; for (const j of near[i]) if (next[i] !== next[j]) sums[next[i] * k + next[j]] += w[i * m + j]; }
    for (let i = 0; i < n; i++) of[i] = next[of[i]];
    [w, size, m] = [sums, sizes, k];
    near = Array.from({ length: k }, (_, i) => Int32Array.from(sizes.keys()).filter((j) => sums[i * k + j] > 0));
    order = [...sizes.keys()].sort((a, b) => sizes[b] - sizes[a] || a - b);
  }
  // Whoever is alone but clearly linked goes where most of its links lead, as long as those are more than a passing word.
  const count = new Map(), out = [...of];
  for (const c of of) count.set(c, (count.get(c) || 0) + 1);
  for (let i = 0; i < n; i++) {
    if (count.get(of[i]) > 1) continue;
    const near = new Map();
    for (let j = 0; j < n; j++) if (pull[i * n + j] >= CLOSE && count.get(of[j]) > 1) near.set(of[j], (near.get(of[j]) || 0) + pull[i * n + j]);
    const [best] = [...near].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (best) out[i] = best[0];
  }
  return out;
}

/** @param project what ./imports.js wants to know about a project beyond the files on the map */
function graph(input, project) {
  const rows = [...input].sort((a, b) => compare(a.key, b.key)), n = rows.length;
  const features = rows.map(terms), postings = new Map(), scores = new Float32Array(n * n);
  const link = (i, j, weight) => {
    scores[i * n + j] += weight;
    scores[j * n + i] += weight;
  };
  const claims = []; // what files say of each other in so many words
  features.forEach((terms, i) => {
    for (const word of terms.keys()) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push(i);
    }
  });
  const norm = new Float64Array(n);
  for (const [word, ids] of postings) {
    if (ids.length < 2 || (ids.length > Math.max(3, n * .65) && !word.startsWith('#'))) continue;
    const idf = 1 + Math.log((n + 1) / (ids.length + 1));
    const weights = Float32Array.from(ids, (i) => Math.sqrt(features[i].get(word)) * idf), at = Int32Array.from(ids);
    for (let a = 0; a < at.length; a++) norm[at[a]] += weights[a] * weights[a];
    for (let a = 0; a < at.length; a++) {
      const row = at[a] * n, w = weights[a];
      for (let b = a + 1; b < at.length; b++) scores[row + at[b]] += w * weights[b];
    }
  }
  // In squares, as both halves of a large table don't fit into the fast part of the memory.
  for (let i = 0; i < n; i++) norm[i] = Math.sqrt(10 / (norm[i] + 5));
  for (let y = 0; y < n; y += 64) for (let x = y; x < n; x += 64) for (let i = y; i < Math.min(n, y + 64); i++) for (let j = Math.max(x, i + 1); j < Math.min(n, x + 64); j++) {
    const s = scores[i * n + j];
    if (s) scores[i * n + j] = scores[j * n + i] = s * norm[i] * norm[j];
  }
  const pull = scores.slice(), said = (i, j, weight) => { link(i, j, weight); claims.push([i, j, weight]); };
  mentions(rows, said);
  const used = references(rows, said, project), copies = new Map();
  const dots = rows.map((r, i) => {
    if (r.fingerprint) {
      const first = copies.get(r.fingerprint);
      if (first == null) copies.set(r.fingerprint, i);
      else {
        link(i, first, 30);
        r.copy = first;
        rows[first].copy ??= i;
      }
    }
    return { id: i, title: trim(r.title, 180), kind: r.kind, amount: r.amount || r.text.length, first: trim(r.text.slice(0, 250), 165),
      place: r.place || r.relative || '', time: r.time || 0, missing: r.missing, unused: r.kind === 'Code' && !used.has(i),
      words: [...features[i].keys()].filter((s) => !s.startsWith('#')).join(' ') };
  });
  // What everybody uses says little about where one belongs.
  const asked = new Float64Array(n);
  for (const [, j] of claims) asked[j]++;
  for (const [i, j, weight] of claims) { const w = weight * Math.min(1, 3 / Math.sqrt(asked[j])); pull[i * n + j] += w; pull[j * n + i] += w; }
  for (const d of dots) if (rows[d.id].copy != null) for (const [a, b] of [[d.id, rows[d.id].copy], [rows[d.id].copy, d.id]]) pull[a * n + b] = Math.max(pull[a * n + b], 30);
  const home = cluster(pull, n);
  for (const d of dots) {
    const i = d.id, links = [];
    d.copy = rows[i].copy;
    for (let j = 0; j < n; j++) if (scores[i * n + j] >= CLOSE) links.push([j, scores[i * n + j]]);
    d.links = links.sort(byScore).slice(0, 8).map(([j]) => j);
  }
  const buckets = new Map(), many = new Map();
  for (const c of home) many.set(c, (many.get(c) || 0) + 1);
  for (const d of dots) {
    const k = many.get(home[d.id]) > 1 ? home[d.id] : -1;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(d.id);
  }
  const groups = [...buckets].map(([k, ids]) => {
    const totals = new Map(), counts = new Map();
    for (const i of ids) for (const [key, w] of features[i]) {
      counts.set(key, (counts.get(key) || 0) + 1);
      if (!key.startsWith('#')) totals.set(key, (totals.get(key) || 0) + Math.sqrt(w) * (1 + Math.log(n / postings.get(key).length)));
    }
    const words = [...totals].sort(byScore).map(([w]) => w);
    const isolated = k === -1;
    // Single occurrences (including a person's name in just one note) don't
    // describe a group and shouldn't be proposed for a naming request.
    const keywords = isolated ? [] : words.filter((w) => counts.get(w) > 1 && /^\p{L}{3,22}$/u.test(w) && !secretColumn(w) && !isDelicate(w)).slice(0, 4);
    const label = isolated ? 'Standing alone' : words.slice(0, 2).map((w) => w[0].toUpperCase() + w.slice(1)).join(' · ') || 'Linked items';
    for (const id of ids) {
      const dot = dots[id];
      if (!isolated && !dot.missing.length) dot.absent = keywords.filter((w) => !features[id].has(w) && counts.get(w) >= ids.length / 2).slice(0, 3);
    }
    return { label, ids, keywords, isolated };
  }).sort((a, b) => Number(a.isolated) - Number(b.isolated) || b.ids.length - a.ids.length || compare(a.label, b.label));
  groups.forEach((g, i) => {
    g.id = i;
    for (const id of g.ids) dots[id].group = i;
  });
  return { groups, dots, refs: rows.map(({ key, file, size, time, url }) => ({ key, file, size, time, url })) };
}

module.exports = { graph };
