'use strict';
// Works out how much each sign counts in src/main/addressed.js, and writes src/main/addressed-weights.json.
//   node test/addressed-train.js [--check]   (--check: only says how well it does on what it has not seen, in five parts)
// Three steps. The first two are a plain logistic regression. First the words: sentences for him and sentences between people, all
// written for this (corpus/addressed-words.txt: + for him, - not) or taken from the corpora of commands that are here already. Then
// everything together, on the known moments of corpus/addressed.jsonl and addressed-more.jsonl (which is only for this).
// And small trees over the same signs, for what only counts together. The held-out moments are never read here.
const fs = require('node:fs');
const path = require('node:path');
const { traits, wording, signs, judge } = require('../src/main/addressed');

const corpus = (n) => path.join(__dirname, 'corpus', n);
const strings = (x, out = []) => (typeof x === 'string' ? out.push(x) : Array.isArray(x) ? (typeof x[0] === 'string' && typeof x[1] === 'string' ? out.push(x[0]) : x.forEach((y) => strings(y, out))) : x && typeof x === 'object' && Object.values(x).forEach((y) => strings(y, out)), out);
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function sentences() {
  const all = fs.readFileSync(corpus('addressed-words.txt'), 'utf8').split('\n'), those = (sign) => all.filter((l) => l[0] === sign).map((l) => l.slice(2)), room = those('-'), bob = those('+');
  const natural = JSON.parse(fs.readFileSync(corpus('natural.json'), 'utf8')), menial = JSON.parse(fs.readFileSync(corpus('menial.json'), 'utf8')), everyday = JSON.parse(fs.readFileSync(corpus('everyday.json'), 'utf8'));
  const more = [...strings([...natural.here, ...natural.question, ...natural.model].map((x) => [].concat(x)[0])), ...strings(menial.said), ...everyday.map((x) => x[0])].map((s) => upper(s.replace(/^(?:\[[^\]]*\]\s*)+/, '')));
  return [...room.map((text) => ({ text, y: 0, w: 1 })), ...bob.map((text) => ({ text, y: 1, w: 1 })), ...[...new Set(more)].filter((s) => !/\bbob\b/i.test(s)).map((text) => ({ text, y: 1, w: 0.35 }))];
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
/** @param rows { x: { name: value }, y, w }  @param l2 how strongly a weight is held down */
function regress(rows, { l2 = 1, rounds = 300, rate = 0.5, fixed = {} } = {}) {
  const w = { '*': 0 }, seen = { '*': 1e-6 };
  const ys = [0, 1].map((y) => rows.filter((r) => r.y === y).reduce((s, r) => s + r.w, 0)), total = ys[0] + ys[1];
  const all = rows.map((r) => ({ x: Object.entries(r.x).filter(([, v]) => v), y: r.y, w: (r.w * total) / (2 * ys[r.y]) }));
  for (let n = 0; n < rounds; n++) {
    const g = {};
    for (const r of all) {
      let z = w['*'];
      for (const [k, v] of r.x) z += (w[k] || 0) * v;
      const d = (sigmoid(z) - r.y) * r.w;
      g['*'] = (g['*'] || 0) + d;
      for (const [k, v] of r.x) g[k] = (g[k] || 0) + d * v;
    }
    for (const k of Object.keys(g)) {
      const grad = g[k] + (k === '*' ? 0 : l2 * ((w[k] || 0) - (fixed[k] || 0)));
      seen[k] = (seen[k] || 1e-6) + grad * grad;
      w[k] = (w[k] || 0) - (rate * grad) / Math.sqrt(seen[k]);
    }
  }
  return w;
}

