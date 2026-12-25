'use strict';
// Bob stays light: no part is asked twice about the same words, and what may never be needed is not made while he starts.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { rig } = require('./rig');
const ROOT = path.join(__dirname, '..');

test('while a sentence is made out, each part is asked about the same words only once', async (t) => {
  const { talk } = rig(t);
  await talk.start();
  const asked = new Map();
  talk.use({ match: (text, about) => {
    const id = `${text}|${!!about.brief}`;
    asked.set(id, (asked.get(id) || 0) + 1);
    return null;
  } });
  for (const say of ['make the title of this document bold and centre it', 'open the letter from Anna and then print it', 'who won the game last night']) {
    asked.clear();
    talk.stt.patience(say);
    assert.ok(asked.size > 0);
    assert.deepEqual([...asked].filter(([, n]) => n > 1), [], say);
    asked.clear();
    talk.knownAs(say);
    assert.deepEqual([...asked].filter(([, n]) => n > 1), [], say);
  }
});

test('what was found out about a sentence is not kept for the next time', async (t) => {
  const { talk } = rig(t);
  await talk.start();
  let there = false;
  talk.use({ match: (text) => (there && text === 'water the plants' ? { care: 'now', run: async () => true } : null) });
  assert.equal(talk.knows('water the plants'), false);
  there = true;
  assert.equal(talk.knows('water the plants'), true);
  assert.equal(talk.knownAs('water the plants'), 'now');
  // Also when making it out went wrong half way.
  talk.use({ order: 1, match: (text) => { if (text === 'oops') throw new Error('no'); return null; } });
  assert.throws(() => talk.knows('oops'));
  assert.equal(talk.weighed, null);
});

test('patterns, lists of words and languages are made when they are first needed, not while he starts', () => {
  const count = (code) => Number(execFileSync(process.execPath, ['-e', `
    let n = 0; const Was = RegExp;
    globalThis.RegExp = class extends Was { constructor(...a) { super(...a); n++; } };
    for (const k of ['Collator', 'Segmenter', 'DisplayNames', 'DateTimeFormat']) { const I = Intl[k]; Intl[k] = class extends I { constructor(...a) { super(...a); n += 1000; } }; }
    ${code}
    console.log(n); process.exit(0);`], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').pop());
  const load = (f) => count(`require('./src/main/${f}');`);
  assert.ok(load('phrases') < 100, 'the phrases'); // more than a thousand of them
  for (const f of ['undo/pick', 'pen/slips', 'spoken', 'session']) assert.ok(load(f) < 1000, f);
  assert.equal(count(`const words = require('./src/main/memory/words'); const { stem } = words; let asked = 0; words.stem = (w) => (asked++, stem(w)); const { kinOf } = require('./src/main/library/synonyms'); const early = asked; n = kinOf(stem('landlord')).length ? early : 1e6;`), 0);
});

test('a time is looked for only where the last word could end one', () => {
  const { pull } = require('../src/main/tasks/when'), was = RegExp.prototype.exec;
  const tries = (text) => {
    let n = 0;
    RegExp.prototype.exec = function (...a) { n++; return was.apply(this, a); };
    try { pull(text, { ends: 'back' }); n = 0; pull(`again ${text}`, { ends: 'back' }); } finally { RegExp.prototype.exec = was; }
    return n;
  };
  assert.ok(tries('make the title of this document bold') < 45);
  assert.ok(tries('find the letter from Anna') < 45);
  const now = new Date(2026, 11, 25, 10).getTime();
  for (const [said, rest] of [['call mum at 5pm', 'call mum'], ['call mum at five o’clock'.replace('’', "'"), 'call mum'], ['wake me at 20 to 8', 'wake me'], ['call mum in 2 hrs', 'call mum'], ['call mum on the 1st', 'call mum'], ['call mum at noon', 'call mum'], ['call mum at 5 p.m.', 'call mum']]) assert.equal(pull(said, { now, ends: 'back' }).rest, rest, said);
});

test('a pattern is put together once, not again with every word they say', () => {
  const made = Number(execFileSync(process.execPath, ['-e', `
    let n = 0; const Was = RegExp;
    globalThis.RegExp = class extends Was { constructor(...a) { super(...a); n++; } };
    const { past } = require('./src/main/rewind/times'), agenda = require('./src/main/connect/agenda');
    const on = { recentEvent: () => false, now: () => Date.now(), calendars: () => [], known: () => [] };
    const hear = (t) => { past(t); agenda.meant(on, t); };
    hear('make the title'); n = 0;
    hear('make the title of this document'); console.log(n); process.exit(0);`], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').pop());
  assert.ok(made < 10, `${made} patterns for one sentence`);
  const { rx, rxi, exactly } = require('../src/main/patterns'), A = '(?:a|b)', at = () => rx`^${A}\\d$`;
  assert.equal(at(), at());
  assert.ok(at().test('a1') && !at().test('A1') && rxi`^${A}$`.test('B') && !exactly`${A}|c`.test('ab') && exactly`${A}|c`.test('C'));
});

test('nothing goes into the installer that no page of his can use', () => {
  const { files } = require('../package.json').build;
  assert.ok(files.includes('node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm'));
  assert.ok(!files.some((f) => /pdfjs-dist\/(?:\{[^}]*wasm|wasm\/?\*)/.test(f)), 'the copies for browsers without WebAssembly, and the engine for programs in papers');
});
