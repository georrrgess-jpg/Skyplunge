'use strict';
// When somebody has finished talking (renderer/turns.js): the numbers of the speech
// detector go in one block of 32 ms at a time, and the turns come out.
const test = require('node:test');
const assert = require('node:assert/strict');

const block = new Float32Array(768), MS = 32;

/** @returns say(ms, p, { over, loud }) and what became of it: the ends in ms, and whether they counted */
async function mouth() {
  const { Turns } = await import('../src/renderer/turns.js'), out = { starts: 0, blocks: 0, ends: [], hints: [], firm: 0, stirs: 0 };
  let at = 0;
  const turns = new Turns({ start: () => out.starts++, audio: () => out.blocks++, end: (valid, quiet) => out.ends.push({ at, valid, quiet }), firm: () => out.firm++, stirs: () => out.stirs++, hint: (on) => out.hints.push({ at, on }) });
  const say = (ms, p, { over = false, loud = p > 0.5 ? 0.1 : 0.001 } = {}) => {
    for (const end = at + ms; at < end; ) turns.hear(block, p, over, ((at += MS), loud));
  };
  return { turns, out, say, now: () => at };
}

test('a short request is over soon after the last word, and nothing of its beginning is lost', async () => {
  const { out, say, now } = await mouth();
  say(1000, 0.02);
  say(900, 0.9);
  const done = now();
  say(1500, 0.02);
  assert.equal(out.starts, 1);
  assert.equal(out.ends.length, 1);
  assert.ok(out.ends[0].valid && out.ends[0].at - done < 300, `${out.ends[0].at - done} ms`);
  assert.ok(out.blocks * MS > 900 + 200, 'what came just before goes along');
});

test('a knock or a cough is no request', async () => {
  const { out, say } = await mouth();
  say(120, 0.9);
  say(1000, 0.02);
  assert.deepEqual(out.ends.map((e) => e.valid), [false]);
});

test('only a voice that goes on is more than an “uh-huh”', async () => {
  const { out, say } = await mouth();
  say(400, 0.95, { over: true });
  say(1000, 0.02);
  assert.deepEqual([out.starts, out.firm], [1, 0]);
  say(800, 0.95, { over: true });
  assert.deepEqual([out.starts, out.firm], [2, 1], 'and it is said once');
});

// Whether they are done is decided with the words (main/over.js, test/over.test.js). Here a stop only hands over what
// was said so far, the same for everybody, with how long it has been quiet.
test('every stop hands over what was said, soon and with how long it has been quiet, however often they stop', async () => {
  const { out, say, now } = await mouth();
  for (let i = 0; i < 4; i++) {
    say(700, 0.9);
    const done = now();
    say(400, 0.02);
    assert.equal(out.ends.length, i + 1);
    assert.ok(out.ends[i].valid && out.ends[i].at - done < 300, `${out.ends[i].at - done} ms`);
    assert.ok(Math.abs(out.ends[i].quiet - (out.ends[i].at - done)) <= MS, `${out.ends[i].quiet}`);
  }
});

test('a last bit of a word or two is not torn off from what it belongs to', async () => {
  const { out, say, now } = await mouth();
  say(1500, 0.9);
  say(200, 0.02);
  say(230, 0.9); // “to”
  const done = now();
  say(320, 0.02);
  assert.equal(out.ends.length, 0);
  say(100, 0.02);
  assert.ok(out.ends[0].at - done < 420);
});

test('a short word right after a stop belongs to them, the same sound out of nowhere is a knock', async () => {
  const { out, say } = await mouth();
  say(900, 0.9);
  say(600, 0.02);
  say(120, 0.9); // “no”
  say(600, 0.02);
  assert.deepEqual(out.ends.map((e) => e.valid), [true, true]);
  say(4000, 0.02);
  say(120, 0.9);
  say(600, 0.02);
  assert.equal(out.ends.at(-1).valid, false);
});

test('when somebody may be about to go on, that is said at the first sound of it', async () => {
  const { out, say } = await mouth();
  say(900, 0.9);
  say(500, 0.02);
  const before = out.stirs;
  say(32, 0.9);
  assert.deepEqual([out.stirs - before, out.starts], [1, 1]);
});

test('a television that goes on does not keep him waiting, as they were much louder', async () => {
  const { out, say, now } = await mouth();
  say(1500, 0.95, { loud: 0.1 });
  const done = now();
  say(3000, 0.7, { loud: 0.008 });
  assert.ok(out.ends[0]?.at - done < 1100, `${out.ends[0]?.at - done} ms`);
  assert.ok(out.ends[0].valid);
});

test('while Bob talks it takes more than a sound to interrupt him', async () => {
  const { out, say } = await mouth();
  say(1000, 0.7, { over: true });
  say(160, 0.95, { over: true });
  say(600, 0.05, { over: true });
  assert.equal(out.starts, 0);
  say(160, 0.95, { over: true });
  say(96, 0.65, { over: true }); // a weak moment, from across the room
  say(160, 0.95, { over: true });
  assert.equal(out.starts, 1);
});

test('at the first sound of their voice he speaks more softly, and it takes him longer to be sure', async () => {
  const { out, say, now } = await mouth();
  say(1000, 0.1, { over: true });
  const began = now();
  say(400, 0.95, { over: true });
  assert.deepEqual(out.hints.map((h) => h.on), [true]);
  assert.ok(out.hints[0].at - began <= 100, `${out.hints[0].at - began} ms`);
  assert.equal(out.starts, 1);
  const other = await mouth();
  other.say(130, 0.95, { over: true });
  other.say(300, 0.05, { over: true });
  assert.deepEqual(other.out.hints.map((h) => h.on), [true, false], 'a cough, and he goes on as before');
  assert.equal(other.out.starts, 0);
  other.say(400, 0.95);
  assert.equal(other.out.hints.length, 2, 'only while he talks');
});

test('called by his name, he waits for the request that follows it', async () => {
  const { turns, out, say, now } = await mouth();
  turns.join({ blocks: Array(20).fill(block), after: 0, quiet: 3 });
  assert.equal(out.blocks, 20);
  say(600, 0.02);
  assert.equal(out.ends.length, 0, '“Hey Bob…”');
  say(900, 0.9);
  const done = now();
  say(1000, 0.02);
  assert.ok(out.ends[0].valid && out.ends[0].at - done < 450);
});