function wordWeights(list) {
  const count = new Map(), rows = list.map(({ text, y, w }) => ({ x: Object.fromEntries([...traits(text)].map((k) => [k, 1])), y, w }));
  for (const r of rows) for (const k of Object.keys(r.x)) count.set(k, (count.get(k) || 0) + 1);
  for (const r of rows) for (const k of Object.keys(r.x)) if (count.get(k) < 3) delete r.x[k];
  const w = regress(rows, { l2: 1.2, rounds: 200 });
  return Object.fromEntries(Object.entries(w).filter(([k, v]) => k === '*' || Math.abs(v) >= 0.08).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

/** The moment as talk/for-him.js would describe it. */
function sceneOf(x, known) {
  const last = (by) => (x.before || []).filter((l) => l.by === by).at(-1);
  return {
    bob: x.bob, question: x.question || '', job: x.job || '', known, quiet: x.quiet === null ? Infinity : x.quiet * 1000, room: last('room') ? last('room').ago * 1000 : Infinity,
    theirs: last('them')?.text, his: x.question || last('bob')?.text, others: (x.before || []).filter((l) => l.by === 'room').map((l) => l.text).join(' '), front: x.front, named: (n) => NAMES.has(n.toLowerCase()),
    sound: x.sound, call: x.call, voice: { level: x.level, tone: x.tone, over: x.overlap },
  };
}
const NAMES = new Set('chrome edge word excel spotify slack discord blender photoshop outlook zoom teams steam notepad google youtube figma audacity gmail notion resolve illustrator premiere tinkercad overleaf github netflix wikipedia reddit amazon'.split(' '));

/** Which sentences are understood on this PC, asked of the real session once. */
async function whatIsKnown(list) {
  const { everyone } = require('./all-parts');
  const after = [], b = await everyone({ after: (f) => after.push(f) }), out = list.map((x) => { try { return b.talk.knows(x.text); } catch { return false; } });
  b.talk.end();
  after.forEach((f) => f());
  return out;
}

/** Small trees, one after the other, each for what those before it got wrong. The same numbers give the same trees. */
const TREES = 150, RATE = 0.05, DEPTH = 4, LEAST = 8, HOLD = 4;
function forest(rows) {
  let seed = 7;
  const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), names = Object.keys(rows[0].x), at = rows.map(() => 0), out = [];
  const limits = Object.fromEntries(names.map((f) => {
    const all = [...new Set(rows.map((r) => r.x[f] || 0))].sort((a, b) => a - b);
    return [f, all.length > 12 ? [...new Set(Array.from({ length: 11 }, (_, i) => all[Math.floor(((i + 1) * all.length) / 12)]))] : all.slice(1)];
  }));
  const grow = (list, depth, some) => {
    let G = 0, H = 0, best = null;
    for (const r of list) (G += r.g), (H += r.h);
    const leaf = Math.round((-G / (H + HOLD)) * RATE * 1e4) / 1e4;
    if (!depth || list.length < 2 * LEAST) return leaf;
    for (const f of some) for (const limit of limits[f]) {
      let g = 0, h = 0, n = 0;
      for (const r of list) if ((r.x[f] || 0) < limit) (g += r.g), (h += r.h), n++;
      if (n < LEAST || list.length - n < LEAST) continue;
      const gain = (g * g) / (h + HOLD) + (G - g) ** 2 / (H - h + HOLD) - (G * G) / (H + HOLD);
      if (!best || gain > best.gain) best = { gain, f, limit };
    }
    if (!best || best.gain < 0.5) return leaf;
    const under = (r) => (r.x[best.f] || 0) < best.limit;
    return [best.f, Math.round(best.limit * 1e4) / 1e4, grow(list.filter(under), depth - 1, some), grow(list.filter((r) => !under(r)), depth - 1, some)];
  };
  const climb = (tree, x) => {
    while (Array.isArray(tree)) tree = (x[tree[0]] || 0) < tree[1] ? tree[2] : tree[3];
    return tree;
  };
  for (let n = 0; n < TREES; n++) {
    const now = rows.map((r, i) => {
      const p = sigmoid(at[i]);
      return { x: r.x, g: (p - r.y) * r.w, h: p * (1 - p) * r.w };
    }).filter(() => chance() < 0.7);
    out.push(grow(now, DEPTH, names.filter(() => chance() < 0.5)));
    rows.forEach((r, i) => (at[i] += climb(out[n], r.x)));
  }
  return out;
}

const L2 = 2;
const round = (w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
function together(cases, words) {
  const rows = cases.map(({ x, known }) => ({ x: signs(x.text, sceneOf(x, known), words), y: x.forHim ? 1 : 0, w: 0.7 + x.harm * 0.3 }));
  return { words, signs: round(regress(rows, { l2: L2, rounds: 400 })), trees: forest(rows) };
}
function tally(cases, all) {
  const t = { acts: 0, shows: 0, of: 0, silent: 0, asks: 0, his: 0, wrong: [] };
  for (const c of cases) {
    const found = judge(c.x.text, sceneOf(c.x, c.known), { all }), { act } = found;
    if (c.x.forHim) (t.his++, act === 'leave' ? t.silent++ : act === 'show' && t.asks++);
    else (t.of++, act === 'do' ? t.acts++ : act === 'show' && t.shows++);
    if (act !== (c.x.forHim ? 'do' : 'leave')) t.wrong.push(`${c.x.forHim ? 'HIM' : 'not'} ${act.padEnd(5)} ${found.chance.toFixed(2)} ${c.x.kind.padEnd(10)} ${JSON.stringify(c.x.text)} [${c.x.bob} ${c.x.quiet}s${c.x.sound ? ` ${c.x.sound}` : ''}${c.x.call ? ' call' : ''} ${c.x.level}/${c.x.tone}] ${found.why.join(' ')}`);
  }
  return t;
}

async function main() {
  const said = sentences(), words = wordWeights(said);
  let right = 0, held = 0;
  const part = wordWeights(said.filter((_, i) => i % 5));
  said.forEach((s, i) => !(i % 5) && s.w === 1 && (held++, (right += (wording(s.text, part) > 0) === !!s.y)));
  console.log(`${said.length} sentences, ${Object.keys(words).length} weights; by the words alone ${((right / held) * 100).toFixed(1)}% of unseen ones`);
  const read = (n) => fs.readFileSync(corpus(n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), first = read('addressed.jsonl'), list = [...first, ...read('addressed-more.jsonl')], known = await whatIsKnown(list), cases = list.map((x, i) => ({ x, known: known[i] }));
  const sum = { acts: 0, shows: 0, of: 0, silent: 0, asks: 0, his: 0, wrong: [] };
  for (let k = 0; k < 5; k++) {
    const t = tally(cases.filter((_, i) => i % 5 === k), together(cases.filter((_, i) => i % 5 !== k), words));
    for (const key of Object.keys(sum)) sum[key] = Array.isArray(sum[key]) ? [...sum[key], ...t[key]] : sum[key] + t[key];
  }
  // And as somebody who has never seen the way these were written: made from the one half, tried on the other.
  const [one, two] = [cases.slice(0, first.length), cases.slice(first.length)], cross = [tally(one, together(two, words)), tally(two, together(one, words))];
  const say = (t) => `not for him: ${t.acts} done, ${t.shows} shown of ${t.of}; for him: ${t.silent} missed, ${t.asks} shown of ${t.his}`;
  const all = together(cases, words);
  if (process.argv.includes('--each')) console.log(sum.wrong.sort().join('\n'));
  console.log(`in five parts, each unseen:  ${say(sum)}\nthe first by the second:     ${say(cross[0])}\nthe second by the first:     ${say(cross[1])}\non what it was made from:    ${say(tally(cases, all))}`);
  if (process.argv.includes('--weights')) console.log(Object.entries(all.signs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '));
  if (!process.argv.includes('--check')) fs.writeFileSync(path.join(__dirname, '../src/main/addressed-weights.json'), `${JSON.stringify(all)}\n`);
  process.exit(0);
}
main();
