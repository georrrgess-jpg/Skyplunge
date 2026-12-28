'use strict';
// The forms an explanation is drawn in: whatever is written into them, in every world and in
// light and dark, all words are there, large enough, on the stage and clear of each other.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Story, cues, mentions } = require('../src/main/drawing/story');
const { widthOf } = require('../src/main/drawing/text');
const { NAMES: WORLDS } = require('../src/main/drawing/worlds');
const { amount } = require('../src/main/drawing/ruler');
const { readPlot } = require('../src/main/drawing/plot');
const { nameOf, placeOf, FIGURES, figure } = require('../src/main/drawing/figures');
const { guessPic } = require('../src/main/drawing/pics');
const { render } = require('../src/main/drawing');
const { makeTheme, contrast } = require('../src/main/drawing/theme');
const { Scene } = require('../src/main/drawing/scene');

const told = (title, text) => { const s = new Story(title); text.split('\n').forEach((l) => s.add(l)); return s; };
/** Every word of a frame with its box on the stage. */
function texts(f) {
  const out = [];
  const walk = (els, x, y, k, id) => {
    for (const e of els) {
      if (e.t === 'g') walk(e.els, x + e.x * k, y + e.y * k, k * (e.k || 1), id);
      else if (e.t === 'text' && String(e.v).trim()) {
        const s = e.s * k, w = widthOf(String(e.v), s, e.b || 500), a = e.a || 'middle', x0 = x + e.x * k - (a === 'end' ? w : a === 'middle' ? w / 2 : 0);
        out.push({ id, v: String(e.v), s, fill: e.fill, x: x0, y: y + e.y * k - s * 0.36, w, h: s * 0.72 });
      }
    }
  };
  for (const it of f.scene.items) walk(it.els, it.x, it.y, it.k || 1, it.id);
  return out;
}
const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1.5;
/** What is wrong with the words of a frame. */
function faults(f, { small = 14.5 } = {}) {
  const all = texts(f), bad = [];
  for (const q of all) {
    if (q.s < small && !/^(?:number|e:|t:\d|q:|s:\d|decor|c:.*\^)/.test(q.id) && !/^\S{1,3}$/.test(q.v)) bad.push(`"${q.v}" is ${q.s.toFixed(1)} high`);
    if (q.x < 0 || q.x + q.w > 960 || q.y < 0 || q.y + q.h > 540) bad.push(`"${q.v}" leaves the stage`);
    if (/…$/.test(q.v) && !/^title/.test(q.id)) bad.push(`"${q.v}" is cut`);
  }
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => over(a, b) && a.id !== b.id && bad.push(`"${a.v}" lies on "${b.v}"`)));
  return bad;
}
const LONG = 'a rather long remark that goes on about it for some time';
/** The board of an explanation is 0.8 as large as the stage on a screen of 1280 by 720: 16.3 is 13 px there. */
const FORMS = {
  zoom: ['Leaf -> Leaf cell -> Chloroplast\nThylakoid: catches the light\nStroma: builds the sugar', 'Body -> Cell\nNucleus: keeps the DNA\nMitochondria: make energy\nMembrane: decides what comes in\nRibosomes: build proteins\nGolgi apparatus: packs and ships', 'Chip -> Transistor', 'Engine\nPiston: moves', `Town -> Street -> House -> Kitchen\nOven: ${LONG}\nFridge: ${LONG}`],
  compare: [': Virus, Bacterium\nSize: 100 nm, 1000 nm\nAlive: no, yes\nVaccine: yes, yes', ': Petrol car, Electric car, Bicycle\nEnergy: 60 kWh, 16 kWh, 1 kWh\nExhaust: yes, no, no\nBest for: long trips, daily drives, the city', ': A, B\nPrice: $20, $1,300', `: The first of the two, The second one\nWhat it does: ${LONG}, ${LONG}\nCost: a little, a lot`, ': A, B, C, D\nOne: 1, 2, 3, 4\nTwo: yes, no, yes, no'],
  worked: ['task: What are 1,000 dollars worth after three years at 5 percent?\ngiven: P = 1000, r = 5%, t = 3 years\nA = P * (1 + r)^t: every year the whole sum grows by r\nA = 1000 * 1.05^3: put the numbers in\nanswer: $1,157.63', '3x + 5 = 20\n3x = 15: take 5 away on both sides\nx = 5: share by 3', 'task: Divide\n3/4 / (2/5): how often\n3/4 * 5/2: turn it over\nanswer: 15/8', `Turn it over: ${LONG}\nMultiply: ${LONG}\nanswer: done`],
  plot: ['y = x^2\nslope 1.5', 'Supply: y = 2 + x\nDemand: y = 10 - x\nx: 0 to 9, Cups sold\ny: Price in dollars', 'y = a * sin(b*x)\na: 1, 0 to 2\nb: 1, 1 to 4\nx: Time', 'y = 0.5*x^2 + 1\narea 1 to 3: all of it added up', 'y = 1/x\nx: -4 to 4\npoint 1: here it is one\npoint 2: and here a half', 'f(t) = 100 * 0.5^(t/5730)\nx: 0 to 20000, Years\npoint 5730: half is left', 'y = sqrt(x)'],
  cause: ['Frost in Brazil -> Less coffee: the young beans freeze and fall\nDry summer -> Less coffee: the trees carry fewer cherries\nLess coffee -> Higher price: buyers compete for what is left', 'Alliances -> Tension: an attack on one is an attack on all\nArms race -> Tension: every army has to be the larger one\nNationalism -> Tension: peoples want states of their own\nTension -> War: one shot is enough', 'Long borders -> Huge army: every gate needs guards\nHuge army -> High taxes: soldiers want to be paid\nHigh taxes -> Poor farmers: the harvest goes to the state\nPoor farmers -> Weak towns: nobody buys any more\nWeak towns -> Collapse: nobody is left to defend', 'Rain -> Flood', `A long drought -> Failed harvests: ${LONG}\nFailed harvests -> Hunger in the towns: ${LONG}`, 'Heat -> Melting ice: warm air\nMelting ice -> Dark sea: the white cover is gone\nDark sea -> Heat: it drinks the light'],
  scale: ['Human hair: 0.08 mm\nRed blood cell: 8 µm\nVirus: 100 nm\nAtom: 0.1 nm', 'Sun: 1391000 km, a star\nEarth: 12742 km, our home', 'Eiffel Tower: 330 m\nGreat Pyramid: 139 m\nStatue of Liberty: 93 m\nHuman: 1.8 m', 'Elephant: 6000 kg\nMouse: 20 g', 'Bee: 0.1 g\nHen: 2 kg\nHuman: 70 kg\nCar: 1.5 t\nWhale: 150 t\nPlane: 400 t\nShip: 200000 t', 'Dinosaurs: 66 million years\nHumans: 300,000 years\nWriting: 5,000 years\nInternet: 40 years'],
  spectrum: ['Acid -> Basic: 0 to 14\nLemon: 2\nCoffee: 5\nWater: 7\nSoap: 10\nBleach: 13', 'Radio waves -> Gamma rays\nRadio: carries music\nMicrowave: heats soup\nVisible light: what we see\nX-ray: goes through skin', 'Cold -> Hot: -20 to 100\nIce: -10\nRoom: 20\nBody: 37\nFever: 40\nTea: 80'],
  myth: ['think: We use only ten percent of our brain\nfact: We use nearly all of it, every day\nwhy: Scans show activity everywhere\nwhy: Damage to any part has an effect', 'The Sun is yellow\nThe Sun is white', `think: ${LONG} and then goes on\nfact: ${LONG} and then goes on as well\nwhy: ${LONG}\nwhy: ${LONG}\nwhy: ${LONG}`],
  sequence: ['Client -> Server: SYN, can you hear me?\nServer -> Client: SYN-ACK, yes, and you?\nClient -> Server: ACK, loud and clear', 'You -> Shop: card\nShop -> Bank: may I charge 20 dollars?\nBank -> Shop: yes, approved\nShop -> You: receipt', 'A -> B: 1\nB -> C: 2\nC -> D: 3\nD -> A: 4'],
  recap: ['Sunlight: gives the energy\nWater and air: bring the building blocks\nLeaf: turns them into sugar\nOxygen: is left over for us', `One: ${LONG}\nTwo: ${LONG}\nThree: ${LONG}\nFour: ${LONG}\nFive: ${LONG}`, 'Only this\nAnd that'],
};
const ODD = ['', 'x', '???', 'a: b: c: d', '-> ->', ': , ,', '= = =', 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\neleven\ntwelve', '1/0: nothing\n0/0: nothing', 'Ärger über Öl: größer als früher\n東京 -> 大阪: 新幹線', '<b>bold</b>: "quoted" & more', 'y = \ny = )(\nslope\narea\npoint x', 'A -> A: to itself', 'Thing: 5 m\nOther: 5 kg', `${'Donaudampfschifffahrtsgesellschaft'.repeat(3)}: ${'very '.repeat(60)}long`];

test('every form says all its words on the stage, large enough and clear of each other', () => {
  for (const [kind, all] of Object.entries(FORMS)) for (const body of all) {
    const f = told('How it works', `# ${kind} What it is\n${body}`).frame(0, {}), bad = faults(f);
    assert.deepEqual(f.problems, [], `${kind}: ${body}`);
    assert.deepEqual(bad, [], `${kind}: ${body}`);
  }
});

test('no form loses a word: what it can not show in its own way stands in a tidy list', () => {
  const flat = (s) => s.toLowerCase().replace(/[^\p{L}]+/gu, '');
  for (const kind of ['zoom', 'worked', 'plot', 'scale', 'spectrum', 'myth', 'recap']) {
    const f = told('A trip', `# ${kind} Plans\nPack the bags: early\nLock the door: twice\nCatch the train: at nine`).frame(0, {}), all = flat(texts(f).map((q) => q.v).join(''));
    for (const w of ['Pack the bags', 'Lock the door', 'Catch the train', 'early', 'twice', 'at nine']) assert.ok(all.includes(flat(w)), `${kind} left out "${w}"`);
    assert.deepEqual(faults(f), [], kind);
  }
});

test('odd lines give a decent picture in every form and never a crash', () => {
  for (const kind of [...Object.keys(FORMS), 'parts']) for (const body of ODD) {
    const f = told('Odd things', `# ${kind} Here\n${body}`).frame(0, {});
    assert.ok(f.scene.items.length > 2 && !/NaN|undefined|Infinity/.test(f.svg), `${kind}: ${body}`);
    const off = texts(f).filter((q) => (q.x < -2 || q.x + q.w > 962 || q.y < -2 || q.y + q.h > 542) && !/Donau|very/i.test(q.v)).map((q) => q.v);
    assert.deepEqual(off, [], `${kind}: ${body}`);
  }
});

test('the forms hold in all worlds, in light and in dark', () => {
  const lines = Object.entries(FORMS).map(([kind, [body]]) => `# ${kind} What it is\n${body}`).join('\n');
  const bad = [];
  for (const world of WORLDS) for (const dark of [false, true]) {
    const s = told(`How it works @${world}`, lines);
    s.scenes.forEach((q, i) => {
      const f = s.frame(i, { dark }), paper = f.scene.paper, where = `${world}, ${dark ? 'dark' : 'light'}, ${q.kind}`;
      bad.push(...faults(f).map((e) => `${where}: ${e}`));
      // What stands on bare paper can be read on it; a number in its badge and the name in the lens stand on their own.
      for (const e of texts(f)) if (/^(?:t:|end:|scale|axis|title|about|v:)/.test(e.id) && /^#/.test(e.fill) && !/^t:last/.test(e.id) && !/^\d$/.test(e.v) && contrast(e.fill, paper) < 4.4) bad.push(`${where}: "${e.v}" ${e.fill} on ${paper}`);
    });
  }
  assert.deepEqual(bad, []);
});

test('white words on a deep plate can be read in every world', () => {
  for (const world of WORLDS) for (const dark of [false, true]) {
    const s = told(`Why @${world}`, '# cause A\nFrost -> Loss: cold\nDrought -> Loss: dry\nLoss -> Price: scarce\n# worked B\n3x = 15: divide\nanswer: 5');
    for (const [i, id] of [[0, 'n:price'], [1, 's:answer']]) {
      const f = s.frame(i, { dark }), it = f.scene.items.find((q) => q.id === id), fill = it.els.find((e) => e.t === 'rect' && /^url/.test(e.fill)).fill, stops = f.scene.fills[/#([^)]+)/.exec(fill)[1]].stops;
      const word = it.els.find((e) => e.t === 'text');
      for (const c of stops.map((q) => (Array.isArray(q) ? q[0] : q.color || q.c || q))) assert.ok(contrast(word.fill, c) >= 4.4, `${world} ${dark ? 'dark' : 'light'} ${id}: ${word.fill} on ${c} is ${contrast(word.fill, c).toFixed(2)}`);
    }
  }
});

test('one thing that leads to the next stands free in one line and grows towards what comes of it', () => {
  for (const dark of [false, true]) {
    const f = told('Why it erupts @earth', '# cause Why\nMagma rises -> Pressure falls: less rock above it\nPressure falls -> Gas bubbles grow: like a bottle that is opened\nGas bubbles grow -> Eruption: they push everything out').frame(0, { dark }), all = f.scene.items.filter((i) => /^n:/.test(i.id));
    const rim = all.map((i) => i.els.filter((e) => e.t === 'circle' && e.stroke)[0].r), floor = all.map((i, k) => i.y + rim[k]);
    assert.equal(all.length, 4);
    assert.ok(rim.every((r, i) => !i || r > rim[i - 1]), `each is larger than the one before: ${rim}`);
    assert.ok(Math.max(...floor) - Math.min(...floor) < 1, 'they stand on one floor');
    assert.ok(!f.scene.items.some((i) => /^n:/.test(i.id) && i.els.some((e) => e.t === 'rect')), 'and not in cards');
    const said = texts(f).map((q) => q.v).join(' ');
    for (const w of ['less rock', 'they push', 'Eruption']) assert.ok(said.includes(w), w);
  }
});

test('what a curve runs over is understood however it is written', () => {
  for (const [line, lo, hi] of [['x: 0 to 40', 0, 40], ['x from 0 to 40', 0, 40], ['0 <= x <= 40', 0, 40], ['for x = 0 to 40', 0, 40], ['x in [0, 40]', 0, 40]]) {
    const p = readPlot(['y = 200 * 1.07^x', line]);
    assert.deepEqual([p.curves.length, p.x?.lo, p.x?.hi], [1, lo, hi], line);
  }
  assert.deepEqual(readPlot(['y = 200 * 1.07^x: Savings', 'x: 0 to 9']).curves.map((c) => [c.label, c.formula]), [['Savings', '200 * 1.07^x']]);
  const t = readPlot(['h = 5*t^2', 't from 0 to 3 seconds']);
  assert.deepEqual([t.runs, t.x.hi, t.x.name], ['t', 3, 'seconds']);
});

test('on a band of colours each thing wears the colour of its place', () => {
  const f = told('Light @science', '# spectrum What each colour is\nViolet -> Red: 380 to 750 nm\nBlue: 470\nGreen: 530\nRed: 700').frame(0, {}), red = f.scene.items.find((i) => i.els?.some((e) => e.t === 'text' && e.v === '700')), hex = red.els.find((e) => e.t === 'text' && e.v === '700').fill;
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  assert.ok(r > g * 1.8 && r > b * 1.8, `Red is written in ${hex}`);
});

test('arrows between things of any shape and number fill the stage: nothing meets, nothing is cut, all can be read', () => {
  const names = ['Sun', 'Bad harvest', 'Carbon dioxide', 'Central bank', 'Harmless piece of the virus', 'Expansion valve', 'Water', 'House of Representatives', 'Photosynthesis'], said = ['', 'heat', 'warm gas', 'signs or vetoes', 'a much longer remark on the line', '', '5% a year'], state = ['', ' (cold)', '', ' (big)', ' (a kind of star)'];
  const from = { chain: (i) => i - 1, tree: (i) => Math.floor((i - 1) / 2), hub: () => 0, cycle: (i) => i - 1, ladder: (i) => Math.max(0, i - 2) };
  let widest = 0;
  for (const [shape, before] of Object.entries(from)) for (let m = 3; m <= 8; m++) for (const world of ['nature', 'space', 'law', 'neutral']) {
    const turn = (m * 3 + world.length + shape.length) % names.length, all = names.map((_, i) => names[(i + turn) % names.length]), lines = [];
    for (let i = 1; i < m; i++) lines.push(`${all[before(i)]}${state[(i + turn) % 5]} -> ${all[i]}: ${said[(i * 2 + turn) % 7]}`.replace(/: $/, ''));
    if (shape === 'cycle') lines.push(`${all[m - 1]} -> ${all[0]}`);
    if (m % 2) lines.push(`note ${all[1]}: Here is where most of it happens`);
    const f = told(`The way @${world}`, `# How it goes\n${lines.join('\n')}`).frame(0, {});
    // Eight things in five steps with a long remark are the most that is asked for: there it may be a little smaller.
    assert.deepEqual(faults(f, { small: m > 7 ? 11.4 : 12.5 }), [], `${shape} of ${m} @${world}: ${lines.join(' ; ')}`);
    const boxes = f.scene.items.filter((i) => i.id.startsWith('n:'));
    widest = Math.max(widest, Math.max(...boxes.map((i) => i.x)) - Math.min(...boxes.map((i) => i.x)));
  }
  assert.ok(widest < 960);
});

test('what people really ask for is readable at 13 pixels on a screen of 1280 by 720', () => {
  const asked = ['How photosynthesis works\nSunlight -> Leaf\nWater -> Leaf\nCarbon dioxide -> Leaf\nLeaf -> Sugar\nLeaf -> Oxygen\nnote Leaf: The green pigment catches the light', 'How a bill becomes law\nIdea -> Bill: written down\nBill -> Committee: studied\nCommittee -> House: vote\nHouse -> Senate: vote\nSenate -> President: signs or vetoes\nPresident -> Law', 'How the heart works\nBody -> Right heart: used blood\nRight heart -> Lungs: used blood\nLungs -> Left heart: fresh blood\nLeft heart -> Body: fresh blood', 'What a black hole is\nGiant star (big) -> Core runs out of fuel\nCore runs out of fuel -> Collapse: gravity wins\nCollapse -> Black hole (tiny)', 'How vaccines work\nVaccine -> Harmless piece of the virus: carries\nHarmless piece of the virus -> Immune cells: shown to\nImmune cells -> Antibodies: make\nImmune cells -> Memory cells: leave behind'];
  for (const text of asked) {
    const [title, ...lines] = text.split('\n'), f = told(title, `# How it goes\n${lines.join('\n')}`).frame(0, {});
    assert.deepEqual(faults(f, { small: 16 }).filter((b) => !/is 1[56]\.\d high/.test(b) || !b.includes(title)), [], title);
  }
});

test('small things are told truly: frost in Brazil is no flag, and a "no" is no reproach', () => {
  assert.notEqual(guessPic('Frost in Brazil'), 'flag');
  assert.equal(guessPic('Brazil'), 'flag');
  const f = told('Cars', '# compare Which one\n: Petrol car, Electric car\nExhaust: yes, no').frame(0, {});
  assert.ok(!JSON.stringify(f.scene.items).includes(makeTheme({}).bad), 'no exhaust is not marked red');
  assert.ok(texts(told('Fractions', '# worked One\n3/4 / (2/5): share').frame(0, {})).some((q) => q.v === '÷'));
});

test('a callout is found in a few milliseconds, also in a crowded picture', () => {
  const s = told('The way @body', '# One\nSun -> Water: heat\nSun -> Ice: a much longer remark\nWater -> Bank: vote\nWater -> Court: vote\nIce -> Heat: falls\nIce -> Leaf\nnote Leaf: Here is where most of it happens');
  let best = Infinity;
  for (let k = 0; k < 6; k++) { const from = performance.now(); s.frame(0, {}); best = Math.min(best, performance.now() - from); }
  assert.ok(best < 45, `${best.toFixed(0)} ms`); // it had taken 300 to 800
});

test('the names of the forms begin a title as well: only the small word asks for the form', () => {
  const kind = (h) => told('T', `# ${h}\nA -> B`).scenes[0].kind;
  assert.equal(kind('scale How large'), 'scale');
  assert.equal(kind('myth Ten percent'), 'myth');
  for (const h of ['Scale of the problem', 'Cause and effect', 'Recap', 'Myth and truth', 'Plot of the book']) assert.ok(!kind(h), h);
});

test('a curve is worked out here: slope, area and crossing are true, and follow the hand', () => {
  const say = (lines, values) => texts(told('Curves @maths', `# plot One\n${lines}`).frame(0, { values })).map((q) => q.v);
  assert.ok(say('y = x^2\nslope 1.5').includes('slope 3'));
  assert.ok(say('y = x^2\nslope 1.5', { x: 0.5 }).includes('slope 1'), 'pulled to another place');
  assert.ok(say('y = x^2\nx: 0 to 4\narea 0 to 3').includes('area 9'));
  assert.ok(say('Supply: y = 2 + x\nDemand: y = 10 - x\nx: 0 to 9').includes('they meet at (4, 6)'));
  assert.ok(!say('A: y = 100 * (1+r)^x\nB: y = 100 + 100*r*x\nr: 0.07, 0.01 to 0.12\nx: 0 to 40').some((v) => /meet/.test(v)), 'that they begin together is no crossing');
  assert.ok(say('y = a*x\na: 1, 0 to 3', { a: 2 }).includes('a = 2'));
  const knobs = told('Curves', '# plot One\ny = x^2\nslope 1.5').frame(0, {}).scene.items.filter((i) => i.knob).map((i) => i.knob.name);
  assert.deepEqual(knobs, ['x']);
});

test('amounts of one kind are compared in their true proportion', () => {
  assert.ok(Math.abs(amount('100 nm').v - 1e-7) < 1e-12 && amount('8 µm').kind === amount('5 light years').kind && amount('3 kg').kind !== amount('3 km').kind);
  assert.equal(amount('1391000 km').shown, '1,391,000 km');
  const many = texts(told('Sun @space', '# scale How many\nSun: 1391000 km\nEarth: 12742 km').frame(0, {})).map((q) => q.v).join(' ');
  assert.match(many, /109 × Earth/);
  const tall = told('Tall', '# scale How tall\nTower: 300 m\nHouse: 30 m\nTree: 15 m').frame(0, {}).scene.items.filter((i) => /^b:/.test(i.id)).map((i) => i.els[0].h);
  assert.ok(Math.abs(tall[0] / tall[1] - 10) < 0.1 && Math.abs(tall[1] / tall[2] - 2) < 0.1, tall.join());
});

test('messages to and fro are drawn one under the other, also when nobody asked for that form', () => {
  const f = told('The TCP handshake @tech', '# Three messages\nClient -> Server: SYN\nServer -> Client: SYN-ACK\nClient -> Server: ACK').frame(0, {}), y = ['SYN', 'SYN-ACK', 'ACK'].map((v) => texts(f).find((q) => q.v === v)?.y);
  assert.ok(y[0] < y[1] && y[1] < y[2], 'they had become one line with "SYN / ACK" on it');
});

test('a state in brackets is a gauge, and changes when a later scene says so', () => {
  const s = told('Fridge @machines', '# One\nAir (warm) -> Coil (cold): heat\n# Two\nAir (cold) -> Room'), el = (i) => JSON.stringify(s.frame(i, {}).scene.items.find((q) => q.id === 'n:air').els);
  assert.ok(el(0).includes('warm') && el(1).includes('cold') && !el(1).includes('warm'));
  const chain = told('Fridge @machines', '# One\nA (warm) -> B (cold)\nB -> C (hot)\nC -> D\nD -> E (big)\nE -> F'); // a long chain of them had been no picture at all
  assert.ok(texts(chain.frame(0, {})).some((q) => q.v === 'hot'));
});

test('a callout covers nothing, and its line goes to the part it belongs to', () => {
  const s = told('How a bill becomes law @law', '# From idea to law\nIdea -> Bill: written down\nBill -> Committee: studied\nCommittee -> House: vote\nHouse -> Senate: vote\nSenate -> President: signs\nPresident -> Law\nnote Committee: Most bills end here'), f = s.frame(0, {});
  assert.equal(f.notes.length, 1);
  assert.deepEqual(faults(f), []);
  const note = f.scene.items.find((i) => i.id === 'note:0'), of = f.scene.items.find((i) => i.id === 'n:committee'), dot = note.els.find((e) => e.t === 'circle');
  const near = (v, a, b) => v > a - 14 && v < b + 14;
  assert.ok(near(note.x + dot.x, of.x - 85, of.x + 85) && near(note.y + dot.y, of.y - 85, of.y + 85), `the dot sits at the committee: ${note.x + dot.x}, ${note.y + dot.y}, not ${of.x}, ${of.y}`);
  assert.equal(told('T', '# A\nX -> Y\nnote Nobody: is here').frame(0, {}).notes.length, 0);
});

test('a worked example and a mistake set right come step by step with the voice', () => {
  const s = told('Sums', '# worked One\ntask: Solve\n3x + 5 = 20: as it stands\n3x = 15: take 5 away\nx = 5: share by 3'), text = 'First we write it down as it stands. Then we take five away. At last we share by three.', f = s.frame(0, {}), c = cues(text, f, mentions(text, f.parts));
  assert.ok((c['q:0'] || 0) < c['q:1'] && c['q:1'] < c['q:2'] && c['q:2'] < text.length, JSON.stringify(c));
});

test('a fact and its reasons may stand on one line', () => {
  const all = texts(told('The brain', '# myth Ten percent\nthink: We use a tenth\nfact: We use all of it, why: Scans show it, why: Damage has an effect').frame(0, {})).map((q) => q.v).join(' | ');
  assert.ok(/Scans show it/.test(all) && /Damage has an effect/.test(all) && !/why:/.test(all), all);
});

test('a recap without lines is made of the scenes before it', () => {
  const s = told('The heart @body', '# Round and round\nBody -> Heart\nsay Blood comes back from the body.\n# The lungs\nHeart -> Lungs\nsay The blood takes up oxygen.\n# recap In short\nsay That is all.'), all = texts(s.frame(2, {})).map((q) => q.v).join(' ');
  assert.match(all, /Round and round/);
  assert.match(all, /takes up oxygen/);
});

test('the new forms can be asked for as a diagram of their own', () => {
  for (const [kind, [body]] of Object.entries(FORMS)) {
    const made = render(`${kind} What it is`, body.split('\n'), {});
    assert.ok(made.svg.length > 1500 && made.scene.items.length > 3, kind);
  }
});

test('what is asked for most has a figure that knows its parts', () => {
  const want = { 'How the synapse works': ['synapse', 'Receptors', 'Vesicles'], 'The nephron': ['nephron', 'Glomerulus', 'Loop of Henle'], 'DNA replication': ['dnacopy', 'Helicase', 'Polymerase'], 'Inside a leaf': ['leafsection', 'Stoma', 'Palisade cells'], 'The digestive system': ['digestion', 'Stomach', 'Large intestine'], 'An electric circuit': ['circuit', 'Battery', 'Switch'], 'The electric motor': ['motor', 'Coil', 'Commutator'], 'The greenhouse effect': ['greenhouse', 'Greenhouse gases', 'Escaping heat'], 'Why we have seasons': ['seasons', 'Summer', 'Axis'], 'How tides work': ['tides', 'High tide', 'Moon'], 'States of matter': ['matter', 'Solid', 'Gas'], 'Nuclear power': ['nuclear', 'Turbine', 'Control rods'], 'Layers of the atmosphere': ['atmosphere', 'Ozone layer', 'Troposphere'], 'The chloroplast': ['chloroplast', 'Thylakoid', 'Stroma'], 'Mitochondria': ['mitochondrion', 'Matrix', 'Cristae folds'], 'The cell membrane': ['membrane', 'Channel', 'Phospholipids'], 'The knee joint': ['joint', 'Cartilage', 'Femur'], 'How a prism works': ['prism', 'Red light', 'Violet light'] };
  for (const [title, [name, ...parts]] of Object.entries(want)) {
    assert.equal(nameOf(title), name, title);
    for (const p of parts) assert.ok(placeOf(name, p), `${name}: ${p}`);
  }
  assert.equal(nameOf('The cell'), 'cell');
  assert.equal(nameOf('How the kidney works'), 'kidney');
});

test('a figure has no more moving parts than the board can move, and all of them stay near its box', () => {
  const t = makeTheme({}), movers = (els) => els.reduce((n, e) => n + (e.move ? 1 : 0) + (e.els ? movers(e.els) : 0), 0);
  for (const name of Object.keys(FIGURES)) assert.ok(movers(figure(new Scene(t), name).els) <= 14, name);
});

test('the names of a figure use what the stage has: neither small nor cut', () => {
  for (const [title, body] of [['How tides work', 'High tide: pulled hardest by the Moon that stands above it\nLow tide: the water is missing here\nMoon: does the pulling'], ['The heart', 'Aorta: the main pipe to the body\nLeft ventricle: pumps hardest\nRight atrium: takes in used blood'], ['The atmosphere', 'Troposphere: weather\nStratosphere: calm\nMesosphere: meteors burn\nThermosphere: aurora\nOzone layer: shields us\nExosphere: satellites']]) assert.deepEqual(faults(told(title, `# parts What it is\n${body}`).frame(0, {})), [], title);
});

test('left behind says what happens, and left alone says where', () => {
  const says = (l) => texts(told('T', `# parts A thing\n${l}\nOther: here`).frame(0, {})).map((q) => q.v).join(' ');
  assert.match(says('Water: left behind on the far side'), /left behind/);
  assert.doesNotMatch(says('Water: left, blue'), /left/);
});

test('a scene in a new form is ready in a few milliseconds', () => {
  const lines = Object.entries(FORMS).map(([kind, [body]]) => `# ${kind} What it is\n${body}`).join('\n'), s = told('How it works', lines);
  s.scenes.forEach((_, i) => s.frame(i, {}));
  s.scenes.forEach((q, i) => {
    let best = Infinity;
    for (let k = 0; k < 5; k++) { const from = performance.now(); s.frame(i, {}); best = Math.min(best, performance.now() - from); }
    assert.ok(best < 25, `${q.kind} took ${best.toFixed(1)} ms`);
  });
});

test('used blood is blue and fresh blood red, on every line that says so', () => {
  const { toneOf } = require('../src/main/drawing/states');
  for (const w of ['used blood', 'blue blood', 'deoxygenated blood']) assert.equal(toneOf(w).hue, 'blue', w);
  for (const w of ['fresh blood', 'red blood', 'oxygenated blood', 'blood', 'pumps blood']) assert.equal(toneOf(w).hue, 'red', w);
});

test('the letters of DNA stand in the pairs they have, A with T and G with C', () => {
  const src = (f) => require('fs').readFileSync(require('path').join(__dirname, '../src/main/drawing', f), 'utf8');
  assert.match(src('figures-nature.js'), /K\[c \^ 1\]/, 'A only with T, G only with C');
  assert.match(src('figures-body.js'), /\[\['red', 'amber'\], \['green', 'blue'\], \['amber', 'red'\], \['blue', 'green'\]\]/);
});

test('a yes in a comparison is no praise: it has the same colour whatever is asked, and none of good or bad', () => {
  for (const dark of [false, true]) {
    const { svg } = render('versus Two cars', ['| | Petrol car | Electric car', '| Exhaust | Yes | No', '| Needs a plug | No | Yes'], { dark }), t = makeTheme({ dark });
    assert.ok(!svg.includes(`fill="${t.good}"`) && !svg.includes(`fill="${t.bad}"`));
  }
  assert.equal(guessPic('Electric car'), 'ecar');
  assert.equal(guessPic('Petrol car') === 'ecar', false);
});

test('a table whose rows are the things compared holds the rows against each other, not their heads', () => {
  const heads = (body) => { const f = told('Two of them', `# table Two of them\n${body}`).frame(0), text = (it) => it.els.filter((e) => e.t === 'text').map((e) => e.v).join(' '); return ['s:0', 's:1'].map((id) => text((f.items || f.scene.items).find((it) => it.id === id))); };
  assert.deepEqual(heads('Side | Goes to | Pressure\nRight | the lungs | 25 mmHg\nLeft | the body | 120 mmHg'), ['Right', 'Left']);
  assert.deepEqual(heads('| Petrol car | Electric car\nRange | 800 km | 450 km\nDoors | 5 | 5'), ['Petrol car', 'Electric car'], 'one unit all across: the row is told of both');
  assert.deepEqual(heads('Aspect | Tea | Coffee\nCaffeine | 40 mg | 95 mg\nWater | 80 degrees | 95 degrees'), ['Tea', 'Coffee']);
});
