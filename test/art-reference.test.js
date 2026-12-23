'use strict';
// Drawing after a picture of theirs: which sentences ask for it, where the
// picture comes from, how close he gets, and what is never sent or looked at.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fromReference, aboutReplica } = require('../src/main/art/reference');
const { Sources, titled, kindOf } = require('../src/main/art/sources');
const { replicate, timeFor } = require('../src/main/art/replicate');
const { trace } = require('../src/main/art/trace');
const { svgOf } = require('../src/main/art/after');
const { Surface, flat } = require('../src/main/art/surface');
const { colourAt } = require('../src/main/art/shapes');
const { referencePrompt } = require('../src/main/art/direct');
const { INKS } = require('../src/main/art/hand');
const { bench, PNG } = require('./art-bench');

// ------------------------------------------------------------------- words ---
const HAND = {
  'draw this': 'paint', 'copy this drawing': 'paint', 'replicate this': 'paint', 'sketch this photo': 'pencil', 'sketch this': 'pencil', 'trace this': 'lines', 'trace this logo': 'paint', 'paint this photo': 'oil',
  'redraw this as line art': 'lines', 'redraw this photo in pencil': 'pencil', 'redraw this picture as a watercolour': 'watercolour', 'redraw it as line art': 'lines', 'draw this photo with coloured pencils': 'colourpencil', 'draw this in Paint': 'paint',
  'copy this photo by hand': 'paint', 'draw the picture I copied': 'paint', 'draw the picture I selected in oil': 'oil', 'Bob, could you sketch the picture on my screen?': 'pencil', 'make a pencil sketch of this photo': 'pencil', 'draw Family Photo.PNG in ink': 'ink', 'draw my dog': 'paint',
};
const MODEL = ['draw my dog in the style of this painting', 'make a poster in this style', 'draw my dog as an astronaut', 'make a new picture like this one', 'draw a castle in this style', 'draw a fox based on this drawing', 'use this as a reference to draw a castle on a hill', 'turn my dog into a superhero', 'draw this photo as a pixar character', 'make a logo like this one'];
const NOT = ['draw this to a close', 'draw this to a conclusion', 'copy this', 'copy this photo', 'copy this picture', 'copy this text', 'copy this file', 'copy my photos', 'draw it', 'draw that', 'draw a cat', 'draw the picture', 'draw the curtains', 'draw this table in excel', 'draw this as a flowchart', 'draw this as a diagram', 'make a table like this', 'make a document in this style', 'make a presentation like this one', 'recreate this', 'recreate this document', 'recreate this in excel', 'reproduce this bug', 'trace this package', 'trace this call', 'trace the ip address', 'paint this wall', 'sketch this out', 'sketch this idea as a mind map', 'use this email as a reference', 'use this as a template for my email', 'draw this and then email it to Anna', 'what is in this photo?', 'how do I draw this?', 'turn this photo into a pdf', 'draw a circle around this photo', 'draw on this picture', 'make this photo smaller', 'sketch this photo in Photoshop', 'describe this drawing', 'draw something like that', 'draw my salary', 'draw my house plan', "don't draw this"];

test('“draw this” is his to do by hand, a new picture from theirs is for the image model, the rest is left alone', () => {
  for (const [said, medium] of Object.entries(HAND)) assert.deepEqual([fromReference(said)?.way, fromReference(said)?.medium], ['hand', medium], said);
  for (const said of MODEL) assert.equal(fromReference(said)?.way, 'model', said);
  for (const said of NOT) assert.equal(fromReference(said), null, said);
  assert.equal(fromReference('draw this in Paint').paint, true);
  assert.equal(fromReference('draw this photo in black and white').colour, false);
  assert.equal(fromReference('use this as a reference').way, 'keep');
  assert.deepEqual(fromReference('draw the photo beach.jpg from my downloads').source, { kind: 'file', name: 'beach.jpg', folder: 'downloads', clear: true });
  assert.deepEqual([fromReference('draw the last picture in my downloads').source.kind, fromReference('sketch my latest screenshot').source.name], ['latest', 'screenshot']);
  const two = fromReference('draw my dog in the style of this painting');
  assert.deepEqual([two.source.name, two.style.kind], ['dog', 'pointed']);
  assert.equal(fromReference('draw a castle in this style').source, undefined, 'only its look, not what is on it');
});

