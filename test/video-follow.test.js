'use strict';
// Doing what a video showed, step by step, in pretend programs: what is there under its name, under another one, what
// only the user can do, and what the second and third run no longer have to find out.
const test = require('node:test');
const assert = require('node:assert/strict');
const { studio, follow } = require('./video-desk');
const { Follow, closest, fits } = require('../src/main/video/follow');
const know = require('../src/main/video/knowhow');
const pack = require('../src/main/packs/video');

const PHOTO = {
  title: 'harbor.png - Pixelroom',
  bar: [{ name: '&File', key: 'Alt+F', sub: [{ name: 'Open...' }, { name: 'Export As...' }, { name: 'Close' }] }, { name: '&Image', key: 'Alt+I', sub: [{ name: 'Canvas Size...' }, { name: 'Crop to Content...' }, { name: 'Transform', sub: [{ name: 'Rotate 90°' }, { name: 'Flip Horizontally' }] }] }, { name: '&Colors', key: 'Alt+C', sub: [{ name: 'Color Temperature...' }, { name: 'Invert' }] }],
  windows: {
    crop: { on: 'Image > Crop to Content', head: 'Crop', fields: { Width: '640', Height: '480' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    warm: { on: 'Colors > Color Temperature', head: 'Color Temperature', fields: { Warmth: '0' }, buttons: { OK: 'ok', Cancel: 'ok' } },
    out: { on: 'File > Export As', title: 'Export Image', fields: { Name: 'harbor.png' }, buttons: { Export: 'ok', Cancel: 'ok' } },
  },
};
const how = (steps) => know.proper({ title: 'Crop a photo', program: 'Pixelroom', video: { title: 'x', url: '' }, steps: steps.map((s, i) => ({ id: `s${i + 1}`, ...s })) });

/** One run. @param more { ask, wait, guide } stand in for the model, the user and the guide */
async function run(t, h, { world = PHOTO, values = {}, ...more } = {}) {
  const s = await studio(t, world), asked = [], models = [], shown = [];
  const job = new Follow({ agent: s.r.agent, how: h, values, tools: {
    guide: more.guide || (() => []), still: async () => ({ image: 'data:image/jpeg;base64,xx' }), tell: (x) => shown.push(x), shot: async () => 'data:shot',
    ask: more.ask && (async (q) => (models.push(q), more.ask(q))),
    wait: async (what) => (asked.push(what), more.wait ? more.wait(what, s) : { kind: 'stop' }),
  } });
  if (more.front) s.r.agent.front = () => more.front;
  pack.job = () => job;
  const failed = await follow(s.r, h.steps.map((x) => know.lineOf(x)));
  s.settle();
  return { ...s, job, asked, models, shown, failed };
}

test('what is there under the name in the video is done, checked and remembered, without the model', async (t) => {
  const h = how([{ does: 'menu', path: ['File', 'Export As'], label: 'Export As', see: ['Export Image'] }, { does: 'set', label: 'Name', value: 'small.png' }, { does: 'press', label: 'Export' }]);
  const r = await run(t, h);
  assert.deepEqual(r.deeds, ['press File > Export As', 'set Name small.png', 'press Export']);
  assert.equal(r.failed, null);
  assert.deepEqual([r.models.length, r.asked.length], [0, 0]);
  assert.deepEqual(h.steps[0].ways, [['File', 'Export As']]);
  assert.deepEqual(h.steps[0].ok, ['Export Image']);
  assert.equal(r.job.count.fixed, 0);
});

test('nothing out of a video is typed where it would be carried out as a command', async (t) => {
  const { takesCommands } = require('../src/main/shells');
  for (const w of [{ exe: 'WindowsTerminal', title: 'Administrator: Windows PowerShell' }, { exe: 'cmd.exe', title: '' }, { exe: 'explorer', title: 'Run' }, { exe: 'regedit', title: 'Registry Editor' }]) assert.equal(takesCommands(w), true, w.exe);
  for (const w of [null, { exe: 'explorer', title: 'Pictures' }, { exe: 'winword', title: 'Terminal building.docx - Word' }, { exe: 'pixelroom', title: 'harbor.png' }]) assert.equal(takesCommands(w), false, w?.title);
  const h = how([{ does: 'type', value: 'hello there', words: 'Type hello there' }, { does: 'key', keys: 'enter', words: 'Press Enter' }]);
  const r = await run(t, h, { world: { ...PHOTO, title: 'Run', exe: 'explorer' }, front: { exe: 'explorer', title: 'Run' }, wait: async () => ({ kind: 'done' }) });
  assert.deepEqual(r.deeds, []);
  assert.deepEqual(r.asked.map((a) => a.kind), ['hand', 'hand'], 'both are theirs to do');
});

test('what has another name now is found in the menus, by the model out of the real list, and next time by itself', async (t) => {
  const h = how([{ does: 'menu', path: ['Image', 'Crop to Selection'], label: 'Crop to Selection', meaning: 'cuts the photo', see: ['Width'] }, { does: 'set', label: 'Width', value: '1200' }, { does: 'press', label: 'Apply' }]);
  const pickCrop = (q) => { const at = q.payload.here.findIndex((x) => /Crop to Content/.test(x)); return { pick: at + 1, sure: true }; };
  const r = await run(t, h, { ask: pickCrop });
  assert.deepEqual(r.deeds, ['press Image > Crop to Content', 'set Width 1200', 'press Apply']);
  assert.equal(r.models.length, 1);
  assert.ok(r.models[0].payload.here.some((x) => /Transform > Rotate/.test(x)), 'it has looked into the menus in the menus');
  assert.ok(r.models[0].images.length === 1);
  const again = await run(t, h);
  assert.deepEqual(again.deeds, r.deeds);
  assert.deepEqual([again.models.length, again.asked.length, again.job.count.searched], [0, 0, 0]);
});

test('the same name in another menu needs neither the model nor the user', async (t) => {
  const h = how([{ does: 'menu', path: ['Layer', 'Transform', 'Flip Horizontally'], label: 'Flip Horizontally' }]);
  const r = await run(t, h);
  assert.deepEqual(r.deeds, ['press Image > Transform > Flip Horizontally']);
  assert.deepEqual([r.models.length, r.asked.length], [0, 0]);
});

test('without a model the user is asked, with the still beside it, and what he shows is kept', async (t) => {
  const h = how([{ does: 'menu', path: ['Image', 'Trim'], label: 'Trim' }, { does: 'press', label: 'Apply' }]);
  const r = await run(t, h, { wait: () => ({ kind: 'name', name: 'Image > Crop to Content' }) });
  assert.deepEqual(r.asked.map((a) => a.kind), ['missing']);
  assert.match(r.asked[0].still, /^data:image/);
  assert.deepEqual(r.deeds, ['press Image > Crop to Content', 'press Apply']);
  assert.deepEqual(h.steps[0].ways, [['Image', 'Crop to Content']]);
});

test('at a matter of taste he stops, and takes the author’s value or theirs', async (t) => {
  const steps = [{ does: 'menu', path: ['Colors', 'Color Temperature'], label: 'Color Temperature', see: ['Warmth'] }, { does: 'set', label: 'Warmth', value: '35', taste: true, why: 'Depends on the photo' }, { does: 'press', label: 'OK' }];
  const his = await run(t, how(steps), { wait: () => ({ kind: 'value', value: '35' }) });
  assert.deepEqual(his.asked.map((a) => a.kind), ['taste']);
  assert.ok(his.deeds.includes('set Warmth 35'), his.deeds.join());
  const h = how(steps), own = await run(t, h, { wait: (_, s) => { s.r.things.find((x) => x.name === 'Warmth').value = '12'; return { kind: 'done' }; } });
  assert.deepEqual(own.deeds, ['press Colors > Color Temperature', 'set Warmth 12', 'press OK']);
  assert.equal(own.job.values.s2, '12');
  const known = await run(t, how(steps), { values: { s2: '20' } });
  assert.deepEqual([known.asked.length, known.deeds[1]], [0, 'set Warmth 20']);
});

test('when the screen does not show what the video did, he says so and does not go on by himself', async (t) => {
  const h = how([{ does: 'menu', path: ['Colors', 'Invert'], label: 'Invert', see: ['Something Else Entirely'] }, { does: 'menu', path: ['File', 'Close'], label: 'Close' }]);
  const r = await run(t, h);
  assert.equal(r.asked[0].kind, 'check');
  assert.match(r.asked[0].why, /Something Else/);
  assert.deepEqual(r.deeds, ['press Colors > Invert']);
  assert.ok(r.failed);
});

test('a namesake in another menu is not pressed when the menu of the video has something nearly so called', () => {
  const step = { label: 'Sharpen', path: ['Filters', 'Enhance', 'Sharpen'], does: 'menu' };
  const [first, second] = closest([{ path: ['Select', 'Sharpen'] }, { path: ['Filters', 'Enhance', 'Sharpen (Unsharp Mask)'] }], step);
  assert.ok([first, second].find((x) => x.path[0] === 'Filters').near > [first, second].find((x) => x.path[0] === 'Select').near + 0.3);
});

test('he looks into the menu that the video names first, and into the others only when it is not there', async (t) => {
  const near = await run(t, how([{ does: 'menu', path: ['Image', 'Flip Horizontally'], label: 'Flip Horizontally' }]));
  assert.deepEqual(near.deeds, ['press Image > Transform > Flip Horizontally']);
  assert.deepEqual([...near.job.map.tops], ['Image']);
  assert.equal(near.job.count.searched, 0);
  const far = await run(t, how([{ does: 'menu', path: ['File', 'Flip Horizontally'], label: 'Flip Horizontally' }]));
  assert.deepEqual(far.deeds, near.deeds);
  assert.ok(far.job.map.tops.size > 1);
});

test('a box with another name is found among the boxes that are there', async (t) => {
  const h = how([{ does: 'menu', path: ['Colors', 'Color Temperature'], label: 'Color Temperature' }, { does: 'set', label: 'Temperature', value: '30' }, { does: 'press', label: 'OK' }]);
  const r = await run(t, h, { ask: (q) => ({ pick: q.payload.here.findIndex((x) => / Warmth$/.test(x)) + 1, sure: true }) });
  assert.deepEqual(r.deeds, ['press Colors > Color Temperature', 'set Warmth 30', 'press OK']);
  assert.ok(r.models[0].payload.here.every((x) => !/ > /.test(x)), 'no menus: the box is where the video has just been');
  assert.deepEqual(h.steps[1].ways, [['Warmth']]);
});

test('when the right thing changes nothing on the screen he asks once, and does not call it missing', async (t) => {
  const h = how([{ does: 'menu', path: ['Colors', 'Invert'], label: 'Invert' }]);
  const still = async (world) => { const s = await run(t, h, { world, wait: () => ({ kind: 'fine' }) }); return s; };
  const r = await still({ ...PHOTO, still: true });
  assert.deepEqual(r.asked.map((a) => a.kind), ['check']);
  assert.match(r.asked[0].why, /Nothing on the screen has changed/);
  assert.deepEqual(r.deeds, ['press Colors > Invert']);
  assert.deepEqual([r.job.count.searched, r.failed], [0, null]);
});

test('a caret that blinks is not taken for a step that has worked', async (t) => {
  for (let i = 0; i < 3; i++) {
    const r = await run(t, how([{ does: 'menu', path: ['Colors', 'Invert'], label: 'Invert' }]), { world: { ...PHOTO, blinks: true }, wait: () => ({ kind: 'fine' }) });
    assert.match(r.asked[0]?.why || 'not asked', /Nothing on the screen has changed/);
  }
});

test('a few dots count when they are in the window and stay, and a clock beside it does not', () => {
  const job = new Follow({ agent: { screen: { current: () => 1, target: () => ({ bounds: { x: 0, y: 0, width: 3840, height: 2160 } }) }, input: { foreground: () => 1, area: () => ({ x: 0, y: 0, w: 3840, h: 2080 }) } }, how: {}, tools: {} });
  const was = new Uint8Array(384 * 216).fill(200), at = (row) => { const now = was.slice(); now.fill(20, row * 384 + 100, row * 384 + 112); return now; };
  assert.equal(job.moved(was, at(20)), 12);
  assert.equal(job.moved(was, at(214)), 0);
  assert.equal(job.moved(was, was.slice()), 0);
});

test('something dangerous is never taken for what is missing', () => {
  const step = { label: 'Remove noise', does: 'press' };
  const list = closest([{ path: ['Edit', 'Remove'] }, { path: ['Filter', 'Reduce noise'] }], step);
  assert.ok(list.every((x) => x.score < 0.86), JSON.stringify(list));
  assert.ok(fits('24.0 px', '24') && fits('1,200', '1200') && !fits('42', '24'));
});
