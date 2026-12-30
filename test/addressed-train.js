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
  const natural = JSON.parse(fs.readFileSync(corpus('natural.json'), 'utf8')), menial = JSON.parse(fs.readFileSync(corpus('menial.json'), 'utf8')), everyday = JSON.parse(fs.readFileSync(corpus('everyday.json'), 'utf8')), tuned = JSON.parse(fs.readFileSync(corpus('tuned.json'), 'utf8')), sense = JSON.parse(fs.readFileSync(corpus('sense.json'), 'utf8'));
  const more = [...strings([...natural.here, ...natural.question, ...natural.model].map((x) => [].concat(x)[0])), ...strings(menial.said), ...everyday.map((x) => x[0]), ...Object.values(tuned).flat().map((x) => x[0]), ...sense.tuned.map((x) => x[0])].map((s) => upper(s.replace(/^(?:\[[^\]]*\]\s*)+/, '')));
  return [...room.map((text) => ({ text, y: 0, w: 1 })), ...bob.map((text) => ({ text, y: 1, w: 1 })), ...[...new Set(more)].filter((s) => !/\bbob\b/i.test(s)).map((text) => ({ text, y: 1, w: 0.35 }))];
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
/** @param rows { x: { name: value }, y, w }  @param l2 how strongly a weight is held down */
function regress(rows, { l2 = 1, rounds = 300, rate = 0.5 } = {}) {
  const ids = new Map([['*', 0]]), names = ['*'];
  const ys = [0, 1].map((y) => rows.filter((r) => r.y === y).reduce((s, r) => s + r.w, 0)), total = ys[0] + ys[1];
  const all = rows.map((r) => {
    const at = [0], by = [1];
    for (const [k, v] of Object.entries(r.x)) if (v) {
      if (!ids.has(k)) ids.set(k, names.push(k) - 1);
      at.push(ids.get(k));
      by.push(v);
    }
    return { at: Int32Array.from(at), by: Float64Array.from(by), y: r.y, w: (r.w * total) / (2 * ys[r.y]) };
  });
  const n = names.length, w = new Float64Array(n), seen = new Float64Array(n).fill(1e-6), g = new Float64Array(n);
  for (let round = 0; round < rounds; round++) {
    g.fill(0);
    for (const { at, by, y, w: much } of all) {
      let z = 0;
      for (let i = 0; i < at.length; i++) z += w[at[i]] * by[i];
      const d = (sigmoid(z) - y) * much;
      for (let i = 0; i < at.length; i++) g[at[i]] += d * by[i];
    }
    for (let k = 0; k < n; k++) {
      const grad = g[k] + (k ? l2 * w[k] : 0);
      seen[k] += grad * grad;
      w[k] -= (rate * grad) / Math.sqrt(seen[k]);
    }
  }
  return Object.fromEntries(names.map((k, i) => [k, w[i]]));
}