test('what follows a drawing after a picture', () => {
  for (const [said, kind, key, value] of [['more detail', 'redo', 'more', 1.6], ['closer to the original', 'redo', 'more', 1.6], ['bigger brush strokes', 'redo', 'broad', 1.6], ['in colour', 'redo', 'colour', true], ['now in pencil', 'redo', 'medium', 'pencil'], ['compare it with the original', 'compare'], ['show me the original', 'original'], ['now draw it in Paint', 'paint']]) {
    const a = aboutReplica(said);
    assert.equal(a?.kind, kind, said);
    if (key) assert.equal(a[key], value, said);
  }
  for (const said of ['make it bigger', 'thanks', 'in the kitchen', 'more coffee', 'make the sky darker', 'add a hat', 'open Paint', 'compare the prices']) assert.equal(aboutReplica(said), null, said);
});

// ----------------------------------------------------------------- sources ---
function find(t, { front = { id: 1, title: 'Documents', exe: 'explorer.exe' }, picked = [], clip = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-ref-')), put = (name, bytes = Buffer.from(PNG.split(',')[1], 'base64')) => (fs.writeFileSync(path.join(dir, name), bytes), path.join(dir, name));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = { dir, put, list: [], looked: 0 };
  s.sources = new Sources({ copied: async () => clip, front: () => front, chosen: async () => picked.map((n) => path.join(dir, n)), files: { find: async (name) => { s.asked = name; return s.list; } }, look: async () => (s.looked++, { src: PNG }), region: async () => `${PNG}SEEN` });
  return s;
}

test('the picture that they mean: selected, open, copied, and the screen last', async (t) => {
  const a = find(t, { picked: ['notes.txt', 'beach.png'], clip: `${PNG}CLIP` });
  a.put('beach.png');
  assert.equal((await a.sources.find({ kind: 'pointed' })).name, 'beach.png', 'selected in Explorer comes before the clipboard');
  a.sources.keep({ image: 'data:kept', name: 'sketch.png' });
  assert.equal((await a.sources.find({ kind: 'pointed', bare: true })).name, 'sketch.png', 'what they have just given him comes first');
  const b = find(t, { front: { id: 2, title: 'beach.png ‎- Photos', exe: 'Photos.exe' } }), file = b.put('beach.png');
  b.list = [{ file, score: 3, time: 1 }];
  assert.equal((await b.sources.find({ kind: 'pointed' })).from, 'open');
  const c = find(t, { front: { id: 3, title: 'News - Google Chrome', exe: 'chrome.exe' } });
  assert.deepEqual(await c.sources.find({ kind: 'pointed', bare: true }), { none: true }, '“this” alone is no reason to look around on the screen');
  assert.equal(c.looked, 0);
  assert.equal((await c.sources.find({ kind: 'pointed' })).from, 'screen', '“this photo” is');
  assert.equal(titled({ title: 'C:\\x\\summer 2.jpg (3 of 9) - IrfanView', exe: 'i_view64.exe' }), 'summer 2.jpg');
  assert.equal(titled({ title: 'Inbox - Mail', exe: 'chrome.exe' }), '');
});

test('a private window and a password manager are not looked into', async (t) => {
  for (const front of [{ id: 1, title: 'photo.png - [InPrivate] - Microsoft Edge', exe: 'msedge.exe' }, { id: 1, title: 'Vault', exe: '1Password.exe' }]) {
    const s = find(t, { front });
    assert.match((await s.sources.find({ kind: 'front' })).text, /private/);
    assert.equal((await s.sources.find({ kind: 'pointed' })).none, true);
    assert.equal(s.looked, 0);
  }
});

test('a picture by its name, and what cannot be opened is said', async (t) => {
  const s = find(t), old = s.put('beach.png'), text = s.put('fake.png', Buffer.from('this is no picture at all')), heic = s.put('IMG_1.heic');
  s.list = [{ file: old, score: 3, time: 5 }];
  assert.equal((await s.sources.find({ kind: 'file', name: 'beach', folder: '' })).name, 'beach.png');
  assert.match((await s.sources.find({ kind: 'file', name: 'beach', folder: 'downloads' })).text, /can’t find.*downloads/);
  s.list = [{ file: old, score: 1, time: 5 }, { file: text, score: 1, time: 9 }];
  assert.match((await s.sources.find({ kind: 'latest', name: '', folder: '' })).text, /fake\.png/, 'the newest one');
  s.list = [{ file: heic, score: 3, time: 5 }];
  assert.match((await s.sources.find({ kind: 'file', name: 'IMG_1', folder: '' })).text, /HEIC/);
  assert.equal(kindOf(Buffer.from('<svg xmlns="x"></svg>')), null);
});

// ---------------------------------------------------------------- likeness ---
/** A picture with what makes drawing hard: a soft sky, a round thing with light on it, an eye, a hard edge, thin lines. */
function sample(w = 240, h = 160) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y / h, d = Math.hypot(x - 80, y - 85), eye = Math.hypot(x - 175, (y - 60) * 1.6);
    let c = y > 118 ? [120 - 40 * k, 150 - 30 * k, 70] : [110 + 110 * k, 150 + 60 * k, 225 - 40 * k];
    if (d < 42) { const l = 0.45 + 0.65 * Math.max(0, 1 - Math.hypot(x - 66, y - 68) / 62); c = [230 * l, 90 * l, 60 * l]; }
    if (eye < 22) c = [250, 250, 246];
    if (Math.hypot(x - 175, y - 60) < 9) c = [60, 95, 140];
    if (Math.hypot(x - 175, y - 60) < 4) c = [15, 15, 20];
    if (Math.abs(eye - 22) < 1.3 || (y > 128 && y < 150 && x > 130 && x < 220 && (x - 130) % 15 < 3)) c = [30, 25, 35];
    data.set([...c.map((v) => Math.min(255, v)), 255], (y * w + x) * 4);
  }
  return { width: w, height: h, data };
}
/** The strokes laid down again on a surface, at the size of the picture, and how far that is off: mean difference per colour channel. */
function likeness(image, drawing) {
  const { width: w, height: h, data } = image, k = w / drawing.width, hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const s = new Surface({ px: data, w, h }, null, hex(drawing.paper || '#ffffff')), lines = drawing.strokes;
  for (const { d, color, width, fill } of lines) {
    const parts = flat(d).map((p) => p.map((v) => v * k)), alpha = color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1;
    if (fill) s.fill(parts, fill.from ? (x, y) => colourAt(fill, x / k, y / k) : hex(typeof fill === 'string' ? fill : color), alpha);
    if (width) for (const p of parts) s.mask(p, Math.max(1, width * k)), s.lay(hex(color), alpha), s.clean();
  }
  let off = 0;
  for (let i = 0; i < s.px.length; i++) off += Math.abs(s.goal[i] - s.px[i]);
  return off / s.px.length;
}

