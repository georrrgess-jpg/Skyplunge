'use strict';
// The words of a tutorial: what belongs together becomes one step, and what was made can be changed by voice.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stepsOf } = require('../src/main/tutorial/steps');
const { understand, follow } = require('../src/main/tutorial/phrases');
const { Tutorials } = require('../src/main/tutorial/store');

test('what belongs together is one step, in words that somebody else can follow', () => {
  for (const [name, acts, want] of require('./recordings')) assert.deepEqual(stepsOf(acts).map((s) => s.title), want, name); // 3 of 18 before
});

test('a joined step shows the picture where the last of it is, and keeps what was said', () => {
  const pic = (n) => ({ n, bounds: { x: 0, y: 0, width: 100, height: 100 } });
  const [s, ...more] = stepsOf([{ k: 'screen', title: 'Report - Writer', exe: 'writer' }, { k: 'hint', text: 'we start at the top' }, { k: 'click', name: 'File', type: 50011, pic: pic(1), point: { x: 5, y: 5 } }, { k: 'hint', text: 'then the PDF' }, { k: 'click', name: 'Export', type: 50011, pic: pic(2), point: { x: 20, y: 40 } }]);
  assert.equal(more.length, 0);
  assert.deepEqual([s.pic.n, s.spot.x, s.spot.y], [2, 0.2, 0.4], 'there the menu stands open');
  assert.equal(s.say, 'We start at the top. Then the PDF.');
  assert.deepEqual(Object.keys(s).filter((k) => ['once', 'times', 'menus', 'joined', 'act'].includes(k)), []);
});

test('a tutorial is asked for in many ways, and nothing is filmed that nobody asked for', () => {
  for (const [s, name] of [['write down the steps while I do this', ''], ['record the steps', ''], ['film what I do', ''], ['document how I export a PDF', 'how to export a PDF'], ['film me saving a report', 'saving a report'], ['turn what I’m about to do into a guide', ''], ['record this as a tutorial', '']]) assert.deepEqual(understand(s), { name }, s);
  assert.deepEqual(understand('what tutorials do I have'), { show: true });
  for (const s of ['record a voice memo', 'record this', 'document this', 'make a study guide for biology', 'write step by step instructions on how to join a call', 'make a guide on how to back up my files', 'show me how to export a PDF', 'record me singing a song', 'capture the screen', 'write down my shopping list']) assert.equal(understand(s), null, s);
  for (const no of ['call it a day', 'call it off', 'put it in the calendar', 'delete the last file']) assert.equal(follow(no), null, no);
  assert.deepEqual(['take the last step out', 'and drop the second step', 'step 2 should say Click Save', 'call it How to save', 'now make the video', 'without your voice', 'read me the steps', 'put it back'].map((s) => { const f = follow(s); return `${f?.act}${f?.step || ''}`; }), ['drop-1', 'drop2', 'word2', 'call', 'film', 'mute', 'read', 'undo']);
  for (const s of ['the last step was hard', 'take a step back', 'make a video call', 'one step at a time', 'next step']) assert.equal(follow(s), null, s);
});

test('right after it was made, a few words change it', async (t) => {
  const b = await everyone(t, { without: ['tutorials'] }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tutorial-')), { ctx, talk } = b;
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const none = () => {}, input = Object.assign(Object.create(ctx.input || {}), { front: () => null });
  Object.assign(ctx, { app: { getPath: () => dir }, input, electron: { nativeImage: {}, dialog: { showSaveDialog: async () => ({ filePath: path.join(dir, 'page.html') }) }, BrowserWindow: class {} }, home: { ...ctx.home, page: none, tell: none, open: none, window: () => null } });
  const made = require('../src/main/parts/tutorials')(ctx), step = (title) => ({ title, say: `${title}.`, typed: '', place: '' });
  const one = made.store.add({ title: 'Export', intro: '', voice: null, left: 0, steps: [step('Click “File”'), step('Click “Export”'), step('Click “Save”'), { ...step('That’s it'), end: true }] }, []);
  assert.equal(made.skill.match('take the last step out'), null, 'nothing was made yet');
  made.recall(one.id);
  const ask = async (s) => (await made.skill.match(s)?.run())?.answer || '';
  assert.match(await ask('take the last step out'), /step 3, “Click “Save””/);
  assert.deepEqual(one.steps.map((s) => s.title), ['Click “File”', 'Click “Export”', 'That’s it']);
  assert.match(await ask('undo that'), /back as it was/);
  assert.equal(one.steps.length, 4);
  assert.match(await ask('step 2 should say choose Export as PDF'), /Step 2 says “Choose Export as PDF”/);
  assert.match(await ask('call it how to make a PDF'), /“How to make a PDF”/);
  assert.match(await ask('remove step 9'), /3 steps/);
  assert.match(await ask('read me the steps'), /1\. Click “File”\n2\. Choose Export as PDF/);
  // What the system throws is not read out, our own sentences are.
  const told = [], emit = talk.emit;
  talk.emit = function (name, c) { if (name === 'caption') told.push(c.text); return emit.apply(this, arguments); };
  t.after(() => { talk.emit = emit; });
  made.narrator.lines = async (lines) => ({ sounds: lines.map(() => null), failed: false });
  made.film.make = async () => { throw Object.assign(new Error('ENOENT: no such file or directory, open x.webm'), { code: 'ENOENT' }); };
  assert.match(await ask('now make the video'), /making the video/);
  await sleep(50);
  assert.equal(told.at(-1), 'The video didn’t work out this time. Please try again.');
  made.film.make = async () => { throw new Error('The video got stuck. Please try again.'); };
  await ask('now make the video');
  await sleep(50);
  assert.equal(told.at(-1), 'The video got stuck. Please try again.');
  assert.match(await ask('save it as a page'), /Saved as page\.html/);
  assert.ok(fs.existsSync(path.join(dir, 'page.html')) && !fs.existsSync(path.join(dir, 'page.html.part')));
  assert.match(await ask('delete the tutorial'), /undo that/);
  assert.match(await ask('undo that'), /back/);
  assert.equal(made.store.list().length, 1);
  talk.request = (talk.request || 0) + 20;
  assert.equal(made.skill.match('take the last step out'), null, 'long ago');
});

test('a full disk leaves no half tutorial, and is told in plain words', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tutorial-')), store = new Tutorials(dir), was = fs.writeFileSync;
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  try {
    fs.writeFileSync = () => { throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }); };
    assert.throws(() => store.add({ title: 'One', steps: [{ title: 'Click' }] }, [{ jpeg: Buffer.from('x'), w: 1, h: 1 }]), /disk is full/);
  } finally {
    fs.writeFileSync = was;
  }
  assert.deepEqual([store.list(), fs.readdirSync(dir)], [[], []]);
});
