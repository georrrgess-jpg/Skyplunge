'use strict';
// The things Bob can draw by himself: that there are many, that every one of
// them is whole and about as large as his tables say, and that no two are alike.
const { test } = require('node:test');
const assert = require('node:assert');
const { compose } = require('../src/main/art/compose');
const { paint, GUIDE, PLACED, ALIASES } = require('../src/main/art/scene');
const { KIND, WORDS, ROLES, COATS } = require('../src/main/art/kinds');
const { CREATURES, FEET } = require('../src/main/art/creatures');
const { THINGS } = require('../src/main/art/things');
const { HOME: FURNITURE } = require('../src/main/art/rooms');
const { Pic, MEDIA } = require('../src/main/art/pic');
const { commission } = require('../src/main/art/direct');

const article = (n) => (/^(?:sheep|cherries)$/.test(n) ? 'some' : /^[aeiou]/.test(n) ? 'an' : 'a');

test('every subject has a drawing, a size and a place where it belongs', () => {
  assert.ok(Object.keys(KIND).length >= 90, `${Object.keys(KIND).length} subjects`);
  for (const [name, k] of Object.entries(KIND)) {
    assert.ok(CREATURES[name] || THINGS[name], `${name} can be drawn`);
    assert.ok(k.metres > 0 && k.size >= 30 && k.size <= 80 && k.high > 0.3 && k.wide > 0.3, name);
    // Furniture he sets up by himself when a room is asked for: its names would only cost words.
    assert.ok(FURNITURE[name] || GUIDE.includes(` ${name}`), `the model is told of ${name}`);
    const r = compose(`${article(name)} ${name}`);
    assert.ok(r?.sure && r.subject === name, `${name}: ${r?.missed}`);
    assert.match(r.script, new RegExp(`\\| ${name} -?\\d`), name);
  }
  for (const [word, name] of Object.entries(WORDS)) assert.ok(PLACED.has(name) && ALIASES[word] === name, word);
  for (const name of [...ROLES, ...Object.keys(COATS)]) assert.ok(PLACED.has(name), name);
});

