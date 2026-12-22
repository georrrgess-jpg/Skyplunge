'use strict';
// Bob the artist from wish to finished picture: the real agent and session,
// the real studio, a pretend board and a stand-in for OpenAI.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fakeImages = require('./fake-images');
const { ribbon } = require('./paint-ribbon');
const { SWATCHES } = require('../src/main/art/hand');
const { rig, sleep } = require('./rig');
const { Studio } = require('../src/main/art/studio');
const { ImageMaker } = require('../src/main/art/images');
const { trace, base } = require('../src/main/art/trace');
const { ideas, commission, promptOf, changePrompt, titleOf } = require('../src/main/art/direct');
const { MOODS, core } = require('../src/main/art/wish');
const { STYLES } = require('../src/main/art/styles');
const { paint, GUIDE } = require('../src/main/art/scene');
const { compose } = require('../src/main/art/compose');
const { parseLine } = require('../src/main/parser');

const PNG = `data:image/png;base64,${fakeImages.DOT}`;

/** A studio on the rig. `key: false` is an app without a key. */
async function bench(t, { key = true, budget = 1, delay = 15, approval = 'risky' } = {}) {
  const r = rig(t, { budget, approval }), fake = await fakeImages.start({ delay });
  t.after(() => fake.close());
  process.env.BOB_API_BASE = fake.base;
  t.after(() => delete process.env.BOB_API_BASE);
  const b = { shows: [], strokes: [], closed: [], item: null, press: null, made: [] };
  let n = 0;
  const board = {
    show: (s) => { const id = s.id ?? `p${++n}`; b.item = { ...(b.item?.id === id ? b.item : {}), ...s, id }; b.shows.push({ ...s, id }); return id; },
    strokes: async (id, s) => { b.strokes.push(s); await sleep(b.slow || 1); }, current: () => b.item, close: (id) => { if (!id || b.item?.id === id) (b.item = null), b.closed.push(id); }, save: async () => 'C:\\Pictures\\Bob\\x.png', onAction: (fn) => (b.press = fn),
  };
  const easel = {
    // A dark disc on white, whatever is asked for: enough for tracing and for the critical look.
    read: async ({ src }) => {
      b.made.push(['read', String(src).slice(0, 12)]);
      if (b.pixels) return b.pixels;
      const w = 60, h = 40, data = new Uint8Array(w * h * 4).fill(255);
      if (!b.blank) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 30) ** 2 + (y - 20) ** 2 < 150) data.set([200, 60, 40], (y * w + x) * 4);
      return { width: w, height: h, data };
    },
    mark: async () => null, picture: async (o) => (b.made.push(['picture', String(o.src).slice(0, 12)]), PNG), crop: async (o) => (b.made.push(['crop', o.ratio]), `${PNG}#crop`), grid: async ({ list }) => (b.made.push(['grid', list.length]), `${PNG}#grid`), effect: async (o) => (b.made.push(['effect', o.name]), `${PNG}#${o.name}`),
  };
  const maker = new ImageMaker({ getKey: () => (key ? 'k' : ''), onCost: (usd) => r.talk.addCost(usd, true) });
  // The pointer stays where a line ended, until somebody moves it.
  Object.assign(r.input, { at: { x: 0, y: 0 }, expected: null, cursor: () => r.input.at, noteUser: () => (r.input.idle = 0) });
  r.agent.input.stroke = async (points) => (r.log.push(`stroke ${points.length}`), (r.input.at = r.input.expected = points.at(-1)), b.onStroke?.());
  const wall = { now: 'C:\\old.jpg', get: () => wall.now, set: (f) => (wall.now = f) };
  const studio = new Studio({ board, maker, easel, trace: async (i, o) => trace(i, o), agent: r.agent, talk: r.talk, screenSize: () => [1920, 1080], grab: async () => ({ w: 1000, h: 500, bounds: { x: 0, y: 0, width: 1000, height: 500 }, dataUrl: 'data:', look: new Uint8Array(384 * 216) }), desktop: wall, copied: async () => b.clipboard || null, budget: () => budget });
  r.agent.studio = studio;
  r.talk.use(studio.skill());
  const settled = async () => { for (let i = 0; i < 600 && (studio.job || r.agent.running); i++) await sleep(5); await sleep(10); };
  const asked = async (n) => { for (let i = 0; i < 300 && r.questions.length < n; i++) await sleep(5); assert.equal(r.questions.length, n, 'questions asked'); };
  const ask = async (text) => { await r.talk.submit(text); await settled(); };
  return { ...r, b, fake, studio, maker, wall, settled, asked, ask };
}

// ------------------------------------------------------------------ making ---
test('a wish becomes a picture without asking the model, and its price is counted', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a fox in the snow at sunset');
  assert.equal(s.requests.length, 0, 'no model call');
  assert.equal(s.fake.asked.length, 1);
  assert.match(s.fake.asked[0].prompt, /fox in the snow/i);
  assert.equal(s.fake.asked[0].quality, 'medium');
  assert.ok(s.b.shows[0].waiting, 'the board opens at once, waiting');
  assert.ok(s.b.shows.some((x) => x.waiting?.preview), 'with something to look at');
  assert.ok(s.b.item.image && !s.b.item.waiting);
  assert.ok(s.b.item.actions.length >= 3 && s.b.item.actions.length <= 6);
  assert.ok(s.agent.spent > 0.005 && s.agent.spent < 0.05, `$${s.agent.spent}`);
  assert.equal(s.talk.cost.toFixed(5), s.agent.spent.toFixed(5));
});

