'use strict';
// What the model is told for each kind of thing: the brief is the same for everybody, since only then it comes from the cache,
// and what only some wishes need goes along when their words speak of it. Rather one chapter too many than one missing.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TOOLS } = require('../src/main/craft');
const { textTokens } = require('../src/main/sight');
const { PALETTES, SHAPES, FONTS } = require('../src/main/craft/picture/kit');
const { PARTS } = require('../src/main/craft/circuit/library');
const { NAMES } = require('../src/main/craft/shape/library');
const ops = require('../src/main/craft/picture/ops');

const KEYS = ['picture', 'photo', 'blender', 'shape', 'circuit', 'program'];
/** Each wish with the beginnings of the chapters that it cannot do without. */
const NEEDS = {
  picture: {
    'make a poster for our jazz night on Friday 12 June': ['# On paper'],
    'something for the wall that says keep calm': ['# On paper'],
    'I need a flyer for a lost cat': ['# On paper', '# Drawings'],
    'design a logo for my bakery': ['# Logo'],
    'make an app icon for a water tracker': ['# Logo'],
    'a thumbnail for my video about sharks': ['# Thumbnail'],
    'make business cards for Dr Miller': ['# On paper', '# Business card'],
    'a menu for my pizzeria': ['# Menu', '# On paper'],
    'a wall calendar for 2027': ['# Calendar'],
    'make an instagram post out of my photo': ['# With a photo'],
    'a product picture of my candles for etsy': ['# Product'],
  },
  photo: {
    'in gimp cut out the mug and make the background white': ['LAYERS'],
    'write Happy Birthday on the photo': ['WORDS'],
    'make beach.jpg look like an old film photo': ['A LOOK'],
    'turn portrait.jpg black and white': ['A LOOK'],
    'resize all pictures in my Trip folder': ['A WHOLE FOLDER'],
    'put my logo in the corner of cat.jpg': ['LAYERS'],
    'make a birthday card from the picture': ['WORDS'],
    'brighten them all a little': ['A WHOLE FOLDER'],
  },
  blender: {
    'make an apple and a pear on a plate in Blender': ['FRUIT'],
    'make a cute 3D fox': ['ANIMALS'],
    'make it wave': ['MOVEMENT'],
    'two penguins, one with a red scarf': ['ANIMALS', 'wear('],
    'model a 3D wizard with a long beard': ['PEOPLE', 'wear('],
    'make a dancing robot': ['PEOPLE', 'MOVEMENT'],
    'a low poly island with palm trees': ['NATURE', 'FOR GAMES'],
    'a 3D scene of a living room at night': ['THINGS'],
    'make a dragon I can 3D print': ['ANIMALS', 'FOR PRINTING'],
    'make a 3D coin that spins': ['MOVEMENT'],
    'reduce the faces of my ship.blend': ['A FILE OF THEIRS'],
    'make a donut in 3D': ['WHOLE THINGS'],
    'a 3D model of a guitar': ['WHOLE THINGS'],
    'make a teal film camera in Blender': ['Editable assemblies'],
    'a grand piano next to a telescope': ['Editable assemblies'],
  },
  shape: {
    'create a pair of gears that fit together': ['GEARS'],
    'a jar with a screw-on lid': ['THREADS'],
    'make a nut and bolt I can print': ['THREADS'],
    'a box that folds open': ['HINGES'],
    'a case for my raspberry pi': ['BOARDS', 'HINGES', 'Case for a board'],
    'laser cut a box from 3 mm plywood': ['FOR A LASER'],
    'a tea box out of wood': ['FOR A LASER'],
    'make a box in tinkercad': ['FOR TINKERCAD'],
    'a battery cover that clicks shut': ['HINGES'],
    // One line each on how such a thing is usually built.
    'make me a phone stand': ['Stand for a phone'],
    'make a wall hook that can hold a backpack': ['Hook'],
    'a pencil holder with a honeycomb pattern': ['Pen or tool holder'],
    'a star shaped cookie cutter': ['Cookie cutter'],
    'a small planter for a succulent': ['Planter'],
    'a name tag that says Mia': ['Tag'],
  },
  circuit: {
    'make an ESP32 weather station': ['ESP32', 'DISPLAYS', 'MORE SENSORS'],
    'something I can switch from my phone': ['ESP32'],
    'make a thermometer with a pico': ['PICO', 'DISPLAYS', 'MORE SENSORS'],
    'write arduino code for a seven segment counter': ['SEVEN SEGMENTS'],
    'make 8 LEDs chase each other': ['SEVEN SEGMENTS'],
    'make a robot with an Arduino and two DC motors': ['MOTORS'],
    'build a circuit that waters my plants': ['MOTORS', 'MORE SENSORS'],
    'make me something with an arduino and a neopixel strip': ['LIGHT STRIPS'],
    'turn on an led when it gets dark': ['LIGHT SENSOR'],
    'an arduino with a keypad and a servo as a lock': ['MORE SENSORS'],
  },
  program: {
    'make a website for my bakery': ['## kind=web', '## A website'],
    'make a snake game': ['## kind=web', '## Games'],
    'a quiz about planets for my class': ['## kind=web', '## Games'],
    'write a python script that renames my photos by date': ['## kind=script'],
    'something that sorts my downloads by type': ['## kind=script', '## kind=web'],
    'write a powershell script to list big files': ['## kind=script'],
    'implement a priority queue in Python with tests': ['## kind=tool'],
    'code a pomodoro timer': ['## kind=web'],
    'write a python hangman': ['## Games'],
  },
};
/** Wishes that need nothing but the brief, and for a program nothing but the page or the script. */
const PLAIN = {
  picture: ['make a square post that says we are hiring', 'a story for instagram: new season, new drops'],
  photo: ['make cat.jpg brighter in gimp', 'crop lake.jpg square', 'straighten the horizon and sharpen it'],
  blender: ['make a wooden stool in 3D', 'a 3D model of a microscope', 'model a wine glass in blender', 'a toaster in 3D', 'a guitar amp in 3D'],
  shape: ['a spinning top', 'print me a dice with rounded corners', 'a doorstop', 'a soap dish with slots'],
  circuit: ['make an LED blink with an Arduino', 'make a circuit where a button turns on a light', 'wire up a servo with a potentiometer', 'a buzzer and two buttons'],
  program: [],
};
const chapters = (tool, wish) => tool.more.filter((m) => m.when.test(wish)).map((m) => m.text);

