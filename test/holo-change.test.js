'use strict';
require('./own-home');
// A hologram that the model has written is looked over and put right on the PC, changed by saying so, and saved as a 3D file.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build, readPart, linesOf } = require('../src/main/holo/parse');
const { known, MODELS } = require('../src/main/holo/models');
const { mend } = require('../src/main/holo/mend');
const { Body, boxOf, joinBox, far } = require('../src/main/holo/measure');
const { wanted, change, take, THINGS } = require('../src/main/holo/change');
const { understand } = require('../src/main/holo/phrases');
const { readBack } = require('../src/main/holo/files');
const { bench, modules, write, sleep } = require('./holo-rig');

const of = (m, name) => m.parts.find((p) => p.name === name);
const box = (parts, list = parts) => joinBox(list.filter((p) => p.cuts === undefined).map((p) => new Body(p, parts).box));
const HOUSE = ['House: box 4 3 3 at 0 1.5 0 plaster', 'Roof: wedge 4.4 1.6 3.3 at 0 3.8 0 #b0503a', 'Window: box 0.7 0.7 0.05 at 1.2 1.8 1.52 glass', '(Lawn): tube 5 0.2 at 0 -0.1 0 grass'];
const house = () => build('A house', HOUSE);
const on = (m, more = {}) => ({ title: m.title, parts: m.parts, fresh: true, near: true, changes: 1, ...more });
const make = (m, text) => { const w = wanted(text, on(m)); assert.ok(w && w.act !== 'wish', text); return change(m, w); };

test('how far a place is from a part, in each shape', () => {
  const d = (line, at) => far(readPart(line), at);
  assert.equal(d('A: box 2 2 2', [3, 0, 0]), 2);
  assert.ok(d('A: box 2 2 2', [0, 0, 0]) < 0);
  assert.ok(Math.abs(d('A: tube 1 2', [0, 3, 0]) - 2) < 1e-9);
  assert.ok(Math.abs(d('A: ring 2 0.5', [0, 0, 0]) - 1.5) < 1e-9); // the hole of a ring is no part of it
  assert.ok(d('A: slab 0 0, 4 0, 0 4 thick 1', [3.5, 3.5, 0]) > 1);
  assert.ok(d('A: turned 1 0, 1 2, 0 2', [0, 1, 0]) < 0);
});

test('what hangs in the air comes down on what it belongs to, and brings along what is on it', () => {
  const r = mend(build('A cabin', ['House: box 4 3 3 at 0 1.5 0', 'Roof: wedge 4.4 1.6 3.3 at 0 4.3 0', 'Chimney: box 0.4 1 0.4 at 1 5.4 0 brick']));
  const roof = box(r.parts, [of(r, 'Roof')]), pot = box(r.parts, [of(r, 'Chimney')]);
  assert.ok(Math.abs(roof.min[1] - 3) < 0.05, `the roof lies at ${roof.min[1]}`);
  assert.equal(of(r, 'Roof').at[0], 0);
  assert.equal(of(r, 'Chimney').at[0], 1); // straight down, not to the middle of the roof
  assert.ok(pot.min[1] < 4.6);
  assert.equal(r.wrong.length, 0);
});

test('a window inside of the wall comes out, a hole reaches its wall, doubles go, and the other half is made', () => {
  const r = mend(build('A cabin', ['House: box 4 3 3 at 0 1.5 0', 'Door: box 0.8 1.6 0.1 at 0 0.8 1.45 wood', '(Door): box 0.8 1.6 0.1 at 0 0.8 1.45 wood', 'Left lamp: ball 0.2 at -1.4 2 1.6 yellow', 'Gap: box 0.5 0.5 0.5 at 1.2 1.6 1.9 cut from House']));
  assert.equal(r.parts.filter((p) => /door/i.test(p.name)).length, 1);
  assert.ok(box(r.parts, [of(r, 'Door')]).max[2] > 1.505, 'the door can be seen');
  assert.ok(Math.abs(of(r, 'Right lamp').at[0] - 1.4) < 1e-6);
  const gap = r.parts.find((p) => p.cuts);
  assert.ok(gap.at[2] - gap.size[2] / 2 < 1.45);
  assert.ok(r.did.length >= 4);
});

