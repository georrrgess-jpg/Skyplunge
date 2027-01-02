'use strict';
// How much looking it takes Bob to understand a sentence, and to get ready for the first one. Each new ability brings its
// own patterns, and a little from every side made him a third slower once without a single test noticing. What is counted
// here is the work and not the time, so it comes out the same on a busy PC; the one limit in time is held against a fixed
// piece of work on the same PC, and is generous. When one of them is passed, something new looks at every sentence with
// everything it has: let a cheap word decide first, put the pattern behind opened() or Opened, or keep what was found with remembered().
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { remembered, understood, sieve } = require('../src/main/later');
const { opening, Opened, opened } = require('../src/main/opening');
const { Hand } = require('../src/main/hand/hand');
const { everyone } = require('./all-parts');
const { warm } = require('../src/main/talk/warm');

const SAID = ['Open the letter to Ana', 'make the text a bit bigger and then save it', 'What is the weather like in Ottawa tomorrow?', 'set a timer for ten minutes for the eggs',
  'Can you explain how a heat pump works?', 'send Dana the photos from last summer and tell her that I am late', 'no, the other one', 'put Chrome on the left and my notes on the right',
  'Write a short poem about the sea', 'remind me on Friday to call the dentist', 'how much is 20 percent of 80', 'play something calm and turn it down a little',
  'Create a presentation on volcanoes with five slides', 'what did I do yesterday afternoon', 'delete the second one', 'I think the meeting went well, what do you think?'];

/** Counts how often a pattern is held against some words, and which ones have been, while `look` runs. */
async function counted(look) {
  const P = RegExp.prototype, kinds = ['exec', 'test', Symbol.replace, Symbol.match, Symbol.matchAll, Symbol.split], real = kinds.map((k) => P[k]), seen = new Set();
  let looks = 0, inside = false; // replace() and the others ask exec() in their turn
  kinds.forEach((k, i) => {
    P[k] = function (...a) {
      if (inside) return real[i].apply(this, a);
      looks++;
      seen.add(this.source);
      inside = true;
      try { return real[i].apply(this, a); } finally { inside = false; }
    };
  });
  try { await look(); } finally { kinds.forEach((k, i) => { P[k] = real[i]; }); }
  return { looks, signs: [...seen].reduce((n, s) => n + s.length, 0), patterns: seen.size };
}
const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
/** A fixed piece of the same sort of work: what this PC takes for it at the moment. */
function yardstick() {
  const from = cpu();
  for (let i = 0; i < 2000; i++) {
    const words = Array.from({ length: 60 }, (_, k) => `w${(i * 61 + k) % 997}${'aeiou'[k % 5]}(?:s|ed|ing)?`).join('|'), re = new RegExp(`^(?:(?:please|now|${i}) )*(?:${words}) (?:the |a )?(.+?)(?: (?:${words}))?$`, 'i');
    for (let k = 0; k < 40; k++) re.exec(`please w${k}a the letter to somebody w${i}es ${k}`);
  }
  return cpu() - from;
}

test('to understand a sentence, and to be ready for the first, takes no more looking than it may', async (t) => {
  const { talk } = await everyone(t, { budget: 100, real: true });
  const read = (s) => { const { text } = talk.heardAs(s); talk.reading(text); talk.knows(text); };
  const ready = await counted(() => warm(talk, { pause: async () => {} }));
  const first = await counted(() => SAID.forEach((s) => read(`${s} now`)));
  const again = Math.min(...[yardstick(), yardstick()]), from = cpu();
  for (let i = 0; i < 2; i++) SAID.forEach((s) => read(`${s} ${['then', 'today'][i]}`));
  const time = (cpu() - from) / (SAID.length * 2) / again;
  const looks = Math.round(first.looks / SAID.length);
  t.diagnostic(JSON.stringify({ ready, looks, yardstick: Math.round(again), time: time.toFixed(2) }));
  // In version 9.2 it was 1.4 million signs and 51,000 looks; when this was written 1.55 million, 35,000 and 0.75.
  assert.ok(ready.signs < 1.9e6, `${ready.signs} signs of patterns are made ready when he starts`);
  assert.ok(ready.looks < 5e5, `${ready.looks} looks when he starts`);
  assert.ok(looks < 46000, `${looks} looks for one sentence`);
  assert.ok(time < 2.5, `a sentence takes ${time.toFixed(2)} times as long as the fixed piece of work`);
});