for (const key of KEYS) test(`${key}: each wish gets the chapters that it needs, and a simple one none`, () => {
  const tool = TOOLS.get(key), used = new Set();
  for (const [wish, needs] of Object.entries(NEEDS[key])) {
    const got = chapters(tool, wish);
    for (const n of needs) {
      const at = got.find((c) => c.startsWith(n));
      assert.ok(at, `“${wish}” goes without ${n}, only with ${got.map((c) => c.slice(0, 20)).join(', ') || 'nothing'}`);
      used.add(at);
    }
  }
  for (const wish of PLAIN[key]) assert.deepEqual(chapters(tool, wish).map((c) => c.slice(0, 20)), [], wish);
  assert.deepEqual(tool.more.filter((m) => !used.has(m.text)).map((m) => m.text.slice(0, 30)), [], 'a chapter that no wish here needs');
  for (const m of tool.more) assert.ok(!m.when.global && !m.when.sticky, 'a regex that remembers where it was gives another answer the second time');
});

test('what a part gets for how such things are built is a line each, and only its own', () => {
  const shape = TOOLS.get('shape'), lines = shape.more.map((m) => m.text).filter((t) => !t.includes('\n'));
  assert.equal(lines.length, 7);
  for (const l of lines) assert.ok(textTokens(l) <= 60, l);
  for (const wish of ['make me a phone stand', 'a pencil holder with a honeycomb pattern', 'make a wall hook that can hold a backpack', 'a name tag that says Mia']) assert.equal(chapters(shape, wish).length, 1, wish);
});

test('a website has no rules for games, a script none for pages, and a page none for scripts', () => {
  const of = (wish) => chapters(TOOLS.get('program'), wish).map((c) => c.split('\n')[0]);
  assert.deepEqual(of('make me a website about foxes'), ['## kind=web', '## A website']);
  assert.deepEqual(of('write a script that finds big files'), ['## kind=script']);
  assert.deepEqual(of('code a stopwatch with laps'), ['## kind=web']);
});