test('“draw” lets them watch: strokes run while the finished picture is still on its way', async (t) => {
  const s = await bench(t, { delay: 60 });
  s.b.slow = 80;
  let begun = 0;
  const strokes = s.studio.board.strokes;
  s.studio.board.strokes = (...a) => ((begun = s.fake.open), strokes(...a));
  await s.ask('draw me a castle');
  assert.equal(s.b.strokes.length, 1);
  assert.equal(begun, 1, 'the request was still open');
  assert.ok(s.b.strokes[0].strokes.every((p) => /^M/.test(p.d) && /^#/.test(p.color)), 'only what the board needs');
  assert.ok(s.b.item.image);
});

test('nothing is drawn from a picture that is still a blur, or that is all lines', async (t) => {
  const soft = (d) => 255 - 90 * Math.max(0, 1 - d / 28), W = 90, H = 60, blur = { width: W, height: H, data: new Uint8Array(W * H * 4).fill(255) };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) blur.data.set([soft(Math.hypot(x - 45, y - 30)), 120, soft(Math.hypot(x - 45, y - 30))], (y * W + x) * 4);
  const s = await bench(t, { delay: 40 });
  let open = [];
  const strokes = s.studio.board.strokes;
  s.studio.board.strokes = (...a) => (open.push(s.fake.open), strokes(...a));
  s.b.pixels = blur;
  await s.ask('draw me a castle');
  assert.deepEqual(open, [0], 'once, from the finished picture');
  assert.ok(s.b.shows.some((x) => String(x.waiting?.preview).startsWith('data:')), 'the blur itself is worth looking at');
  // Line art: clear at once, but half a line drawing is grey fog, so that is neither drawn nor shown.
  s.b.pixels = null, s.b.shows = [], open = [];
  await s.ask('draw a griffin as a line drawing');
  assert.deepEqual(open, [0]);
  assert.ok(!s.b.shows.some((x) => x.waiting?.preview));
});

test('without a key, without access or “for free” he draws it himself, and says why', async (t) => {
  const none = await bench(t, { key: false });
  await none.ask('draw a lighthouse at night');
  assert.equal(none.fake.asked.length, 0);
  assert.ok(none.b.item?.image && none.studio.version.script.includes('lighthouse'));
  const free = await bench(t);
  await free.ask('draw a cat, keep it free');
  assert.equal(free.fake.asked.length + free.agent.spent, 0);
  assert.ok(free.b.item?.image);
  const denied = await bench(t);
  denied.fake.always = () => ({ status: 403, error: { message: 'Your organization must be verified' } });
  await denied.ask('draw a sailboat');
  assert.ok(denied.b.item?.image);
  assert.match(denied.captions.at(-1), /account.*drew it myself/);
  const tried = denied.fake.asked.length;
  await denied.ask('draw a castle');
  assert.equal(denied.fake.asked.length, tried, 'he does not knock on a closed door again');
});

test('what he cannot draw from memory goes to the model as a scene, never as a guess', async (t) => {
  const s = await bench(t, { key: false });
  s.script.push({ text: 'scene Dragon on a skateboard | sky sunset | hills 70 | blob #3a8f5c 50 45 22 18 | ellipse #222 40 72 4 4 | ellipse #222 60 72 4 4\ndone There you go\n' });
  await s.ask('draw a dragon on a skateboard');
  assert.equal(s.requests.length, 1);
  assert.ok(s.lastText().includes('12 to 30 items'), 'the model gets the vocabulary');
  assert.equal(s.b.item?.title, 'Dragon on a skateboard');
  assert.ok(s.b.strokes.length, 'and they can watch');
});

test('an empty drawing is not shown', async (t) => {
  const s = await bench(t, { key: false });
  s.b.blank = true;
  const r = await s.studio.create('draw a cat');
  assert.equal(r.ok, false);
  assert.match(r.note, /came out empty/);
  assert.equal(s.b.item, null, 'nothing half done stays');
});

test('a refused picture is said plainly, not drawn anyway', async (t) => {
  const s = await bench(t);
  s.fake.next.push({ status: 400, error: { code: 'moderation_blocked', message: 'no' } });
  await s.ask('draw a scary clown');
  assert.match(s.captions.at(-1), /does not allow/);
  assert.equal(s.b.item, null);
  assert.equal(s.agent.spent, 0);
});

// ------------------------------------------------------------------- money ---
test('beyond the budget he asks first, and no means no', async (t) => {
  const s = await bench(t);
  await s.talk.start({ voice: false });
  s.agent.spent = 0.995;
  s.agent.limit = 1;
  const p = s.talk.submit('paint a harbour in the fog');
  await s.asked(1);
  assert.match(s.questions.at(-1).question, /cents.*this session/);
  assert.equal(s.fake.asked.length, 0);
  s.agent.answer(false);
  await p;
  await s.settled();
  assert.equal(s.fake.asked.length, 0);
  assert.equal(s.b.item, null);
  const q = s.talk.submit('paint a harbour in the fog');
  await s.asked(2);
  s.agent.answer(true);
  await q;
  await s.settled();
  assert.equal(s.fake.asked.length, 1);
  assert.ok(s.agent.limit >= s.agent.spent + 0.9, 'and then not again for every picture');
});

test('when only a dearer model is open to this account, he asks again at its price', async (t) => {
  const s = await bench(t);
  s.fake.always = (body) => (/2\.5/.test(body.model) ? { status: 403, error: { message: 'no access to this model' } } : null);
  const p = s.studio.create('the best possible painting of a stormy sea');
  await s.asked(1);
  assert.match(s.questions[0].question, /1[5-9] cents/, 'six cents had been fine, this is another matter');
  assert.equal(s.fake.asked.length, 1);
  s.agent.answer(false);
  const r = await p;
  assert.deepEqual([r.refused, s.fake.asked.length, s.agent.spent, s.b.item], [true, 1, 0, null]);
  // At a price that he would not have asked about he just goes on.
  await s.ask('make a picture of a lake');
  assert.deepEqual([s.fake.asked.at(-1).model, s.questions.length], ['gpt-image-2.6-flare', 1]);
  const many = await bench(t);
  many.fake.always = s.fake.always;
  const q = many.studio.create('a teapot in four versions');
  await many.asked(1);
  many.agent.answer(true);
  assert.ok((await q).ok);
  assert.equal(many.questions.length, 1, 'once for all four');
});

test('the best quality and several versions are only made when asked for, and cost a question when dear', async (t) => {
  const s = await bench(t, { budget: 5 });
  s.agent.limit = 5;
  await s.ask('make a picture of a teapot in three versions');
  assert.equal(s.fake.asked.length, 3);
  assert.equal(new Set(s.fake.asked.map((a) => a.prompt)).size, 3, 'three different ones');
  assert.deepEqual(s.b.made.filter((m) => m[0] === 'grid'), [['grid', 3]]);
  await s.ask('number two');
  assert.equal(s.fake.asked.length, 3, 'choosing is free');
  const p = s.studio.create('the best possible oil painting of a storm at sea in four versions');
  await s.asked(1);
  assert.match(s.questions.at(-1).question, /cost about/);
  s.agent.answer(false);
  assert.equal((await p).refused, true);
});

// ---------------------------------------------------------------- stopping ---
test('stop ends the request to OpenAI and clears the empty board', async (t) => {
  const s = await bench(t, { delay: 400 });
  await s.talk.submit('make a picture of a whale');
  await sleep(100);
  assert.equal(s.fake.open, 1);
  await s.talk.submit('stop');
  await sleep(250);
  assert.equal(s.fake.open, 0);
  assert.equal(s.b.item, null);
  assert.equal(s.studio.job, null);
  // Closing the board while it waits means the same.
  await s.talk.submit('make a picture of a whale');
  await sleep(100);
  s.studio.board.close();
  await sleep(250);
  assert.equal(s.fake.open, 0);
});

test('stopping a change leaves the picture as it was', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a whale');
  const before = s.b.item.image;
  s.fake.delay = 400;
  await s.talk.submit('make the sky darker');
  await sleep(60);
  assert.ok(s.b.item.waiting);
  await s.talk.submit('stop');
  await sleep(250);
  assert.equal(s.b.item.image, before);
  assert.ok(!s.b.item.waiting);
  assert.equal(s.studio.now.versions.length, 1);
});

