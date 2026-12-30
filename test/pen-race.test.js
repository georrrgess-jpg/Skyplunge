'use strict';
// The cursor jumps at any moment while he types live, and nobody tells him. Whatever the program's pace and however coarse
// the timers are (on Windows they tick every 15.6 ms), not one letter that stood in the document may be lost by it.
require('./own-home');
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const TICK = 15.6, real = setTimeout;
global.setTimeout = (f, ms = 0, ...rest) => real(f, Math.max(1, Math.ceil((Date.now() + ms) / TICK) * TICK - Date.now()), ...rest);
const { Pen } = require('../src/main/pen/pen');
const { missing, near, remains } = require('../src/main/pen/match');
const { paper, penOn } = require('./pen-paper');
const { round, wrong, onlyAdded, until, BEFORE, AFTER, TEXT } = require('./pen-round');

test('what stood behind his place settles how many of the last letters are his', () => {
  // The last letters he typed there are the ones that stood here before: nothing but his own place tells.
  assert.equal(missing('ket opens', 'ket o and so on', ' and so on', true), 'pens');
  assert.equal(missing('aa', 'a', 'a', true), 'aa');
  assert.equal(missing('aa', 'aa', 'a', true), 'a');
  assert.equal(missing('xy', 'other words', ' and so on', true), null, 'not told by anything');
  // A few letters away, his last words are cut in two by the ones that went astray.
  assert.equal(near('they bring breens', 'ad and more', 'they bring', ' breadens', ' and more', 40), 'ens');
  assert.equal(remains('the market op', 'the market ', 'opens'), 'op');
  assert.equal(remains('the market ', 'the market ', 'opens'), '');
  assert.equal(remains('another place altogether', 'the market ', 'opens'), null);
});

let whole = 0;
const ROUNDS = +process.env.BOB_ROUNDS || 36, FIRST = +process.env.BOB_SEED || 0; // more of them, by hand
describe('the cursor jumps', { concurrency: 12 }, () => {
  for (let seed = FIRST + 1; seed <= FIRST + ROUNDS; seed++) {
    test(`no letter of theirs is lost, round ${seed}`, async () => {
      const r = await round(seed);
      if (r.whole) return void whole++;
      assert.equal(wrong(r), '');
    });
  }
});
test('and nearly always all of it stands there in the end', () => {
  assert.ok(whole >= ROUNDS * 0.9, `${whole} of ${ROUNDS}`);
});

// Then the words before the cursor read as they should, though that is a space of theirs, and his own comes behind it.
test('the cursor goes past a space of theirs while his own is on its way: he looks again, and each is where it belongs', async () => {
  const one = async (k) => {
    const doc = paper({ text: BEFORE + AFTER, slow: [6, 12][k % 2], late: () => 1 + (k * 7) % 30 });
    const pen = penOn(Pen, doc, { seed: k + 5, times: { still: 60, givesUp: 2500, back: 300 } }), { type } = doc.input;
    doc.at = BEFORE.length;
    let jumped = false;
    doc.input.type = async (c) => {
      if (!jumped && c === ' ' && !doc.queue.length && doc.text.length === BEFORE.length + AFTER.length + 24) {
        jumped = doc.stands = true;
        doc.at++;
        setTimeout(() => (doc.stands = false), (k * 13) % 260);
      }
      return type(c);
    };
    const done = pen.write(TEXT, { speed: [900, 2400][(k / 2 | 0) % 2] });
    await done;
    await until(() => !doc.queue.length);
    doc.end();
    assert.equal(doc.text, BEFORE + TEXT + AFTER, `${k}`);
    return jumped;
  };
  let times = 0;
  // On a slow machine it is caught less often, so it goes on until it has been caught often enough. Each round has to be right.
  let k = 0;
  for (; k < 20 || (times <= 12 && k < 80); k += 10) times += (await Promise.all(Array.from({ length: 10 }, (_, i) => one(k + i)))).filter(Boolean).length;
  assert.ok(times > 12, `${times} of ${k}`);
});

// "they" and "talk" begin alike: what he types there next reads as it should, and only what is behind the cursor tells.
test('the cursor goes back over a word, and the next one begins with the same letter: he sees that he is not where he belongs', async () => {
  const one = async ([word, behind, slow, wait]) => {
    const doc = paper({ text: BEFORE + behind, slow, late: () => 1 + (wait % 4) }), pen = penOn(Pen, doc, { seed: wait + 5, times: { still: 60, givesUp: 2500, back: 300 } });
    doc.at = BEFORE.length;
    let error = null;
    const done = pen.write(TEXT, { speed: 2400 }).catch((e) => (error = e));
    await until(() => doc.text.slice(0, doc.at).endsWith(word) || error);
    doc.at -= word.length;
    await done;
    if (doc.slow) await until(() => !doc.queue.length);
    doc.end();
    if (doc.text === BEFORE + TEXT + behind) return;
    assert.ok(error && onlyAdded(doc.text, behind), `he takes it for finished: ${doc.text.slice(BEFORE.length)}`);
  };
  const all = [];
  for (const word of [' they', ' the bakers', ' talk', ' by']) for (const behind of [' ', '', AFTER]) for (const slow of [0, 6]) for (const wait of [0, 7]) all.push([word, behind, slow, wait]);
  await Promise.all(all.map(one));
});
