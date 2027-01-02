'use strict';
// What ends something comes last, and what points back at a step that nobody has placed yet waits for that step.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { wishes } = require('../src/main/crew/wishes');
const { deal } = require('../src/main/crew/deal');
const order = require('../src/main/crew/order');
const { bob, until } = require('./crew-rig');
const { sleep } = require('./rig');

const AT_ONCE = /^(?:close|open|set (?:a|an) (?:timer|alarm)|remind me|take a screenshot|play|turn (?:up|down))\b/i;
const read = (text) => wishes(text, { known: (p) => AT_ONCE.test(p) }).parts;
/** The numbers that the part with these words waits for. */
const waits = (text, word) => { const list = read(text), p = list.find((x) => word.test(x.text)); assert.ok(p, `${text} -> ${list.map((x) => x.text).join(' | ')}`); return [...p.after].sort().join(); };

test('closing a program waits for what is done in it, with or without “then”', () => {
  for (const [text, word] of [
    ['Save the budget in Excel and close Excel', /^close/i], ['Export the report in Word as a PDF, close Word, and sort my downloads', /^close/i], ['Print the letter in Word, then close Word', /^close/i],
    ['Save the Excel things, close Excel', /^close/i], ['Copy the table from Excel into a mail, close Excel', /^close/i],
  ]) assert.equal(waits(text, word), '1', text);
  const both = read('save the sheet and close it');
  assert.deepEqual(both[1].after, [1]);
});
test('closing something else goes on beside it', () => {
  for (const text of ['Research hotels in Lisbon and close Word', 'Sort my downloads and close Excel', 'Write a poem about rain and close Spotify', 'Close Spotify and find a hotel in Rome']) assert.equal(waits(text, /^close/i), '', text);
});
test('sleep, restart, shutting down and signing out wait for everything before them', () => {
  for (const [end, word] of [['put the PC to sleep', /sleep/i], ['restart the computer', /^restart/i], ['shut down the computer', /^shut/i], ['turn the laptop off', /^turn/i], ['sign me out', /^sign/i], ['then the computer can go to sleep', /sleep/i], ['you can turn the PC off after that', /^turn/i]]) {
    for (const first of ['Find three flights to Oslo', 'Save the letter in Word', 'Set an alarm for 7']) assert.equal(waits(`${first}, write a poem about rain and ${end}`, word), '1,2', `${first} ... ${end}`);
  }
  assert.equal(order.asOrder('the computer can play a song'), 'the computer can play a song');
  assert.equal(order.ending('Close the deal with Anna in a mail')?.all, undefined);
});
test('locking does not leave the PC open for the time of a search', () => {
  assert.equal(order.touches({ kind: 'web', text: 'Find a hotel' }, order.ending('lock the computer')), false);
  assert.equal(order.touches({ kind: 'hands', text: 'Type hello' }, order.ending('lock the computer')), true);
});
test('deleting and emptying wait for the copy of the same things', () => {
  for (const [text, word] of [['Upload the photos to the album, and delete the photos from my desktop', /^delete/i], ['Delete the old drafts folder and empty the recycle bin', /^empty/i], ['Back up my Documents folder to the stick and empty the Documents folder', /^empty/i], ['Copy the scans to D, delete the scans', /^delete/i]]) assert.equal(waits(text, word), '1', text);
  assert.equal(waits('Find a hotel in Rome and delete the old invoices', /^delete/i), '');
});
test('a step that points back at one nobody has placed waits with it', () => {
  const held = (parts, doubts) => deal({ parts: parts.map((p, i) => ({ n: i + 1, after: [], ...p })), doubts })?.ask.join();
  assert.equal(held([{ kind: 'web', text: 'Find three hotels in Rome' }, { kind: '', text: 'Join the reports into one' }, { kind: 'pc', text: 'Copy it to the stick' }], [2]), '2,3');
  assert.equal(held([{ kind: '', text: 'Model a metronome and render it' }, { kind: 'think', text: 'Write a poem about rain' }, { kind: 'pc', text: 'Save the metronome to the stick' }], [1]), '1,3');
  assert.equal(held([{ kind: '', text: 'Join the reports into one' }, { kind: 'web', text: 'Find three hotels in Rome' }, { kind: 'think', text: 'Write a poem about rain' }], [1]), '1', 'what stands for itself begins at once');
});

test('the computer is not asked to shut down before the saving is done, nor after it has failed', async (t) => {
  for (const good of [true, false]) {
    const { talk } = await bob(t), { jobs } = talk, off = [];
    let over;
    const wait = new Promise((r) => (over = r));
    const aside = jobs.aside.bind(jobs);
    jobs.aside = (text, options) => aside(text, { ...options, work: async (job) => { await wait; if (!good) { job.failed = true; job.problem = 'The file is locked.'; job.retried = 9; throw new Error('The file is locked.'); } return 'Saved.'; } });
    const submit = talk.submit.bind(talk);
    talk.submit = (text, o) => (/^shut down/i.test(text) ? (off.push(text), Promise.resolve()) : submit(text, o));
    void submit('Find three hotels in Rome and shut down the computer', { spoken: true });
    await until(() => jobs.asides.length === 1);
    await sleep(700);
    assert.equal(off.length, 0, 'not while it is at work');
    over();
    if (good) await until(() => off.length === 1, 6000);
    else { await until(() => !jobs.asides.length && !jobs.queue.length, 8000); await sleep(600); assert.equal(off.length, 0, 'the work failed, so the computer stays on'); }
  }
});

test('a part that the plan has left out is put back, behind whoever makes what it needs', () => {
  const { missing, needed } = require('../src/main/crew/deal');
  const parts = ['Model a little wooden metronome in Blender', 'Render it from the front', 'Make the render my wallpaper', 'Compose a slow waltz to go with it', 'Make a short film with the picture and the waltz'].map((text, i) => ({ n: i + 1, text }));
  const list = [{ n: 1, kind: 'craft:blender', title: 'Metronome', text: 'Model a little wooden metronome in Blender and render it from the front' }, { n: 2, kind: 'craft:music', title: 'Waltz', text: 'Compose a slow waltz' }];
  assert.deepEqual(missing(parts.slice(0, 4), list).map((p) => p.text), ['Make the render my wallpaper']);
  assert.deepEqual(missing(parts.slice(0, 2), list.slice(0, 1)), [], 'two parts in one job are both there');
  assert.deepEqual(needed(parts[2].text, list), [1]);
  assert.deepEqual(needed(parts[4].text, list), [1, 2]);
  assert.deepEqual(needed('Compose a slow waltz to go with it', [list[0], { n: 3, kind: 'pc', text: 'Make the render my wallpaper' }], true), [1], '“it” is a thing and no deed');
  assert.deepEqual(needed('Find a hotel in Rome', list), []);
});