test('he redraws a picture so that it is the same picture, within a second or two', () => {
  const image = sample(), from = Date.now(), r = replicate(image, { medium: 'paint', size: 480 }), took = Date.now() - from, off = likeness(image, r), before = likeness(image, trace(image, {}));
  assert.ok(off < 4, `${off.toFixed(2)} of 255 beside it`);
  assert.ok(off < before * 0.75, `${off.toFixed(2)} against ${before.toFixed(2)} for a plain tracing`);
  assert.ok(took < 6000, `${took} ms`);
  assert.ok(r.strokes.length <= 5600 && timeFor(r) <= 16000);
  const rough = replicate(image, { medium: 'paint', size: 480, detail: 0.3 });
  assert.ok(rough.strokes.length < r.strokes.length, 'less detail is fewer strokes');
  assert.ok(likeness(image, rough) > off, 'and less like it');
  const svg = svgOf(r);
  assert.match(svg, /^<svg[^>]+viewBox/);
  assert.ok(!/NaN|undefined/.test(svg));
});

test('every medium draws with its own marks, and nothing breaks on odd pictures', () => {
  const image = sample(120, 80), of = {};
  for (const m of ['paint', 'oil', 'pencil', 'colourpencil', 'ink', 'watercolour', 'flat', 'lines']) {
    const r = (of[m] = replicate(image, { medium: m, size: 240 }));
    assert.ok(r.strokes.length > 3, m);
    assert.ok(r.strokes.every((s) => /^M/.test(s.d) && !/NaN/.test(s.d) && /^#[0-9a-f]{6,8}$/.test(s.color)), m);
  }
  const grey = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) < 26; };
  assert.ok(of.pencil.strokes.every((s) => grey(s.color)), 'a pencil has no colours');
  assert.ok(of.oil.strokes.some((s) => !grey(s.color)));
  for (const [w, h, v] of [[1, 1, 255], [3, 200, 0], [200, 3, 128], [40, 40, 255]]) for (const alpha of [0, 255]) {
    const data = new Uint8Array(w * h * 4).fill(v);
    for (let i = 3; i < data.length; i += 4) data[i] = alpha;
    for (const medium of ['paint', 'pencil', 'lines', 'watercolour']) assert.ok(Array.isArray(replicate({ width: w, height: h, data }, { medium }).strokes));
  }
});