test('a pattern that only looks at sentences that can fit finds the same as any other', () => {
  const ways = ['^(?:(?:hey|ok(?:ay)?)[ ,]+)*(?:make|give me) (.+)$', '^ab?c$', '^(?:um+|uh*) ', '^[a-z]+x', "^(?:i'm|you're) ", 'late', '^late|bar', '^(?!no)(?:add|put)\\b', '^(?:\\d+ )?eggs$', '^colou?rs?$',
    '^(?<n>two|three) \\k<n>', '^["“]?so[,.] ', '^(a|b)\\1c$', '^cafés?$', '^\\bput', '^(?:some )?[bc]at$', '^x{2,3}y', '^x{0,2}y', '^(?:a|an|the)? ?note', '^\\w+ing ', '^$', '^(?:)+a', '^(?=pu)p.t', '^s(?:ay|et)?$', '^[^a]b', '^\\s*go', '^.?go', '^\\u0061b'];
  const says = ['hey, ok make tea', 'give me that', 'OKAY make it', 'ac', 'abc', 'abbc', 'um so', 'uh ', 'u ', 'foox', "I'm here", "You're late", 'i am', 'bar', 'late', 'put it', 'putting', 'add', 'no add', '3 eggs', 'eggs', 'Colours', 'color',
    'two two', 'two three', 'so, what', '“so. then', 'aac', 'bbc', 'abc', 'café', 'cafés', 'cafe', 'cat', 'some bat', 'xxy', 'xxxy', 'xxxxy', 'y', 'xy', 'note', 'a note', 'thenote', 'the note', 'going on', '', 'a', 'pat', 's', 'say', 'sets', 'bb', 'ab', ' go', 'ego', 'go', 'Été', '7'];
  for (const way of ways) {
    const plain = new RegExp(way, 'i'), quick = new Opened(way, 'i');
    for (const s of says) {
      assert.deepEqual(quick.exec(s), plain.exec(s), `${way} and "${s}"`);
      assert.equal(quick.test(s), plain.test(s));
      assert.equal(s.replace(quick, '<$&>'), s.replace(plain, '<$&>'));
      assert.deepEqual(s.match(quick), s.match(plain));
      assert.deepEqual(s.split(quick), s.split(plain));
    }
  }
  assert.ok(opening('^(?:add|put) ').whole.has('add') && !opening('^(?:add|put) ').whole.has('take'));
  assert.equal(opening('late'), null, 'what may stand anywhere is always looked for');
  assert.equal(opened('^add (.+)'), opened('^add (.+)'));
});

test('what was found out about some words is kept, and nobody can spoil it for the next one', () => {
  let asked = 0;
  const count = remembered((s) => { asked++; return s ? s.length : undefined; }, 3);
  assert.deepEqual([count('one'), count('one'), count(''), count(''), asked], [3, 3, undefined, undefined, 2]);
  for (const s of ['two', 'three', 'four']) count(s);
  assert.equal(count('one'), 3);
  assert.equal(asked, 6, 'when there are too many it begins again');
  const long = 'word '.repeat(100);
  count(long);
  count(long);
  assert.equal(asked, 7);
  const parts = understood((s) => s.split(' ')), fields = understood((s) => ({ s }));
  parts('a b').push('c');
  fields('a').s = 'b';
  assert.deepEqual([parts('a b'), fields('a')], [['a', 'b'], { s: 'a' }]);
  const fits = sieve([/^a/, /^b/, /c$/, /b/]), at = (s) => [...fits(s)].map(([i]) => i);
  assert.equal(fits('abc').next().value[0], 0, 'the first may be enough');
  assert.deepEqual([at('abc'), at('abc'), at('b'), at('x')], [[0, 2, 3], [0, 2, 3], [1, 3], []]);
});

test('while one sentence is looked at, what is there is gathered once, and afresh for the next', () => {
  let asked = 0;
  const hand = new Hand({ now: () => 1000 });
  const real = hand.gather.bind(hand);
  hand.gather = () => { asked++; return real(); };
  assert.equal(hand.still(() => { hand.all(); hand.all('timer'); return hand.still(() => hand.all().length); }), 0);
  assert.equal(asked, 1);
  assert.throws(() => hand.still(() => { throw new Error('x'); }), /x/);
  hand.all();
  hand.all();
  assert.equal(asked, 3, 'outside of it nothing is held');
});

test('Chromium knows the settings with which the patterns are made ready, and they come first', () => {
  const main = path.join(__dirname, '../src/main');
  const r = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(path.join(main, 'pattern-flags.js'))}); console.log(/^(a+)b$/.exec('aab')[1])`], { encoding: 'utf8' });
  assert.deepEqual([r.stdout.trim(), r.stderr], ['aa', '']);
  assert.match(/require\(([^)]+)\)/.exec(fs.readFileSync(path.join(main, 'main.js'), 'utf8'))[1], /pattern-flags/);
});
