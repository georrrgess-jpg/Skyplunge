'use strict';
// "Mock up a poster": a free sketch by Bob himself, nothing on it that was not said, and the painted one only after a yes
// to a price that has been named.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bench } = require('./art-bench');
const { mockWish, aboutMock, sheet, paintPrompt, palette } = require('../src/main/art/mockup');
const C = require('../src/main/art/colour');

const words = (svg) => [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim()).filter(Boolean);

test('what is meant by a mock-up, and what is not', () => {
  const kind = (t) => mockWish(t)?.kind;
  for (const [text, want] of [
    ['mock up a poster for a jazz night', 'poster'], ['Bob, make me a mock-up of a logo for a bakery called Crumb', 'logo'], ['mock up a label for my honey', 'label'], ['mock up a living room with a green sofa', 'room'], ['mock up a room', 'room'], ['sketch a quick mockup of a concert poster', 'poster'],
  ]) assert.equal(kind(text), want, text);
  for (const text of ['mock up a website for my shop', 'mock up an app', 'make me a poster for a jazz night', 'what is a mock-up', 'mock exam tomorrow', 'make room for the poster', 'open the mockup folder']) assert.equal(mockWish(text), null, text);
  assert.equal(mockWish('mock up a logo for a bakery called Crumb').name, 'Crumb');
  assert.deepEqual([aboutMock('yes').short, aboutMock('paint it').what, aboutMock('another layout').what, aboutMock('in other colours').what, aboutMock('in green and gold').what], [true, 'paint', 'layout', 'colours', 'colours']);
  for (const text of ['paint the kitchen', 'what time is it', 'make the sky darker', 'yes I know him']) assert.equal(aboutMock(text), null, text);
});

test('nothing stands on the sheet that nobody said, and all of it can be read', () => {
  for (const [text, said] of [['mock up a poster for a jazz night', /jazz night/i], ['mock up a logo for a bakery called Crumb', /crumb|bakery/i], ['mock up a label for a jar of honey called Golden Hour', /golden hour|honey/i]]) for (const turn of [0, 1, 2]) {
    const svg = sheet({ ...mockWish(text), turn }), all = words(svg);
    assert.ok(all.length, text);
    assert.match(all.join(' '), said, `${text}, layout ${turn}`);
    const heard = `${text} ${mockWish(text).name}`.toLowerCase();
    for (const w of all.flatMap((x) => x.toLowerCase().split(/[^a-z0-9]+/)).filter((x) => x.length > 2)) assert.ok(heard.includes(w), `${text}, layout ${turn}: “${w}” was never said`);
    assert.doesNotMatch(svg, /undefined|NaN/);
  }
  assert.match(words(sheet(mockWish('mock up a poster'))).join(' '), /your title/i, 'without words there is an empty place for them');
  for (const tint of [0, 1, 2, 3, 4, 5]) { const p = palette({ ...mockWish('mock up a poster for a jazz night'), tint }), lum = (c) => C.luma(c); assert.ok(Math.abs(lum(p.ink) - lum(p.paper)) > 0.3, `colours ${tint}`); }
});

test('a sketch costs nothing, says what the painted one would, and only a yes pays for it', async (t) => {
  const s = await bench(t);
  await s.ask('mock up a poster for a jazz night');
  assert.equal(s.fake.asked.length, 0, 'his own work');
  assert.equal(s.b.item.kind, 'picture');
  assert.match(s.b.item.actions[0].label, /^Paint it · about \d+ cents?$/);
  assert.match(s.studio.version.did, /sketch/);
  await s.ask('another layout');
  await s.ask('in green and gold');
  assert.equal(s.fake.asked.length, 0);
  assert.equal(s.studio.now.versions.length, 3);
  assert.deepEqual([s.studio.version.mock.turn, s.studio.version.mock.colours.length], [1, 2]);
  await s.ask('yes');
  assert.equal(s.fake.asked.length, 1);
  assert.equal(s.fake.asked[0].images.length, 1, 'his sketch is what it is painted after');
  assert.match(s.fake.asked[0].prompt, /finished, printable poster[\s\S]*The only lettering, spelled exactly: “Jazz Night”/i);
  assert.equal(s.studio.version.did, 'Painted');
  assert.equal(s.studio.version.mock, undefined);
  assert.equal(s.studio.past().list.length, 4, 'the sketches are still there');
});

test('with all of Bob loaded it is the free sketch too, and not the painting that costs something', async (t) => {
  const { ask } = require('./routes');
  for (const [i, line] of ['mock up a poster for a jazz night', 'make me a mock-up of a logo for my bakery', 'mock up a living room'].entries()) await t.test(line, async (t) => {
    const r = await ask(t, line);
    assert.equal(r.who, 'art', `${i}`);
    assert.ok(!r.all.includes('visual'), r.all.join());
    assert.doesNotMatch(r.said, /^Painting/);
  });
});

test('without a key there is a sketch and no offer; a dear one is asked about', async (t) => {
  const none = await bench(t, { key: false });
  await none.ask('mock up a logo for a bakery called Crumb');
  assert.ok(none.studio.version.mock);
  assert.ok(none.b.item.actions.every((a) => !/paint/i.test(a.label)));
  assert.match(paintPrompt(mockWish('mock up a living room with a green sofa')), /interiors magazine[\s\S]*No text/);
});

test('a room is furnished by his own hand, and another layout is another room', async (t) => {
  const s = await bench(t);
  await s.ask('mock up a living room with a green sofa');
  assert.equal(s.fake.asked.length, 0);
  assert.equal(s.studio.version.mock.kind, 'room');
  const m = s.studio.version.mock, first = sheet(m);
  for (const [other, words] of [[{ turn: 1 }, 'mirrored'], [{ turn: 2 }, 'with the window in the middle'], [{ tint: 1 }, 'in other colours']]) assert.ok(first !== sheet({ ...m, ...other }), words);
  assert.match(first, /<svg/);
  assert.ok(sheet(mockWish('mock up a room')), 'without a name it is a living room');
  assert.match((await s.studio.mockUp(mockWish('mock up a living room with a jukebox'))).text, /Not in it yet: jukebox\. Say “paint it”/);
  for (const text of ['mock up a bedroom', 'mock up a small kitchen with blue cupboards', 'mock up a home office']) assert.ok(sheet(mockWish(text)), text);
});

test('“yes” and “go on” pay for the painting only while his offer to have it painted is the last thing he said', async (t) => {
  const s = await bench(t);
  await s.ask('Mock up a poster for a jazz night called Blue Note');
  assert.match(s.talk.lastLine, /OpenAI paints it/);
  // The clock of a cake has rung, or another job has told how it went: a yes is for that now.
  s.talk.emit('caption', { kind: 'done', text: 'Your cake is ready. I stopped the timer.' });
  for (const said of ['yes', 'go on', 'sure']) assert.equal(s.studio.about(said), null, said);
  assert.equal(s.studio.about('paint it').what, 'paint', 'in plain words it is meant whatever came between');
  assert.equal(s.fake.asked.length, 0);
});