test('for Paint the areas are cut out in Paint’s own colours, and in few of them', () => {
  const r = trace(sample(), { most: 90, size: 340, brush: false, hatch: 5, inks: INKS }), colours = new Set(r.strokes.map((s) => s.color));
  assert.ok(colours.size <= 10 && colours.size >= 3, `${colours.size} colours`);
});

// ------------------------------------------------------------------ studio ---
const ref = (name = 'beach.png', image = `${PNG}REF`) => ({ image, name, from: 'file' });

test('“draw this photo”: by hand on this computer, nothing asked, nothing sent, nothing paid', async (t) => {
  const s = await bench(t, { sources: { find: async () => ref(), clip: async () => null, keep: () => {} } });
  await s.ask('draw this photo');
  assert.deepEqual([s.requests.length, s.fake.asked.length, s.questions.length, s.agent.spent], [0, 0, 0, 0]);
  assert.equal(s.b.strokes.length, 1);
  assert.equal(s.b.item.title, 'Beach');
  assert.match(s.captions.at(-1), /by hand/);
  assert.ok(s.b.item.actions.some((a) => a.label === 'Compare') && s.b.item.actions.length <= 5);
  await s.ask('now in pencil');
  assert.equal(s.b.traced.medium, 'pencil');
  await s.ask('more detail');
  assert.deepEqual([s.b.traced.medium, s.b.traced.detail], ['pencil', 1.6]);
  await s.ask('bigger brush strokes');
  assert.equal(s.b.traced.bold, 1.6);
  await s.ask('compare it with the original');
  assert.deepEqual(s.b.made.at(-1).slice(0, 2), ['compare', `${PNG}REF`]);
  assert.equal(s.b.item.title, 'Side by side');
  s.b.press({ id: s.b.item.id, action: 'backto' });
  assert.equal(s.b.item.title, 'Beach, in pencil');
  assert.deepEqual([s.requests.length, s.fake.asked.length, s.studio.now.versions.length], [0, 0, 4]);
});

test('works without a key, and says so when the wish needs the image model', async (t) => {
  const s = await bench(t, { key: false, sources: { find: async () => ref(), clip: async () => null, keep: () => {} } });
  await s.ask('sketch this photo');
  assert.equal(s.b.traced.medium, 'pencil');
  await s.ask('draw my dog as an oil painting');
  assert.equal(s.b.traced.medium, 'oil', 'a look that brushes can give is given by hand');
  await s.ask('draw my dog as an astronaut');
  assert.match(s.captions.at(-1), /can’t change it without OpenAI/);
  await s.ask('draw a castle in this style');
  assert.match(s.captions.at(-1), /needs OpenAI/);
  assert.equal(s.fake.asked.length, 0);
});

