'use strict';
// "Make an apple" is an apple with its colours, stalk and leaf, and nobody calls a grey ball done.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { unfinished } = require('../src/main/finish');
const { measure } = require('../src/main/critic/measures/model');
const { starter } = require('../src/main/craft/blender/workshop');
const { purpose } = require('../src/main/craft/blender/wish');
const { notesFor } = require('../src/main/prompt');
const { advice } = require('../src/main/guides');

const front = { exe: 'blender', title: 'Blender 4.5' }, steps = (...lines) => lines.map((line) => ({ op: 'press', line }));
const FACTS = { objects: 3, faces: 900, size: [1, 1, 1], unit: 1, materials: 2, bare: [], view: { fill: 0.8, cut: 0 }, picture: { mean: 0.5, spread: 0.1, dark: 0, burnt: 0 } };
const grave = (request, facts) => measure({ request, made: { facts: { all: { ...FACTS, ...facts } } } }).filter((f) => f.grave).map((f) => f.what).join(' ');

test('a shape made by hand in Blender is not done without a colour', () => {
  const made = steps('key shift+a', 'press UV Sphere', 'key s');
  assert.match(unfinished({ wish: 'make an apple on screen', entries: made, front }), /no colour.*Base Color.*Material Preview/);
  assert.match(unfinished({ wish: 'add a mug to the scene', entries: made, front }), /no colour/);
  assert.equal(unfinished({ wish: 'make an apple', entries: [...made, ...steps('press Base Color')], front }), '');
});

test('nobody is held up over a step of their own work, a bare shape they asked for, or another program', () => {
  const made = steps('key shift+a');
  for (const wish of ['make a cube', 'add a new material', 'make it bigger', 'make a loop cut', 'make an apple without colours', 'make only the shape of an apple', 'model a mug for 3D printing', 'delete the lamp']) assert.equal(unfinished({ wish, entries: made, front }), '', wish);
  assert.equal(unfinished({ wish: 'make an apple', entries: made, front: { exe: 'notepad', title: 'Untitled - Notepad' } }), '');
  assert.equal(unfinished({ wish: 'make an apple', entries: [], front }), '');
});

test('a model that is bare or all grey is sent back, one that is pale by nature is not', () => {
  assert.match(grave('make an apple', { bare: ['Apple'] }), /No colour or material on “Apple”/);
  assert.match(grave('make an apple', { plain: true }), /grey, black or white/);
  assert.equal(grave('make an apple', { plain: false }), '');
  for (const wish of ['make a snowman', 'a white vase', 'a marble statue', 'a gray elephant', 'a skull', 'an apple without colours', 'an apple for 3D printing']) assert.equal(grave(wish, { plain: true }), '', wish);
  assert.equal(grave('a holder I can 3D print', { bare: ['Holder'], print: { mm: [50, 50, 50] } }), '');
  const one = measure({ request: 'make an apple', made: { facts: { all: { ...FACTS, objects: 1, materials: 1 } } } });
  assert.match(one.map((f) => f.what).join(' '), /one piece in one material/);
});

test('a plain fruit comes ready with the kit and is watched when it is to be on the screen', () => {
  assert.match(starter('make an apple on screen in Blender'), /bob\.fruit\('apple'\)/);
  assert.match(starter('Make a green apple in Blender.'), /color='#86a52b'/);
  for (const other of ['make a blue banana in blender', 'make an apple and a pear in blender', 'make a rotten apple in blender', 'make an apple pie in blender']) assert.equal(starter(other), '', other);
  assert.equal(purpose('make an apple on screen').watch, true);
  assert.equal(purpose('make an apple on my screen').watch, true);
  assert.equal(purpose('make a phone with a big screen').watch, false);
});

