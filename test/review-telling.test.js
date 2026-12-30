'use strict';
// Results are told in time while something is still being made for another wish, and what is made is told with its own.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');

/** Two wishes at once: a model with an essay to it (1), and two things on the web (2). */
function two(t) {
  const { talk } = rig(t), { jobs } = talk, told = [];
  Object.assign(jobs.times, { together: 80, near: 40, made: 700 });
  jobs.tellOf = (list) => list.length && told.push(list.map((j) => j.title));
  const job = (id, group, kind) => ({ id, group, kind, title: id, text: id, result: 'x', state: 'background' });
  const model = job('model', 1, 'craft'), essay = job('essay', 1, 'think'), hotel = job('hotel', 2, 'web'), flight = job('flight', 2, 'web');
  jobs.asides = [model, essay, hotel, flight];
  jobs.groups.set(1, new Set([model, essay])).set(2, new Set([hotel, flight]));
  const over = (j) => ((j.ended = 'done'), (jobs.asides = jobs.asides.filter((x) => x !== j)), jobs.report(j));
  return { jobs, told, over, model, essay, hotel, flight };
}

test('a result of one wish is not kept for minutes because something is being made for another', async (t) => {
  const { told, over, hotel, essay, model } = two(t);
  over(hotel);
  over(essay);
  await sleep(250);
  assert.deepEqual(told, [['hotel']]);
  over(model);
  assert.deepEqual(told, [['hotel'], ['essay', 'model']]);
});

test('and what waits for the thing that is made is not told by the clock of the other wish', async (t) => {
  const { told, over, hotel, essay, model } = two(t);
  over(essay);
  over(hotel);
  await sleep(250);
  assert.deepEqual(told, [['hotel']]);
  over(model);
  assert.deepEqual(told, [['hotel'], ['essay', 'model']]);
});

test('though not for ever', async (t) => {
  const { told, over, essay } = two(t);
  over(essay);
  await sleep(900);
  assert.deepEqual(told, [['essay']]);
});
