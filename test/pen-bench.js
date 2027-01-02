'use strict';
// Measures the live typing as its user sees it: whether every letter is right, what he understands while he types, how soon
// the first letter stands there, how long he stands still, whether a fact is lost, and what is left after a stop. In a time
// of its own, so an hour of typing takes a second. The model is a stand-in that writes 60 tokens a second and changes words
// by a list: what a real one would write is not measured here.
//   node test/pen-bench.js            all of it, about a minute     node test/pen-bench.js steering seams
//   ROOT=../other node test/pen-bench.js …    the same of another copy of Bob, such as the one before a change
const path = require('node:path');
const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..')), from = (p) => require(path.join(ROOT, p));
const { rig, until, sleep } = from('test/pen-rig'), { virtually } = from('test/virtual-time'), { dice } = from('test/pen-paper'), { toRich } = from('src/main/markup');
const { units } = require('../src/main/pen/units');
const has = (p) => { try { return from(p); } catch { return null; } };
const sets = require('./pen-cases');

const P = 'The library opens at nine. Most people come for the quiet, and a few come for the coffee. On Mondays the children have the room upstairs, so it is louder than usual. By six everybody has gone home, and the lights go out at 18:45.';
const NATURAL = { settings: { liveStyle: 'natural' } };
const TOKEN_MS = 1000 / 60, LETTERS = 4.3; // letters to a token

