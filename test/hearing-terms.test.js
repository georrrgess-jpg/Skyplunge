'use strict';
// The words of Blender, FL Studio, LaTeX and the like, which a transcriber writes down as everyday ones.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { expects, mendTerms, FIELDS } = require('../src/main/hearing-terms');
const { vocabulary } = require('../src/main/hearing');
const { everyone } = require('./all-parts');

test('what was misheard is put right in the program that it belongs to', () => {
  for (const [text, front, meant] of [
    ['exclude the top face by two', 'cup.blend - Blender', 'extrude the top face by two'], ['you be unwrap it and add a key frame', 'cup.blend - Blender', 'UV unwrap it and add a keyframe'],
    ['turn the high hats down and side change the bass', 'song.flp - FL Studio', 'turn the hi-hats down and sidechain the bass'], ['put a river on the vocals', 'song.als - Ableton Live', 'put a reverb on the vocals'],
    ['add the source with zo tero and fix the la tech', 'Thesis - Overleaf - Google Chrome', 'add the source with Zotero and fix the LaTeX'], ['set the in phil to twenty', 'box.stl - PrusaSlicer', 'set the infill to twenty'],
    ['open the fair light page', 'trip - DaVinci Resolve', 'open the Fairlight page'], ['fix the turning between the A and the V', 'logo.ai - Adobe Illustrator', 'fix the kerning between the A and the V'],
    ['get rebase onto main', 'app - Visual Studio Code', 'git rebase onto main'], ['make a close card of this', 'Biology - Anki', 'make a cloze card of this'],
  ]) assert.equal(mendTerms(text, { front }).text, meant);
});

test('a name that means nothing else is put right anywhere, and so is a sentence that speaks of the trade itself', () => {
  assert.equal(mendTerms('make a lamp in tinker cat').text, 'make a lamp in Tinkercad');
  assert.equal(mendTerms('in Blender exclude the front by three').text, 'in Blender extrude the front by three');
});

test('everyday words stay what they are', () => {
  for (const [text, front] of [
    ['exclude the first row', 'Budget - Excel'], ['turning is hard on the last corner', ''], ['the river on the map', 'Maps - Google Chrome'], ['close cards I don’t need', 'Trello - Google Chrome'], ['jason from work called', ''], ['the current in the river', 'map - Figma'],
    ['get the log', 'app - Visual Studio Code'], ['hang the high hat on the hook', ''], ['exclude the top face', 'Notes on Blender - Word'], ['write “high hat” there', 'song.als - Ableton Live'], ['get push notifications on my phone', ''],
  ]) assert.deepEqual(mendTerms(text, { front }), { text }, text);
  assert.deepEqual(mendTerms('get status', { front: 'app - Visual Studio Code', known: () => true }), { text: 'get status' });
});

test('of the thousands of other sentences that are tested here, hardly one is touched in any of these programs', () => {
  const fs = require('node:fs'), dir = require('node:path').join(__dirname, 'corpus'), said = new Set(), touched = [];
  const walk = (v) => { if (typeof v === 'string') said.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  for (const f of fs.readdirSync(dir).filter((n) => /\.js(?:on|onl)?$/.test(n))) walk(f.endsWith('.jsonl') ? fs.readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : require(`${dir}/${f}`));
  for (const s of said) for (const program of ['', 'Blender', 'Ableton Live', 'Overleaf', 'Visual Studio Code', 'Figma', 'DaVinci Resolve', 'KiCad', 'Anki']) if (mendTerms(s, { front: `a - ${program}` }).from) touched.push(`${program}: ${s}`);
  assert.ok(said.size > 7000);
  assert.ok(touched.length < 20, touched.slice(0, 25).join('\n'));
});

test('what is written as it should be is never changed', () => {
  for (const [name, [, words]] of Object.entries(FIELDS)) for (const w of words) for (const t of [`${w}`, `the ${w} here`]) assert.equal(mendTerms(t, { front: { blender: 'a - Blender', music: 'a - Ableton Live', papers: 'a - Zotero', making: 'a - KiCad', film: 'a - DaVinci Resolve', design: 'a - Figma', code: 'a - GitHub', words: 'a - Anki' }[name] }).text, t);
});

test('the transcriber is told to expect the words of the program in front, and only those', () => {
  assert.ok(expects('cup.blend - Blender').includes('extrude'));
  assert.deepEqual(expects('Holiday photos'), []);
  assert.ok(vocabulary({ trade: expects('song - FL Studio') }).includes('hi-hat'));
});

test('through the whole app: the sentence comes to the model as it was meant', async (t) => {
  const b = await everyone(t);
  b.input.windows = [{ id: 10, title: 'cup.blend - Blender', exe: 'blender', front: true }];
  assert.equal(b.talk.heardAs('exclude the top face by two millimetres').text, 'extrude the top face by two millimetres');
  assert.ok(b.talk.expected('cup.blend - Blender').trade.includes('bevel'));
});
