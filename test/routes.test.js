'use strict';
// Does every sentence reach the right part? All of ./corpus/parts.js, each said to a new Bob with every part of him,
// with scripted replies: who takes it, that nobody takes it twice, and that only the risky ones ask first.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ask, askAll } = require('./routes');
const { SAID } = require('./corpus/parts');

// What ends their work, or cuts off a mouse, a headset or the internet that he hears with.
const RISKY = ['restart my computer', 'shut down in an hour', 'empty the recycle bin', 'put the PC to sleep', 'turn off the PC at 11', 'turn Bluetooth off', 'turn off the wi-fi', 'turn the wifi off', 'wifi off', 'turn off the bluetooth', 'close everything but Word'];
// The ways out that a part itself takes: they stand beside it, and do not take it once more.
const WAYS = new Set(['quick', 'agent', 'question', 'approval', 'art', 'alongside', 'web', 'here', 'in line', 'again', 'stop']);

test('every sentence reaches the part it is for, once', { timeout: 300000 }, async (t) => {
  const rows = Object.entries(SAID).flatMap(([who, list]) => list.map((line) => ({ who, line })));
  assert.ok(rows.length >= 500);
  assert.equal(new Set(rows.map((r) => r.line)).size, rows.length, 'one is in the list twice');
  const got = await askAll(t, rows.map((r) => r.line)), wrong = [], twice = [], asked = [];
  rows.forEach(({ who, line }, i) => {
    // A part that understood it and passed it on, for want of a file or a window in the pretend world, was the right one.
    // A wish that he splits is for the crew, which hands each piece to the part that it is for.
    const g = got[i], split = g.who === 'crew' && who.split('|').includes('crew'), takers = new Set(split ? [] : g.all.filter((x) => !WAYS.has(x) && !g.tried.includes(x)));
    if (!who.split('|').some((w) => w === g.who || g.tried.includes(w))) wrong.push(`${line}: ${g.who} instead of ${who}`);
    if (takers.size > 1) twice.push(`${line}: ${[...takers].join(' and ')}`);
    if (takers.size && g.all.includes('quick') && /^(?:agent|question)$/.test(g.all.at(-1)) && !/\bagent\b/.test(who)) twice.push(`${line}: answered, and the model asked as well`);
    if (g.asks && !RISKY.includes(g.text.replace(/^um /, ''))) asked.push(`${line}: ${g.asks}`);
  });
  assert.deepEqual(wrong, []);
  assert.deepEqual(twice, []);
  assert.deepEqual(asked, []);
});

test('what is risky asks first', async (t) => {
  for (const line of RISKY) assert.ok((await ask(t, line)).asks, line);
});
