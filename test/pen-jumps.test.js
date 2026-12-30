'use strict';
// The cursor jumps while he types live: the rounds of pen-race.test.js in time that passes by itself, so that each of them goes
// the same way every time. First those in which a letter was lost or a sentence stood twice until 8.3, by what went wrong in them,
// and then a good many others. More of them by hand: BOB_ROUNDS=5000 BOB_SEED=20000.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Pen } = require('../src/main/pen/pen');
const { bitten } = require('../src/main/pen/match');
const { told } = require('../src/main/pen/typist');
const { paper, penOn, dice } = require('./pen-paper');
const { round, wrong, until, sleep, BEFORE, AFTER, TEXT, LINES } = require('./pen-round');
const { virtually } = require('./virtual-time');

/** @param rough how unevenly the timers go  @param o see pen-round.js */
const play = (seed, rough, o) => {
  const some = dice(seed * 104729 + 17 + rough * 1000);
  return virtually(() => round(seed, o), { late: () => { const x = some(); return x < 0.03 ? x * 33 * rough * 8 : x * rough; } });
};

for (const [what, ...rounds] of [
  ['after a few letters only, when they still might stand anywhere', [1037, 1], [2156, 5], [2256, 15]],
  ['before he has looked for the first time', [1117, 15], [2103, 15]],
  ['back among his own words, where the ones before the cursor read as they should', [353, 5], [2592, 5], [3208, 0]],
  ['while he takes a slip back, in a program that is slow to show it', [721, 15], [1306, 1], [16550, 1]],
  ['with a backspace on its way, which takes a letter of theirs', [1918, 0], [2023, 0], [1168, 5], [15108, 15]],
  ['with a backspace on its way, which takes one of his own or a space', [1983, 15], [968, 5], [14784, 15]],
  ['a few letters on, with a backspace on its way', [11936, 1], [2316, 15]],
  ['a little way on into theirs, with a backspace on its way', [60303, 0], [68494, 5], [103974, 0]],
]) test(`the cursor jumps ${what}: nothing is lost and nothing stands twice`, async () => {
  for (const [seed, rough] of rounds) assert.equal(wrong(await play(seed, rough)), '', `round ${seed}, ${rough}`);
});

test('and so it is wherever and whenever it jumps, and nearly always all of the text is there in the end', async () => {
  const ROUNDS = +process.env.BOB_ROUNDS || 400, FIRST = +process.env.BOB_SEED || 0;
  let whole = 0;
  for (let i = 1; i <= ROUNDS; i++) {
    const rough = [0, 1, 5, 15][i % 4], r = await play(FIRST + i, rough);
    if (r.whole) whole++;
    assert.equal(wrong(r), '', `round ${FIRST + i}, ${rough}`);
  }
  assert.ok(whole >= ROUNDS * 0.9, `${whole} of ${ROUNDS}`);
});

test('which letter a late key has taken is told only when there is no doubt', () => {
  const was = 'The river runs through it, and most of the houses stand on the western side.';
  assert.equal(bitten('The river runs thr', 'ugh it, and most of the houses', was, 1), 'o');
  assert.equal(bitten('The river runs th', 'ugh it, and most of the houses', was, 2), 'ro');
  assert.equal(bitten('The river runs thr', 'ough it, and most of the houses', was, 1), null, 'nothing is missing');
  assert.equal(bitten('on the western side', '', was, 1), '.', 'at the very end');
  assert.equal(bitten('', 'he river runs through it, and', was, 1), 'T', 'at the very beginning');
  assert.equal(bitten('one two three four five si', ' seven eight nine ten eleven', was, 1), null, 'other words');
  assert.equal(bitten('take the ma', ' and go on with the others', 'take the mat and go on with the others, or take the map and go on with the others', 1), null, 'it may be one or the other');
});

// The program was never slow before, so he does not know how the text read.
test('a late backspace takes a letter of theirs that he cannot give back: he says where to look', async () => {
  const did = await virtually(async () => {
    const doc = paper({ text: BEFORE + AFTER }), pen = penOn(Pen, doc, { times: { still: 60, givesUp: 2500, back: 300 } }), { combo } = doc.input;
    pen.whole = undefined;
    doc.at = BEFORE.length;
    let jumped = false;
    doc.input.combo = async (keys) => {
      if (!jumped && keys.at(-1) === 'backspace') jumped = !!(doc.at = doc.text.length - 9);
      return combo(keys);
    };
    const r = await pen.write(TEXT, { speed: 900, slips: 12 });
    await until(() => !doc.queue.length);
    await sleep(10);
    return { ...r, text: doc.text, jumped };
  });
  assert.ok(did.jumped);
  assert.equal(did.text, BEFORE + TEXT + AFTER.slice(0, -10) + AFTER.slice(-9), 'only that one is missing');
  assert.match(told(did, () => 'a minute').answer, /please look right after “a market o”: one of your letters may be missing there/);
});

// The same with several lines, a sentence taken back, or the rest put in at once, which each go their own ways.
for (const [what, o, least] of [['with several lines', { lines: true }, 0.97], ['when he is asked to go back a sentence', { lines: true, steer: 'back' }, 0.97], ['when the rest goes in at once', { steer: 'rest' }, 0.9], ['in a browser, whose page takes the cursor', { lines: true, web: true, steer: 'back' }, 0.97]]) {
  test(`the cursor jumps ${what}: nothing is lost and nothing stands twice`, async () => {
    let whole = 0;
    for (let i = 1; i <= 80; i++) {
      const r = await play(i, [0, 1, 5, 15][i % 4], o);
      if (r.whole) whole++;
      assert.equal(wrong(r), '', `round ${i}`);
    }
    assert.ok(whole >= 80 * least, `${whole} of 80`);
  });
}

test('after “back a sentence” in a later line he still compares all of it, and takes nothing right for a mistake', async () => {
  const did = await virtually(async () => {
    const doc = paper({ text: 'Theirs.\n' }), pen = penOn(Pen, doc), before = doc.text;
    const done = pen.write(LINES, { speed: 900 });
    await until(() => /They bring/.test(doc.text));
    pen.steer('back');
    return { ...(await done), text: doc.text.slice(before.length) };
  });
  assert.equal(did.text, LINES);
  assert.deepEqual([did.sure, did.mended], [true, 0]);
});
