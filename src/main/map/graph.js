'use strict';
// Compare only postings for telling words. A popular name has a bounded neighbourhood
// even if it occurs in a thousand documents. No text or similarity matrix is saved.
const path = require('node:path');
const { secretColumn } = require('../evidence/sensitive');
const { isDelicate } = require('../memory/secrets');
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

// Resolve local imports relative to their source first. A bare name shared by
// two files is ambiguous and must never make either appear to be used.
function references(rows, link) {
  const exact = new Map(), names = new Map(), used = new Set();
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
    const dir = path.posix.dirname(lower(r.relative || r.title).replaceAll('\\', '/'));
    const missing = new Set(), edges = new Set();
    const mention = (value, imported, explicit) => {
      const s = lower(value).replaceAll('\\', '/').replace(/[?#].*$/, '');
      const local = /^\.\.?\//.test(s);
      let j = exact.get(lower(value)) ?? exact.get(path.posix.join(dir, s));
      if (j == null && !local) j = names.get(s);
      if (j == null) {
        if (explicit && missing.size < 4) missing.add(value.slice(0, 80));
      } else if (j !== i && !edges.has(j)) {
        edges.add(j);
        link(i, j, imported ? 16 : 9);
      }
      if (imported && j != null && j !== i) used.add(j);
    };
    if (r.kind === 'Code') {
      for (const m of r.text.matchAll(/(?:\b(?:from|import|require)\s*\(?\s*|#include\s*|(?:src|href)\s*=\s*)['"]([^'"\r\n]{1,200})['"]/g)) mention(m[1], true, /^\.\.?\//.test(m[1]));
      for (const m of r.text.matchAll(/^\s*(?:from|import)\s+([\w.]+)/gm)) mention(m[1].replaceAll('.', '/'), true, false);
    }
    for (const m of r.text.matchAll(/\[\[([^\]|\n]{1,140})(?:\|[^\]\n]*)?\]\]|https?:\/\/[^\s<>"')\]]{3,300}|(?<![\p{L}\d_+-])[\p{L}\d_+-]{1,160}\.[a-z]{1,8}\b/giu)) mention(m[1] || m[0], false, !!m[1]);
    r.missing = [...missing];
  });
  return used;
}

function graph(input) {
  const rows = [...input].sort((a, b) => compare(a.key, b.key)), n = rows.length;
  const features = rows.map(terms), postings = new Map(), scores = new Float32Array(n * n);
  const link = (i, j, weight) => {
    scores[i * n + j] += weight;
    scores[j * n + i] += weight;
  };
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
    const weights = ids.map((i) => {
      const w = Math.sqrt(features[i].get(word)) * idf;
      norm[i] += w * w;
      return w;
    });
    for (let a = 0; a < ids.length; a++) {
      for (let b = a + 1; b < Math.min(ids.length, a + 33); b++) link(ids[a], ids[b], weights[a] * weights[b]);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const k = i * n + j;
    if (scores[k]) scores[k] = 10 * scores[k] / Math.sqrt((norm[i] + 5) * (norm[j] + 5));
  }
  const used = references(rows, link), copies = new Map();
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
  const parent = dots.map((d) => d.id), root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  // Weak bridges stay visible on hover without merging otherwise distinct topics.
  for (const d of dots) {
    const i = d.id, links = [];
    d.copy = rows[i].copy;
    for (let j = 0; j < n; j++) if (scores[i * n + j] >= 1.55) links.push([j, scores[i * n + j]]);
    d.links = links.sort(byScore).slice(0, 8).map(([j]) => j);
    for (const [j, w] of links) {
      if (w < Math.min(8, links[0][1] * .83)) break;
      parent[root(i)] = root(j);
    }
  }
  const buckets = new Map();
  for (const d of dots) {
    const k = d.links.length ? root(d.id) : -1;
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