test('each can be drawn in every medium, and no number goes wrong', () => {
  for (const medium of Object.keys(MEDIA)) for (const [name, draw] of [...Object.entries(CREATURES), ...Object.entries(THINGS)]) {
    for (const o of FEET.has(name) ? [{}, { walking: true }, { lying: true }] : [{}]) {
      const p = new Pic({ medium, seed: name });
      p.at(500, 800, 400).draw((s) => draw(s, undefined, o));
      const svg = p.finish();
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${name} in ${medium}`);
      assert.ok(svg.length > 500 && svg.length < 250000, `${name} in ${medium}: ${svg.length}`);
    }
  }
});

test('what people ask for every day is drawn, and what cannot be shown is not pretended', () => {
  for (const [wish, thing] of [
    ['draw an ice cream', 'icecream'], ['paint a plane over the sea', 'airplane'], ['draw a dolphin in the ocean', 'dolphin'], ['a polar bear in the snow', 'polarbear'], ['draw the eiffel tower at night', 'eiffeltower'],
    ['a knight and a dragon', 'dragon'], ['draw a soccer ball', 'ball'], ['a treasure chest on the beach', 'chest'], ['a stag in the forest', 'deer'], ['draw a lorry', 'truck'], ['a cat on the sofa', 'cat'],
    ['three sheep on a farm', 'sheep'], ['a squirrel on a branch', 'squirrel'], ['santa in the snow', 'santa'], ['a dog walking in the park', 'dog'], ['a table lamp', 'lamp'], ['a cup on a table', 'cup'], ['a woman looking at the camera', 'person'],
  ]) {
    const c = commission(wish), r = compose(c.subject || c.wish);
    assert.ok(r.sure, `${wish}: ${r.missed}`);
    assert.equal(r.subject, thing, wish);
  }
  for (const wish of ['a pirate ship', 'a cat in a santa hat', 'a chicken sandwich', 'a leopard print', 'a queen bed', 'a running fox', 'a knight fighting a dragon', 'an elephant on a table', 'a dragon flying over a castle']) assert.ok(!compose(wish)?.sure, wish);
});

test('two of the same are not the same: another coat, another pose, another view', () => {
  const some = (wish) => Array.from({ length: 24 }, (_, i) => compose(wish, { seed: `${wish} ${i}` }).script);
  const foxes = some('a fox');
  assert.equal(new Set(foxes).size, foxes.length, 'no two scripts alike');
  const walking = foxes.filter((s) => /\| fox [^|]* walking/.test(s)).length;
  assert.ok(walking > 3 && walking < 21, `${walking} of 24 on their feet`);
  assert.ok(foxes.some((s) => /\| frame /.test(s)) && foxes.some((s) => !/\| frame /.test(s)), 'some seen past a branch');
  assert.ok(foxes.some((s) => /sun 18/.test(s)) && foxes.some((s) => /sun 78/.test(s)), 'light from either side');
  assert.ok(new Set(some('a dragon').map((s) => /\| dragon [^|]*(#\w{6})/.exec(s)?.[1])).size >= 3);
  // But the same wish gives the same picture, and their own colour and pose win.
  assert.equal(compose('a fox').script, compose('a fox').script);
  for (const s of some('a white cat')) assert.match(s, /\| cat [^|]*#fdfcfa/);
  for (const s of some('a fox sitting in the forest')) assert.doesNotMatch(s, /\| fox [^|]* walking/);
});

test('one light: a shadow towards the eye, a bright edge to the sun, and neither where there is none', () => {
  const scene = (sun, medium) => paint(`sky day | sun ${sun} 20 6 | hills 60 | fox 50 90 50`, { medium }).svg;
  const lean = (svg) => Number(/matrix\(1 0 (-?[\d.]+)/.exec(svg)?.[1]);
  assert.ok(lean(scene(15)) < 0 && lean(scene(85)) > 0, `${lean(scene(15))} and ${lean(scene(85))}`);
  assert.match(scene(15), /<feOffset/);
  for (const medium of ['flat', 'ink', 'colouring', 'neon']) assert.doesNotMatch(scene(15, medium), /feOffset|matrix\(1 0/, medium);
  assert.doesNotMatch(paint('fox 50 90 50', { clear: true }).svg, /feOffset|matrix\(1 0/);
  // What swims has the water in front of it.
  assert.match(compose('a whale in the sea').script, /\| whale [^|]*\|(?:[^|]*\|)* waterline /);
});

test('all of it can still be looked at, and quickly', () => {
  for (const wish of ['a deer in the forest', 'a peacock in the garden', 'a knight and a dragon', 'an elephant and a mouse']) {
    const t = Date.now(), { svg } = paint(compose(wish).script, {});
    assert.ok(Date.now() - t < 2000, `${wish}: ${Date.now() - t} ms`);
    assert.ok(svg.length < 4e6, `${wish}: ${svg.length}`);
  }
});

test('what stands before mountains or a town stands on ground, not in the sky', () => {
  const svg = (script) => paint(script, { seed: 'a' }).svg;
  assert.equal(svg('sky sunset | mountains 60 | castle 30 82 50'), svg('sky sunset | mountains 60 | ground 59.4 | castle 30 82 50'));
  assert.equal(svg('sky dusk | mountains 55 | snow 60 | fox 50 86 34'), svg('sky dusk | mountains 55 | ground 54.4 #f4f8fd | snow 60 | fox 50 86 34'), 'where it snows the ground is white');
  assert.equal(svg('sky night | city 74 | car 40 90 14'), svg('sky night | city 74 | ground 73.4 #8b91a1 | car 40 90 14'));
  // A bird in the air needs none, and who names the land gets that land.
  assert.notEqual(svg('sky day | mountains 60 | bird 30 30 10'), svg('sky day | mountains 60 | ground 59.4 | bird 30 30 10'));
  assert.notEqual(svg('sky day | mountains 60 | sea 62 | boat 40 80 14'), svg('sky day | mountains 60 | ground 59.4 | sea 62 | boat 40 80 14'));
});
