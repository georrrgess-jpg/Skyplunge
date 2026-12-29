'use strict';
// Find the answer in the captions even when the same words come up in a preview.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Film } = require('../src/main/video/answer');
const { cuesOf, passagesOf } = require('../src/main/video/captions');
const { Index } = require('../src/main/video/search');

function film(rows) {
  const cues = cuesOf(rows);
  return new Film({ cues, passages: passagesOf(cues), chapters: [] });
}

test('a date, frequency or count next to the subject beats a repeated mention', () => {
  for (const [q, preview, answer] of [
    ['When was the bridge built?', 'The bridge was built over the river. The bridge was built of iron.', 'The bridge was built in 1931.'],
    ['How often is the filter cleaned?', 'The filter is cleaned and the other filter is also cleaned.', 'The filter is cleaned every week.'],
    ['How many nests did the rangers count?', 'The rangers count nests in spring. We went to 12 parks.', 'The rangers count twelve nests in spring. We went to parks.'],
    ['coffee filter', 'filter coffee', 'coffee filter'],
  ]) {
    const f = film([[0, 5, preview], [80, 85, answer]]);
    assert.equal(f.question(q).found.hits[0].p.at, 80, q);
  }
});

test('the jump is to the matching cue inside a passage, including spoken numbers', () => {
  const f = film([[0, 4, 'We measured the bridge.'], [4, 8, 'The river flooded every spring.'], [8, 12, 'The bridge opened in 1931.'], [12, 16, 'It had forty two lights.']]);
  assert.equal(f.passages.length, 1);
  for (const [q, at] of [['When was the bridge opened?', 8], ['42', 12], ['river', 4], ['42', 12]]) {
    assert.equal(f.exact(f.question(q).found.hits[0].p, q), at, q);
  }
});

test('a phrase can straddle a cut, but not a long pause or a chapter boundary', () => {
  const score = (at, chapter) => {
    const index = new Index([
      { id: 1, at: 0, to: 16, chapter: 'Building', text: 'We need a copper' },
      { id: 2, at, to: at + 10, chapter, text: 'pipe for the drain.' },
    ]);
    const hit = index.find('copper pipe').hits.find((h) => h.p.id === 2);
    assert.equal(hit.offset, 0);
    return hit.score;
  };
  const joined = score(16, 'Building'), gap = score(80, 'Building');
  assert.ok(joined > gap);
  assert.equal(score(16, 'Repair'), gap);
});

test('a search synonym cannot serve as a quote from the video', () => {
  const f = film([[0, 4, 'A photo of the harbor.'], [4, 8, 'Audio quality varies.']]);
  assert.equal(f.exact(f.passages[0], 'sound'), 4);
  assert.equal(f.second(1, 'sound quality varies'), null);
});

test('a remembered line uses the little words too and jumps to the cue where it begins', () => {
  const f = film([[0, 5, 'The station is near the house. The station is closed.'], [80, 84, 'We arrive downtown.'], [84, 88, 'And then at the'], [88, 92, 'station we change trains.']]);
  for (const q of ['and then at the station', 'Where did they say "and then at the station"?']) {
    assert.equal(f.exact(f.question(q).found.hits[0].p, q), 84);
  }
});
