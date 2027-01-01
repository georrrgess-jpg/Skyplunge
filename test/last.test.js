'use strict';
// "Undo that": what he did last goes first, he says what it was, and ctrl+z in what they are writing is only pressed
// when that is what they mean.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { Last, wish, decide } = require('../src/main/undo/last');

async function ready(t) {
  const b = await everyone(t), { talk, agent, list, input } = b;
  let model = false;
  for (const [o, k] of [[agent, 'send'], [talk.jobs, 'enqueue'], [talk.jobs, 'aside'], [talk, 'answer']]) o[k] = async () => ((model = true), null);
  const say = async (...all) => {
    let out = '';
    for (const text of all) {
      model = false;
      const heard = talk.heardAs(text).text, how = await b.route(heard, { spoken: true, direct: heard === text ? 'spoken' : null });
      await sleep(3);
      out = model ? 'MODEL' : how.said || '';
    }
    return out;
  };
  const { store } = b.widgets.inside, z = () => b.log.filter((l) => /ctrl\+z/.test(l)).length;
  const fresh = () => { list.remove(...list.items.map((x) => x.id)); store.remove(...store.items.map((w) => w.id)); b.parts.last.last.own = []; b.parts.last.last.undone = null; input.lastUserAt = 0; b.parts.undo.inside.journal.jobs = []; };
  fresh();
  return { b, say, fresh, list, store, input, z, last: b.parts.last.last, things: () => store.items.filter((w) => w.kind === 'list').flatMap((w) => w.data.items.map((i) => i.text)).join() };
}

test('one after another, the newest first, and he says which', async (t) => {
  const { say, list, store, z, things } = await ready(t);
  await say('add bread to my shopping list', 'remind me tomorrow at 9 to call Ben', 'sticky note: buy glue', 'add milk to my shopping list');
  assert.equal(await say('undo that'), 'Took milk off your shopping list.');
  assert.equal(things(), 'Bread');
  assert.match(await say('undo that'), /^The note “Buy glue” is gone again\.$/);
  assert.equal(store.items.length, 1);
  assert.equal(await say('and the one before'), 'The reminder to call Ben is gone again.');
  assert.equal(list.items.length, 0);
  assert.equal(await say('no, put it back'), 'Done again.');
  assert.equal(list.items.length, 1);
  assert.equal(await say('undo that'), 'The reminder to call Ben is gone again.');
  assert.match(await say('undo that'), /^Your shopping list with bread on it is gone again\.$/);
  assert.match(await say('undo that'), /nothing before that/);
  assert.equal(z(), 0, 'never in the program in front');
});

test('several at once', async (t) => {
  const { say, fresh, z, list, store } = await ready(t);
  for (const [text, left] of [['undo the last three things', 0], ['undo the last two things', 1], ['take back your last two changes', 1], ['undo the last five things', 0]]) {
    fresh();
    await say('remind me tomorrow at 9 to call Ben', 'add milk to my shopping list', 'sticky note: buy glue');
    const told = await say(text);
    assert.equal(list.items.length + store.items.length, left, `${text}: ${told}`);
    assert.match(told, /Buy glue.*milk/, text);
  }
  assert.equal(z(), 0);
});

test('what was changed comes back as it was', async (t) => {
  const { say, fresh, list, store, things } = await ready(t);
  await say('remind me tomorrow at 9 to call Ben', 'make it 10');
  assert.equal(await say('undo that'), 'The reminder to call Ben is tomorrow at 9 AM again.');
  assert.deepEqual(list.items.map((x) => x.when.times), [[540]]);
  fresh();
  await say('add milk and eggs to my shopping list', 'take the eggs off');
  assert.equal(await say('put them back'), 'Eggs are back on your shopping list.');
  assert.equal(things(), 'Milk,Eggs');
  fresh();
  await say('scoreboard for Ana and Luis', 'two more for Ana');
  assert.equal(await say('oops, undo that'), 'Back to Ana 0 and Luis 0.');
  fresh();
  await say('add milk to my shopping list', 'delete the shopping list');
  if (!store.items.length) assert.match(await say('undo that'), /shopping list is back/);
});

test('theirs stays theirs', async (t) => {
  const { b, say, fresh, input, store, z, things } = await ready(t);
  // They have changed the same list by hand since.
  await say('add milk to my shopping list', 'add eggs');
  const w = store.items[0];
  store.tick(w.id, [w.data.items[0].id]);
  assert.match(await say('undo that'), /changed that since/);
  assert.equal(things(), 'Milk,Eggs');
  // They have been writing since, for a while: then it is a question.
  fresh();
  await say('add milk to my shopping list');
  b.widgets.inside.skill.front = () => 'writing';
  const [e] = b.parts.last.last.own;
  e.at -= 40e3;
  input.lastUserAt = Date.now() - 1000;
  const asks = await say('undo that');
  assert.match(asks, /^Shall I take your shopping list.*, or undo what you did in Word\?$/);
  assert.equal(z(), 0);
  await say('in Word');
  assert.equal(z(), 1);
  assert.equal(things(), 'Milk');
  await say('undo that in Word');
  assert.equal(z(), 2);
  fresh();
  await say('undo that');
  assert.equal(z(), 3, 'he has done nothing, so it is about their text');
});

test('what changed nothing is said to have changed nothing', async (t) => {
  const { say, z, b } = await ready(t);
  assert.match(await say('open Spotify', 'undo that'), /only opened Spotify/i);
  await say('add milk to my shopping list', 'what time is it');
  assert.match(await say('undo that'), /^Take your shopping list.*\?$/, 'it was a moment ago, so he makes sure');
  assert.equal(await say('no'), 'Okay, I’ll leave it.');
  assert.equal(b.widgets.inside.store.items.length, 1);
  assert.equal(z(), 0);
});

