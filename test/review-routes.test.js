'use strict';
// Between the parts: a sentence that Bob 8.3 knew still goes to the same one, also a minute after something was made in a
// program and while something is being made; what came with 9.0 goes to the one that it is for. All parts stand beside each
// other here, as in the app. The sentences are in ./corpus/review-routes.json; ./review-routes.js asks an older Bob the same.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { asker, askAll } = require('./review-routes');
const { everyone } = require('./all-parts');
const SAID = require('./corpus/review-routes.json');

const ask = asker(require('node:path').join(__dirname, '..'));
/** Those that went to somebody else. */
const astray = async (t, rows) => (await askAll(ask, t, rows.map(([line]) => line))).map((g, i) => (g.who === rows[i][1] ? '' : `${rows[i][0]}: ${g.who} instead of ${rows[i][1]}`)).filter(Boolean);
const about = (name, rows, least) => test(name, { timeout: 180000 }, async (t) => {
  t.setMaxListeners?.(0);
  assert.ok(rows.length >= least);
  assert.deepEqual(await astray(t, rows), []);
});

about('what Bob 8.3 could do still goes where it went', SAID.everyday, 300);
about('a beat or a film that is there, or in the works, takes no everyday sentence', SAID.beside, 30);
about('what is said about a thing that was made goes to it', SAID.made, 14);
about('what came with 9.0 goes to the one that it is for', SAID.new, 60);

test('how a thing is to be is no second thing to make, and what goes with it is', async (t) => {
  const { parts } = await everyone(t), kinds = (text) => parts.crew.partsOf(text).parts.map((p) => p.kind);
  for (const [text, want] of [
    ['make a presentation about volcanoes for my class, 8 slides, with notes for five minutes', ['craft:slides']],
    ['make an Instagram carousel about sleep, 4 slides', ['craft:picture']],
    ['clean up my latest recording and make an MP3', ['craft:audio']],
    ['make a beat and make it loop', ['craft:music']],
    ['make a slide deck about our plan, 5 slides, and a poster for the talk', ['craft:slides', 'craft:picture']],
    ['make a beat and a poster for it', ['craft:music', 'craft:picture']],
    ['make a presentation about bees, then a poster about them', ['craft:slides', 'craft:picture']],
  ]) assert.deepEqual(kinds(text), want, text);
});

test('the model hears of the tools for a thing to be made, and not for a picture that is there', async (t) => {
  const { fits } = (await everyone(t)).parts.craft, keys = (text) => fits(text).map((x) => x.key);
  for (const text of ['I want to see the pictures from Christmas', 'put the picture on the desktop', 'make a google doc about whales', 'draw me a diagram of the water cycle']) assert.deepEqual(keys(text), [], text);
  assert.ok(keys('build a wiring plan for an Arduino').includes('circuit'));
});

test('“no save” is a limit, “no, save it” a change of mind, and “I mean” in a definition neither', () => {
  const { wish } = require('../src/main/sense/wish'), { torn, does } = require('../src/main/sense/covers');
  assert.equal(wish('Draw an apple in Paint, no API and no save').turned, false);
  assert.equal(wish('open Word, no, save it').turned, true);
  assert.ok(!torn('When I say go, I mean start.') && torn('set an alarm for seven, I mean eight'));
  assert.ok(!does('what does come out and play mean?') && does('open Word and play some music'));
});
