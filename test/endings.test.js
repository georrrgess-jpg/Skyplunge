'use strict';
// How background jobs end: in silence, whether they worked or not. What needs the user, an answer that they asked for and
// what they wanted to be told about are still said; and nothing that is over stays in the way anywhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { bob, until } = require('./crew-rig');
const { sleep } = require('./rig');
const { worthAWord, asksToBeTold } = require('../src/main/crew/endings');

const code = import(pathToFileURL(path.join(__dirname, '../src/renderer/deck-logic.js')));
const finished = (j) => !!j.result && !j.partial;
const job = (o) => ({ title: 'x', text: 'make an apple in Blender', kind: 'craft', result: 'made', line: 'The apple is ready.', ended: 'done', data: { tool: 'blender' }, ...o });
const bad = { ended: 'failed', result: '', line: '', problem: 'Blender closed.' };

test('a job that ends by a fault of Bob’s own leaves its place in the log, one that the line or a program ended does not', async (t) => {
  const b = await bob(t), { jobs } = b.talk, log = [];
  jobs.fault = (what) => log.push(what);
  const run = async (work) => { const j = jobs.aside('Make an apple', { kind: 'craft', work }); await until(() => j.ended); return j.ended; };
  assert.equal(await run(async () => undefined.has('x')), 'failed');
  assert.equal(await run(async () => { throw new Error('Blender closed.'); }), 'failed');
  assert.equal(log.length, 1);
  assert.match(log[0], /^Job, craft: TypeError: .*has[^]*endings\.test\.js/);
});

test('what is worth a word, by the setting', () => {
  const says = (o, how) => worthAWord(job(o), { how, finished });
  assert.deepEqual([says({}), says(bad), says({}, 'all'), says(bad, 'all'), says({}, 'none')], [false, false, true, true, false]);
  assert.equal(says({ kind: 'web', data: null, text: 'find three hotels' }), true, 'they asked to know that');
  assert.equal(says({ kind: 'web', data: null, text: 'find three hotels' }, 'none'), false);
  assert.equal(says({ kind: 'web', data: null, text: 'find three hotels', ...bad }), false, 'a failure is no alert either');
  assert.equal(says({ kind: 'pc', data: null, text: 'sort my downloads' }), false);
  assert.equal(says({ text: 'make an apple in Blender and tell me when it’s done' }), true);
  assert.equal(says({ text: 'make an apple and tell me when it’s done', ...bad }), true, 'who waits for it hears of a failure too');
  for (const how of ['answers', 'none', 'all']) {
    assert.equal(says({ card: { ready: true } }, how), true, 'the last step is theirs');
    assert.equal(says({ ...bad, problem: 'You have to sign in first.' }, how), true, 'only they can put that right');
  }
  const commit = { data: { files: ['a.js'] }, text: 'commit this', answers: true };
  assert.deepEqual([says(commit), says({ ...commit, ...bad }), says(commit, 'none')], [true, true, false], 'how a commit or a run of the tests went is the answer');
  assert.equal(says({ kind: 'pc', data: null, ...bad, partial: true, retryBlocked: true }, 'none'), true, 'a step may be half done, and only they can look');
  assert.equal(worthAWord(job({}), { finished, waited: true }), true, 'they had asked how long it takes');
});

test('“tell me when” is heard, and telling somebody else something is not that', () => {
  for (const s of ['tell me when it’s done', 'let me know', 'notify me once that is finished', 'ping me when you have it', 'give me a shout when it’s ready']) assert.ok(asksToBeTold(`make a poster and ${s}`), s);
  for (const s of ['write a letter that tells Sam about the party', 'make a call sheet', 'make a poster that says tell your friends', 'notify button in red']) assert.ok(!asksToBeTold(s), s);
});