function wordWeights(list) {
  const count = new Map(), rows = list.map(({ text, y, w }) => ({ x: Object.fromEntries([...traits(text)].map((k) => [k, 1])), y, w }));
  for (const r of rows) for (const k of Object.keys(r.x)) count.set(k, (count.get(k) || 0) + 1);
  for (const r of rows) for (const k of Object.keys(r.x)) if (count.get(k) < 3) delete r.x[k];
  const w = regress(rows, { l2: 1.2, rounds: 200 });
  return Object.fromEntries(Object.entries(w).filter(([k, v]) => k === '*' || Math.abs(v) >= 0.08).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

/**
 * Ordinary moments, by the hundred. Those that were written down are mostly the hard ones, and from them alone he would
 * learn to distrust everybody: a plain order in a quiet room is for him. What the words weigh here comes from weights
 * that have never seen the sentence.
 */
const PLAIN_MOMENTS = 130; // of each sort, from each fifth of the sentences
function ordinary(said) {
  let seed = 11;
  const some = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = (list) => list[Math.floor(some() * list.length)], room = said.filter((s) => !s.y), out = [];
  for (let k = 0; k < 5; k++) {
    const words = wordWeights(said.filter((_, i) => i % 5 !== k)), left = said.filter((_, i) => i % 5 === k);
    for (const y of [1, 0]) for (let n = 0, those = left.filter((s) => s.y === y); n < PLAIN_MOMENTS; n++) {
      const x = pick(those), quiet = 4 * 10 ** (some() * 3.2), others = some() < (y ? 0.12 : 0.6), video = some() < (y ? 0.05 : 0.15), call = some() < (y ? 0.03 : 0.12);
      out.push({ words, x: {
        text: x.text, forHim: !!y, harm: 1, kind: 'plain', bob: 'awake', quiet: some() < 0.1 ? null : quiet, front: pick(FRONTS), sound: video ? 'video' : some() < 0.1 ? 'music' : '', call,
        before: others ? [{ by: 'room', text: pick(room).text, ago: 3 + some() * Math.min(60, quiet) }] : [], level: some() < 0.3 ? null : (some() + some() - 1) * (y ? 4 : 7) - (y ? 0 : 2), tone: some() < 0.3 ? null : (some() + some() - 1) * (y ? 2.5 : 7), overlap: video ? some() * 0.7 : 0,
      } });
    }
  }
  return out;
}
const FRONTS = [['chrome', 'New Tab - Google Chrome'], ['winword', 'Letter - Word'], ['explorer', 'Documents'], ['excel', 'Costs.xlsx - Excel'], ['code', 'main.py - Visual Studio Code'], ['blender', 'Blender'], ['spotify', 'Spotify Premium']].map(([exe, title]) => ({ exe, title }));

/** The moment as talk/for-him.js would describe it. */
function sceneOf(x, known) {
  const last = (by) => (x.before || []).filter((l) => l.by === by).at(-1);
  return {
    bob: x.bob, question: x.question || '', job: x.job || '', grasp: known, quiet: x.quiet === null ? Infinity : x.quiet * 1000, room: last('room') ? last('room').ago * 1000 : Infinity,
    theirs: last('them')?.text, his: x.question || last('bob')?.text, others: (x.before || []).filter((l) => l.by === 'room').map((l) => l.text).join(' '), front: x.front, named: (n) => NAMES.has(n.toLowerCase()),
    sound: x.sound, call: x.call, voice: { level: x.level, tone: x.tone, over: x.overlap },
  };
}
const NAMES = new Set('chrome edge word excel spotify slack discord blender photoshop outlook zoom teams steam notepad google youtube figma audacity gmail notion resolve illustrator premiere tinkercad overleaf github netflix wikipedia reddit amazon'.split(' '));

/** Which sentences are understood on this PC, asked of the real session once. */
async function whatIsKnown(list) {
  const { everyone } = require('./all-parts');
  const after = [], b = await everyone({ after: (f) => after.push(f) }), out = list.map((x) => { return b.talk.ears.grasp(x.text); });
  b.talk.end();
  after.forEach((f) => f());
  return out;
}

/** Small trees, one after the other, each for what those before it got wrong. The same numbers give the same trees. */
const TREES = 150, RATE = 0.05, DEPTH = 4, LEAST = 8, HOLD = 4;
function forest(rows) {
  let seed = 7;
  const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), names = Object.keys(rows[0].x), out = [], N = rows.length;
  const col = names.map((f) => Float64Array.from(rows, (r) => r.x[f] || 0)), at = new Float64Array(N), g = new Float64Array(N), h = new Float64Array(N);
  const limits = col.map((c) => {
    const all = [...new Set(c)].sort((a, b) => a - b);
    return all.length > 12 ? [...new Set(Array.from({ length: 11 }, (_, i) => all[Math.floor(((i + 1) * all.length) / 12)]))] : all.slice(1);
  });
  // Each sign is looked at once: how much would lie under each of its limits.
  const grow = (list, depth, some) => {
    let G = 0, H = 0, best = null;
    for (const r of list) (G += g[r]), (H += h[r]);
    const leaf = Math.round((-G / (H + HOLD)) * RATE * 1e4) / 1e4;
    if (!depth || list.length < 2 * LEAST) return leaf;
    for (const f of some) {
      const c = col[f], ls = limits[f], m = ls.length, gs = new Float64Array(m + 1), hs = new Float64Array(m + 1), ns = new Int32Array(m + 1);
      for (const r of list) {
        let k = 0;
        while (k < m && c[r] >= ls[k]) k++;
        (gs[k] += g[r]), (hs[k] += h[r]), ns[k]++;
      }
      for (let k = 0, a = 0, b = 0, n = 0; k < m; k++) {
        (a += gs[k]), (b += hs[k]), (n += ns[k]);
        if (n < LEAST || list.length - n < LEAST) continue;
        const gain = (a * a) / (b + HOLD) + (G - a) ** 2 / (H - b + HOLD) - (G * G) / (H + HOLD);
        if (!best || gain > best.gain) best = { gain, f, limit: ls[k] };
      }
    }
    if (!best || best.gain < 0.5) return leaf;
    const c = col[best.f];
    return [names[best.f], best.limit, grow(list.filter((r) => c[r] < best.limit), depth - 1, some), grow(list.filter((r) => c[r] >= best.limit), depth - 1, some)];
  };
  const climb = (tree, x) => {
    while (Array.isArray(tree)) tree = (x[tree[0]] || 0) < tree[1] ? tree[2] : tree[3];
    return tree;
  };
  for (let n = 0; n < TREES; n++) {
    const list = [];
    for (let i = 0; i < N; i++) {
      const p = sigmoid(at[i]);
      (g[i] = (p - rows[i].y) * rows[i].w), (h[i] = p * (1 - p) * rows[i].w);
      if (chance() < 0.7) list.push(i);
    }
    out.push(grow(list, DEPTH, names.map((_, f) => f).filter(() => chance() < 0.5)));
    for (let i = 0; i < N; i++) at[i] += climb(out[n], rows[i].x);
  }
  return out;
}

let PLAIN = []; // the ordinary moments
const L2 = 2;
const round = (w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
const COUNTS = 2; // a sentence of a moment that was written down, against one of the plain lists
const alone = ({ x }) => x.bob === 'awake' && !/^(?:answer|yesno|flow|correction|half|echo)$/.test(x.kind); // "the green ones" was for him because he had asked, not by its words
/** The words learn from the moments as well. What a sentence is weighed by here comes from weights that have never seen it, or the rest would learn to trust the words too much. */
function together(cases, said) {
  const its = (list) => list.filter(alone).map(({ x }) => ({ text: x.text, y: x.forHim ? 1 : 0, w: COUNTS })), without = [0, 1, 2, 3, 4].map((k) => wordWeights([...said, ...its(cases.filter((_, i) => i % 5 !== k))]));
  const rows = [...cases, ...PLAIN].map((c, i) => ({ x: signs(c.x.text, sceneOf(c.x, c.known), c.words || without[i % 5]), y: c.x.forHim ? 1 : 0, w: c.words ? 1 : 0.7 + c.x.harm * 0.3 }));
  return { words: wordWeights([...said, ...its(cases)]), signs: round(regress(rows, { l2: L2, rounds: 400 })), trees: forest(rows) };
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
  PLAIN = ordinary(said);
  const kinds = await whatIsKnown(PLAIN.map((c) => c.x));
  PLAIN.forEach((c, i) => (c.known = kinds[i]));
  const read = (n) => fs.readFileSync(corpus(n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), first = read('addressed.jsonl'), list = [...first, ...read('addressed-more.jsonl')], known = await whatIsKnown(list), cases = list.map((x, i) => ({ x, known: known[i] }));
  const say = (t) => `not for him: ${t.acts} done, ${t.shows} shown of ${t.of}; for him: ${t.silent} missed, ${t.asks} shown of ${t.his}`;
  const other = process.argv.find((a) => /^--try=/.test(a))?.slice(6);
  if (other) { // the weights as they are, on moments from another file
    const them = fs.readFileSync(other, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), what = await whatIsKnown(them), t = tally(them.map((x, i) => ({ x, known: what[i] })), JSON.parse(fs.readFileSync(path.join(__dirname, '../src/main/addressed-weights.json'), 'utf8')));
    if (process.argv.includes('--each')) console.log(t.wrong.sort().join('\n'));
    return void (console.log(say(t)), process.exit(0));
  }
  if (process.argv.includes('--check')) {
    // Each part takes a while, and none needs another.
    const { fork } = require('node:child_process'), part = process.argv.find((a) => /^--part=/.test(a))?.slice(7);
    const splits = [...[0, 1, 2, 3, 4].map((k) => [cases.filter((_, i) => i % 5 !== k), cases.filter((_, i) => i % 5 === k)]), [cases.slice(first.length), cases.slice(0, first.length)], [cases.slice(0, first.length), cases.slice(first.length)]];
    if (part) return void process.send(tally(splits[part][1], together(splits[part][0], said)), () => process.exit(0));
    const done = [], left = splits.map((_, k) => k), next = async () => {
      for (let k; (k = left.shift()) !== undefined; ) done[k] = await new Promise((r) => fork(__filename, ['--check', `--part=${k}`], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }).once('message', r));
    };
    await Promise.all([next(), next(), next(), next()]);
    const sum = done.slice(0, 5).reduce((a, t) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k].concat ? a[k].concat(t[k]) : a[k] + t[k]])));
    if (process.argv.includes('--each')) console.log(sum.wrong.sort().join('\n'));
    console.log(`in five parts, each unseen:  ${say(sum)}\nthe first by the second:     ${say(done[5])}\nthe second by the first:     ${say(done[6])}`);
    process.exit(0);
  }
  const all = together(cases, said);
  // Plain orders from the other collections, which nothing here has learned from, in a quiet room.
  const kept = JSON.parse(fs.readFileSync(corpus('held.json'), 'utf8')), fresh = JSON.parse(fs.readFileSync(corpus('fresh.json'), 'utf8'));
  const orders = [...Object.entries(kept).filter(([k]) => k !== 'lookalikes').flatMap(([, l]) => l), ...fresh.commands, ...JSON.parse(fs.readFileSync(corpus('sense.json'), 'utf8')).held].map(([text]) => ({ text, forHim: true, harm: 1, kind: 'plain', bob: 'awake', front: FRONTS[0], sound: '', call: false, level: 0, tone: 0, overlap: 0 }));
  const could = await whatIsKnown(orders);
  for (const quiet of [20, 90, 1200]) console.log(`plain orders, ${quiet} s after the last: ${say(tally(orders.map((x, i) => ({ x: { ...x, quiet }, known: could[i] })), all))}`);
  console.log(`on what it was made from: ${say(tally(cases, all))}`);
  if (process.argv.includes('--weights')) console.log(Object.entries(all.signs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '));
  fs.writeFileSync(path.join(__dirname, '../src/main/addressed-weights.json'), `${JSON.stringify(all)}\n`);
  process.exit(0);
}
main();