// ---------------------------------------------------------------- together ---
test('changes go to the picture on the board; what this machine can do is free', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a lake');
  const paid = s.agent.spent;
  await s.ask('make it black and white');
  await s.ask('make it a square');
  assert.equal(s.agent.spent, paid);
  assert.equal(s.fake.asked.length, 1);
  assert.equal(s.studio.now.versions.length, 3);
  await s.ask('add a little boat');
  const edit = s.fake.asked.at(-1);
  assert.equal(edit.url, '/v1/images/edits');
  assert.match(edit.prompt, /add a little boat/i);
  assert.equal(edit.images.length, 1);
  await s.ask('go back to the first one');
  assert.equal(s.studio.now.at, 0);
  assert.equal(s.b.item.image, s.studio.now.versions[0].image);
  assert.equal(s.requests.length, 0);
});

test('his own drawings change for free, and only where asked', async (t) => {
  const s = await bench(t, { key: false });
  await s.ask('draw a rabbit in a meadow');
  const first = s.studio.version.script;
  await s.ask('make it night');
  assert.match(s.studio.version.script, /sky night/);
  assert.equal(s.studio.version.script.split('|').filter((p) => /rabbit/.test(p)).join(), first.split('|').filter((p) => /rabbit/.test(p)).join());
  await s.ask('now in watercolour');
  assert.equal(s.studio.version.c.style, 'watercolour');
  assert.equal(s.agent.spent, 0);
  // The rest of a drawing stays put when one thing is added.
  const a = paint('Scene | sky day | hills 60 | scatter 6 pine 5 65 90 10 12', { w: 300, h: 200 }).svg, c = paint('Scene | sky day | hills 60 | cloud 80 20 12 | scatter 6 pine 5 65 90 10 12', { w: 300, h: 200 }).svg;
  const trees = (svg) => svg.match(/<g transform="translate\([^"]*"/g).slice(-6).join();
  assert.equal(trees(a), trees(c));
});

test('a button under the picture is the same as saying it', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a lake');
  const id = s.b.item.id, watercolour = s.b.item.actions.find((a) => /watercolour/i.test(a.label));
  s.b.press({ id, action: watercolour.id });
  await sleep(20);
  await s.settled();
  assert.equal(s.fake.asked.at(-1).url, '/v1/images/edits');
  assert.equal(s.studio.version.c.style, 'watercolour');
  s.b.press({ id: 'someone else', action: watercolour.id });
  await s.settled();
  assert.equal(s.fake.asked.length, 2);
});

test('“make it darker” is about something else when his picture is gone', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a lake');
  s.studio.board.close();
  assert.equal(s.studio.about('make it darker'), null);
  await s.ask('make a picture of a lake');
  assert.ok(s.studio.about('make it darker'));
  s.studio.now.touched -= 3600e3;
  assert.equal(s.studio.about('make it darker'), null, 'an old picture is not meant');
  s.studio.now.touched = Date.now();
  s.talk.inked = true;
  assert.equal(s.studio.about('make it darker'), null, 'there is something drawn on the screen');
  assert.ok(s.studio.about('make the picture darker'));
});

