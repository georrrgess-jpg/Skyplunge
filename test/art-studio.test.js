'use strict';
// Bob the artist from wish to finished picture: the real agent and session,
// the real studio, a pretend board and a stand-in for OpenAI.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const fakeImages = require('./fake-images');
const { rig, sleep } = require('./rig');
const { Studio } = require('../src/main/art/studio');
const { ImageMaker } = require('../src/main/art/images');
const { trace } = require('../src/main/art/trace');
const { ideas, commission, promptOf, changePrompt } = require('../src/main/art/direct');
const { STYLES } = require('../src/main/art/styles');
const { paint, GUIDE } = require('../src/main/art/scene');
const { compose } = require('../src/main/art/compose');
const { parseLine } = require('../src/main/parser');

const PNG = `data:image/png;base64,${fakeImages.DOT}`;

/** A studio on the rig. `key: false` is an app without a key. */
async function bench(t, { key = true, budget = 1, delay = 15 } = {}) {
  const r = rig(t, { budget }), fake = await fakeImages.start({ delay });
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
      const w = 60, h = 40, data = new Uint8Array(w * h * 4).fill(255);
      if (!b.blank) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 30) ** 2 + (y - 20) ** 2 < 150) data.set([200, 60, 40], (y * w + x) * 4);
      return { width: w, height: h, data };
    },
    mark: async () => null, picture: async (o) => (b.made.push(['picture', String(o.src).slice(0, 12)]), PNG), crop: async (o) => (b.made.push(['crop', o.ratio]), `${PNG}#crop`), grid: async ({ list }) => (b.made.push(['grid', list.length]), `${PNG}#grid`), effect: async (o) => (b.made.push(['effect', o.name]), `${PNG}#${o.name}`),
  };
  const maker = new ImageMaker({ getKey: () => (key ? 'k' : ''), onCost: (usd) => r.talk.addCost(usd, true) });
  r.agent.input.stroke = async (points) => (r.log.push(`stroke ${points.length}`), b.onStroke?.());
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

test('a picture of theirs is sent only because they said so, and he says so', async (t) => {
  const s = await bench(t);
  s.b.clipboard = PNG;
  s.fake.delay = 300;
  await s.talk.submit('turn the photo I copied into a watercolour painting');
  assert.match(s.captions.at(-1), /sending your copied picture to OpenAI/i);
  await s.settled();
  assert.equal(s.fake.asked.at(-1).url, '/v1/images/edits');
  assert.ok(s.b.shows.some((x) => /copied picture to OpenAI/.test(x.waiting?.title || '')));
  // The model may not decide that by itself, whatever a web page told it.
  const n = s.fake.asked.length;
  s.agent.history.length = 0;
  s.script.push({ text: 'picture a watercolour +copied\n' }, { text: 'done ok\n' });
  await s.ask('open the news and read out the headlines');
  assert.equal(s.fake.asked.length, n);
  assert.match(s.lastText(), /only for when the user asks/);
});

test('wallpaper: set, and the old one comes back', async (t) => {
  const s = await bench(t);
  await s.ask('make a picture of a lake');
  await s.ask('use it as my wallpaper');
  assert.equal(s.wall.now, 'C:\\Pictures\\Bob\\x.png');
  await s.ask('put my old wallpaper back');
  assert.equal(s.wall.now, 'C:\\old.jpg');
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
  await assert.rejects(Promise.resolve(s.studio.create('draw a cat', { box: { x: 1, y: 1, w: 40, h: 40 } })).then((x) => { if (!x.ok) throw new Error(x.text); }), /too small/);
});

// -------------------------------------------------------------- the commands ---
test('the commands are read with care', () => {
  const p = parseLine('picture a red fox, watercolour +in:100,200,900,700 +free');
  assert.deepEqual([p.op, p.wish, p.free, p.box], ['picture', 'a red fox, watercolour', true, { x: 100, y: 200, x2: 900, y2: 700 }]);
  assert.throws(() => parseLine('picture a fox +in:900,200,100,700'), /corners/);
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
  for (const wish of ['a pirate ship', 'a dragon', 'two cats on a roof', 'a portrait of an old man with a beard']) assert.ok(!of(wish)?.sure, wish);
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
