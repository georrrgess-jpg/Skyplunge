'use strict';
// Where the parts of Bob meet: one that fails, two that could both be meant, and what is left on disk.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { bob } = require('./undo-rig');
const { lesson } = require('./teaching');

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-joints-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
};
const source = (name) => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');

test('a part that fails says so, and he does it the long way instead', async (t) => {
  const r = rig(t), log = console.error;
  console.error = () => {};
  t.after(() => (console.error = log));
  r.talk.use({ order: 1, match: (s) => (/^first/.test(s) ? { run: async () => { throw new Error('broken'); } } : /^second/.test(s) ? { run: () => { throw new Error('broken'); } } : /^third/.test(s) ? { run: () => ({ answer: 'Here.' }) } : null) });
  await r.talk.start();
  for (const s of ['first thing', 'second thing']) {
    r.captions.length = r.requests.length = 0;
    r.script.push('done Here it is.');
    await r.talk.submit(s);
    for (let i = 0; i < 200 && !r.captions.includes('Here it is.'); i++) await sleep(10);
    assert.match(r.captions.join('|'), /My quick way of doing that failed, so I’m doing it step by step\./, s);
    const asked = JSON.stringify(r.requests);
    assert.match(asked, new RegExp(s), s);
    assert.match(asked, /quick way of doing this failed/, s);
  }
  await r.talk.submit('third thing');
  assert.equal(r.captions.at(-1), 'Here.', 'one that answers at once is fine');
});

test('“undo that” right after a change of his memory is about the memory, not a key press', async (t) => {
  const r = rig(t), dir = folder(t);
  const { memory } = require('../src/main/parts/memory')({ app: { getPath: () => dir }, agent: r.agent, talk: r.talk, settings: { get: (k) => (k === 'memory' ? true : undefined) }, home: { page() {}, tell() {}, open() {} } });
  await r.talk.start();
  const say = async (s) => (await r.talk.submit(s), await sleep(15), r.captions.at(-1));
  await say('remember that Dana is my manager');
  assert.equal(await say('undo that'), 'Forgotten.');
  assert.equal(memory.items.length, 0);
  await say('remember that Dana is my manager');
  await say('forget that Dana is my manager');
  assert.match(await say('undo that'), /all back/);
  assert.equal(memory.items.length, 1);
  await say('what time is it');
  assert.doesNotMatch(await say('undo that'), /all back|Forgotten/, 'something else came in between');
  assert.equal(memory.items.length, 1);
});

test('“undo everything you just did” is done as well when he has just asked something', async (t) => {
  const b = await bob(t);
  b.script.push({ text: 'disk text Documents\\q.txt: 1\nask Shall I write another one?\n' });
  await b.tell('Write a file');
  assert.deepEqual(b.ls('Documents'), ['q.txt']);
  assert.match(await b.tell('undo everything you just did'), /^Taken back/);
  assert.deepEqual(b.ls('Documents'), []);
  assert.equal(b.requests.length, 1, 'the model was not asked');
});

test('a program that comes up late belongs to the request that opened it, whatever is said meanwhile', async (t) => {
  const b = await bob(t);
  b.input.windows = [{ id: 1, title: 'Notes', exe: 'notepad', front: true }];
  b.talk.apps.launch = async () => void setTimeout(() => (b.input.windows = [{ id: 2, title: 'Spotify', exe: 'spotify', front: true }, ...b.input.windows]), 60);
  await b.talk.submit('open spotify');
  await b.talk.submit('what time is it');
  await b.talk.submit('volume up');
  await sleep(100);
  await b.undo.settled();
  const opened = b.page.list().jobs.find((j) => /spotify/i.test(j.text));
  assert.match(JSON.stringify(opened.did), /Opened Spotify/);
});

test('a question of its own is no value for the skill that has just asked for one', async (t) => {
  const b = lesson(t, { start: { title: 'Notes - Notepad', words: '', on: {} } }, { start: 'start' });
  b.part.store.add({ name: 'month note', lines: ['type Hi {who}'], params: [{ key: 'who', label: 'Name', kind: 'text', value: '', ask: true }] }, 'taught');
  await b.talk.start({ voice: false });
  const asks = async () => {
    await b.talk.submit('do my month note');
    assert.match(b.captions.at(-1), /What should “Name” be/);
    return b.part.talk;
  };
  const skill = await asks();
  for (const s of ['what is 5 plus 5', 'open notepad']) assert.equal(skill.match(s, { wasAsked: true }), null, s);
  for (const s of ['Miller', 'How to bake bread', 'Baker Street 5']) assert.ok(skill.match(s, { wasAsked: true }), s);
});

test('what is switched off is not in what the model gets', (t) => {
  const { notesFor } = require('../src/main/prompt');
  const memory = require('../src/main/packs/memory'), library = require('../src/main/packs/library');
  const was = [memory.memory, library.library];
  t.after(() => ([memory.memory, library.library] = was));
  const keys = () => notesFor({ text: 'Remember that I always fly aisle, and look at my lease' }).map((n) => n.key);
  let on = true;
  memory.memory = { on: () => on };
  library.library = { on: () => on };
  const names = keys().filter((k) => /memory|library/.test(k));
  assert.equal(names.length, 2);
  on = false;
  assert.deepEqual(keys().filter((k) => names.includes(k)), []);
});

test('damaged files of his do not keep him from starting', (t) => {
  const dir = folder(t), load = Module._load, file = require.resolve('../src/main/settings');
  Module._load = (name, ...rest) => (name === 'electron' ? { app: { getPath: () => dir }, safeStorage: { isEncryptionAvailable: () => false } } : load(name, ...rest));
  delete require.cache[file];
  t.after(() => {
    Module._load = load;
    delete require.cache[file];
  });
  const { Settings } = require('../src/main/settings');
  for (const text of ['null', '', '[]', '{"pace":']) {
    fs.writeFileSync(path.join(dir, 'settings.json'), text);
    assert.equal(new Settings().get('pace'), 'smart', text);
  }
  for (const text of ['null', '{"results":null,"accounts":null}', '{"results":[null,{"id":1}],"accounts":"x"}']) {
    fs.writeFileSync(path.join(dir, 'web.json'), text);
    const r = rig(t), pages = {};
    require('../src/main/parts/web')({
      Browser: class { close() {} }, ROOT: dir, app: { getPath: () => dir, isPackaged: true }, agent: r.agent, talk: r.talk, settings: Object.assign(r.agent.settings, { key: () => 'k' }), eyes: {},
      home: { page: (n, h) => (pages.web = h), tell() {}, open() {}, window: () => null }, shell: {}, clipboard: {}, ClipboardItem: class {}, onQuit() {},
    });
    assert.deepEqual(pages.web.state().results, [], text);
  }
});

// These two only show in the network and process list of the running app, so the test holds on to the lines that see to it.
test('Chromium fetches no word lists, and listens for microphones only once one is wanted', () => {
  const main = source('main/main.js'), capture = source('renderer/capture.js');
  const at = main.search(/app\.on\('session-created', \(s\) => s\.setSpellCheckerLanguages\(\[\]\)\)/);
  assert.ok(at > 0 && at < main.indexOf('app.whenReady()'), 'before the first session is made');
  assert.match(capture.slice(capture.indexOf('async function serve'), capture.indexOf("bobApi.on('mic'")), /ondevicechange \|\|=/);
  assert.doesNotMatch(capture, /addEventListener\('devicechange'/);
});

test('the parts get all of Electron: a piece of it would hide the rest from the ones that take pictures or keep the PC awake', () => {
  assert.match(source('main/main.js'), /electron: require\('electron'\),/);
});
