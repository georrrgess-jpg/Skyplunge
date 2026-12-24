'use strict';
// What Bob makes of simple words by himself: who is shown how, where, and how large.
const { test } = require('node:test');
const assert = require('node:assert');
const { compose, alter, high } = require('../src/main/art/compose');
const { paint, readItem, PLACED, ALIASES } = require('../src/main/art/scene');
const { look } = require('../src/main/art/check');
const { commission } = require('../src/main/art/direct');
const { card } = require('../src/main/art/cards');
const { MOODS, SURPRISE } = require('../src/main/art/wish');

const of = (wish, o) => { const c = commission(`draw ${wish}`); return compose(c.use === 'card' ? c.wish : c.subject || c.wish, { seed: wish, ...o }); };
/** The lines of a script that put one thing somewhere: [{ name, x, y, size, words }] */
const things = (script) => script.split(' | ').map((l) => ({ ...readItem(l), line: l })).filter((i) => PLACED.has(i.name)).map((i) => ({ name: i.name, x: i.n[0], y: i.n[1], size: i.n[2], words: i.words, line: i.line }));
const one = (script, name) => things(script).find((i) => i.name === name);

test('a pose, an age or a look is drawn, not dropped', () => {
  for (const [wish, line] of [
    ['a sleeping cat', /\| cat [^|]* asleep/], ['a koala sleeping in a tree', /\| branch [^|]*\| koala [^|]* asleep/], ['a fox lying in the snow', /\| fox [^|]* lying/], ['an owl asleep on a branch', /\| owl [^|]* asleep/],
    ['an old woman', /\| woman [^|]* old .*(?:grey|white) hair/], ['a portrait of an old man with a long white beard and glasses', /\| portrait [^|]*beard[^|]* old/], ['a man with curly black hair', /\| man [^|]*curly[^|]*black hair/],
    ['a cat sitting on a fence', /\| fence [^|]*\| cat /], ['a cat on a rooftop', /\| roof [^|]*\| cat /], ['two cats on a roof', /\| roof [^|]*\| cat [^|]*\| cat /], ['a frog on a lily pad', /\| oval [^|]*\| frog /], ['a butterfly on a sunflower', /\| sunflower [^|]*\| butterfly /],
  ]) {
    const r = of(wish);
    assert.ok(r.sure, `${wish}: ${r.missed}`);
    assert.match(r.script, line, wish);
  }
  // Closed eyes, and somebody grey: the pictures differ, too.
  const svg = (s) => paint(s, { w: 300, h: 200, seed: 'x' }).svg;
  for (const [a, b] of [['paper | cat 50 90 60', 'paper | cat 50 90 60 asleep'], ['paper | owl 50 90 60', 'paper | owl 50 90 60 asleep'], ['paper | portrait 50 100 80 man', 'paper | portrait 50 100 80 man old'], ['paper | man 50 90 60 red', 'paper | man 50 90 60 red beard']]) assert.notEqual(svg(a), svg(b), b);
});

test('what cannot be shown is missed, so that the model draws it', () => {
  for (const wish of ['a woman sleeping', 'a girl sitting on a crocodile', 'a bear standing', 'a horse lying down', 'an old car', 'a baby in the snow', 'a sad cat', 'a lonely man', 'a proud lion', 'a running horse', 'a cat in a box', 'a dog in a car', 'a fish in a bowl', 'a cat under an umbrella', 'a castle in the clouds',
    'a man on an elephant', 'a cat in a boat', 'a cat holding a flower', 'a dog wearing a hat', 'a man with a red hat', 'a woman with blue eyes', 'a red and blue parrot', 'a lion in a cage', 'an elephant in a tree', 'a cat inside a pumpkin']) {
    const r = of(wish);
    assert.ok(!r?.sure, `${wish} -> ${r?.script}`);
  }
});