test('whoever makes something in a program is told to go further, and nobody else is', () => {
  const has = (text) => notesFor({ text }).some((n) => n.key === 'beyond.js');
  for (const text of ['make an apple in blender', 'make a beat in FL Studio', 'design a poster in Canva', 'make an apple on screen', 'create a presentation about bees in PowerPoint']) assert.ok(has(text), text);
  for (const text of ['open blender', 'what time is it', 'make a note to buy apples', 'send Anna an email', 'play a song']) assert.ok(!has(text), text);
  const told = advice({ front, texts: 'make an apple', wish: 'make an apple' }).map((a) => a.text).join('\n');
  assert.match(told, /finished only with.*Base Color.*Material Preview/);
  assert.doesNotMatch(advice({ front, texts: 'render this', wish: 'render this' }).map((a) => a.text).join('\n'), /finished only with/);
});

test('with Blender in front a thing is made there, before their eyes; a step of their own work stays with the hands', async (t) => {
  const { bob, until } = require('./crew-rig'), { Craft } = require('../src/main/craft'), fs = require('node:fs'), path = require('node:path');
  const real = require('../src/main/craft/tools/blender'), made = [];
  const tool = { key: 'blender', name: 'Blender', makes: 'models', critic: 'model', brief: 'x', wants: real.wants, follows: real.follows, starter: real.starter,
    async make({ source, request, dir }) {
      made.push({ source, request });
      const file = path.join(dir, 'it.blend');
      fs.writeFileSync(file, 'x');
      return { files: [{ path: file, what: 'the scene' }], pictures: [], facts: {}, notes: [] };
    } };
  const b = await bob(t);
  b.ctx.craft = new Craft({ tools: new Map([['blender', tool]]) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  let win = front;
  const input = (b.ctx.agent.input ||= {});
  input.front = () => win;
  b.ctx.agent.front = () => win;
  await b.talk.submit('make an apple on screen');
  await until(() => made.length === 1);
  assert.match(made[0].source, /bob\.fruit\('apple'\)/);
  assert.equal(purpose(made[0].request).watch, true, 'they see it grow');
  await until(() => !b.talk.jobs.asides.some((j) => !j.ended));
  for (const [text, w] of [['make a cube', front], ['make the lamp bigger', front], ['add an apple to the scene', front], ['make a backup', front], ['make an apple on screen', { exe: 'notepad', title: 'Untitled - Notepad' }]]) {
    win = w;
    await b.talk.submit(text);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(made.length, 1, text);
  }
});

test('everyday things have a line of their own kind, and mere deeds none', async (t) => {
  const { beyond } = require('../src/main/packs/beyond');
  for (const [wish, has] of [
    ['make a budget for our holiday in excel', /formulas.*guesses/], ['write my cv in word', /figures before duties/], ['plan a week of dinners for four', /shopping list/], ['make a timetable for my exams', /back from the date/], ['write a complaint to the airline', /until when/],
    ['compare three washing machines for me', /clear pick/], ['plan a day in Montreal with two kids', /rain/], ['clean up this contact list', /doubles/], ['write the minutes of this meeting', /decisions first/], ['answer this customer who wants a refund', /every question/], ['make a chart of my spending in this sheet', /kind that fits/], ['make an invitation for Leo’s party in word', /weekday/],
  ]) assert.match(beyond(wish), has, wish);
  for (const wish of ['open the budget', 'print my cv', 'what is a budget', 'copy the chart', 'close the invitation', 'compare these two files', 'make the title bigger', 'send Anna an email', 'read the letter to me', 'how much did I spend', 'reply yes', 'make a new folder']) assert.equal(beyond(wish), '', wish);
  for (const wish of ['make a budget', 'write a complaint to the airline', 'plan a day in Montreal']) assert.ok(beyond(wish).length < 520, wish);

  const { day } = require('./helpful-rig'), b = await day(t);
  const { asked } = await b.tell('make a budget for our holiday in this sheet');
  assert.match(asked.find((a) => !a.aside).all, /totals and shares as formulas/);
  assert.match(b.talk.jobs.givenTo({ text: 'plan a weekend in Quebec', kind: 'think', after: [] }), /one alternative for rain/);
  assert.equal(b.talk.jobs.givenTo({ text: 'look up the opening hours', kind: 'think', after: [] }), '');
});