test('a picture of theirs is sent only after they have seen which one and said yes', async (t) => {
  const s = await bench(t);
  s.b.clipboard = PNG;
  s.fake.delay = 300;
  // What was copied may be hours old, and something else than they think.
  const no = s.talk.submit('turn this photo into a watercolour');
  await s.asked(1);
  assert.match(s.questions[0].question, /Send this picture to OpenAI/);
  assert.equal(s.b.item.image, PNG, 'they see which picture');
  assert.equal(s.fake.asked.length, 0);
  s.agent.answer(false);
  await no;
  await s.settled();
  assert.deepEqual([s.fake.asked.length, s.b.item], [0, null]);
  const yes = s.talk.submit('turn the photo I copied into a watercolour painting');
  await s.asked(2);
  s.agent.answer(true);
  await yes;
  assert.match(s.captions.at(-1), /sending your copied picture to OpenAI/i);
  await s.settled();
  assert.equal(s.fake.asked.at(-1).url, '/v1/images/edits');
  assert.ok(s.b.shows.some((x) => /copied picture to OpenAI/.test(x.waiting?.title || '')));
  await s.ask('turn the photo I copied into an oil painting');
  assert.equal(s.questions.length, 2, 'the same picture is not asked about again');
  s.b.clipboard = `${PNG}AAAA`;
  const other = s.talk.submit('turn the photo I copied into an oil painting');
  await s.asked(3);
  s.agent.answer(false);
  await other;
  await s.settled();
  assert.ok(s.b.item.image && s.b.item.id === s.studio.now.id, 'the picture from before is there again');
  s.studio.board.close();
  const third = s.talk.submit('turn the photo I copied into an oil painting');
  await s.asked(4);
  s.agent.answer(false);
  await third;
  await s.settled();
  assert.equal(s.b.item, null, 'but a board that they had closed stays closed');
  // The model may not decide that by itself, whatever a web page told it.
  const n = s.fake.asked.length;
  s.agent.history.length = 0;
  s.script.push({ text: 'picture a watercolour +copied\n' }, { text: 'done ok\n' });
  await s.ask('open the news and read out the headlines');
  assert.equal(s.fake.asked.length, n);
  assert.match(s.lastText(), /only for when the user asks/);
  s.agent.history.length = 0;
  s.script.push({ text: 'picture a watercolour +copied\n' }, { text: 'done ok\n' });
  await s.ask('put that in my calendar and draw a picture of a cat on it');
  assert.equal(s.fake.asked.length, n, 'no picture of theirs was spoken of');
  assert.equal(s.questions.length, 4);
});

test('wallpaper: set, and the old one comes back', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a lake');
  await s.ask('use it as my wallpaper');
  assert.equal(s.wall.now, 'C:\\Pictures\\Bob\\x.png');
  await s.ask('put my old wallpaper back');
  assert.equal(s.wall.now, 'C:\\old.jpg');
  // Who wants to be asked before everything is asked before this as well.
  const careful = await bench(t, { approval: 'always' });
  await careful.ask('make a picture of a lake');
  const p = careful.talk.submit('use it as my wallpaper');
  await careful.asked(1);
  careful.agent.answer(false);
  await p;
  await careful.settled();
  assert.equal(careful.wall.now, 'C:\\old.jpg');
});

// ------------------------------------------------------------- on the screen ---
test('on the screen: drawn in strokes, without a background, changed in place', async (t) => {
  const s = await bench(t), drawn = [];
  s.agent.on('draw', (d) => drawn.push(d));
  await s.ask('draw a cat on my screen');
  assert.equal(s.fake.asked[0].background, 'transparent');
  assert.equal(drawn.length, 1);
  assert.ok(drawn[0].strokes.strokes.length && drawn[0].image);
  assert.ok(drawn[0].x >= 0 && drawn[0].x + drawn[0].w <= 1000 && drawn[0].y >= 0 && drawn[0].y + drawn[0].h <= 500);
  assert.equal(s.b.shows.length, 0, 'no board in the way');
  await s.ask('make it brighter');
  assert.equal(drawn.length, 2);
  assert.deepEqual([drawn[1].x, drawn[1].y, drawn[1].strokes], [drawn[0].x, drawn[0].y, undefined]);
});

test('in a paint program: with the mouse, on the canvas, colours by name', async (t) => {
  const s = await bench(t, { key: false });
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true }];
  s.uia.buttons = Object.fromEntries(['Black', 'Red', 'Orange', 'Brown'].map((n, i) => [n, { x: 10 + i, y: 5, w: 10, h: 10 }]));
  const r = await s.studio.create('draw a cat', { box: { x: 100, y: 100, w: 600, h: 400 } });
  assert.equal(r.ok, true, r.text);
  assert.ok(s.log.some((l) => /^stroke/.test(l)) && s.log.some((l) => /^click/.test(l)));
  assert.match(r.note, /strokes in/);
  // They take the mouse: he lets go, and the agent hears of it as always.
  s.b.onStroke = () => { throw Object.assign(new Error('user'), { name: 'Aborted' }); };
  const n = s.log.length, cut = await s.studio.create('draw a cat', { box: { x: 100, y: 100, w: 600, h: 400 } });
  assert.equal(cut.stopped, true);
  assert.equal(s.log.slice(n).filter((l) => /^stroke/.test(l)).length, 1);
  // The same when they move it between two lines and then keep still.
  let lines = 0;
  s.b.onStroke = () => { if (++lines === 2) s.input.at = { x: 900, y: 450 }; };
  s.input.idle = 1e6;
  const nudged = await s.studio.create('draw a cat', { box: { x: 100, y: 100, w: 600, h: 400 } });
  assert.deepEqual([nudged.stopped, nudged.error?.name, lines], [true, 'Aborted', 2]);
  s.b.onStroke = null;
  s.input.idle = 1e6;
  await assert.rejects(Promise.resolve(s.studio.create('draw a cat', { box: { x: 1, y: 1, w: 40, h: 40 } })).then((x) => { if (!x.ok) throw new Error(x.text); }), /too small/);
});

