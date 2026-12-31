'use strict';
// A program that is not here, or a file that he can't tell: one question with ways on before any promise, and then the same wish.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone } = require('./all-parts');
const { until } = require('./crew-rig');
const { answered, subject, asPart, newest, withFiles } = require('../src/main/craft/lacks');

/** A Bob without Blender and GIMP, whose tools only note what they are to make. */
async function lone(t, { real = {} } = {}) {
  const b = await everyone(t, { real: true }), { parts } = b, { craft } = parts.craft, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-lack-')), begun = [], lines = [], said = [], tools = new Map(craft.tools), find = craft.finder.where;
  let picked = [];
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); craft.tools = tools; craft.finder.where = find; });
  const here = new Set();
  craft.finder.where = async ({ key }) => (here.has(key) ? { file: '/x' } : null);
  craft.tools = new Map([...tools].map(([k, x]) => [k, Object.assign(Object.create(x), { asks: '', prepare: async ({ request }) => { begun.push({ tool: k, request }); throw Object.assign(new Error('Only a try.'), { said: true }); } }, real[k])]));
  b.talk.on('caption', (c) => c.text && lines.push(c));
  const submit = b.talk.submit.bind(b.talk);
  b.talk.submit = (text, how) => { said.push(text); return /hologram|“\//.test(text) ? undefined : submit(text, how); };
  const found = parts.toolkit.inside.found, known = { downloads: path.join(dir, 'Downloads'), music: path.join(dir, 'Music'), videos: path.join(dir, 'Videos') };
  for (const d of Object.values(known)) fs.mkdirSync(d);
  Object.defineProperty(found, 'where', { value: { ...found.where, known: () => known }, configurable: true });
  found.selected = async () => picked;
  const put = (at, name, age = 0) => { const f = path.join(known[at], name); fs.writeFileSync(f, 'x'); const when = new Date(Date.now() - age * 1000); fs.utimesSync(f, when, when); return f; };
  return { ...b, pick: (list) => (picked = list), begun, lines, said, here, put, craft, lacking: parts.lacking, ask: async (text) => { const n = lines.length; await b.talk.submit(text); await until(() => lines.slice(n).some((l) => l.kind === 'done')); return lines.slice(n).find((l) => l.kind === 'done') || lines.at(-1); }, press: (a) => parts.lacking.press(a.data) };
}

test('what they may answer, in their own words', () => {
  const acts = [{ words: /\bhologram\b/i }, { words: /\bprint/i }];
  for (const [s, is] of [['yes', 0], ['Yes, please.', 0], ['the hologram', 0], ['show the hologram then', 0], ['the second one', 1], ['a part to print', 1], ['no thanks', 'no'], ['never mind', 'no'], ['I’ve installed it now', 'here'], ['Blender is installed now', 'here'], ['it’s installed', 'here'], ['look again', 'here'], ['what’s the weather', null], ['make a beat', null], ['I have a question', null], ['yes and open Spotify', null]]) assert.equal(answered(s, acts, 'Blender'), is, s);
  for (const [s, is] of [['Make me a 3D fox', 'a fox'], ['make a 3D model of an owl in Blender', 'an owl'], ['3D print a phone stand', 'a phone stand'], ['animate a bouncing ball in Blender', 'a bouncing ball']]) assert.equal(subject(s), is);
  assert.ok(!asPart('Make me a 3D fox') && asPart('make a 3D phone stand') && asPart('make a 3D fox to print') && !asPart('render a cozy room'));
});

test('no Blender: one sentence, a way on, and no promise', async (t) => {
  const b = await lone(t), got = await b.ask('Make me a 3D fox');
  assert.match(got.text, /^Blender isn’t on this PC\. It’s free at blender\.org\. Shall I show it as a hologram\?$/);
  assert.deepEqual(got.acts.map((a) => a.label), ['Show a hologram']);
  assert.equal(b.begun.length, 0);
  await b.talk.submit('yes');
  await until(() => b.said.some((s) => /hologram/.test(s)));
  assert.equal(b.said.at(-1), 'Show me a fox as a hologram');
});

test('a thing for the printer has two ways, and the button takes its own', async (t) => {
  const b = await lone(t), got = await b.ask('Make a 3D model of a phone stand in Blender');
  assert.deepEqual(got.acts.map((a) => a.label), ['Show a hologram', 'Make a part to print']);
  b.press(got.acts[1]);
  await until(() => b.begun.length);
  assert.equal(b.begun[0].tool, 'shape');
  assert.match(b.begun[0].request, /phone stand, as a part to 3D-print/);
});