test('two pictures: one for what is seen, one for how it looks, asked about once and shown first', async (t) => {
  const s = await bench(t, { sources: { find: async (w) => (w.kind === 'mine' ? ref('dog.png', `${PNG}DOG`) : ref('painting.png', `${PNG}ART`)), clip: async () => null, keep: () => {} } });
  const p = s.talk.submit('draw my dog in the style of this painting');
  await s.asked(1);
  assert.match(s.questions[0].question, /Send these two pictures to OpenAI/);
  assert.deepEqual(s.b.made.at(-1), ['compare', `${PNG}DOG`, `${PNG}ART`], 'they see both');
  assert.equal(s.fake.asked.length, 0);
  s.agent.answer(true);
  await p;
  await s.settled();
  const sent = s.fake.asked.at(-1);
  assert.equal(sent.url, '/v1/images/edits');
  assert.match(JSON.stringify(sent), /Picture 1 shows WHAT.*Picture 2 shows HOW/);
  await s.ask('draw my dog in the style of this painting');
  assert.equal(s.questions.length, 1, 'the same two are not asked about again');
  const no = await bench(t, { sources: { find: async () => ref(), clip: async () => null, keep: () => {} } }), q = no.talk.submit('make a poster in this style');
  await no.asked(1);
  no.agent.answer(false);
  await q;
  await no.settled();
  assert.deepEqual([no.fake.asked.length, no.b.item], [0, null]);
});

test('changing a drawing after their photo asks before it leaves the computer', async (t) => {
  const s = await bench(t, { sources: { find: async () => ref(), clip: async () => null, keep: () => {} } });
  await s.ask('draw this photo');
  const p = s.talk.submit('make the sky darker');
  await s.asked(1);
  assert.match(s.questions[0].question, /Send your picture/);
  s.agent.answer(false);
  await p;
  await s.settled();
  assert.equal(s.fake.asked.length, 0);
  assert.equal(s.b.item.title, 'Beach');
});

test('nothing found: said when it is certain, handed to the model when “this” may be anything', async (t) => {
  const s = await bench(t, { sources: { find: async (w) => (w.kind === 'file' ? { none: true, sure: true, text: 'I can’t find a picture called beach.jpg.' } : { none: true }), clip: async () => null, keep: () => {} } });
  await s.ask('draw the photo beach.jpg');
  assert.match(s.captions.at(-1), /can’t find/);
  assert.equal(s.requests.length, 0);
  s.script.push({ text: 'done ok\n' });
  await s.ask('draw this');
  assert.equal(s.requests.length, 1);
});

test('“draw this in Paint”: their picture goes under the mouse, not to the model', async (t) => {
  const s = await bench(t, { sources: { find: async () => ref(), clip: async () => null, keep: () => {} } });
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true }];
  s.script.push({ text: 'canvas 100 100 700 460 beach +copied\ndone There\n' }, { text: 'done ok\n' });
  const p = s.talk.submit('draw this photo in Paint');
  for (let i = 0; i < 200 && !s.questions.length && !s.log.some((l) => /^stroke/.test(l)); i++) await new Promise((r) => setTimeout(r, 10));
  if (s.questions.length) s.agent.answer(true);
  await p;
  await s.settled();
  assert.match(s.firstText?.() || JSON.stringify(s.requests[0].input), /\+copied/);
  assert.ok(s.log.some((l) => /^stroke/.test(l)), 'drawn with the mouse');
  assert.equal(s.fake.asked.length, 0);
  assert.ok(!JSON.stringify(s.requests).includes('REF'), 'the picture itself is in no request');
});

test('a picture that is dropped on him is “this” from then on', async (t) => {
  const s = await bench(t);
  const id = s.studio.given(ref('cat.png'));
  assert.equal(s.b.item.actions[0].label, 'Draw it');
  s.b.press({ id, action: 'pencil' });
  await new Promise((r) => setTimeout(r, 30));
  await s.settled();
  assert.equal(s.b.traced.medium, 'pencil');
  await s.ask('use this as a reference');
  await s.ask('draw this in watercolour');
  assert.equal(s.b.traced.medium, 'watercolour');
  assert.equal(s.fake.asked.length, 0);
});

test('the image model is told which picture is for what', () => {
  const two = referencePrompt({ wish: 'my dog', content: 1, look: 2 }), look = referencePrompt({ wish: 'a castle', look: 1 }), one = referencePrompt({ wish: 'as an astronaut', content: 1 });
  assert.match(two, /Picture 1 shows WHAT[\s\S]*Picture 2 shows HOW/);
  assert.match(look, /The picture shows HOW[\s\S]*Do not take over its subject/);
  assert.match(one, /Keep the likeness/);
  assert.ok(two.length < 1800);
});