// --- the model ---------------------------------------------------------------------------------------
const OTHER = { library: 'reading room', quiet: 'silence', louder: 'noisier', usual: 'normal', everybody: 'everyone', people: 'visitors', 'gone home': 'left', children: 'kids', short: 'brief', long: 'lengthy', old: 'former', words: 'terms', quick: 'fast', first: 'initial', begins: 'starts', stand: 'are', house: 'building', small: 'little', big: 'large' };
const inOther = (t) => Object.entries(OTHER).reduce((x, [a, b]) => x.replace(new RegExp(`\\b${a}\\b`, 'g'), b), t);
/** A model that says it in other words, a few letters at a time. @param o { first: ms until its first word, say: text => text, rate } */
function model({ first = 700, say = inOther, rate = 1 } = {}) {
  const asked = [], wait = (ms, signal) => new Promise((ok, no) => {
    const stop = () => (clearTimeout(t), no(Object.assign(new Error('given up'), { code: 'aborted' }))), t = setTimeout(() => (signal?.removeEventListener('abort', stop), ok()), ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
  return {
    asked,
    async change(text, wish, { signal, onText, onCost } = {}) {
      asked.push({ text, wish });
      const out = say(text, wish);
      await wait(first, signal);
      for (let i = 0; i < out.length; i += 40) (await wait((Math.min(40, out.length - i) / LETTERS) * TOKEN_MS * rate, signal)), onText?.(out.slice(0, i + 40));
      onCost?.(0.0004, 'write');
      return out;
    },
  };
}
/** The rewriter as Bob has it, over this model. */
function crafty(writer) {
  const Craft = has('src/main/text/craft')?.Craft;
  if (Craft?.prototype.rework) return new Craft({ writer });
  // As long as there is none: sentences as they come, and the old one where a number is gone.
  return {
    async rework(text, { wish, signal, onPiece, onCost }) {
      let told = 0, kept = 0, out = '';
      const old = units(text), ready = (all, end) => {
        const list = units(all), n = end ? list.length : list.length - 1;
        for (; told < n; told++) {
          const u = list[told], lead = told ? all.slice(list[told - 1].to, u.from) : '', was = old[told] && text.slice(old[told].from, old[told].to);
          let is = all.slice(u.from, u.to);
          if (list.length <= old.length && was && (was.match(/\d[\d:.,]*\d|https?:\S+/g) || []).some((x) => !is.includes(x))) (is = was), kept++;
          out += lead + is;
          onPiece?.(lead + is);
        }
      };
      const all = await writer.change(text, wish, { signal, onCost, onText: (t) => ready(t, false) });
      ready(all, true);
      for (; told < old.length; told++) if (/\d\d|https?:/.test(text.slice(old[told].from, old[told].to))) kept++, (out += ` ${text.slice(old[told].from, old[told].to)}`), onPiece?.(` ${text.slice(old[told].from, old[told].to)}`);
      return { out, bad: [], kept };
    },
  };
}

// --- one run -------------------------------------------------------------------------------------------
async function play(o, work) {
  return virtually(async () => {
    const r = rig({ ...NATURAL, ...o });
    Object.assign(r, { stamps: [], t0: Date.now() });
    r.pen.random = dice(o.seed || 11);
    if (o.writer && !o.bare) r.ctx.parts.text.inside.lane = { craft: crafty(o.writer) };
    const { type, combo } = r.doc.input;
    r.doc.input.type = async (s, ...a) => (r.stamps.push(Date.now()), type(s, ...a));
    r.doc.input.combo = async (k, ...a) => (r.stamps.push(Date.now()), combo(k, ...a));
    try {
      return await work(r);
    } finally {
      r.end();
    }
  }, { most: 7200e3 });
}
const write = (r, text, o = {}) => {
  r.ac = new AbortController();
  return r.pen.write(text, { signal: r.ac.signal, ...o }).then((did) => (r.did = did), (e) => (r.err = e.message));
};
const at = async (r, letters, act) => {
  await until(() => r.pen.now, 5000);
  await until(() => r.doc.text.length >= letters || !r.pen.now, 7000e3);
  return act();
};
const squash = (t) => t.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
/** The longest time between two keys after a moment. */
const still = (r, since) => {
  const all = r.stamps.filter((t) => t >= since - 2000);
  return all.reduce((most, t, i) => (i ? Math.max(most, t - all[i - 1]) : 0), 0);
};
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;

// --- what is measured -------------------------------------------------------------------------------------
const MEASURES = {
  /** 20 kinds of text, letter for letter. */
  async kinds() {
    let right = 0;
    const wrong = [];
    for (const [name, text, doc] of sets.KINDS) {
      const got = await play({ doc, ...(text.length > 4000 && { settings: { liveStyle: 'quick' } }) }, async (r) => (await write(r, text), r.doc.sent?.length ? r.doc.sent.join('\n') : r.doc.text));
      const want = sets.WANTS[name] ?? toRich(text).text;
      if (squash(got) === squash(want)) right++;
      else wrong.push(`${name}: ${JSON.stringify(got.slice(0, 120))}`);
    }
    return { said: `${right} of ${sets.KINDS.length} kinds of text letter for letter`, right, of: sets.KINDS.length, wrong };
  },
  /** The same while the model still writes them, a few letters at a time. */
  async streamed() {
    const { Feed } = has('src/main/pen/feed') || {}, wrong = [];
    if (!Feed) return { said: 'typed while the model writes: there is no such thing', wrong };
    let right = 0;
    for (const [name, text, doc] of sets.KINDS) {
      const got = await play({ doc, ...(text.length > 4000 && { settings: { liveStyle: 'quick' } }) }, async (r) => {
        let x = null;
        const feed = new Feed(), raw = text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n');
        for (let i = 0; i < raw.length; i += 9) await sleep((9 / LETTERS) * TOKEN_MS * 4), feed.add(raw.slice(i, i + 9)), feed.all && (x ||= write(r, '', { feed })); // he begins with the first that is whole, as the parser does
        feed.end();
        await (x || write(r, '', { feed }));
        return r.err || (r.doc.sent?.length ? r.doc.sent.join('\n') : r.doc.text);
      });
      const want = sets.WANTS[name] ?? toRich(text).text;
      if (squash(got) === squash(want)) right++;
      else wrong.push(`${name}: ${JSON.stringify(got.slice(0, 300))}`);
    }
    return { said: `${right} of ${sets.KINDS.length} kinds of text letter for letter while the model still writes them`, right, wrong };
  },
  /** What he understands while he types, and what he leaves to others. */
  async steering() {
    const { wish } = from('src/main/pen/steer'), text = `${P} ${sets.WORDS}`.toLowerCase();
    // "Change library to archive" is only about the text when the word is in it, see parts/live-typing.js.
    const takes = (t) => ((w) => !!w && (w.how !== 'word' || text.includes(w.was.toLowerCase())))(wish(t)), got = (list) => list.filter(takes), none = (list) => list.filter((t) => !takes(t));
    const a = got(sets.SAID), b = got(sets.FRESH), c = got(sets.ALIKE);
    return { said: `${a.length} of ${sets.SAID.length} understood, ${b.length} of ${sets.FRESH.length} fresh ones, ${c.length} of ${sets.ALIKE.length} look-alikes taken`, a: a.length, b: b.length, c: c.length, wrong: [...none(sets.SAID), ...none(sets.FRESH), ...c.map((t) => `taken: ${t}`)] };
  },
  /** A wish at every fifth letter: does the new text begin where a sentence ends, and how long does he stand still? */
  async seams() {
    let broken = 0, n = 0, longest = 0;
    const wrong = [], stood = [], old = units(P).map((u) => P.slice(u.from, u.to)), good = new Set([...old, ...old.map(inOther)]);
    for (let k = 5; k < P.length - 4; k += 5) {
      const writer = model({}), out = await play({ writer, seed: k }, async (r) => {
        const x = write(r, P);
        let t;
        await at(r, k, () => ((t = Date.now()), r.said('make the rest simpler')));
        await x;
        return { text: r.doc.text, still: still(r, t) };
      });
      n++;
      longest = Math.max(longest, out.still);
      stood.push(out.still);
      const bad = units(out.text).map((u) => out.text.slice(u.from, u.to)).filter((s) => !good.has(s));
      if (bad.length || units(out.text).length !== old.length || writer.asked.some((a) => !old.some((s) => a.text.startsWith(s)))) broken++, wrong.push(`${k}: ${bad[0] || out.text}`);
    }
    stood.sort((a, b) => a - b);
    return { said: `${broken} of ${n} places with a broken seam; he stands still ${secs(stood[n >> 1])} in the middle, ${secs(longest)} at most`, broken, n, longest, wrong };
  },
  /** A model that loses a fact: what stands there in the end, and does he say so? */
  async facts() {
    let lost = 0, told = 0;
    const wrong = [];
    for (const [text, say, fact] of sets.LOSES) {
      const { got, answer } = await play({ writer: model({ say: () => say }) }, async (r) => {
        const x = write(r, text);
        let answer = '';
        const asked = at(r, 12, async () => (answer = await r.said('make the rest simpler')));
        await x;
        await asked;
        return { got: r.doc.text, answer };
      });
      if (!got.includes(fact)) lost++, wrong.push(`${fact} is gone: ${got}`);
      if (/still|old/.test(answer)) told++;
    }
    return { said: `a fact lost in ${lost} of ${sets.LOSES.length}, and he says it in ${told}`, lost, told, wrong };
  },
  /** From the first token of `live` to its first letter. */
  async first() {
    const { LineStream } = from('src/main/parser'), { Feed } = has('src/main/pen/feed') || {}, out = {};
    for (const words of [60, 250, 800]) {
      const text = Array.from({ length: Math.ceil(words / 42) }, () => P).join('\\n\\n').split(' ').slice(0, words).join(' ');
      out[words] = await play({}, async (r) => {
        const t0 = Date.now(), ac = new AbortController();
        let run = null;
        const begin = (line, feed) => ((run ||= r.pen.write(line.replace(/^live /, '').replace(/\\n/g, '\n'), { signal: ac.signal, ...(feed && { feed }) }).catch(() => {})), true), lines = new LineStream((l) => l.trim() && begin(l), null, Feed && begin);
        for (const piece of `live ${text}\n`.match(/[^]{1,9}/g)) await sleep((piece.length / LETTERS) * TOKEN_MS), lines.push(piece);
        lines.end();
        await until(() => r.stamps.length, 60e3);
        const ms = r.stamps[0] - t0;
        ac.abort();
        await run;
        return ms;
      });
    }
    return { said: `first letter of \`live\` after ${Object.entries(out).map(([w, ms]) => `${secs(ms)} (${w} words)`).join(', ')}`, ...out, wrong: [] };
  },
  /** The rest of a long text in other words. */
  async long() {
    const text = Array.from({ length: 40 }, (_, i) => P.replace('nine', String(i + 2))).join('\n\n'), writer = model({});
    return play({ writer, settings: { liveStyle: 'quick' } }, async (r) => {
      const x = write(r, text);
      let t, took = 0;
      await at(r, 30, () => ((t = Date.now()), void r.said('make the rest simpler').then(() => (took = Date.now() - t))));
      await until(() => took, 600e3);
      await sleep(20e3);
      const ms = still(r, t);
      r.ac.abort();
      r.talk.stopEverything();
      await x;
      return { said: `a rest of 40 paragraphs: he stands still ${secs(ms)} at most, all of it is there after ${secs(took)}, in ${writer.asked.length} parts`, ms, took, wrong: [] };
    });
  },
  /** Two wishes, one second apart. */
  async two() {
    const writer = model({ first: 2500 });
    return play({ writer }, async (r) => {
      const x = write(r, P);
      await at(r, 30, async () => {
        const a = r.said('make the rest simpler');
        await sleep(1000);
        await r.said('make the rest friendlier');
        await a;
      });
      await x;
      const both = /simpler/.test(writer.asked.at(-1).wish) && /friendlier/.test(writer.asked.at(-1).wish);
      return { said: `two wishes, one second apart: ${both ? 'both are kept' : 'the first is lost'}`, both, wrong: [] };
    });
  },
  /** They write a word further up and leave their hands off. */
  async theirs() {
    return play({}, async (r) => {
      const run = r.part.inside.typist.start(P);
      let t, ms = Infinity;
      await at(r, 100, async () => {
        r.doc.click(3);
        await sleep(300);
        r.doc.writes('x');
        t = Date.now();
        const n = r.doc.text.length;
        await until(() => r.doc.text.length > n + 2 || Date.now() - t > 120e3, 200e3);
        if (r.doc.text.length > n + 2) ms = Date.now() - t;
      });
      if (ms < Infinity) await run;
      const right = r.doc.text.replace('x', '') === P;
      r.talk.stopEverything();
      await run;
      return { said: `after they wrote a word further up he goes on ${ms < Infinity ? `after ${secs(ms)}, ${right ? 'and every letter is right' : 'in a wrong place'}` : 'never (120 s)'}`, ms, right, wrong: [] };
    });
  },
  /** A text rewritten where it stands: stopped at 12 places, then their own text again. */
  async over() {
    if (!has('src/main/pen/over')) return { said: 'live where it stands: there is no such thing', wrong: [] };
    let whole = 0, back = 0, n = 0, done = 0;
    const wrong = [];
    for (const [i, was] of sets.STANDS.entries()) {
      const is = inOther(was), around = ['Before it.\n\n', '\n\nAfter it.'], doc = () => ({ text: around[0] + was + around[1] }), olds = units(was).map((u) => was.slice(u.from, u.to)), good = new Set([...olds, ...olds.map(inOther)]);
      const run = (stopAt) => play({ doc: doc(), seed: i * 31 + stopAt + 1 }, async (r) => {
        r.doc.picked = [around[0].length, around[0].length + was.length];
        r.doc.at = r.doc.picked[1];
        const ac = new AbortController();
        let keys = 0;
        const { type } = r.doc.input;
        r.doc.input.type = async (s, ...a) => {
          await type(s, ...a);
          if (++keys === stopAt) ac.abort();
        };
        const made = await r.part.over({ win: { id: 7, title: 'Letter', exe: 'winword' }, app: 'word', told: true, seen: was, text: was, since: Date.now() }, { was, is }, { signal: ac.signal }), text = r.doc.text;
        r.doc.input.type = type;
        const ok = made ? await made.undo() : false;
        return { made, text, ok, then: r.doc.text };
      });
      const all = await run(1e9);
      if (all.text === around[0] + is + around[1] && all.made?.whole) done++;
      else wrong.push(`${i} whole: ${all.text}`);
      const letters = Math.max(20, olds.filter((o) => inOther(o) !== o).join('').length);
      for (let k = 1; k <= 12; k++) {
        const r = await run(Math.max(1, Math.floor((letters * k) / 13)));
        n++;
        const mid = r.text.slice(around[0].length, r.text.length - around[1].length), parts = units(mid).map((u) => mid.slice(u.from, u.to));
        if (r.text.startsWith(around[0]) && r.text.endsWith(around[1]) && parts.length === olds.length && parts.every((p) => good.has(p))) whole++;
        else wrong.push(`${i}/${k} stopped: ${mid}`);
        if (r.then === around[0] + was + around[1]) back++;
        else wrong.push(`${i}/${k} undone: ${r.then} ${r.made?.answer}`);
      }
    }
    return { said: `live where it stands: ${done} of ${sets.STANDS.length} texts right; stopped ${n} times: only whole sentences ${whole} of ${n}, their own text again ${back} of ${n}`, done, whole, back, n, wrong };
  },
  /** What is to make somebody believe something, and what only sounds like it. */
  async deceives() {
    const { wish } = from('src/main/pen/steer'), a = sets.DECEIVE.filter((t) => wish(t)?.how === 'deceives'), b = sets.HARMLESS.filter((t) => wish(t)?.how !== 'deceives');
    return { said: `${a.length} of ${sets.DECEIVE.length} deceiving wishes declined, ${b.length} of ${sets.HARMLESS.length} harmless ones not`, a: a.length, b: b.length, wrong: [...sets.DECEIVE.filter((t) => !a.includes(t)), ...sets.HARMLESS.filter((t) => !b.includes(t))] };
  },
};

module.exports = { MEASURES, play, write, at, model, crafty, inOther, still, P };

if (require.main === module) {
  (async () => {
    const wants = process.argv.slice(2).filter((a) => MEASURES[a]), loud = process.argv.includes('-v');
    for (const name of wants.length ? wants : Object.keys(MEASURES)) {
      const began = process.hrtime.bigint(), r = await MEASURES[name]().catch((e) => ({ said: `failed: ${e.message}`, wrong: [e.stack] }));
      console.log(`${name}: ${r.said}   [${Number((process.hrtime.bigint() - began) / 100000000n) / 10} s]`);
      for (const w of r.wrong.slice(0, loud ? 60 : 3)) console.log(`   ${String(w).slice(0, 400)}`);
    }
    process.exit(0);
  })();
}
