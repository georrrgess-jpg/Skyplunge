'use strict';
// Circuits: what the checks find and leave alone, what the calculated currents and the run of a sketch say, that breadboard and
// diagram have exactly the nets of the circuit, and which wishes are for this tool.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { parse } = require('../src/main/craft/circuit/parse');
const { simulate } = require('../src/main/craft/circuit/simulate');
const { check } = require('../src/main/craft/circuit/check');
const { Electric } = require('../src/main/craft/circuit/solve');
const breadboard = require('../src/main/craft/circuit/breadboard');
const schematic = require('../src/main/craft/circuit/schematic');
const { wokwi } = require('../src/main/craft/circuit/wokwi');
const { PARTS, BOARDS } = require('../src/main/craft/circuit/library');
const { build } = require('../src/main/craft/circuit/build');
const tool = require('../src/main/craft/tools/circuit');
const { make } = require('../src/main/craft/maker');
const critic = require('../src/main/critic');
const { GOOD, POOR, LARGE } = require('./circuit-examples');
const wishes = require('./circuit-wishes');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-circuit-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const look = (source) => { const c = parse(source), sim = c.board && c.sketch ? simulate(c) : null; return { c, sim, ...check(c, sim) }; };
const sketch = (head, setup, loop = '') => `board uno\n${head}\n--- sketch\nvoid setup() { Serial.begin(9600); ${setup} }\nvoid loop() { ${loop} }`;

test('nothing is found in circuits that are right, and their sketches run', () => {
  for (const [name, source] of Object.entries(GOOD)) {
    const { sim, findings } = look(source);
    assert.deepEqual(findings.map((f) => f.what), [], name);
    assert.ok(sim.ok, `${name}: ${sim.not || sim.mend}`);
  }
});

test('each fault of a poor circuit is found, with what to do about it', () => {
  for (const [name, [source, expected]] of Object.entries(POOR)) {
    const { findings } = look(source), said = findings.map((f) => `${f.what}. ${f.fix}`).join('\n');
    for (const re of expected) assert.match(said, re, name);
    assert.ok(findings.some((f) => f.grave), name);
    assert.ok(findings.every((f) => f.fix), name);
  }
});

test('currents are those of the textbook', () => {
  const led = (ohm, color) => { const c = parse(`board uno\npart led1 led ${color}\npart r1 resistor ${ohm}\nnet A: board.13 r1.1\nnet B: r1.2 led1.A\nnet GND: led1.C board.GND`); return new Electric(c).solve({ pins: { 13: { drive: 5 } } }).part.led1.a * 1000; };
  // (5 - Vf) / (R + 25 ohm inside the pin), with Vf 2.0 at 15 mA for red and 3.2 for blue
  assert.ok(Math.abs(led(220, 'red') - 12.4) < 0.4 && Math.abs(led(1000, 'red') - 3) < 0.3 && Math.abs(led(220, 'blue') - 7.7) < 0.5, [led(220, 'red'), led(1000, 'red'), led(220, 'blue')].join());
  const c = parse('board uno\npart r1 resistor 10k\npart r2 resistor 20k\nnet 5V: board.5V r1.1\nnet M: r1.2 r2.1 board.A0\nnet GND: r2.2 board.GND');
  assert.ok(Math.abs(new Electric(c).solve({ pins: {} }).volts('board.A0') - 10 / 3) < 0.01);
});

test('a mistake in writing is said with its line and the nearest right word', () => {
  assert.throws(() => parse('board uno\npart l1 ledd red\nnet A: board.13 l1.A'), (e) => e.mend && /line 2/i.test(e.message) && /led/.test(e.message));
  assert.throws(() => parse('board uno\npart l1 led red\nnet A: board.99 l1.A'), (e) => e.mend && /line 3/i.test(e.message));
  assert.throws(() => parse('board uno\npart l1 led red\nnet A: board.13 l1.X'), (e) => e.mend && /A C/.test(e.message));
  assert.deepEqual(tool.check(GOOD['Blinking LED']), []);
  assert.ok(tool.check('hello').length);
  for (const w of ['warm', 'warm white', 'bright red', 'cool white']) assert.equal(parse(`part l1 led ${w}\npart b battery 9V\nnet A: b.+ l1.A`).parts[0].color, { warm: 'warm', 'warm white': 'warm', 'bright red': 'red', 'cool white': 'white' }[w]);
});