test('what cannot be put right here is named, and what is meant to be loose is left alone', () => {
  const far_ = mend(build('A cabin', ['House: box 4 3 3 at 0 1.5 0', 'Roof: wedge 4.4 1.6 3.3 at 0 3.8 0', 'Post: tube 0.1 3 at 1.8 1.5 1.55', 'Bench: box 1 0.4 0.4 at 30 0.2 0']));
  assert.deepEqual(far_.wrong.map((w) => w.name), ['Bench']);
  for (const m of [build('Water molecule', ['O: ball 0.5', 'H: ball 0.3 at 2 0 0', 'H2: ball 0.3 at -2 0 0']), build('A sky', ['Hill: dome 3', 'Moon: ball 0.5 at 0 6 0', 'Cloud: blob -2 5 0 0.4, -1.5 5 0 0.5'])]) {
    const r = mend(m);
    assert.deepEqual([r.did, r.wrong], [[], []], m.title);
    assert.deepEqual(r.parts, m.parts);
  }
});

test('what is right already stays exactly as it is, and all of it takes a moment only', () => {
  const m = house(), r = mend(m);
  assert.deepEqual(r.did, []);
  assert.deepEqual(r.parts, m.parts);
  const big = build('A wall', Array.from({ length: 120 }, (_, i) => `B${i}: box 0.9 0.9 0.9 at ${i % 12} ${Math.floor(i / 12)} 0`)), from = Date.now();
  mend(big);
  assert.ok(Date.now() - from < 4000); // it gives up looking after about a second
});

test('taller, wider and thicker: the shape follows, and what is round stays round', () => {
  const m = house(), tall = make(m, 'make it taller'), a = box(m.parts), b = box(tall.parts);
  assert.ok(Math.abs((b.max[1] - b.min[1]) / (a.max[1] - a.min[1]) - 1.25) < 0.02);
  assert.ok(Math.abs(b.max[0] - a.max[0]) < 1e-6);
  assert.match(tall.say, /taller/);
  assert.deepEqual(m.parts, house().parts.map((p, i) => ({ ...p, id: m.parts[i].id })), 'the old one is not touched');
  const car = build('A cart', ['Bed: box 4 1 2 at 0 1 0 wood', 'Wheel: tube 0.6 0.3 at 1.3 0.6 1.1 turned 90 0 0 black']), wide = make(car, 'make it twice as long');
  assert.equal(of(wide, 'Bed').size[0], 8);
  assert.deepEqual(of(wide, 'Wheel').size, [0.6, 0.3]);
  assert.ok(of(wide, 'Wheel').at[0] > 2.5);
  const roof = make(m, 'make the roof twice as high');
  assert.equal(of(roof, 'Roof').size[1], 3.2);
  assert.deepEqual(of(roof, 'House').size, [4, 3, 3]);
  assert.ok(Math.abs(box(roof.parts, [of(roof, 'Roof')]).min[1] - 3) < 1e-6, 'it still lies on the house');
});

test('of wood, red, hollow, two of them, without the roof', () => {
  const m = house(), wood = make(m, 'make it wood');
  assert.equal(of(wood, 'House').finish, 'wood');
  assert.equal(of(wood, 'Window').finish, 'glass', 'a window stays a window');
  assert.notEqual(of(wood, 'House').colour, of(wood, 'Roof').colour, 'the parts can still be told apart');
  assert.equal(of(make(m, 'paint the roof red'), 'Roof').colour, readPart('A: ball 1 red').colour);
  const hollow = make(m, 'hollow it out');
  assert.ok(of(hollow, 'House').hollow > 0);
  assert.equal(hollow.open, true);
  const two = make(m, 'put two next to each other');
  assert.equal(two.parts.length, m.parts.length * 2);
  assert.equal(new Set(two.parts.map((p) => p.id)).size, two.parts.length);
  const [left, right] = [two.parts.slice(0, m.parts.length), two.parts.slice(m.parts.length)].map((l) => box(two.parts, l));
  assert.ok(left.max[0] < right.min[0]);
  const bare = make(m, 'take the roof off');
  assert.ok(!of(bare, 'Roof') && of(bare, 'House'));
});