test('people do what the wish says, and are one with what they do it with', () => {
  for (const [wish, says, without] of [
    ['a girl sitting on a bench', /^girl .* sitting:bench/m, 'bench'], ['a man on a horse', /^man .* riding:horse/m, 'horse'], ['a boy riding a blue bicycle', /^boy .* riding:bicycle/m, 'bicycle'], ['a girl with a red balloon', /^girl .* #\w+ #e5484d .*holding:balloon/m, 'balloon'],
    ['a woman under an umbrella in the rain', /^woman .* holding:umbrella/m, 'umbrella'], ['a man playing the guitar', /^man .* playing:guitar/m, 'guitar'], ['a boy playing football', /^boy .* kicking/m, 'ball'], ['a girl holding a cat', /^girl .* holding:cat/m, 'cat'],
    ['a knight on a horse', /^knight .* riding:horse/m, 'horse'], ['a man walking his dog', /^man .* walking[^]*^dog .* walking|^dog .* walking[^]*^man .* walking/m, ''], ['a couple sitting on a bench', /^bench .*\nman .* sitting:air.*\nwoman .* sitting:air/m, ''], ['a woman with a bouquet of tulips', /^woman .* holding:posy/m, 'tulip'],
    ['a football player', /^footballer /m, 'ball'], ['two children playing', /^child .* running.*\nchild .* running/m, ''], ['a person', /^person .* wave/m, ''],
  ]) for (const ratio of [1.5, 0.67]) {
    const r = of(wish, { ratio }), lines = r.script.replace(/ \| /g, '\n');
    assert.ok(r.sure, `${wish} misses ${r.missed}`);
    assert.match(lines, says, wish);
    if (without) assert.doesNotMatch(lines, new RegExp(`^${without} `, 'm'), `${wish}: drawn once, not twice`);
    // The thing really is in the picture: without it the drawing is smaller.
    const how = / (?:riding|sitting|holding|playing):\w+/.exec(lines);
    if (how && !/air/.test(how[0])) assert.ok(paint(r.script).svg.length > paint(r.script.replace(how[0], '')).svg.length, wish);
  }
  assert.equal(of('a girl with a cat').script.includes('holding'), false, 'with a cat is beside a cat');
});

test('a card is there at once, with its words and the name on it', () => {
  for (const [wish, words] of [['draw a birthday card', ['Happy', 'Birthday']], ['make a birthday card for Anna', ['Happy', 'Birthday', 'Anna']], ['a birthday card for my mum', ['Mum']], ['a birthday card for my friend', ['Birthday']], ['a christmas card', ['Merry', 'Christmas']], ['a thank you card', ['Thank', 'You']]]) {
    const r = of(wish, { ratio: 0.67 });
    assert.ok(r?.sure, wish);
    for (const w of words) assert.ok(r.script.includes(`"${w}"`), `${wish}: ${w}`);
  }
  assert.doesNotMatch(of('a birthday card for my friend', { ratio: 0.67 }).script, /friend/i);
  assert.match(of('a birthday card', { ratio: 0.67, say: 'Happy 50th, Tom' }).script, /"Happy 50th," .*"Tom"|"Happy" .*"50th, Tom"/);
  assert.ok(!of('a birthday card with a robot playing chess', { ratio: 0.67 }).sure, 'more than a card made in advance has');
  assert.equal(card('a card game'), null);
});

test('who sits on something touches it', () => {
  for (const [wish, seat, who] of [['a cat sitting on a fence', 'fence', 'cat'], ['a koala in a tree', 'branch', 'koala'], ['a black cat on a pumpkin', 'pumpkin', 'cat'], ['a rabbit on a mushroom', 'mushroom', 'rabbit']]) for (const ratio of [1.5, 1, 0.67]) {
    const { script } = of(wish, { ratio }), a = one(script, seat), b = one(script, who);
    assert.ok(b.y <= a.y && b.y > a.y - a.size, `${wish}: feet at ${b.y}, ${seat} from ${a.y - a.size} to ${a.y}`);
    assert.ok(b.x > 3 && b.x < 97 && b.y - b.size > 0, `${wish} at ${ratio}: ${b.line}`);
  }
});

// [wish, how many times as tall the first is as the second, at least and at most]: what towers in life towers in the picture.
const PAIRS = [
  ['a cat next to a tree', 'tree', 'cat', 2.2, 5], ['a dog next to a car', 'car', 'dog', 1.5, 3], ['a duck by a lighthouse', 'lighthouse', 'duck', 2.5, 5], ['a tiny mouse next to a huge elephant', 'elephant', 'mouse', 2.5, 5],
  ['a boy next to a castle', 'castle', 'boy', 2, 5], ['a fox near a cabin', 'cabin', 'fox', 2, 5], ['a mouse beside a cat', 'cat', 'mouse', 1.8, 4], ['a cat next to a horse', 'horse', 'cat', 1.8, 4],
  ['a rabbit near a house', 'house', 'rabbit', 1.8, 5], ['a bird next to a bicycle', 'bicycle', 'bird', 1.6, 4], ['a woman next to a horse', 'horse', 'woman', 1, 1.4], ['a man beside a small pumpkin', 'man', 'pumpkin', 2.5, 9],
  ['a christmas tree with gifts', 'christmastree', 'gift', 3, 9], ['a windmill with a tulip', 'windmill', 'tulip', 3, 12], ['a bee next to a sunflower', 'sunflower', 'bee', 1.8, 5], ['a snail beside a mushroom', 'mushroom', 'snail', 1.1, 2],
  ['a frog by a windmill', 'windmill', 'frog', 2, 5], ['a girl with a cat', 'girl', 'cat', 1.6, 3.5], ['a man next to a train', 'train', 'man', 1.5, 3], ['a fish next to a whale', 'whale', 'fish', 1.8, 5],
  ['a small dog next to a big bear', 'bear', 'dog', 2, 5], ['a man next to a bear', 'man', 'bear', 1, 1.3], ['a house next to a windmill', 'windmill', 'house', 1.4, 3], ['a cat under a tree', 'tree', 'cat', 2.2, 5],
  ['a dinosaur next to a car', 'dinosaur', 'car', 1.8, 4], ['a cat in front of a house', 'house', 'cat', 1.6, 4], ['three cats next to a tree', 'tree', 'cat', 2.2, 5], ['a penguin next to a snowman', 'snowman', 'penguin', 1.6, 4],
  ['a woman with a dog', 'woman', 'dog', 1.6, 3.5], ['a car next to a dog', 'car', 'dog', 1.5, 3], ['a pumpkin next to a house', 'house', 'pumpkin', 2, 5], ['a tulip and a windmill', 'windmill', 'tulip', 2, 5], ['a bird and a castle', 'castle', 'bird', 2, 5],
  ['a dog and a car', 'car', 'dog', 1.5, 3], ['a mouse and an elephant', 'elephant', 'mouse', 2.8, 9], ['a woman with a girl', 'woman', 'girl', 1.15, 1.8], ['a girl with a teddy bear', 'girl', 'bear', 1.8, 4],
  // The words for size go with the thing that they stand by.
  ['a giant cat next to a house', 'cat', 'house', 1.2, 4], ['a tiny bear beside a dog', 'dog', 'bear', 1.2, 4], ['a dog and a cat that is tiny', 'dog', 'cat', 1.5, 5], ['a house and a tiny house', 'house', 'house', 1.5, 4], ['a cat next to a giant mushroom', 'mushroom', 'cat', 1, 2],
];
// Seen from the side, on its feet, an animal is longer and lower than sitting down.
const tall = (i) => i.size * (/ walking\b/.test(i.line) ? 0.75 : high(i.name));

test(`${PAIRS.length} pairs are as large beside each other as in life, whatever the shape of the picture`, () => {
  for (const [wish, large, small, least, most] of PAIRS) for (const o of [{}, { seed: 'b' }, { seed: 'c' }, { ratio: 1 }, { ratio: 0.67 }, { alone: true, ratio: 1 }]) {
    const { script, sure, missed } = of(wish, o), find = (n) => things(script).filter((i) => (i.name === (ALIASES[n] || n)) && !/^scatter/.test(i.line)).map(tall).sort((a, b) => b - a);
    assert.ok(sure, `${wish}: ${missed}`);
    const [a, b] = [find(large)[0], find(small).at(-1)], times = a / b;
    assert.ok(times >= least * 0.99 && times <= most, `${wish} ${JSON.stringify(o)}: ${large} ${a?.toFixed(1)}, ${small} ${b?.toFixed(1)}, ${times.toFixed(2)} times`);
  }
});

test('what the picture is about stands in front, near the middle, whole and large enough to see', () => {
  for (const wish of [...PAIRS.map((p) => p[0]), 'a christmas tree with gifts in front of a cabin', 'a snowman with a penguin and a cabin', 'a cat next to a tree and a house']) for (const o of [{}, { seed: 'b' }, { seed: 'c' }, { ratio: 1 }, { ratio: 0.67 }]) {
    const { script, subject } = of(wish, o), list = things(script).filter((i) => !/^scatter/.test(i.line)), kind = subject || '';
    const main = list.filter((i) => i.name === kind).sort((a, b) => Math.abs(a.x - 50) - Math.abs(b.x - 50))[0];
    assert.ok(main, `${wish}: no ${kind} in ${script}`);
    assert.ok(Math.abs(main.x - 50) <= 22, `${wish}: ${main.line}`);
    assert.ok(tall(main) >= 15 && main.y - tall(main) > 0, `${wish} ${JSON.stringify(o)}: ${main.line}`);
    assert.ok(!/ behind/.test(main.line), main.line);
    // Whatever is much larger is behind it: painted earlier, and further up.
    for (const i of list.filter((x) => / behind/.test(x.line))) assert.ok(script.indexOf(i.line) < script.indexOf(main.line) && (i.y < main.y || kind === 'fish' || ['bird', 'bee'].includes(kind)), `${wish}: ${i.line} before ${main.line}`);
  }
});

test('small things that belong to it stay small, and what is added later has its real size too', () => {
  for (const [wish, small, part] of [['a christmas tree with gifts in front of a cabin', 'gift', 0.3], ['a windmill with a tulip', 'tulip', 0.35], ['a house with a flower', 'flower', 0.4], ['a cat with a gift', 'gift', 0.75]]) {
    const l = things(of(wish).script), main = l.find((i) => i.name === of(wish).subject);
    for (const i of l.filter((x) => x.name === small)) assert.ok(tall(i) <= tall(main) * part, `${wish}: ${i.line} beside ${main.line}`);
  }
  const cat = of('a cat in the garden').script;
  for (const [add, name, least, most] of [['a tree', 'tree', 1.8, 4], ['an elephant', 'elephant', 1.4, 4], ['a house', 'house', 1.4, 4], ['a mouse', 'mouse', 0.15, 0.5], ['a big dog', 'dog', 1.2, 2.5]]) {
    const s = alter(cat, `add ${add}`), i = one(s, name), times = tall(i) / tall(one(s, 'cat'));
    assert.ok(times > least && times < most, `add ${add}: ${i.line}, ${times.toFixed(2)} times the cat`);
    if (times > 1.4 && name !== 'dog') assert.ok(s.indexOf(i.line) < s.indexOf(one(s, 'cat').line), `${name} behind the cat`);
  }
  const { script } = of('a cat on a fence next to a tree');
  assert.ok(tall(one(script, 'tree')) > 2 * tall(one(script, 'cat')), script);
  assert.ok(one(of('a bird on a bench').script, 'bird').size < one(of('a bear on a bench').script, 'bear').size);
});

test('what stands alone on the screen is never cut off, and nothing hides who it is about', () => {
  for (const wish of [...PAIRS.map((p) => p[0]), 'a rocket', 'a campfire', 'the earth', 'a christmas tree', 'a robot', 'a boat', 'a cat next to a hot air balloon', 'a cat on a fence next to a tree', 'a cat on a bench with a dog', 'a rocket next to a planet']) for (const ratio of [1, 1.5]) {
    const { svg } = paint(of(wish, { alone: true, ratio }).script, { w: 600 * ratio, h: 600, medium: 'flat', clear: true }), list = things(of(wish, { alone: true, ratio }).script);
    assert.ok(svg);
    for (const i of list) assert.ok(i.y - tall(i) >= 1.5 && i.y <= 96 && i.x > 5 && i.x < 95, `${wish}: ${i.line}`);
  }
  const list = things(of('a cat on a fence next to a tree', { alone: true, ratio: 1 }).script), at = (n) => list.find((i) => i.name === n);
  assert.ok(Math.abs(at('cat').x - at('tree').x) > 20 && list.indexOf(at('tree')) < list.indexOf(at('cat')), JSON.stringify(list.map((i) => i.line)));
});

test('the shape of a picture is nobody in it', () => {
  for (const [wish, kind] of [['a bicycle, portrait', 'bicycle'], ['a cat in portrait', 'cat'], ['a portrait of a cat', 'cat'], ['a car, wide', 'car'], ['a ship, landscape', 'ship']]) {
    const { subject } = commission(wish), { script, sure } = of(subject);
    assert.ok(sure, `${wish}: ${subject}`);
    assert.doesNotMatch(script, /\| portrait/, wish);
    one(script, kind);
  }
  assert.match(of(commission('a portrait of a woman with a cat').subject).script, /\| portrait/);
  assert.equal(commission('a square picture of a car').title, 'Car');
});

test('one place suits them all: no boat on the grass, no rabbit under water', () => {
  for (const [wish, sky, not] of [['a whale and a boat', /\| sea /, /underwater/], ['a dog next to a boat', /\| beach /, /\| hills /], ['a turtle next to a rabbit', /\| beach /, /underwater/], ['a cat next to the earth', /sky space/, /\| hills /], ['a robot next to a house', /\| hills /, /^paper/], ['a fish next to a whale', /underwater/, /\| sea /]]) {
    const { script } = of(wish);
    assert.match(script, sky, wish);
    assert.doesNotMatch(script, not, wish);
  }
});

test('a field is a field: small ones far away, large ones near', () => {
  for (const [wish, kind] of [['a tulip field', 'tulip'], ['a windmill with tulips', 'tulip'], ['a girl in a sunflower field', 'sunflower'], ['sunflowers', 'sunflower']]) {
    const rows = of(wish).script.split(' | ').filter((l) => new RegExp(`^scatter \\d+ ${kind} `).test(l)).map((l) => l.split(' ').map(Number));
    assert.ok(rows.length >= 4, wish);
    assert.ok(rows.reduce((n, r) => n + r[1], 0) > 120, `${wish}: enough of them`);
    const near = [...rows].sort((a, b) => a[4] - b[4]);
    assert.ok(near[0][7] * 3 < near.at(-1)[7], `${wish}: ${near.map((r) => r[7])}`);
  }
});

test('no sun over a Christmas tree at night, and what stands behind it can be seen', () => {
  const { script } = of('a christmas tree with gifts in front of a cabin'), tree = one(script, 'christmastree'), cabin = one(script, 'cabin');
  assert.doesNotMatch(script, /\| sun /);
  assert.ok(Math.abs(tree.x - cabin.x) > 12, script);
});

test('“something …” is always something he can draw at once', () => {
  for (const [, list] of MOODS) for (const wish of list) assert.ok(of(wish)?.sure, `${wish}: ${of(wish)?.missed}`);
  for (const wish of SURPRISE) assert.ok(of(wish)?.sure, `${wish}: ${of(wish)?.missed}`);
});

test('skin and hair are not the colour of the clothes', () => {
  const { colours, words } = readItem('woman 40 90 60 blue dark skin grey hair');
  assert.equal(colours.length, 1);
  assert.ok(words.includes('dark') && words.includes('skin') && words.includes('grey'));
});

test('a scene from the model: no lone giant bird, no grass on the sea, no head in the air', () => {
  const svg = (s) => paint(s, { w: 600, h: 400, seed: 's' }).svg, count = (s, w) => svg(s).split(w).length - 1;
  assert.ok(count('sky day | birds', '<g transform="translate(') >= count('sky day', '<g transform="translate(') + 6, 'a flock');
  assert.equal(svg('sky day | sea 60 | grass 70'), svg('sky day | sea 60'), 'nothing grows on water');
  assert.notEqual(svg('sky day | sea 60 | blob #555 0 60 40 55 50 100 0 100 | grass 70'), svg('sky day | sea 60 | blob #555 0 60 40 55 50 100 0 100'), 'but on the cliff in it');
  assert.notEqual(svg('sky day | hills 60 | grass 90'), svg('sky day | hills 60'));
  assert.equal(svg('paper | portrait 50 55 85 man'), svg('paper | portrait 50 100 85 man'));
  // Straight is straight: a frame has corners.
  assert.match(svg('paper | line 1 10 10 50 10 50 50 straight'), /M[\d. ]+L/);
});

test('the critical look sees a half with nothing in it', () => {
  const W = 120, H = 80, picture = (fn) => { const data = new Uint8Array(W * H * 4).fill(255); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(fn(x, y), (y * W + x) * 4); return { data, width: W, height: H }; };
  const sky = (y) => [120 + y, 180, 250 - y], box = (x, y, a, b) => x > 30 && x < 90 && y > a && y < b && (((x >> 2) + (y >> 2)) % 2 ? [40, 30, 60] : [220, 90, 40]);
  assert.deepEqual(look(picture((x, y) => box(x, y, 8, 40) || sky(y))).faults, ['empty']);
  assert.deepEqual(look(picture((x, y) => box(x, y, 60, 76) || sky(y))).faults, ['empty']);
  assert.deepEqual(look(picture((x, y) => box(x, y, 20, 74) || sky(y))).faults, []);
});

test('water runs pale in a watercolour by day and hardly at all in the dark, where it would be smoke', () => {
  const pale = (sky) => +/values="0 0 0 0 1  0 0 0 0 \.99  0 0 0 0 \.95  (\S+) 0 0 0/.exec(paint(`sky ${sky}\ncat 50 90 40`, { w: 600, h: 400, medium: 'watercolour' }).svg)[1];
  assert.ok(pale('day') > 0.4);
  for (const sky of ['night', 'storm', 'space']) assert.ok(pale(sky) < 0.3, sky);
});

test('what stands alone on the screen has air below it, and a bough comes without its tree', () => {
  for (const wish of ['a sleeping cat', 'a fox', 'a bicycle', 'a turtle']) {
    const [, y, size] = / \S+ (\S+) (\S+)/.exec(compose(wish, { alone: true, ratio: 1, seed: wish }).script.split(' | ').at(-1)).map(Number);
    assert.ok(y <= 92 && size <= 82, `${wish}: ${y} ${size}`);
  }
  const trunk = (clear) => paint('branch 60 70 40', { w: 600, h: 600, medium: 'flat', clear }).svg.includes('V170Z');
  assert.deepEqual([trunk(false), trunk(true)], [true, false]);
});

test('a pine tree is one tree, and only a snowy one has snow', () => {
  const of1 = (w) => things(of(w, { alone: true }).script).map((i) => i.name);
  assert.deepEqual(of1('a pine tree'), ['pine']);
  assert.deepEqual(of1('a snowy pine tree'), ['snowpine']);
  const svg = (s) => paint(s, { w: 400, h: 400, clear: true }).svg;
  assert.ok(svg('snowpine 50 90 80').length > svg('pine 50 90 80').length * 1.3);
  assert.equal(/#dbe7f3/i.test(svg('pine 50 90 80')), false);
});