test('the words for it', () => {
  for (const s of ['undo', 'undo that', 'undo that again', 'take that back', 'whoops, undo that', 'undo the last thing', 'revert that']) assert.equal(wish(s)?.kind, 'that', s);
  for (const s of ['put it back', 'put it back the way it was', 'change that back']) assert.equal(wish(s)?.kind, 'back', s);
  for (const s of ['undo the last thing you did', 'undo your last action']) assert.equal(wish(s)?.kind, 'mine', s);
  for (const s of ['undo my last sentence', 'undo that in the document', 'undo what I just typed']) assert.equal(wish(s)?.kind, 'there', s);
  for (const s of ['undo the formatting', 'take back the car', 'put it on the left', 'bring me back', 'undo my last change', 'what did you do', 'undo everything you just did', 'don’t undo that']) assert.equal(wish(s), null, s);
  let now = 1e12, r = 1;
  const last = new Last({ now: () => now, request: () => r });
  last.push({ label: 'a', back: () => 'a' });
  r = 2;
  assert.equal(decide(wish('undo that'), last).back.length, 1);
  now += 11 * 60e3;
  assert.equal(decide(wish('undo that'), last), null, 'long ago');
  assert.equal(decide(wish('undo the last thing you did'), last).ask, 'sure');
  last.push({ keys: true });
  assert.equal(decide(wish('undo that'), last), null, 'he typed there himself, so ctrl+z is right');
});

test('"delete it" is about the eggs that were just put on the list, and not about the list', async (t) => {
  const b = await everyone(t), lists = () => b.widgets.inside.store.items.filter((w) => w.kind === 'list').map((w) => w.data.items.map((i) => i.text));
  const say = async (text) => { const r = await b.route(text, { spoken: true, direct: 'spoken' }); await sleep(5); return r.said; };
  await say('add milk to my shopping list');
  await say('add eggs to my shopping list');
  assert.match(await say('delete it'), /Took eggs off/);
  assert.deepEqual(lists(), [['Milk']]);
  assert.match(await say('undo that'), /eggs back on your shopping list/);
  assert.deepEqual(lists(), [['Milk', 'Eggs']]);
  // Later on, or about a list as a whole, it goes on being the list.
  await say('what time is it');
  await say('delete the shopping list');
  assert.deepEqual(lists(), []);
});

test('each request has its number, also one that is done before the others hear of it', async (t) => {
  const { b, say, last } = await ready(t), { journal } = b.parts.undo.inside, { talk } = b, seen = [];
  talk.on('request', (n) => seen.push(n));
  const carry = (text, more = {}) => { talk.nextRequest(); const j = journal.begin({ text, how: 'job', beside: true }); journal.step(j, { op: 'doc', file: '/nowhere/a.csv', copy: '/nowhere/b', before: { size: 1 }, after: { size: 2 } }); journal.patch(j, { end: Date.now(), ...more }); return j; };
  await say('mute the sound');
  carry('Invoice into Expenses');
  await sleep(3);
  const j = carry('Invoice into Travel');
  assert.deepEqual(seen, seen.map((_, i) => seen[0] + i), 'none is left out');
  const [top, before] = last.all();
  assert.equal(top.job, j);
  assert.equal(top.request - before.request, 1, 'two requests are two things');
  const d = decide(wish('undo that'), last);
  assert.deepEqual([d.back.map((e) => e.job.text), d.ask], [['Invoice into Travel'], ''], 'that one alone, and no question');
  // A question in between has changed nothing. For a carry it is still the one that is meant, for anything else he asks.
  await sleep(3);
  talk.nextRequest();
  talk.nextRequest();
  assert.equal(decide(wish('undo that'), last).ask, 'sure');
  journal.patch(j, { carried: true });
  assert.equal(decide(wish('undo that'), last).ask, '');
});

test('a window that was put down and a tab that was closed come back with everyday words', async (t) => {
  const { b, say } = await ready(t), { input } = b, did = [];
  const note = { id: 1, title: 'Notes - Notepad', exe: 'notepad', x: 500, y: 0, w: 500, h: 500 }, files = { id: 2, title: 'Windows - File Explorer', exe: 'explorer', x: 0, y: 0, w: 500, h: 500 };
  const front = (one, other) => { input.windows = [{ ...one, front: true }, { ...other, front: false }]; };
  const { focusWindow } = input;
  input.showForeground = (how) => (did.push(how), front(files, note), true);
  input.focusWindow = function (id) { did.push(`front ${id}`); return focusWindow.call(this, id); };
  for (const words of ['bring it back', 'undo that']) {
    did.length = 0;
    front(note, files);
    await say('minimise this window');
    assert.deepEqual(did, ['minimize'], words);
    assert.match(await say(words), /Switched to|back/, words);
    assert.ok(did.includes('front 1'), `${words}: ${did}`);
  }
  // Closing a tab is no mere look at a page, whichever tab it was.
  for (const words of ['undo that', 'put it back']) {
    b.parts.last.last.own = [];
    b.talk.emit('instant', { text: 'close the office tab', steps: [{ kind: 'tab', act: 'close', name: 'office', note: 'Closed the office tab' }] });
    front({ id: 3, title: 'Garden - Google Chrome', exe: 'chrome' }, note);
    b.log.length = 0;
    assert.equal(await say(words), 'Reopened the tab.', words);
    assert.ok(b.log.includes('key ctrl+shift+t'), `${words}: ${b.log}`);
  }
});