test('a door on the left stands on the ground and in the wall; each thing that he can add can be built', () => {
  const m = house(), door = make(m, 'add a door on the left'), d = box(door.parts, [of(door, 'Door')]);
  assert.ok(d.min[0] < -2 && d.max[0] > -2.2, `the door is at ${d.min[0]}`);
  assert.ok(Math.abs(d.min[1]) < 0.02);
  assert.match(door.say, /door on the left/);
  const pot = make(m, 'add a chimney'), c = box(pot.parts, [of(pot, 'Chimney')]);
  assert.ok(c.min[1] < 4.7 && c.max[1] > 4);
  for (const thing of Object.keys(THINGS)) {
    const got = make(m, `add a ${thing}`);
    assert.ok(got.parts.length > m.parts.length, thing);
    assert.ok(got.parts.every((p) => [...p.at, ...p.size].every(Number.isFinite)), thing);
    assert.deepEqual(mend({ title: m.title, parts: got.parts }, { only: new Set(got.parts.slice(m.parts.length).map((p) => p.id)) }).wrong, [], thing);
  }
});

test('a new window goes beside what is on the wall already, a little smaller when it must; a full wall is no reason to fail', () => {
  const m = house(), room = (p, list) => box(list, [p]);
  for (const text of ['add a window on the front', 'add two windows on the front', 'add three windows on the back']) {
    const got = make(m, text), all = got.parts.filter((p) => /^window$/i.test(p.name)).map((p) => room(p, got.parts));
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]) < 0 || a.min[2] * b.min[2] < 0, `${text}: two lie on each other`)));
    assert.ok(all.every((r) => r.min[0] > -2 && r.max[0] < 2), text);
  }
  assert.ok(make(m, 'add six windows on the front').parts.length > m.parts.length + 5);
});

test('of wood: the house, not its lawn', () => {
  const m = house(), got = make(m, 'make it wood');
  assert.equal(of(got, 'House').finish, 'wood');
  assert.equal(of(got, 'Lawn').finish, of(m, 'Lawn').finish);
  assert.equal(of(got, 'Lawn').colour, of(m, 'Lawn').colour);
});

test('each model he knows by heart can be changed as well', () => {
  for (const { say } of Object.values(MODELS)) {
    const m = known(say[0]);
    for (const w of [{ act: 'size', way: 'taller' }, { act: 'size', way: 'wider' }, { act: 'look', look: 'gold' }, { act: 'row', n: 'two' }]) {
      const { parts } = change(m, w);
      assert.ok(!parts || parts.every((p) => [...p.at, ...p.size, ...(p.stretch || []), ...(p.points || []).flat()].every(Number.isFinite)), `${say[0]} ${w.act}`);
    }
  }
});

test('which sentences change it, and which are about something else', () => {
  const m = house(), act = (t, more) => wanted(t, on(m, more))?.act ?? null;
  for (const [t, what] of [['make it a bit wider', 'size'], ['make it out of gold', 'look'], ['hollow out the house', 'hollow'], ['put another one next to it', 'row'], ['add two windows on the right', 'add'], ['remove the window', 'off'], ['undo', 'undo'], ['add a balcony with flowers', 'wish'], ['give it a swimming pool', 'wish']]) assert.equal(act(t), what, t);
  for (const t of ['add milk to my shopping list', 'make the font bigger', 'move the browser window to the left', 'close it', 'add an event for tomorrow', 'make the presentation shorter', 'put a timer on for five minutes', 'open a new tab', 'make a note', 'add a row to the table']) assert.equal(act(t), null, t);
  // What they are writing beside it is not worth a paid question about the house.
  for (const t of ['make the letter shorter', 'make the reply friendlier', 'make it more polite', 'make the essay more formal', 'make it a poem', 'add a comma after hello', 'add a question mark', 'add my name at the end', 'replace the word nice with great', 'change the date to Friday', 'change the subject to Lunch', 'change the password', 'turn the wifi off', 'add a footer', 'add a joke', 'make the introduction shorter', 'add a new line', 'change the language to German']) assert.equal(act(t), null, t);
  for (const t of ['add a line of trees', 'add a table', 'make it a castle', 'make it look older', 'replace the door with a gate', 'add a garage']) assert.equal(act(t), 'wish', t);
  assert.equal(act('make it wood', { fresh: false }), null, 'after a while "it" is something else');
  assert.equal(act('make the house wood', { fresh: false }), 'look');
  assert.equal(act('undo', { changes: 0 }), null, 'nothing to undo here: it is for another program');
});