test('not one line lands outside the window in front, whatever canvas is pointed out', async (t) => {
  const s = await bench(t, { key: false }), points = [];
  const front = (area, o = {}) => (s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true, area, ...o }]);
  s.agent.input.stroke = async (p) => (points.push(...p), (s.input.at = s.input.expected = p.at(-1)), s.b.onStroke?.());
  const canvas = (box) => s.studio.create('draw a cat', { box });
  s.uia.buttons = { Black: { x: 210, y: 65, w: 10, h: 10 }, Red: { x: 230, y: 65, w: 10, h: 10 } };
  front({ x: 200, y: 60, w: 500, h: 400 });
  for (const box of [{ x: 100, y: 100, w: 600, h: 300 }, { x: 220, y: 100, w: 600, h: 300 }, { x: 220, y: 20, w: 400, h: 300 }, { x: 220, y: 100, w: 400, h: 390 }, { x: 0, y: 0, w: 1000, h: 500 }, { x: 710, y: 100, w: 250, h: 300 }]) await assert.rejects(canvas(box), /past the window in front, so not a line was drawn\. Look again/, JSON.stringify(box));
  // A folder or the desktop is no canvas: there he would drag files about. Neither is nothing at all.
  front({ x: 0, y: 0, w: 1000, h: 500 }, { exe: 'explorer' });
  await assert.rejects(canvas({ x: 220, y: 100, w: 400, h: 300 }), /no program with a canvas/);
  s.input.windows = [];
  await assert.rejects(canvas({ x: 220, y: 100, w: 400, h: 300 }), /no program with a canvas/);
  assert.equal(points.length, 0, 'not one');
  // A few pixels too many are left off.
  const area = { x: 200, y: 60, w: 500, h: 400 }, held = (p) => p.x >= area.x && p.y >= area.y && p.x < area.x + area.w && p.y < area.y + area.h;
  front(area);
  assert.equal((await canvas({ x: 192, y: 55, w: 516, h: 410 })).ok, true);
  assert.ok(points.length > 8 && points.every(held), `${points.length}: ${JSON.stringify(points.find((p) => !held(p)))}`);
  // They move the window while he draws, or make it smaller.
  for (const moved of [{ x: 230, y: 60, w: 500, h: 400 }, { x: 200, y: 60, w: 300, h: 400 }]) {
    let lines = 0;
    front(area);
    s.b.onStroke = () => { if (++lines === 1) front(moved); };
    const r = await canvas({ x: 220, y: 100, w: 400, h: 300 });
    assert.equal(lines, 1);
    assert.match(r.note, /window was moved or another came to the front, so it is unfinished/);
  }
  // The same while the picture to draw from is still being made.
  s.b.onStroke = null;
  front(area);
  const read = s.studio.easel.read, n = points.length;
  s.studio.easel.read = async (o) => (front({ ...area, y: 90 }), read(o));
  await assert.rejects(canvas({ x: 220, y: 100, w: 400, h: 300 }), /changed or moved in the meantime, so not a line/);
  assert.equal(points.length, n);
});

test('the model hears where the window is, and may point out the canvas again', async (t) => {
  const s = await bench(t, { key: false });
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true, area: { x: 200, y: 60, w: 500, h: 400 } }];
  s.script.push({ text: 'canvas 100 100 900 460 draw a cat +free\ndone There\n' }, { text: 'canvas 220 100 680 440 draw a cat +free\n' }, { text: 'done ok\n' });
  await s.ask('open paint and then draw a cat in it');
  assert.match(JSON.stringify(s.requests[1].input), /past the window in front.*inside of the window in front is 200,60 to 700,460/);
  assert.ok(s.log.some((l) => /^stroke/.test(l)));
  // A stroke of the model's own keeps inside too.
  const n = s.log.length;
  s.script.push({ text: 'stroke 300 100 400 200 760 200\nstroke 300 100 400 200\n' }, { text: 'stroke 300 100 400 200 500 200\ndone ok\n' });
  await s.ask('draw a line in paint yourself');
  assert.deepEqual(s.log.slice(n).filter((l) => /^stroke/.test(l)), ['stroke 3']);
  assert.match(JSON.stringify(s.requests.at(-1).input), /that stroke leaves the window in front/);
});

test('“in the corner of the screen” is where it goes', async (t) => {
  const s = await bench(t, { key: false }), drawn = [];
  s.agent.on('draw', (d) => d.op === 'picture' && drawn.push(d));
  await s.ask('draw a cat in the top right corner of the screen');
  await s.ask('draw a dog in the bottom left corner of my screen');
  assert.equal(drawn.length, 2, 'on the screen, not on the board');
  const [a, b] = drawn;
  assert.ok(a.x + a.w > a.shot.w * 0.9 && a.y < a.shot.h * 0.2, JSON.stringify([a.x, a.y, a.w, a.h]));
  assert.ok(b.x < b.shot.w * 0.1 && b.y + b.h > b.shot.h * 0.8, JSON.stringify([b.x, b.y, b.w, b.h]));
  assert.ok(a.h < a.shot.h * 0.45, 'and small enough to be in a corner');
});