test('the run reads each input as it was set, and two values of one part keep apart', () => {
  const dht = simulate(parse(`board uno\npart d dht22\nnet D: board.7 d.DATA\nnet 5V: board.5V d.VCC\nnet GND: board.GND d.GND\nsim run 7\nsim set d temperature 27 at 0\nsim set d humidity 62 at 3\n--- sketch\n#include <DHT.h>\nDHT dht(7, DHT22);\nvoid setup() { Serial.begin(9600); dht.begin(); }\nvoid loop() { delay(2100); Serial.print(dht.readTemperature(), 0); Serial.print("/"); Serial.println(dht.readHumidity(), 0); }`));
  assert.ok(dht.ok, dht.not || dht.mend);
  assert.equal(dht.serial.at(-1).text.trim(), '27/62');
  const stick = simulate(parse(sketch('part j joystick\nnet X: board.A0 j.VRX\nnet Y: board.A1 j.VRY\nnet 5V: board.5V j.VCC\nnet GND: board.GND j.GND\nsim run 5\nsim set j x 100 at 1\nsim set j y 0 at 2', '', 'Serial.print(analogRead(A0) > 1000); Serial.println(analogRead(A1) < 20); delay(1000);')));
  assert.equal(stick.serial.at(-1).text.trim(), '11');
  const pir = simulate(parse(sketch('part p pir\nnet M: board.2 p.OUT\nnet 5V: board.5V p.VCC\nnet GND: board.GND p.GND\nsim run 6\nsim set p motion off at 0\nsim set p motion on at 2.5\nsim set p motion off at 4.5', '', 'Serial.print(digitalRead(2)); Serial.println("."); delay(1000);')));
  assert.equal(pir.serial.map((x) => x.text.trim()).join(''), '0.0.0.1.1.0.');
  const ldr = (light) => Number(simulate(parse(sketch(`part l ldr\npart r resistor 10k\nnet S: board.A0 l.2 r.1\nnet 5V: board.5V l.1\nnet GND: board.GND r.2\nsim set l light ${light}`, 'delay(10); Serial.println(analogRead(A0));'))).serial[0].text);
  for (const [said, is] of [['5%', 207], ['20%', 352], ['50%', 707], ['80%', 926]]) assert.ok(Math.abs(ldr(said) - is) < 6, `${said}: ${ldr(said)}`); // the numbers of the brief
});

test('a long wait on the clock is run to its end, and an output that never comes on is said', () => {
  const wait = simulate(parse(`board uno\npart b button\npart l led red\npart r resistor 220\nnet B: board.2 b.1\nnet L: board.9 r.1\nnet N: r.2 l.A\nnet GND: board.GND b.2 l.C\nsim run 30\nsim press b at 28 for 0.5\n--- sketch\nunsigned long t = 0;\nvoid setup() { pinMode(2, INPUT_PULLUP); pinMode(9, OUTPUT); randomSeed(analogRead(A0)); }\nvoid loop() { if (millis() - t > 50) { t = millis(); digitalWrite(9, !digitalRead(2)); } }`));
  assert.ok(wait.ok && !wait.cutShort, String(wait.seconds));
  const on = wait.pins[9].find((x) => x[1] > 0)[0];
  assert.ok(on >= 28 && on < 28.06, String(on));
  const never = look(`board uno\npart l led red\npart r resistor 220\npart s ldr\npart r2 resistor 10k\nnet L: board.9 r.1\nnet N: r.2 l.A\nnet S: board.A0 s.2 r2.1\nnet 5V: board.5V s.1\nnet GND: board.GND l.C r2.2\n--- sketch\nvoid setup() { pinMode(9, OUTPUT); randomSeed(analogRead(A5)); }\nvoid loop() { digitalWrite(9, analogRead(A0) < 5); delay(50); }`);
  assert.deepEqual(never.findings.map((f) => f.what), ['Pin 9 (l) never went on in the simulated run']);
});

test('the breadboard has exactly the nets of the circuit, no hole twice', () => {
  for (const [name, source] of Object.entries({ ...GOOD, ...LARGE, ...Object.fromEntries(Object.entries(POOR).map(([k, v]) => [k, v[0]])) })) {
    const c = parse(source), p = breadboard.plan(c);
    assert.deepEqual(breadboard.verify(c, p), [], name);
    // The proof itself has to notice a wire in the wrong hole.
    const moved = p.wires.find((w) => /^[a-j]\d+$/.test(w.to));
    if (moved) { const was = moved.to; moved.to = `${was[0] === 'a' ? 'b' : 'a'}${p.cols}`; assert.ok(breadboard.verify(c, p).length, name); moved.to = was; }
  }
});