test('the brief is the same at every time, on every PC and for every wish', async () => {
  const fresh = (k) => { const at = require.resolve(`../src/main/craft/tools/${k}`), old = require.cache[at]; delete require.cache[at]; try { return require(at); } finally { require.cache[at] = old; } };
  for (const key of KEYS) {
    const tool = TOOLS.get(key), before = tool.brief, it = Object.getOwnPropertyDescriptor(tool, 'brief');
    assert.equal(typeof it.value, 'string', `${key}: the brief is a text and not worked out anew`);
    assert.equal(fresh(key).brief, before, key);
    assert.ok(!before.includes(os.homedir()) && !before.includes(String(new Date().getFullYear())) && !/undefined|\[object|\$\{/.test(before + tool.more.map((m) => m.text).join('')), key);
  }
  await TOOLS.get('program').prepare({ request: 'write a script that lists files' });
  assert.equal(TOOLS.get('program').brief, fresh('program').brief, 'also once Python was looked for');
});

test('no brief grows back to what it was', () => {
  for (const [key, most] of Object.entries({ picture: 1750, photo: 1300, blender: 1900, shape: 1480, circuit: 1750, program: 720 })) {
    const n = textTokens(TOOLS.get(key).brief);
    assert.ok(n <= most, `${key}: ${n} tokens`);
    assert.ok(n >= 256, key);
  }
});

test('what can be named is told somewhere: palettes, typefaces, shapes, steps, parts, pieces', () => {
  const all = (key) => [TOOLS.get(key).brief, ...TOOLS.get(key).more.map((m) => m.text)].join('\n');
  const missing = (key, names) => names.filter((n) => !new RegExp(`(?<![\\w-])${n}(?![\\w])`).test(all(key)));
  assert.deepEqual(missing('picture', [...Object.keys(PALETTES), ...Object.keys(FONTS), ...Object.keys(SHAPES)]), []);
  assert.doesNotMatch(all('picture'), /\(undefined\)/, 'each palette in words');
  const lines = all('photo').split('\n');
  assert.deepEqual(ops.manual('gimp').split('\n').filter((l) => !lines.includes(l) && !l.startsWith('batch ')), []);
  assert.deepEqual(missing('circuit', Object.keys(PARTS)), []);
const inner = ['METRIC', 'metric', 'gear_outside', 'inv', 'gear2d']; // what the pieces use among themselves
  assert.deepEqual(missing('shape', [...NAMES].filter((n) => !inner.includes(n))), []);
});

test('the examples in the briefs are what the tools take', async (t) => {
  const pick = (text, from, to) => { const a = text.indexOf(from); assert.ok(a >= 0, from); const b = to ? text.indexOf(to, a) : text.length; return text.slice(a, b < 0 ? text.length : b); };
  const block = (key) => /```(?:\w+)?\n([^]*?)\n```/.exec(TOOLS.get(key).brief)[1], more = (key, start) => TOOLS.get(key).more.find((m) => m.text.startsWith(start)).text;
  const right = { picture: [`${pick(TOOLS.get('picture').brief, '<style>', '</page>')}</page>`], photo: [pick(TOOLS.get('photo').brief, 'open "C:\\Users\\me\\Pictures\\lake.jpg"', '\n\n'), pick(more('photo', 'LAYERS'), 'open "', '\nnew ')], blender: [block('blender')], shape: [block('shape')], circuit: [block('circuit')] };
  for (const [key, all] of Object.entries(right)) for (const source of all) assert.deepEqual(TOOLS.get(key).check(source, { options: {} }), [], `${key}: ${source.slice(0, 60)}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-briefs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const key of ['shape', 'circuit']) {
    const into = path.join(dir, key);
    fs.mkdirSync(into);
    const made = await TOOLS.get(key).make({ source: block(key), title: 'Example', options: {}, dir: into, request: '', step: () => {} });
    assert.ok(made.files.length, key);
    const { measure } = require(`../src/main/critic/measures/${key}`);
    assert.deepEqual((await measure({ request: '', made, source: block(key) })).filter((f) => f.grave).map((f) => f.what), [], key);
  }
});