test('what the model writes for a wish goes in, and the rest stays', () => {
  const m = house(), got = take(m, { set: ['Balcony: box 2 0.2 1 at 0 1.6 2 wood', 'Window: box 1 1 0.05 at 1.2 1.8 1.52 glass'], remove: ['Lawn'], say: 'A balcony at the front' });
  assert.deepEqual(got.parts.map((p) => p.name).sort(), ['Balcony', 'House', 'Roof', 'Window']);
  assert.equal(of(got, 'Window').size[0], 1);
  assert.equal(take(m, { none: true }), null);
  assert.equal(take(m, { set: ['nonsense'] }), null);
  const ship = known('sailing ship'), more = take(ship, { set: ['Barrel: tube 0.1 0.2 at 0 1 0 wood'], remove: [] });
  assert.equal(more.parts.length, ship.parts.length + 1);
  for (const p of ship.parts.filter((q) => q.grid || q.join || q.places)) assert.ok(more.parts.some((q) => q.name === p.name && (q.grid || q.join || q.places)), p.name);
});

const CABIN = ['House: box 4 3 3 at 0 1.5 0', 'Roof: wedge 4.4 1.6 3.3 at 0 3.8 0', 'Post: tube 0.1 3 at 1.8 1.5 1.55'];
test('what the model has written wrong is put right at once and for nothing; for the rest there is one small question, and never a second', async (t) => {
  const b = bench(t, { reply: { set: ['Bench: box 1 0.4 0.4 at 2.4 0.2 1 wood'] } });
  await b.build('A cabin', ['House: box 4 3 3 at 0 1.5 0', 'Roof: wedge 4.4 1.6 3.3 at 0 4.2 0', 'Post: tube 0.1 3 at 1.8 1.5 1.55']);
  assert.equal(b.asked.length, 0);
  assert.ok(Math.abs(box(b.on().parts, [of(b.on(), 'Roof')]).min[1] - 3) < 0.05, 'the page has the mended one');
  await b.build('A bigger cabin', [...CABIN, 'Bench: box 1 0.4 0.4 at 40 0.2 0']);
  await sleep(30);
  assert.equal(b.asked.length, 1);
  assert.match(JSON.stringify(b.asked[0]), /Bench: it hangs in the air/);
  assert.ok(Math.abs(of(b.on(), 'Bench').at[0] - 2.4) < 0.1);
  await b.build('A third cabin', [...CABIN, 'Bench: box 1 0.4 0.4 at 40 0.2 0']);
  b.api.once.data = async () => (b.asked.push('again'), { set: ['Bench: box 1 0.4 0.4 at 50 0.2 0'] });
  await sleep(30);
  assert.equal(b.asked.length, 2, 'also when the answer is no better');
  const poor = bench(t, { key: false });
  await poor.build('A cabin', [...CABIN, 'Bench: box 1 0.4 0.4 at 40 0.2 0']);
  await sleep(20);
  assert.equal(poor.asked.length, 0);
});