test('a chip counts its legs against the clock, from pin 1 at the left in row e', () => {
  for (const lib of Object.values(PARTS).filter((p) => p.sits.as === 'dip')) {
    const c = parse(`board uno\npart u ${lib.key}\npart r resistor 220\nnet A: board.2 r.1\nnet B: r.2 u.${lib.pins[0].n}`), p = breadboard.plan(c), at = lib.pins.map((x) => breadboard.where(p.board, p.places.find((q) => q.part === 'u').pins[x.n]));
    const turn = at.reduce((n, [x, y], i) => { const [a, b] = at[(i + 1) % at.length]; return n + x * b - a * y; }, 0);
    assert.ok(turn < 0, lib.key); // y goes down, so against the clock is negative
    assert.ok(at[0][1] > at[at.length - 1][1] && at[0][0] === Math.min(...at.map((q) => q[0])), lib.key);
  }
  assert.ok(breadboard.where('half', 'j1')[1] < breadboard.where('half', 'a1')[1]);
});

test('the diagram has exactly the nets of the circuit, and nothing lies on anything', () => {
  for (const [name, source] of Object.entries({ ...GOOD, ...LARGE, ...Object.fromEntries(Object.entries(POOR).map(([k, v]) => [k, v[0]])) })) { const c = parse(source); assert.deepEqual(schematic.verify(c, schematic.layout(c)), [], name); }
  const c = parse(GOOD['Blinking LED']), l = schematic.layout(c), i = l.ops.findIndex((o) => o.k === 'line');
  l.ops.splice(i, 1);
  assert.ok(schematic.verify(c, l).length); // a missing wire is noticed
});

test('a battery with everything in line is drawn as one closed loop', () => {
  const l = schematic.layout(parse('part bat1 battery 9V\npart s1 switch\npart r1 resistor 470\npart led1 led white\nnet PLUS: bat1.+ s1.1\nnet ON: s1.2 r1.1\nnet N1: r1.2 led1.A\nnet GND: led1.C bat1.-'));
  assert.deepEqual(l.ops.filter((o) => ['gnd', 'plus', 'flag', 'block'].includes(o.k)), []);
});

test('circuits of any kind come out right on the breadboard and in the diagram', () => {
  let seed = 4711;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)], VALUE = { resistor: '220', capacitor: '100uF', pot: '10k', battery: '9V', diode: '1N4007', npn: '2N2222', mosfet: 'IRLZ44N' };
  for (let k = 0; k < 250; k++) {
    const key = pick(['uno', 'nano', 'mega', 'esp32', 'pico', 'none']), b = BOARDS[key], lines = [`board ${key}`], nets = { GND: b ? ['board.GND'] : [], PLUS: b ? [`board.${Object.keys(b.rails)[0]}`] : [] }, io = b ? [...b.gpio] : [];
    let count = 0;
    for (let i = 1; i < 2 + rnd() * 8; i++) {
      const t = pick(Object.keys(PARTS));
      lines.push(`part p${i} ${t} ${VALUE[t] || ''}`);
      for (const { n, role } of PARTS[t].pins) { const ref = `p${i}.${n}`, x = rnd(); if (role === '-') nets.GND.push(ref); else if (role === '+') nets.PLUS.push(ref); else if (x < 0.3 && count) nets[`N${1 + Math.floor(rnd() * count)}`].push(ref); else if (x < 0.4) nets.GND.push(ref); else if (x > 0.05) { nets[`N${++count}`] = [ref, ...(io.length && rnd() < 0.6 ? [`board.${io.splice(Math.floor(rnd() * io.length), 1)[0]}`] : [])]; } }
    }
    for (const [n, l] of Object.entries(nets)) if (l.length) lines.push(`net ${n}: ${l.join(' ')}`);
    const c = parse(lines.join('\n'));
    try { assert.deepEqual(breadboard.verify(c, breadboard.plan(c)), [], lines.join('\n')); } catch (e) { if (!e.full) throw e; }
    assert.deepEqual(schematic.verify(c, schematic.layout(c)), [], lines.join('\n'));
  }
});

test('the project for Wokwi has its names, and says what it leaves out', () => {
  const w = wokwi(parse(GOOD['Room climate'])), d = JSON.parse(w.files['diagram.json']), ids = new Map(d.parts.map((p) => [p.id, p]));
  assert.deepEqual(w.left, []);
  assert.equal(ids.get('board').type, 'wokwi-arduino-uno');
  assert.ok(d.connections.every(([a, b]) => ids.has(a.split(':')[0]) && ids.has(b.split(':')[0])));
  assert.match(w.files['libraries.txt'], /LiquidCrystal I2C[^]*DHT sensor library|DHT sensor library[^]*LiquidCrystal I2C/);
  assert.ok(wokwi(parse(GOOD['Motor with driver'])).left.includes('u1'));
});