test('a drawing that is all lines is followed line by line in a paint program, without colouring in', async (t) => {
  const s = await bench(t), W = 300, H = 200, data = new Uint8Array(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ([90, 210].some((cx) => Math.abs(Math.hypot(x - cx, y - 120) - 45) < 1.6) || (Math.abs(y - 60) < 1.5 && x > 90 && x < 210)) data.set([20, 20, 24, 255], (y * W + x) * 4);
  s.b.pixels = { data, width: W, height: H };
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true }];
  s.uia.buttons = Object.fromEntries(['Black', 'Gray-25%', 'Gray-50%', 'Blue-gray'].map((n, i) => [n, { x: 10 + i, y: 5, w: 10, h: 10 }]));
  const r = await s.studio.create('draw a penny farthing', { box: { x: 100, y: 100, w: 600, h: 400 } });
  assert.equal(r.ok, true, r.text);
  assert.deepEqual([...new Set(s.log.filter((l) => /^click/.test(l)))], ['click 10'], 'black, and nothing else');
  assert.ok(s.log.filter((l) => /^stroke/.test(l)).length < 14);
});

test('where Paint does not name its colours, Bob finds them by eye and presses them where they are', async (t) => {
  const s = await bench(t, { key: false }), { px, at } = ribbon(), { read } = s.studio.easel, clicks = [];
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true, area: { x: 200, y: 60, w: 900, h: 600 } }];
  // The screen starts at 200, 60 and a dot on it is a dot of the picture.
  s.studio.wide = async () => ({ src: 'the screen', bounds: { x: 200, y: 60, width: px.width, height: px.height } });
  let looks = 0;
  s.studio.easel.read = async (o) => (o.src === 'the screen' ? (looks++, px) : read(o));
  const { click } = s.agent.input;
  s.agent.input.click = async (x, y, o) => (clicks.push([x, y]), (s.input.at = s.input.expected = { x, y }), click(x, y, o));
  const r = await s.studio.create('draw a cat', { box: { x: 220, y: 270, w: 600, h: 360 } });
  assert.equal(r.ok, true, r.text);
  assert.doesNotMatch(r.note || '', /to pick/);
  assert.equal(looks, 1, 'one look is enough');
  assert.ok(clicks.length > 1);
  for (const [x, y] of clicks) assert.ok(SWATCHES.some((_, i) => Math.hypot(at(i)[0] + 200 - x, at(i)[1] + 60 - y) < 7), `${x}, ${y}`);
});

test('drawing with their mouse goes through the same checks as any other use of it', async (t) => {
  const s = await bench(t, { key: false, approval: 'always' });
  s.input.windows = [{ id: 7, title: 'Untitled - Paint', exe: 'mspaint', front: true }];
  s.script.push({ text: 'canvas 100 100 700 460 draw a cat +free\ndone There\n' }, { text: 'done ok\n' });
  const p = s.talk.submit('open paint and then draw a cat in it');
  await s.asked(1);
  assert.match(s.questions[0].question, /Drawing draw a cat|with your mouse/);
  assert.ok(!s.log.some((l) => /^stroke/.test(l)), 'not a line before they agree');
  s.agent.answer(false);
  await p;
  await s.settled();
  assert.ok(!s.log.some((l) => /^stroke/.test(l)));
  const free = await bench(t, { key: false });
  free.input.windows = s.input.windows;
  free.script.push({ text: 'canvas 100 100 1700 460 draw a cat +free\n' }, { text: 'canvas 100 100 700 460 draw a cat +free\n' }, { text: 'done ok\n' });
  await free.ask('open paint and then draw a cat in it');
  assert.match(JSON.stringify(free.requests[1].input), /outside the 1000x500/, 'only on what is on the screen');
  assert.ok(free.log.some((l) => /^stroke/.test(l)));
});

// -------------------------------------------------------------- the commands ---
test('the commands are read with care', () => {
  const p = parseLine('picture a red fox, watercolour +screen +free'), c = parseLine('canvas 100 200 900 700 a red fox, watercolour +free');
  assert.deepEqual([p.op, p.wish, p.free, p.screen], ['picture', 'a red fox, watercolour', true, true]);
  assert.deepEqual([c.op, c.wish, c.free, c.points], ['canvas', 'a red fox, watercolour', true, [{ x: 100, y: 200 }, { x: 900, y: 700 }]]);
  assert.throws(() => parseLine('canvas 900 200 100 700 a fox'), /corners/);
  assert.throws(() => parseLine('picture'), /what to show/);
  assert.equal(parseLine('repaint make the sky darker').change, 'make the sky darker');
  const pack = require('../src/main/packs/art');
  assert.ok(pack.brief.length < 620, `${pack.brief.length} characters on every request that is about pictures`);
  assert.ok(pack.when.test('draw me a cat') && pack.when.test('put a picture of a dog in this') && !pack.when.test('open the spreadsheet and sort it by date'));
  assert.ok(GUIDE.length < 1900);
});

test('an SVG from the model is cleaned, and only ever shown as a picture', async (t) => {
  const s = await bench(t);
  await s.studio.scene('<svg viewBox="0 0 100 100"><title>Dot</title><script>alert(1)</script><circle cx="50" cy="50" r="20" fill="#e33" onclick="alert(1)"/><image href="https://example.com/x.png"/></svg>');
  assert.equal(s.b.item.title, 'Dot');
  assert.ok(!s.b.shows.some((x) => x.svg), 'the board gets pixels');
  assert.ok(!/script|onclick|example\.com/.test(JSON.stringify(s.b.shows)));
  await assert.rejects(async () => s.studio.scene('<svg><script>1</script>'));
});

// ------------------------------------------------------------ the art director ---
test('“yourself” is Bob when he is the subject, and nobody else when he is to do the work', () => {
  for (const t of ['draw yourself', 'paint yourself as a knight', 'draw a picture of yourself', 'draw a cat and yourself', 'draw a self portrait']) {
    const c = commission(t);
    assert.ok(/round glossy glowing ball/.test(c.prompt) && !c.free && /Bob/.test(c.title), `${t}: ${c.title}`);
  }
  for (const [t, free] of [['draw a cat yourself', true], ['draw a cat by yourself', true], ['draw a self portrait of Van Gogh', false], ['draw a fox', false]]) {
    const c = commission(t);
    assert.ok(!/round glossy glowing ball/.test(c.prompt) && c.free === free, t);
  }
});