test('a job behind their windows ends without a word, lies in the Workshop, and he knows of it', async (t) => {
  for (const works of [true, false]) {
    const b = await bob(t), captions = [];
    b.talk.on('caption', (c) => captions.push(c));
    b.talk.jobs.aside('Sort my downloads', { kind: 'pc', work: async () => { if (!works) throw new Error('The folder is locked.'); return 'Sorted into six folders.'; } });
    await until(() => b.crew.past.length === 1);
    await sleep(200);
    assert.deepEqual(captions, []);
    assert.equal(b.crew.past[0].state, works ? 'done' : 'failed');
    assert.match(b.agent.history.at(-1).text, works ? /Not said aloud.*Sorted into six folders/ : /Not said aloud.*locked/, 'so that “did it work?” has an answer');
  }
});

test('an answer that was asked for is still told', async (t) => {
  const b = await bob(t);
  b.talk.jobs.aside('Find out when the museum opens', { kind: 'think', work: async () => 'It opens at ten.' });
  await until(() => b.captions.length > 0);
  assert.match(b.captions[0], /It opens at ten/);
});

test('“clear the finished jobs” empties the list and leaves what goes on', async (t) => {
  const b = await bob(t), gate = Promise.withResolvers();
  b.talk.jobs.aside('Sort my downloads', { kind: 'pc', work: async () => 'Sorted.' });
  await until(() => b.crew.past.length === 1);
  b.talk.jobs.aside('Rename my photos', { kind: 'pc', work: () => gate.promise });
  await b.talk.submit('clear the finished jobs');
  await until(() => /Cleared/.test(b.captions.at(-1) || ''));
  assert.deepEqual([b.crew.past.length, b.crew.view().jobs.length], [0, 1]);
  await b.talk.submit('get rid of the old tasks');
  await until(() => /no finished jobs/.test(b.captions.at(-1) || ''));
  gate.resolve('Renamed.');
});

test('one that did not work or left nothing to look at leaves by itself after a day', async (t) => {
  const b = await bob(t);
  b.talk.jobs.aside('Sort my downloads', { kind: 'pc', work: async () => { throw new Error('Locked.'); } });
  await until(() => b.crew.past.length === 1);
  b.crew.past.push({ ...b.crew.past[0], id: 'text', state: 'done', result: 'a long text', line: 'It is ready.', over: Date.now() - 3 * 86400e3 });
  assert.equal(b.crew.view().past.length, 2);
  b.crew.past[0].over -= 25 * 3600e3;
  assert.deepEqual(b.crew.view().past.map((p) => p.id), ['text']);
});

test('the full view holds what goes on: jobs that were over before it opened are not in it, and old answers neither', async () => {
  const { joined } = await code, now = 1e9;
  const one = (id, kind, state, ended) => ({ id, kind, title: id, state, text: '', note: '', progress: null, started: now - 9e5, ended, cost: 0, sources: [], actions: [] });
  const threads = [one('job-1', 'job', 'done', now - 5000), one('side-1', 'job', 'failed', now - 60e3), one('side-2', 'job', 'working', 0), one('a1', 'answer', 'done', now - 20e3), one('a2', 'answer', 'done', now - 20 * 60e3)];
  const ids = (o) => { const all = joined({ threads, now, ...o }); return [all.main, ...all.questions, ...all.beside, ...all.waits].filter(Boolean).map((t) => t.id).sort(); };
  assert.deepEqual(ids({}), ['a1', 'side-2']);
  assert.deepEqual(ids({ since: now - 10e3 }), ['a1', 'job-1', 'side-2'], 'what ends while somebody looks stays until they close it');
});

test('the bar and the strip never list a job that is over', () => {
  const island = fs.readFileSync(path.join(__dirname, '../src/renderer/island.js'), 'utf8'), strip = fs.readFileSync(path.join(__dirname, '../src/renderer/deck.js'), 'utf8');
  assert.match(island, /jobs = items\.filter\(.*!OVER\.has\(j\.state\)\)/);
  assert.match(strip, /if \(one\.t\.kind === 'job'\) go\(one\);/);
});