test('eight circuits go through the maker: everything that is promised is there', async (t) => {
  for (const [title, source] of Object.entries(GOOD).slice(0, 8)) {
    const asked = [], made = await make({ tool, request: `Make: ${title}`, dir: folder(t), rounds: 1, critic, craft: {}, think: async (input) => { asked.push(input); return asked.length === 1 ? `title: ${title}\n\`\`\`\n${source}\n\`\`\`` : 'score: 9\ndone It is ready.'; } });
    assert.equal(asked.length, 2, title);
    assert.equal(asked[1].at(-1).content.filter((x) => x.type === 'input_image').length, 2, title);
    const names = made.files.map((f) => f.name);
    for (const re of [/ - wiring\.html$/, / - breadboard\.png$/, / - circuit diagram\.png$/, /^\w+\.ino$/, / - parts\.csv$/, / for Wokwi\.zip$/, / - breadboard\.svg$/, / - circuit diagram\.svg$/]) assert.ok(names.some((n) => re.test(n)), `${title}: ${re}`);
    assert.match(tool.open(made), /wiring\.html$/);
    const page = fs.readFileSync(made.files[0].path, 'utf8'), c = parse(source);
    for (const w of breadboard.plan(c).wires) for (const h of [w.from, w.to]) if (/^[a-j]\d+$/.test(h)) assert.ok(page.includes(`<b>${h}</b>`), `${title}: ${h}`);
    assert.ok(!/undefined|NaN/.test(page), title);
  }
});

test('a poor circuit is sent back, and a changed one keeps its title', async (t) => {
  const poor = Object.values(POOR)[0][0], replies = [`title: One LED\n\`\`\`\n${poor}\n\`\`\``, `score: 3\nwrong: no resistor\n\`\`\`\n${GOOD['Blinking LED']}\n\`\`\``, 'score: 9\ndone Ready.'], asked = [];
  const made = await make({ tool, request: 'an LED that blinks', dir: folder(t), rounds: 1, critic, craft: {}, think: async (input) => { asked.push(input); return replies.shift(); } });
  assert.match(asked[1].at(-1).content[0].text, /no resistor/);
  assert.deepEqual(made.local.findings, []);
  assert.equal(made.title, 'One LED');
});

test('the measure holds a circuit against the wish', () => {
  const m = (request, source) => critic.measure({ kind: 'circuit', request, made: { found: [], facts: {} }, source }).findings.map((f) => f.what).join('; ');
  assert.equal(m('Make an LED blink on pin 13 of an Arduino Uno', GOOD['Blinking LED']), '');
  assert.match(m('blink an LED with an ESP32', GOOD['Blinking LED']), /ESP32/);
  assert.match(m('make three LEDs blink', GOOD['Blinking LED']), /3 LEDs/);
  assert.match(m('blink an LED on pin 7', GOOD['Blinking LED']), /pin 7/);
});

test('a circuit without a board, and one in MicroPython, are described as what they are', () => {
  const torch = build({ source: 'part bat1 battery 9V\npart s1 switch\npart r1 resistor 470\npart led1 led white\nnet PLUS: bat1.+ s1.1\nnet ON: s1.2 r1.1\nnet N1: r1.2 led1.A\nnet GND: led1.C bat1.-', title: 'Torch' });
  assert.ok(!torch.files.some((f) => /\.ino$|\.zip$/.test(f.name)));
  const pico = build({ source: GOOD['Night light'] || Object.values(GOOD).at(-1), title: 'Night light' }), zip = pico.files.find((f) => f.name.endsWith('.zip')).data;
  assert.ok(pico.files.some((f) => f.name.endsWith('.py')));
  assert.match(pico.files[0].data, /MicroPython/);
  const n = zip.readUInt16LE(26), size = zip.readUInt32LE(18), first = zlib.inflateRawSync(zip.subarray(30 + n, 30 + n + size)).toString();
  assert.equal(JSON.parse(first).parts[0].type, 'board-pi-pico');
});

test('wishes for a circuit are known, and others left alone', () => {
  assert.ok(wishes.YES.length >= 60 && wishes.NO.length >= 60 && wishes.MORE.length + wishes.OTHER.length >= 25);
  assert.deepEqual(wishes.YES.filter((w) => !tool.wants(w)), []);
  assert.deepEqual(wishes.NO.filter((w) => tool.wants(w)), []);
  assert.deepEqual(wishes.MORE.filter((w) => !tool.follows(w)), []);
  assert.deepEqual(wishes.OTHER.filter((w) => tool.follows(w)), []);
  assert.ok(tool.brief.length < 14000 && tool.makes.length < 90);
});
