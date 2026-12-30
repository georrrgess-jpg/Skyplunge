'use strict';
// How often he cuts somebody off, and how long he keeps them waiting. Four hundred things that people say
// (turns-said.js), with their pauses, go through the real turns.js, listen.js and session.js in made-up time; what
// writes them down and the model are stand-ins, and no network is used. How a voice sounds where it stops is drawn
// from what was measured on recordings (turns-ends.js). Whoever says things of one kind is one person, one after the other.
//   node test/turns-bench.js [folder of another version of Bob] [--unseen | --all | --fresh] [--live] [--each] [--kind=lists]
const path = require('node:path');
const { mock } = require('node:test');
const args = process.argv.slice(2), has = (f) => args.includes(f);
const ROOT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
const said = has('--fresh') ? () => require('./turns-fresh').said : require('./turns-said').said;
const ENDS = require('./turns-ends');

const BLOCK = 32, SYLLABLE = 170;
const MOST_MS = 55e3; // of real time
const TAKES = 300; // ms until a piece is written down
const LAG = 200, OFFICIAL = 450; // the other way: words trail the voice, and the finished ones come after the turn
const real = setImmediate, turnOf = () => new Promise((r) => real(r));
const vowels = (w) => Math.max(1, (w.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').replace(/([^l])e$/, '$1').match(/[aeiouy]+/g) || []).length);
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pcm = (on) => {
  const b = new Int16Array(768);
  if (on) for (let i = 0; i < b.length; i++) b[i] = Math.sin(i / 6) * 6000;
  return new Uint8Array(b.buffer);
};
const LOUD = pcm(true), QUIET = pcm(false), EMPTY = new Float32Array(768);

/** Where the words and the pauses are, in ms. */
function lay({ parts, rate }) {
  const words = [], stops = [];
  let at = 0;
  for (const p of parts) {
    if (typeof p === 'number') (stops.push([at, at + p]), (at += p));
    else for (const w of p.split(' ')) (words.push({ word: w, from: at, to: at + (vowels(w) * SYLLABLE) / rate }), (at = words.at(-1).to));
  }
  return { words, stops, end: at };
}

async function person(list, { live, Turns, rig }) {
  const after = [], b = rig({ after: (f) => after.push(f) }, { budget: 1e6 }), { talk, agent } = b, { stt } = talk;
  const NAMES = /^(chrome|spotify|word|excel|slack|photoshop|calculator|maps|mail|notes|settings|browser)$/i;
  b.apps.find = (n) => (NAMES.test(n) ? { name: n } : null);
  // The model takes a while, and whatever is said meanwhile interrupts it.
  agent.turn = () => new Promise((done) => {
    agent.inbox.splice(0);
    const { signal } = (agent.ctl = new AbortController()), timer = setTimeout(() => done(true), 1200);
    signal.addEventListener('abort', () => (clearTimeout(timer), done(false)));
  });
  const { create } = agent.socket;
  agent.socket.create = async (body, o) => {
    if (o.aside) await new Promise((r) => setTimeout(r, 900));
    return create.call(agent.socket, body, o);
  };
  await talk.start();
  for (const k of ['commit', 'discard']) delete stt[k];
  let now = null, n = 0;
  const rand = random(7 + list.length);
  // What is written down of a piece in the middle has any sign behind it, or none.
  const written = (words, last) => {
    if (!words.length) return '';
    let t = words.map((w) => w.word).join(' ');
    t = t[0].toUpperCase() + t.slice(1);
    const r = rand();
    return last || /[?]$/.test(t) ? (/[.?!]$/.test(t) || r > 0.93 ? t : `${t}.`) : r < 0.5 ? `${t}.` : r < 0.6 ? `${t}...` : r < 0.7 ? `${t},` : t;
  };
  const take = (until) => {
    const got = now.left.filter((w) => w.to <= until);
    now.left = now.left.filter((w) => w.to > until);
    return written(got, !now.left.length);
  };
  const line = (x, commit) => (x.ws = { readyState: 1, close() {}, terminate() {}, send: (m) => JSON.parse(m).type === 'input_audio_buffer.commit' && commit() });
  stt.thrifty = () => !live;
  if (live) stt.lively = () => true;
  const say = 'conversation.item.input_audio_transcription.';
  line(stt.pieces, () => {
    const id = `p${++n}`, transcript = take(Date.now() - now.begin);
    setTimeout(() => stt.pieces.onEvent({ type: `${say}completed`, item_id: id, transcript }), TAKES);
  });
  let turn = null;
  line(stt, () => {
    const mine = turn, transcript = written(mine.words, !now.words.some((w) => w.from >= Date.now() - now.begin - 40));
    mine.over = true;
    setTimeout(() => stt.onEvent({ type: `${say}completed`, item_id: mine.id, transcript }), OFFICIAL);
  });
  stt.start = async () => {};
  const deeds = [], { submit } = talk;
  talk.submit = function (text, how = {}) {
    if (how.spoken && !how.whole) deeds.push({ at: Date.now(), text });
    return submit.call(this, text, how);
  };
  const asks = [], { done } = talk;
  let why = [];
  if (done) talk.done = function (what) {
    const r = done.call(this, what);
    why.push(`${r.why} ${r.wait}`);
    return r;
  };
  talk.on('caption', (c) => c.kind === 'ask' && c.text && asks.push({ at: Date.now(), text: c.text }));

  let how = null, voice;
  const turns = new Turns({
    start: () => {
      voice = undefined;
      turn = { id: `l${++n}`, words: [] };
      talk.speechStart();
    },
    audio: (block, heard) => {
      if (heard !== undefined && heard !== voice) talk.voiced((voice = heard));
      talk.audio(block === LOUD || block === QUIET ? block : QUIET);
    },
    end: (valid, quiet) => {
      if (quiet !== undefined) talk.sounded?.({ quiet, ...how() });
      talk.speechEnd(valid);
      turn = null;
    },
    stirs: () => talk.stirs?.(),
  });
  const out = [];
  for (const u of list) {
    if (performance.now() > MOST_MS) throw new Error('This takes too long. Something does not come to an end.');
    // Whoever is asked something says yes to that, and not to whatever he did before.
    const { words, stops, end } = lay(u), pool = ENDS[u.unseen ? 'unseen' : 'tuned'], begin = Date.now();
    now = { words, left: [...words], begin };
    if (u.asked) talk.asked = true;
    how = () => {
      const at = Date.now() - begin, done = !words.some((w) => w.from > at - 200), from = !done || u.open ? pool.on : /\?$/.test(u.whole) ? pool.asks : pool.done;
      const [sinks, bends, fades, held] = from[Math.floor(rand() * from.length)];
      return { sinks, bends, fades, held };
    };
    if (has('--trace')) console.error(u.whole);
    why = [];
    const first = deeds.length, asked = asks.length;
    let spoken = 0; // words handed out as they are said
    for (let at = 0, quiet = 0; at < end + (u.open ? 6000 : 4500); at += BLOCK) {
      const mid = at + BLOCK / 2, on = words.some((w) => w.from <= mid && w.to > mid) && !stops.some(([a, z]) => a <= mid && z > mid);
      quiet = on ? 0 : quiet + 1;
      for (; spoken < words.length && words[spoken].to <= at + BLOCK; spoken++) if (turn && stt.now && !stt.now.thrifty) {
        const mine = turn, w = words[spoken];
        mine.words.push(w);
        now.left = now.left.filter((x) => x !== w);
        setTimeout(() => stt.onEvent({ type: `${say}delta`, item_id: mine.id, delta: (mine.any ? ' ' : ((mine.any = true), '')) + w.word + (w === words.at(-1) && !/\?$/.test(w.word) ? '.' : '') }), LAG);
      }
      mock.timers.tick(BLOCK / 2);
      await turnOf();
      turns.hear(on ? LOUD : QUIET, on ? 0.92 : [0.8, 0.45][quiet - 1] ?? 0.04, false, on ? 0.1 : 0.002);
      mock.timers.tick(BLOCK / 2);
      await turnOf();
      if (deeds.length > first && at > end + 1500 && !agent.running && !(talk.busy > 0) && !talk.held) break;
    }
    const mine = deeds.slice(first), over = begin + end, early = mine.filter((d) => d.at < over - BLOCK), late = mine.filter((d) => d.at >= over - BLOCK);
    const whole = (t) => [words[0], words.at(-1)].every((w) => t.toLowerCase().includes(w.word.toLowerCase().replace(/[.?!]$/, '')));
    out.push({ ...u, why, cut: early.length, taken: early.length > 0 && whole(talk.sent?.text || late.at(-1)?.text || ''), wait: late.length ? late[0].at - over : null, asks: asks.slice(asked).map((a) => a.text), deeds: mine.map((d) => `${d.at - over}: ${d.text}`) });
    if (agent.running) agent.halt();
    talk.answering?.abort();
    // A while until the next.
    for (let i = 0; i < 190; i++) {
      turns.hear(QUIET, 0.02, false, 0.001);
      if (i % 6 === 0) mock.timers.tick(BLOCK * 6), await turnOf();
    }
    Object.assign(talk, { asked: false, early: [], last: null });
  }
  after.forEach((f) => f());
  return out;
}

async function run({ live, unseen }) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1.7e12 });
  const { rig } = require(path.join(ROOT, 'test/rig')), { Turns } = await import(path.join(ROOT, 'src/renderer/turns.js'));
  const only = args.find((a) => a.startsWith('--kind='))?.slice(7), all = said().filter((u) => !only || u.kind.includes(only)).filter((u) => (unseen === null ? true : u.unseen === unseen)), out = [];
  for (const kind of new Set(all.map((u) => u.kind))) {
    mock.timers.tick(60e3);
    out.push(...(await person(all.filter((u) => u.kind === kind), { live, Turns, rig })));
  }
  mock.timers.reset();
  return out;
}