test('one of several: the rest goes on, and only this one is asked about', async (t) => {
  const b = await lone(t);
  await b.talk.submit('write an essay about foxes and make a 3D fox');
  await until(() => b.lines.some((l) => l.acts));
  const got = b.lines.find((l) => l.acts);
  assert.match(got.text, /^Blender isn’t on this PC\. It’s free at blender\.org\. I’ll do the rest: “Essay about foxes”\. Shall I show a fox as a hologram\?$/);
  assert.ok(!b.talk.jobs.asides.some((j) => j.tool === 'blender'));
  await b.talk.submit('make a poster about tea and cut the silence out of my recording');
  await until(() => b.lines.some((l) => /Which recording/.test(l.text)));
  assert.match(b.lines.find((l) => /Which recording/.test(l.text)).text, /^I’ll do the rest: .*Which recording\?/);
});

test('installed meanwhile: he looks again and goes on with the same wish', async (t) => {
  const b = await lone(t);
  await b.ask('Make me a 3D fox');
  assert.match((await b.ask('it’s installed now')).text, /still can’t find Blender/);
  b.here.add('blender');
  await b.talk.submit('I’ve installed it now');
  await until(() => b.begun.length);
  assert.deepEqual(b.begun[0], { tool: 'blender', request: 'Make me a 3D fox' });
});

test('a recording that he can’t tell: the question comes first, and the newest one is offered', async (t) => {
  const b = await lone(t);
  b.put('music', 'Old talk.mp3', 900);
  const file = b.put('downloads', 'Interview.m4a', 5);
  const got = await b.ask('Cut the silence out of my recording');
  assert.match(got.text, /^Which recording\? The newest is “Interview\.m4a”\. You can also drop it on me\.$/);
  assert.deepEqual(got.acts.map((a) => a.label), ['Interview.m4a', 'Choose the recording']);
  assert.equal(b.begun.length, 0, 'nothing is promised or begun before the answer');
  await b.talk.submit('the newest one');
  await until(() => b.begun.length);
  assert.deepEqual(b.begun[0], { tool: 'audio', request: withFiles('Cut the silence out of my recording', [file]) });
});

test('dropped on the bar, selected, or chosen in the window: the wish goes on', async (t) => {
  const b = await lone(t), file = b.put('videos', 'Beach day.mp4');
  b.input.windows = [];
  await b.ask('make a video');
  assert.equal(b.lacking.dropped([path.join(os.tmpdir(), 'nothing.txt')]), false, 'that is for his file tools');
  assert.equal(b.lacking.dropped([file]), true);
  await until(() => b.begun.length);
  assert.ok(b.begun[0].tool === 'film' && b.begun[0].request.endsWith(`: “${file}”`));
  await b.talk.submit('make subtitles for my video');
  await until(() => b.lacking.open);
  b.pick([{ id: '1', files: [file] }]);
  await b.talk.submit('this one');
  await until(() => b.begun.length > 1);
  assert.match(b.begun[1].request, /^make subtitles for my video: “/i);
  assert.equal(b.lacking.open, null);
});

test('something else is no answer, and a photo has its question too', async (t) => {
  const b = await lone(t);
  await b.ask('Cut the silence out of my recording');
  assert.match((await b.ask('the newest one')).text, /^I find no recording/);
  await b.talk.submit('make a lo-fi beat');
  await until(() => b.begun.length);
  assert.equal(b.begun[0].tool, 'music');
  await b.talk.submit('stabilise beach.mp4');
  await until(() => b.lines.some((l) => /^I can’t find “beach\.mp4”\. Which file is it\?/.test(l.text)));
  b.input.windows = [];
  assert.match((await b.ask('edit my photo')).text, /^Which photo\?/);
});

test('“judge this” with nothing there asks for the file', async (t) => {
  const b = await lone(t), got = await b.ask('judge my essay');
  assert.match(got.text, /^What shall I judge\?/);
  assert.equal(got.acts.at(-1).label, 'Choose the file');
});

test('the newest file is a whole one of the right kind', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-new-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const n of ['a.mp3', 'b.mp3.crdownload', 'c.txt', '.d.mp3']) fs.writeFileSync(path.join(dir, n), 'x');
  fs.writeFileSync(path.join(dir, 'empty.mp3'), '');
  assert.equal(path.basename(await newest('audio', { downloads: dir })), 'a.mp3');
  assert.equal(await newest('film', { downloads: dir }), '');
});

test('without GIMP his own darkroom is offered only where it can do it', async (t) => {
  const b = await lone(t), got = await b.ask('crop my photo to a square in GIMP');
  assert.match(got.text, /^GIMP isn’t on this PC\. It’s free at gimp\.org\. (?:Shall I do it without GIMP\?|Say “it’s installed” once it is there)/);
  assert.equal(b.begun.length, 0);
  const far = await b.ask('make my photo look like a faded seventies film with GIMP');
  assert.ok(!far.acts?.length, 'that is too much for it, so it is not offered');
  assert.match(far.text, /it’s installed/);
});