test('said to him: he changes it, takes it back, and asks the model only for what he does not know, with what it costs', async (t) => {
  const b = bench(t, { reply: { set: ['Balcony: box 2 0.2 1 at 0 1.6 2 wood'], remove: [], say: 'A balcony at the front' } });
  assert.match(await b.say('show me a hologram of a volcano'), /./);
  await b.build('A cabin', CABIN);
  const before = JSON.stringify(b.on().parts);
  assert.equal(await b.say('make it taller'), 'It is taller now.');
  assert.equal(of(b.on(), 'House').size[1], 3.75);
  assert.equal(await b.say('make the roof red'), 'The roof is red now.');
  assert.match(await b.say('add a door on the left'), /door on the left/);
  assert.ok(b.on().fresh.length >= 1, 'the door comes in, and the rest stays as it stands');
  assert.equal(b.asked.length, 0);
  for (let i = 0; i < 3; i++) await b.say('undo');
  assert.equal(JSON.stringify(b.on().parts), before);
  assert.equal(await b.say('undo'), null, 'there is nothing left to take back: it is for another program');
  assert.match(await b.say('redo'), /again/);
  assert.equal(of(b.on(), 'House').size[1], 3.75);
  const said = await b.say('add a balcony at the front');
  assert.equal(b.asked.length, 1);
  assert.match(b.captions.at(-1), /half a cent/);
  assert.equal(said, 'A balcony at the front. That cost 0.3¢.');
  assert.ok(of(b.on(), 'Balcony'));
  await b.say('undo');
  assert.ok(!of(b.on(), 'Balcony'));
  b.api.once.data = async () => ({ none: true });
  assert.match(await b.say('give it a swimming pool'), /left it as it was/);
  b.api.once.data = async () => ({ other: true });
  assert.equal(await b.say('add milk and eggs'), '', 'nothing for a cabin: see beside-70 for who gets to hear it');
});

test('without a key he says what he can change all the same', async (t) => {
  const b = bench(t, { key: false });
  await b.build('A cabin', CABIN);
  assert.match(await b.say('add a balcony at the front'), /need your OpenAI key/);
  assert.equal(await b.say('make it wood'), 'It is made of wood now.');
});

// ------------------------------------------------------------------ as a file ---
/** What the triangles enclose, and how many edges have only one face at them */
function solid(corners) {
  let volume = 0;
  const edges = new Map(), key = (q) => q.map((v) => Math.round(v * 200)).join();
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = corners.slice(i, i + 3), k = [a, b, c].map(key);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    if (new Set(k).size === 3) for (let j = 0; j < 3; j++) { const [p, q] = [k[j], k[(j + 1) % 3]]; edges.set(`${p}|${q}`, (edges.get(`${p}|${q}`) || 0) + 1); }
  }
  let open = 0;
  for (const [e, n] of edges) if ((edges.get(e.split('|').reverse().join('|')) || 0) !== n) open++;
  return { volume, open };
}

test('a 3D file has the right size and volume, is closed, and stands upright', async () => {
  const m = build('A block', ['Block: box 4 2 1 at 0 1 0 red', 'Post: tube 0.5 2 at 0 3 0 steel']);
  for (const kind of ['stl', 'glb']) {
    const got = readBack(await write(m, kind, { size: 100 }), kind);
    assert.deepEqual(got.size.map(Math.round), kind === 'stl' ? [100, 25, 100] : [100, 100, 25], kind); // 4 wide, 4 high: a printer has z up
    const { volume, open } = solid(got.corners), want = (8 + Math.PI * 0.25 * 2) * 25 ** 3;
    assert.ok(Math.abs(volume / want - 1) < 0.02, `${kind}: ${volume} instead of ${want}`);
    assert.equal(open, 0, kind);
    if (kind === 'glb') assert.deepEqual(got.names, ['Block', 'Post']);
  }
  const high = readBack(await write(m, 'stl', { size: 200, side: 'y' }), 'stl');
  assert.equal(Math.round(high.size[2]), 200);
  assert.deepEqual(readBack(await write(m, 'glb', { size: 0, by: 1000 }), 'glb').size.map(Math.round), [4000, 4000, 1000]);
});