const at = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))] : NaN);
const VAIN = 900; // ms after they were done
function table(out) {
  const kinds = [...new Set(out.map((u) => u.kind))].filter((k) => !['never finished', 'not for him'].includes(k)), sum = out.filter((u) => kinds.includes(u.kind));
  const row = (name, l) => {
    const waits = l.map((u) => u.wait).filter((w) => w !== null);
    const cut = l.filter((u) => u.cut).length;
    return `${name.padEnd(24)}${[l.length, cut, `${((cut / l.length) * 100).toFixed(0)}%`, l.filter((u) => u.taken).length, waits.filter((w) => w > VAIN).length, Math.round(at(waits, 0.5)), Math.round(at(waits, 0.95))].map((x) => String(x).padStart(9)).join('')}`;
  };
  console.log(`${''.padEnd(24)}${['said', 'cut off', '', 'mended', 'in vain', 'usual ms', '95% ms'].map((x) => x.padStart(9)).join('')}`);
  for (const k of kinds) console.log(row(k, out.filter((u) => u.kind === k)));
  console.log(row('all', sum));
  const open = out.filter((u) => u.open), others = out.filter((u) => u.others);
  if (open.length) console.log(`never finished: ${open.length}, of which he asked for the rest: ${open.filter((u) => u.asks.length).length}, went off with half of it: ${open.filter((u) => u.deeds.length).length}`);
  if (others.length) console.log(`not for him: ${others.length}, passed over without the model: ${others.filter((u) => !u.deeds.length).length}`);
}

if (require.main === module) run({ live: has('--live'), unseen: has('--all') ? null : has('--unseen') || has('--fresh') }).then((out) => {
  console.log(`${ROOT}\n${has('--live') ? 'live words' : 'the thrifty way'}, ${has('--unseen') || has('--fresh') ? 'what was kept away' : 'what it was tuned on'}`);
  if (has('--each')) for (const u of out) console.log(`${u.kind.slice(0, 12).padEnd(13)}${u.cut ? 'CUT ' : '    '}${u.parts.map((p) => (typeof p === 'number' ? `<${p}>` : p)).join(' ')}\n                 ${u.deeds.join('\n                 ')}  (${u.why.join(', ')})${u.asks.length ? `  ASKS ${u.asks.join(' / ')}` : ''}`);
  table(out);
  if (has('--trace')) console.error(`${Math.round(process.memoryUsage().rss / 1e6)} MB, ${Math.round(performance.now() / 1000)} s`);
  process.exit(0);
}, (e) => (console.error(e), process.exit(1)));
module.exports = { run, said };
