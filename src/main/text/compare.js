'use strict';
// Two versions of a text side by side, sentence by sentence: which new one stands for which old one, what is different in
// it, and how the old sentence gets its place back where the new one says something else. Nothing here asks a model.
const manner = require('../manner');
const { sentences } = require('./demands');
const { differences } = require('./mistakes');

const SMALL = new Set('a an the and or but so to of in on at by for with from as is are was were be been it its this that these those i you he she we they me him her us them my your his our their not no do does did have has had will would can could may might must shall should if then than there here very just also'.split(' '));
const REACH = 12; // sentences that one may have moved away from its place, so that a long text stays quick
const stem = (w) => w.replace(/['’]s$/, '').replace(/(?:ing|edly|ed|ies|es|s|ly|er|est)$/, '').slice(0, 7);
/** The words of a sentence that say something, each once. Figures and names count twice: they are what stays when all else is reworded. */
function bag(text) {
  const out = new Map();
  for (const w of text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.,-]*/gu) || []) {
    const bare = w.replace(/[.,'’-]+$/, ''), low = bare.toLowerCase();
    if (!SMALL.has(low)) out.set(stem(low) || low, /\d/.test(bare) || /^\p{Lu}/u.test(bare) ? 2 : 1);
  }
  return out;
}
const weigh = (b) => [...b.values()].reduce((n, x) => n + x, 0);
function alike(a, b) {
  const all = weigh(a) + weigh(b);
  if (!all) return 0;
  let same = 0;
  for (const [w, n] of a) if (b.has(w)) same += n + b.get(w);
  return same / all;
}
const join = (a, b) => new Map([...a, ...b]);

/** Which sentences belong together: [[from, to, from, to]] as numbers of sentences, in order. Two may have become one, and one two. */
function aligned(one, two) {
  const a = one.map(bag), b = two.map(bag), n = a.length, m = b.length, w = m + 1;
  const best = new Float64Array((n + 1) * w).fill(-Infinity), step = new Uint8Array((n + 1) * w);
  best[0] = 0;
  const steps = [[1, 1], [2, 1], [1, 2], [1, 0], [0, 1], [3, 1], [1, 3]];
  const slope = m / Math.max(1, n), reach = REACH + Math.abs(n - m);
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const here = best[i * w + j];
      if (here === -Infinity || Math.abs(j - i * slope) > reach) continue;
      steps.forEach(([x, y], k) => {
        if (i + x > n || j + y > m) return;
        let worth = -0.12;
        if (x && y) {
          const p = x === 1 ? a[i] : a.slice(i, i + x).reduce(join), q = y === 1 ? b[j] : b.slice(j, j + y).reduce(join);
          // Each sentence that is taken in has to say something in the other one.
          if (x + y > 2 && !(x > 1 ? a.slice(i, i + x).every((s) => alike(s, q) > 0.12) : b.slice(j, j + y).every((s) => alike(s, p) > 0.12))) return;
          worth = alike(p, q) * (x + y) / 2 + (x + y === 2 ? 0.02 : -0.04);
        }
        const at = (i + x) * w + j + y;
        if (here + worth > best[at]) (best[at] = here + worth), (step[at] = k + 1);
      });
    }
  }
  const out = [];
  for (let i = n, j = m; i || j; ) {
    const s = steps[step[i * w + j] - 1];
    if (!s) return [[0, n, 0, m]];
    out.unshift([i - s[0], i, j - s[1], j]);
    i -= s[0];
    j -= s[1];
  }
  return out;
}

/**
 * @returns [{ was: [from, to], is: [from, to], words: [[was, is]], facts }] in the order of the new text. A sentence that is only in one of
 *   them has an empty place in the other. `facts`: what differs in it that must not, see ../manner.
 */
function pairs(was, is, { bare = false } = {}) {
  const a = sentences(was), b = sentences(is);
  const place = (all, i, j, text) => (i < j ? [all[i][0], all[j - 1][1]] : i < all.length ? [all[i][0], all[i][0]] : [text.trimEnd().length, text.trimEnd().length]);
  return aligned(a.map((s) => was.slice(...s)), b.map((s) => is.slice(...s))).map(([i, j, k, l]) => {
    const p = { was: place(a, i, j, was), is: place(b, k, l, is), words: [], facts: [] }, old = was.slice(...p.was), now = is.slice(...p.is);
    if (bare || old === now) return p;
    p.words = old && now ? differences(old, now) : [[old, now]];
    if (old && now) p.facts = manner.facts(old, now);
    return p;
  });
}

const holds = (text, words) => !!words && text.toLowerCase().includes(String(words).toLowerCase());
/**
 * Puts the user's own sentences where a fact has changed on the way.
 * @returns { text, kept: how many of theirs }, or null when that does not help or hardly anything new would be left
 */
function own(was, is, { less = false, kinds = null } = {}) {
  const wrong = (t) => manner.facts(was, t, { less }).filter((f) => !kinds || kinds(f));
  let bad = wrong(is);
  if (!bad.length) return { text: is, kept: 0 };
  const all = pairs(was, is, { bare: true }), total = all.filter((p) => p.is[1] > p.is[0]).length, back = new Set();
  const old = (p) => was.slice(...p.was), now = (p) => is.slice(...p.is);
  const build = () => {
    let out = '', at = 0;
    for (const p of all) {
      const gap = is.slice(at, p.is[0]);
      at = Math.max(at, p.is[1]);
      const text = back.has(p) ? old(p) : now(p);
      out += p.is[0] === p.is[1] && text && out && !/\s$/.test(out + gap) ? `${gap} ${text}` : p.is[0] === p.is[1] && text && !/\s$/.test(text) && is.slice(at).trim() && !/^\s/.test(is.slice(at)) ? `${gap}${text} ` : gap + text;
    }
    return (out + is.slice(at)).replace(/[ \t]{2,}(?=\S)/g, (x, i, s) => (/\n$/.test(s.slice(0, i)) ? x : ' '));
  };
  for (let round = 0; round < 3 && bad.length; round++) {
    const before = back.size;
    for (const f of bad) {
      for (const p of all) {
        if (back.has(p)) continue;
        // Where the fact stood before it is gone, or something stands there now that was never said.
        if ((f.was && holds(old(p), f.was) && !(f.is && f.was === f.is)) || (f.is && holds(now(p), f.is) && !holds(old(p), f.is))) back.add(p);
      }
    }
    if (back.size === before) {
      // It is not said where. Then each pair is looked at by itself.
      for (const p of all) if (!back.has(p) && old(p) !== now(p) && manner.facts(old(p), now(p), { less }).filter((f) => !kinds || kinds(f)).length) back.add(p);
      if (back.size === before) return null;
    }
    bad = wrong(build());
  }
  const kept = [...back].filter((p) => old(p)).length;
  if (bad.length || (total > 1 && back.size > total * 0.6) || back.size === total) return null;
  return { text: build(), kept }; // 0: all that was wrong is a sentence that was added, and it is out again
}

module.exports = { pairs, own, aligned, alike, bag };