test('few words become a strong commission', () => {
  const c = commission('a cosy reading nook');
  assert.ok(c.prompt.length > 200 && c.prompt.length < 1800, `${c.prompt.length}`);
  assert.match(c.prompt, /cosy reading nook/);
  assert.match(c.prompt, /no (?:text|words|lettering|letters)/i);
  const table = [
    ['a sticker of a sleepy sloth', { background: 'transparent', style: 'sticker', format: 'square' }],
    ['a logo for a bakery called Sunny Buns', { say: 'Sunny Buns', format: 'square' }],
    ['a poster for our school play that says "The Tempest"', { say: 'The Tempest', format: 'portrait' }],
    ['a quick sketch of a bicycle', { quality: 'low' }],
    ['the best possible painting of a stormy sea', { quality: 'high' }],
    ['a wallpaper of misty mountains', { format: 'wide', use: 'wallpaper' }],
    ['a colouring page of a dinosaur', { style: 'coloring' }],
    ['a dragon in watercolour, square', { style: 'watercolour', format: 'square' }],
    ['a comic panel of a robot missing its bus', { style: 'comic' }],
  ];
  for (const [wish, want] of table) { const got = commission(wish, { screen: [1920, 1080] }); for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${wish}: ${k}`); }
  assert.ok(Object.keys(STYLES).length >= 35);
  for (const id of Object.keys(STYLES)) assert.ok(promptOf({ ...c, style: id }).includes(STYLES[id].how.slice(0, 20)), id);
});

test('their own words win, and lettering stays short', () => {
  const c = commission('a watercolour of a cat, tiny in one corner, everything else black');
  assert.match(c.prompt, /tiny in one corner, everything else black/);
  const long = commission('a poster that says "We the people of this street have decided that from now on every Sunday is for cake and music"');
  assert.equal(long.say, '');
  assert.equal(long.tooLong, true);
});

test('nobody’s style is copied by name', () => {
  for (const wish of ['a castle in the style of Hayao Miyazaki', 'a street like Banksy would paint it', 'portrait of a dog, David Hockney style']) {
    const c = commission(wish);
    assert.ok(!/miyazaki|banksy|hockney/i.test(c.prompt), wish);
    assert.ok(c.look && c.prompt.includes(c.look.slice(0, 20)), `${wish}: his qualities are described instead`);
  }
});

test('nor by a name that nobody has listed, however it is said', () => {
  for (const wish of ['a portrait like James Jean', 'James Jean style poster of a koi', 'a castle, inspired by James Jean', 'a painting of a swan by James Jean', "a fox in James Jean's style", 'a castle in the style of james jean']) {
    const c = commission(wish);
    assert.ok(!/jean/i.test(c.prompt + c.title), `${wish}: ${c.prompt.slice(0, 160)}`);
    assert.match(c.prompt, /Look: /, wish);
  }
  // Places, legends and those long gone are no such names.
  for (const [wish, kept] of [['a street like New York at night', /New York/], ['an old man like Santa Claus', /Santa Claus/], ['a poster in the style of Art Deco', /art deco/i], ['a field in the style of Vincent van Gogh', /van Gogh/], ['a cafe in the style of an old postcard', /old postcard/], ['a bridge like the Golden Gate', /Golden Gate/], ['a market in the style of japanese prints', /japanese prints/]]) assert.match(commission(wish).prompt, kept, wish);
});

test('a last name that others have too, and an everyday word, are no living artist', () => {
  for (const wish of ['a cat that does yoga', 'draw one piece of cake', 'a dog that will obey', 'my son Blake on a horse', 'a snowboarder on a Burton board', 'a map of the Richter scale', 'the Ross ice shelf']) {
    const c = commission(wish);
    assert.equal(c.look, '', wish);
    for (const w of wish.replace(/^(?:draw|a|my|the) /, '').split(' ')) assert.ok(c.prompt.toLowerCase().includes(w.toLowerCase()), `${wish}: ${w} is still there`);
  }
  for (const [wish, look] of [['a castle in the style of Burton', /gothic whimsy/], ['a hero in the style of Alex Ross', /gouache figures/], ['a ship in One Piece style', /adventure comic/], ['a girl in the style of Quentin Blake', /scratchy/]]) assert.match(commission(wish).look, look, wish);
  assert.equal(commission('a castle like Tim Burton would draw it').subject, 'a castle');
});

test('Bob Ross is an old master with a look of his own', () => {
  for (const wish of ['paint a landscape like Bob Ross', 'a Bob Ross painting of a mountain lake', 'Bob Ross style mountains', 'a cabin in the woods in the style of bob ross']) {
    const c = commission(core(wish));
    assert.match(c.prompt, /bob ross/i, wish);
    assert.match(c.look, /wet into wet.*evergreens/, wish);
    assert.doesNotMatch(c.prompt, /gouache|lit from below/, wish);
  }
});

test('no title ends in a small word or in the middle of a phrase', () => {
  const small = /\b(?:a|an|the|and|or|in|on|at|by|of|to|for|from|with|under|over|behind|next|front|my|its?|is|are|full|very)$/i;
  const things = ['an owl', 'a small grey owl', 'a happy little fluffy golden retriever puppy'], where = ['in a dark forest', 'in front of a large medieval castle', 'next to the old wooden house by the sea', 'on it', ''], more = ['under a full moon', 'on a very rainy night in the middle of November', 'and the', 'with a', 'that is', 'at the foot of a'];
  for (const a of things) for (const b of where) for (const c of more) {
    const { title } = commission(`draw ${a} ${b} ${c}`.replace(/ +/g, ' '));
    assert.ok(title && !small.test(title) && title.length <= 60, title);
    assert.match(title, /owl|puppy/i);
  }
  assert.equal(commission('draw an owl in a dark forest under a full moon').title, 'Owl in a dark forest under a full moon');
  assert.equal(commission('a portrait of the').title, 'Portrait');
  assert.equal(titleOf('A sleepy village by the', 'Drawing'), 'Sleepy village');
  for (const [, list] of MOODS) for (const wish of list) assert.doesNotMatch(commission(wish).title, small, wish);
});

test('while he paints: soft colours first, and the board knows the shape of the picture from the start', async (t) => {
  const s = await bench(t, { key: false });
  await s.ask('draw a cat');
  const { waiting } = s.b.shows[0], [painting] = s.b.strokes;
  assert.deepEqual(waiting.size, commission('a cat', { screen: [1920, 1080] }).size);
  assert.ok(painting.base.w * painting.base.h === painting.base.colors.length && painting.base.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)), JSON.stringify(painting.base));
  const fill = (w, h, at) => { const data = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(at(x / w, y / h), (y * w + x) * 4); return { data, width: w, height: h }; };
  // A sky over a sea: blue above, dark below, and nothing white anywhere.
  const sea = base(fill(320, 200, (_, y) => (y < 0.5 ? [120, 180, 240, 255] : [10, 40, 80, 255])));
  assert.deepEqual([sea.colors[0], sea.colors.at(-1)], ['#78b4f0', '#0a2850']);
  // A drawing in lines lies on its paper; one without a background lies on nothing.
  assert.deepEqual(base(fill(300, 200, (x) => (x % 0.1 < 0.01 ? [240, 240, 240, 255] : [20, 30, 60, 255])), 'lines'), { w: 1, h: 1, colors: ['#141e3c'] });
  assert.equal(base(fill(300, 200, (x) => (x < 0.5 ? [0, 0, 0, 0] : [200, 30, 30, 255]))), null);
});

test('a sticker is cut out along a white border', () => {
  assert.match(commission('a sticker of a tiger').prompt, /die-cut sticker with a thick white border/i);
  const of = (sticker) => paint('clear | cat 50 95 80', { w: 300, h: 300, medium: 'flat', clear: true, sticker }).svg;
  assert.match(of(true), /<filter id="(\w+)"[^>]*><feGaussianBlur in="SourceAlpha".*flood-color="#ffffff".*filter="url\(#\1\)"/s);
  assert.doesNotMatch(of(false), /SourceAlpha/);
});

test('a scene without end is painted in a moment all the same', () => {
  // Its own time on the processor, whatever else the computer is doing.
  const c0 = process.cpuUsage(), { svg } = paint(`sky day | ${'scatter 60 castle 5 60 90 30 10 | '.repeat(300)}`, { w: 600, h: 400 });
  const { user, system } = process.cpuUsage(c0), took = Math.round((user + system) / 1000);
  assert.ok(took < 2500, `${took} ms on the thread that also moves the mouse`);
  assert.ok(svg.length < 8e6, `${svg.length} letters`);
});

test('a change keeps the rest of the picture', () => {
  const p = changePrompt('add a hat', commission('a fox in the snow'));
  assert.match(p, /add a hat/);
  assert.match(p, /(?:keep|unchanged|exactly as)/i);
  assert.ok(ideas(commission('a fox'), { versions: 3 }).some((i) => /back/i.test(i.label)));
});

test('he knows what belongs together, and what is only the setting', () => {
  const of = (wish) => { const c = commission(wish); return { style: c.style, ...compose(c.subject || c.wish, { seed: wish }) }; };
  for (const [wish, thing, style] of [
    ['a vase of flowers in pastel', 'vase', 'pastel'], ['a bowl of fruit', 'bowl'], ['a unicorn under a rainbow', 'unicorn'], ['a horse in a field', 'horse'],
    ['a birthday cake, flat vector style', 'cake', 'flat'], ['a cup of coffee, paper cut out', 'cup', 'papercut'], ['a hot air balloon over the hills', 'balloon'],
  ]) {
    const r = of(wish);
    assert.ok(r.sure, `${wish} is known`);
    assert.match(r.script, new RegExp(`\\| ${thing} `), wish);
    if (style) assert.equal(r.style, style, wish);
  }
  // The flowers stand around the girl instead of towering over her, and her dress is red.
  const girl = of('a girl with a red dress in a field of flowers');
  assert.ok(girl.sure);
  assert.doesNotMatch(girl.script, /\| flower \d/);
  assert.match(girl.script, /\| girl [^|]*(?:red|#)/);
  // What he does not know he does not pretend to know.
  for (const wish of ['a pirate ship', 'a dragon', 'a cat on a sofa']) assert.ok(!of(wish)?.sure, wish);
});

test('he begins to draw before the full picture is ready', async (t) => {
  const r = await bench(t, { key: false });
  const { easel } = r.studio, picture = easel.picture;
  let ready = 0, first = 0;
  easel.picture = async (o) => { await sleep(400); ready = Date.now(); return picture(o); };
  const strokes = r.studio.board.strokes;
  r.studio.board.strokes = (...a) => { first ||= Date.now(); return strokes(...a); };
  assert.ok((await r.studio.create('draw a cat', { hand: true })).ok);
  assert.ok(first && ready && first < ready, 'the first line came before the picture was done');
});

test('another hour is only offered under a picture with a sky', () => {
  const said = (hour) => ideas(commission('a cat'), { hand: true, hour }).map((i) => i.id);
  assert.ok(said('day').includes('night') && said('night').includes('sunset'));
  assert.ok(!said('').some((id) => id === 'night' || id === 'sunset'));
});