test('holes, hollows, copies and mirrored parts are in the file as well', async () => {
  const at = async (lines) => solid(readBack(await write(build('T', lines), 'stl', { size: 0, by: 10 }), 'stl').corners);
  const full = await at(['A: box 2 2 2']), cut = await at(['A: box 2 2 2', 'B: box 1 1 4 cut from A']), hollow = await at(['A: box 2 2 2 hollow 0.2']);
  assert.ok(Math.abs(full.volume - 8000) < 20);
  assert.ok(Math.abs(cut.volume - 6000) < 25, `with a hole ${cut.volume}`);
  assert.ok(Math.abs(hollow.volume - (8000 - 4096)) < 25, `hollow ${hollow.volume}`);
  assert.ok(Math.abs((await at(['A: box 1 1 1 x4 along 3 0 0'])).volume - 4000) < 10);
  assert.ok(Math.abs((await at(['A: slab 0 0, 1 0, 0 1 thick 1 at 1 0 0 mirror x'])).volume - 1000) < 60, 'a mirrored one is not inside out');
  const row = await at(['A: box 6 4 0.4', 'B: tube 0.2 1 at -2.5 0 0 turned 90 0 0 x6 step 1 0 0 cut from A']), hole = Math.PI * 0.04 * 0.4 * 1000;
  assert.ok(Math.abs(row.volume - (9600 - 6 * hole)) < 25, `with six holes ${row.volume}`);
  const cup = await at(['A: turned 1 0, 1 2']); // a tube without ends is closed, or nobody could print it
  assert.equal(cup.open, 0);
  assert.ok(cup.volume > 5500);
});

test('many holes make neither the hologram slow to come nor its file huge', async () => {
  const { body: { Body } } = await modules(), faces = (b) => b.parts.flatMap((x) => x.meshes).reduce((n, m) => n + (m.geometry.index || m.geometry.attributes.position).count / 3, 0);
  const lock = faces(new Body(known('lock')));
  assert.ok(lock < 120000, `the lock has ${lock} triangles`); // it had 224,730, and took two seconds to appear
  const dents = new Body(build('Tray', ['Tray: box 6 4 0.3', '(Dent): ball 0.12 at -2 -1 0.15 x8 step 0.5 0 0 x3 step 0 0.8 0 cut from Tray']));
  assert.ok(faces(dents) > 4000 && faces(dents) < 60000, `the tray has ${faces(dents)}`); // some of them are there, and it does not go on for half a minute
});

test('each model that he knows by heart can be saved in both ways', async () => {
  for (const { say } of Object.values(MODELS)) for (const kind of ['stl', 'glb']) {
    const got = readBack(await write(known(say[0]), kind, { size: 100 }), kind);
    assert.ok(got.triangles > 10 && Math.abs(Math.max(...got.size) - 100) < 0.5, `${say[0]} ${kind}`);
  }
});

test('"save it as a 3D file": it is in Documents, and he says how large it is', async (t) => {
  const b = bench(t);
  await b.build('A cabin', CABIN);
  const said = await b.say('save it as a 3D file');
  assert.match(said, /Saved as a 3D file in your Documents, in Bob: .*\.glb\. Its longest side is 10 cm/);
  const file = fs.readdirSync(path.join(b.home, 'Bob')).find((f) => f.endsWith('.glb'));
  assert.ok(readBack(fs.readFileSync(path.join(b.home, 'Bob', file)), 'glb').names.includes('Roof'));
  assert.match(await b.say('save it as an STL, 20 cm high'), /\.stl\. It is 20 cm high/);
  b.ctx.send = () => {};
  assert.throws(() => readBack(Buffer.from('nothing at all'), 'glb'));
  assert.throws(() => readBack(Buffer.alloc(200), 'stl'));
});

test('what is said about a file', () => {
  const m = house(), kind = (t) => { const f = understand(t, on(m)); return f?.act === 'solid' ? [f.value, f.mm, f.side].filter(Boolean).join(' ') : null; };
  for (const [t, want] of [['save it as a 3D file', 'glb'], ['export it as STL', 'stl'], ['3D print it', 'stl'], ['give me a file for my 3D printer', 'stl'], ['save the house as a GLB file', 'glb'], ['save it as an STL, 6 inches wide', 'stl 152.39999999999998 x'], ['save it as a picture', null]]) assert.equal(kind(t), want, t);
  assert.equal(understand('save it as a 3D file', on(m, { fresh: false, near: false })), null);
});
