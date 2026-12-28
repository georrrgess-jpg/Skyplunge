'use strict';
// Rooms, streets and what stands on a table: what is understood, what he leaves to others, and that all of it can be drawn.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compose } = require('../src/main/art/compose');
const { paint } = require('../src/main/art/scene');
const { roomIn } = require('../src/main/art/rooms');

const lines = (script) => script.split(' | ').map((x) => x.split(' '));
const at = (script, name) => { const [, x, y, size, colour] = lines(script).find((w) => w[0] === name) || []; return name && x && { x: +x, y: +y, size: +size, colour }; };

test('a room is furnished, in the colours that were said, and nobody is in it who was not named', () => {
  for (const [wish, need] of [['a living room', ['window', 'sofa', 'rug', 'coffeetable']], ['a cosy bedroom', ['bed', 'nightstand', 'lamp', 'window']], ['a small kitchen', ['counter', 'fridge', 'table']], ['a bathroom', ['bathtub', 'basin']], ['a home office', ['bookcase', 'table', 'laptop']], ['a dining room', ['table', 'chair', 'pendant']], ['a kids room', ['bed', 'ball']]]) {
    const r = compose(wish, { ratio: 1.5 });
    assert.ok(r.sure && r.room, wish);
    for (const name of need) assert.ok(at(r.script, name), `${wish}: ${name}`);
    assert.equal(at(r.script, 'person'), undefined, wish);
    assert.deepEqual(paint(r.script, { w: 900, h: 600 }).unknown, [], wish);
    assert.ok(compose(wish, { ratio: 0.7 }).script.length, `${wish}, upright`);
  }
  assert.equal(at(compose('a living room with a green sofa').script, 'sofa').colour, '#4fa35b');
  assert.ok(compose('a kitchen with yellow cupboards').sure, 'he draws it himself');
  assert.deepEqual(compose('a bedroom with cabinets').missed, ['cabinets'], 'there are none in it');
  assert.equal(at(compose('a kitchen with yellow cupboards').script, 'counter').colour, at(compose('a yellow kitchen').script, 'counter').colour);
  assert.match(compose('a kitchen with a red table').script, /table [\d. ]+ #e5484d/);
  assert.match(compose('a cosy living room with a fireplace at night').script, /^light night.*\| fireplace /);
  const cat = compose('a cat on the sofa in a living room').script, [on, sofa] = [at(cat, 'cat'), at(cat, 'sofa')];
  assert.ok(on.y < sofa.y - 5 && Math.abs(on.x - sofa.x) < 10, 'on it, not in front of it');
});

test('what only sounds like a room is none, and what he cannot show is left to others', () => {
  for (const t of ['a waiting room', 'a court room', 'a study of a horse', 'an escape room', 'an office chair', 'a kitchen table', 'a bathroom mirror', 'a library card', 'a kitchen knife']) assert.equal(roomIn(t), null, t);
  for (const [t, kind] of [['a living room interior', 'living'], ['a kitchen at night', 'kitchen'], ['a bedroom design in blue', 'bedroom'], ['an old library full of books', 'study']]) assert.equal(roomIn(t), kind, t);
  assert.equal(compose('a living room with a pool table').sure, false);
  assert.equal(compose('a kitchen with a hologram machine').sure, false);
});

test('a street has houses on both sides and shines in the rain; a bridge stands in water, a train on rails', () => {
  const street = compose('a street in the rain').script;
  assert.match(street, /\| street 58 \d wet \|/);
  assert.match(street, /holding:umbrella/);
  assert.match(compose('a dog on a street at night').script, /sky night.*street 58 \d \|.*\| dog /);
  assert.match(compose('a bridge').script, /\| sea 63 .*\| bridge /);
  assert.match(compose('a stone bridge over a river').script, /\| sea 77 .*\| stonebridge /);
  const train = compose('a train').script;
  assert.match(train, /\| rails 90 \| train /);
  assert.doesNotMatch(train, /road/);
  // With somebody beside it, the rails lie under the train and behind their feet, and its engine is in the picture.
  for (const wish of ['a man next to a train', 'a woman next to a red train', 'a train and a cow']) {
    const { script } = compose(wish), rails = Number(/rails ([\d.]+)/.exec(script)[1]), [, x, y, how] = / train ([\d.]+) ([\d.]+) [\d.]+([^|]*)/.exec(script), [, feet] = / (?:man|woman|cow) [\d.]+ ([\d.]+)/.exec(script);
    assert.ok(rails === Number(y) && feet - rails > 6, `${wish}: ${script}`);
    if (/behind/.test(how)) assert.equal(/flip/.test(how), x < 50, `${wish}: the engine is on the side of whoever stands there`);
  }
  for (const s of [street, train]) assert.deepEqual(paint(s, { w: 900, h: 600 }).unknown, []);
});

test('what is put on a table stands on it', () => {
  for (const wish of ['a table with a vase of flowers', 'a cup and a book on a table', 'a vase on a table']) {
    const { script, sure } = compose(wish), table = at(script, 'table');
    assert.ok(sure, wish);
    for (const name of ['vase', 'cup', 'book']) { const o = at(script, name); if (o) assert.ok(o.y < table.y - table.size * 0.6 && Math.abs(o.x - table.x) < table.size * 0.5, `${wish}: ${name}`); }
  }
});

test('a turtle has wings for arms in the water and feet on the beach; an ice cream cone is known', () => {
  assert.match(compose('a sea turtle').script, /seaturtle/);
  assert.match(compose('a turtle under water').script, /seaturtle/);
  assert.match(compose('a turtle on the beach').script, /\| turtle /);
  assert.deepEqual([compose('an ice cream cone').sure, compose('an ice cream cone').subject], [true, 'icecream']);
});
