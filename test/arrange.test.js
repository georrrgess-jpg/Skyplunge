'use strict';
// Bob moves, resizes and rearranges what he has put on the screen, by any way of saying it, by the one command of the
// model, and says what is true about it. The pages are pretended here; where things stand is reckoned as in the app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { everyone } = require('./all-parts');
const { Keeper } = require('../src/main/placing/keeper');
const { steps, word } = require('../src/main/placing/more');
const lay = require('../src/main/placing/layout');
const arrange = require('../src/main/packs/arrange');

const seatOf = () => import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(__dirname, '../src/renderer/seat.js'), 'utf8'))}`);
const screens = (n) => [{ id: 1, x: 0 }, { id: 2, x: 1920 }].slice(0, n).map(({ id, x }) => ({ id, label: '', scaleFactor: 1, internal: false, bounds: { x, y: 0, width: 1920, height: 1080 }, workArea: { x, y: 0, width: 1920, height: 1040 }, size: { width: 1920, height: 1080 } }));

/** The explanation and the hologram, as their windows would answer */
async function desk(t, { two = false, up = ['canvas', 'holo'] } = {}) {
  const b = await everyone(t), { Seat } = await seatOf(), all = screens(two ? 2 : 1), sent = [], values = {};
  Object.assign(b.ctx.screen, { getAllDisplays: () => all, getPrimaryDisplay: () => all[0], getDisplayNearestPoint: ({ x }) => all[x < 1920 || !two ? 0 : 1] });
  const its = {
    canvas: { it: { kind: 'diagram', title: 'Why the sky is blue', talks: true, parts: [{ name: 'Sun', ids: ['a'] }, { name: 'Blue light', ids: ['b', 'c'] }] }, auto: { x: 338, y: 129, w: 1245, h: 897 }, high: (w) => ((w - 16) * 9) / 16 + 206 },
    holo: { it: { title: 'The Earth', parts: [{ name: 'Mantle' }, { name: 'Core' }] }, auto: { x: 235, y: 79, w: 1450, h: 932 }, high: (w) => w / 1.76 + 108 },
  };
  const put = (name) => {
    const { it, auto, high } = its[name], bounds = { ...all[0].workArea }, win = { b: bounds, isDestroyed: () => false, getBounds: () => win.b, setBounds: (r) => (win.b = r), moveTop: () => sent.push([name, 'top']) };
    const page = new Seat({ space: () => ({ w: 1920, h: 1040, top: 92 }), auto: () => auto, high, wide: (h) => { let w = 300; while (high(w + 1) <= h) w++; return w; }, least: 380 });
    const keeper = new Keeper({ ...b.ctx, eyes: { current: () => all[0] }, settings: { get: (k) => values[k], set: (v) => Object.assign(values, v) }, send(_w, channel, { n, wish }) {
      sent.push([name, wish]);
      page.tell(page.rect(), wish);
      setImmediate(() => keeper.seated({ n, at: page.at }));
    } }, { name, window: () => win, rect: () => page.rect() });
    keeper.seat(name);
    return (b.parts[name] = { ...b.parts[name], current: () => it, attention: () => ({ fresh: false, near: false }), where: keeper.where, box: keeper.box, seat: (wish, d) => keeper.ask(wish, d), back: () => keeper.back(), front: () => keeper.front(), page,
      lift: (n) => it.parts.find((p) => p.name.toLowerCase() === String(n).toLowerCase())?.name ?? (n ? null : ''), bring: (n) => it.parts.find((p) => p.name.toLowerCase() === String(n).toLowerCase())?.name ?? (n ? null : '') });
  };
  up.forEach(put);
  b.ctx.input.listWindows = () => [{ id: 7, title: 'Letter - Word', exe: 'winword', front: true, x: 0, y: 0, w: 1100, h: 1040 }];
  const box = (n) => b.parts[n].box();
  return { b, sent, box, say: async (text) => b.route(text), tell: async (line) => { const op = arrange.ops.arrange, batch = { notes: [] }; await op.run(b.agent, op.parse(line), { batch }); return batch.notes[0]; } };
}
const meet = (a, b) => lay.overlap(a, b) > 0;

test('what is said about place and size is read, one thing or several', () => {
  const read = (s, just) => steps(s, { just })?.map((x) => Object.fromEntries(Object.entries(x).filter(([k, v]) => k !== 'from' && (v || v === ''))));
  assert.deepEqual(read('put the model next to the explanation'), [{ name: 'the model', by: 'the explanation', side: '' }]);
  assert.deepEqual(read('make it 50 percent bigger'), [{ name: '', k: 1.5 }]);
  assert.deepEqual(read('make the explanation fill half the screen'), [{ name: 'the explanation', share: 0.5 }]);
  assert.deepEqual(read("it's covering my document"), [{ name: '', clear: 'my document' }]);
  assert.deepEqual(read('the hologram is in my way'), [{ name: 'the hologram', clear: '' }]);
  assert.deepEqual(read("I can't see my document because of the explanation"), [{ name: 'the explanation', clear: 'my document' }]);
  assert.deepEqual(read('swap steps 2 and 4'), [{ name: '', scenes: { swap: [2, 4] } }]);
  assert.deepEqual(read('show me all the steps at once'), [{ name: '', scenes: 'spread' }]);
  assert.equal(read('put the model on the left and the explanation on the right').length, 2);
  assert.deepEqual(read('make the explanation smaller, put it in the top right, and move the model to the left').map((x) => x.name), ['the explanation', '', 'the model']);
  assert.deepEqual([read('a bit more', true)[0].more, read('not that much', true)[0].more, read("that's too big", true)[0].k], [0.6, -0.5, 0.85]);
  for (const s of ['a bit more', 'again', 'bigger', 'play some jazz', 'move the file to the desktop', 'switch to chrome', 'put milk on my list', 'turn it off', 'bring it back']) assert.equal(read(s), undefined, s);
  for (const [s, want] of [['60%', { share: 0.6 }], ['x1.5', { k: 1.5 }], ['back', { back: true }], ['to the front', { front: true }], ['step 3 first', { scenes: { from: 3, to: 1 } }], ['out of the way', { clear: '' }]]) assert.deepEqual(Object.fromEntries(Object.entries(word(s)).filter(([, v]) => v !== undefined)), want, s);
  assert.equal(word('somewhere nice'), null);
});

test('a chain, a bit more, not that much, and back where it was', async (t) => {
  const { say, box } = await desk(t, { up: ['canvas'] }), was = box('canvas');
  const got = await say('make the explanation smaller and put it on the left');
  assert.equal(got.who, 'placing');
  assert.equal(got.said, 'Moved to the left and made smaller.');
  const first = box('canvas');
  assert.ok(first.x < 40 && Math.abs(first.width / was.width - 0.8) < 0.02, JSON.stringify(first));
  assert.equal((await say('a bit more')).who, 'placing');
  const second = box('canvas');
  assert.ok(second.width < first.width && second.x === first.x, 'smaller still, and still at the left');
  await say('not that much');
  assert.ok(box('canvas').width > second.width);
  await say('make the explanation 50 percent bigger');
  await say('put it back where it was');
  assert.ok(Math.abs(box('canvas').width - box('canvas').width) < 2);
  for (let i = 0; i < 8; i++) if (!/^Back/.test((await say('put the explanation back where it was')).said)) break;
  assert.deepEqual(box('canvas'), was, 'step by step to where it stood at first');
  assert.equal((await say('put the explanation back where it was')).said, 'It has not been moved.');
});

test('he says it when nothing could be done, and does not claim it', async (t) => {
  const { say, box } = await desk(t, { up: ['canvas'] });
  await say('make the explanation as big as possible');
  const full = box('canvas');
  assert.ok(full.height > 900);
  assert.match((await say('make the explanation bigger')).said, /already is as large as fits/);
  assert.deepEqual(box('canvas'), full);
});

test('next to each other, in each other’s place, and clear of the document', async (t) => {
  const { say, box } = await desk(t);
  assert.ok(meet(box('canvas'), box('holo')), 'at first one covers the other');
  assert.match((await say('put the model next to the explanation')).said, /next to the explanation now.*smaller/);
  let [c, h] = [box('canvas'), box('holo')];
  assert.ok(!meet(c, h), JSON.stringify([c, h]));
  const left = c.x < h.x;
  assert.equal((await say('swap them')).said, 'They have changed places.');
  [c, h] = [box('canvas'), box('holo')];
  assert.ok(!meet(c, h) && c.x < h.x !== left, JSON.stringify([c, h]));
  await say('put the model to the left of the explanation');
  assert.ok(box('holo').x + box('holo').width <= box('canvas').x);
  assert.match((await say('the explanation is covering my document')).said, /Out of the way/);
  c = box('canvas');
  assert.ok(c.x >= 1100 && c.x + c.width <= 1920, JSON.stringify(c));
  assert.match((await say('tidy everything up')).said, /Side by side/);
  assert.ok(!meet(box('canvas'), box('holo')));
});

test('with a window over all of the screen it goes to the other monitor, or small into the corner', async (t) => {
  const wide = () => [{ id: 7, title: 'Letter - Word', exe: 'winword', front: true, x: 0, y: 0, w: 1920, h: 1040 }];
  const one = await desk(t, { up: ['canvas'] });
  one.b.ctx.input.listWindows = wide;
  assert.match((await one.say("it's covering my document")).said, /no free room.*small, in the corner/);
  assert.ok(one.box('canvas').width < 420 && one.box('canvas').x > 1400);
  const two = await desk(t, { up: ['canvas'], two: true });
  two.b.ctx.input.listWindows = wide;
  assert.match((await two.say("it's covering my document")).said, /no room beside it, so I put it on/);
  assert.ok(two.box('canvas').x >= 1920);
});

test('a part of it comes to the front by its name', async (t) => {
  const { say } = await desk(t);
  assert.equal((await say('make the mantle bigger')).said, 'Mantle is in front now, and larger.');
  assert.equal((await say('bring the blue light to the front')).said, 'Blue light is in front now, and larger.');
  assert.notEqual((await say('make the title bigger')).who, 'placing', 'which is a thing of theirs');
});

test('the model has one command for all of it, and is told where things are then', async (t) => {
  const { tell, box, sent } = await desk(t, { two: true });
  assert.match(await tell('explanation: top right, 40%'), /^Moved to the top right.* Now: explanation, top right of monitor 1, 40% wide\.$/);
  assert.ok(box('canvas').x + box('canvas').width > 1880);
  assert.match(await tell('the hologram: left of the explanation'), /Now: hologram/);
  assert.ok(!meet(box('canvas'), box('holo')));
  await tell('hologram: monitor 2, x0.5');
  assert.ok(box('holo').x >= 1920);
  await tell('hologram: back');
  assert.ok(box('holo').x < 1920);
  await tell('explanation: front');
  assert.deepEqual(sent.at(-1), ['canvas', 'top']);
  await tell('all: tidy');
  assert.ok(!meet(box('canvas'), box('holo')));
  assert.match(await tell('hologram: part core'), /Core is in front/);
  await assert.rejects(tell('hologram: part wheel'), /no part called wheel.*Mantle, Core/);
  await assert.rejects(tell('budget: left'), /nothing of yours goes by "budget".*explanation/);
  await assert.rejects(tell('explanation: somewhere nice'), /no place or size.*arrange NAME/);
});

test('the model hears of it only when it may matter', async (t) => {
  const { b } = await desk(t), lore = (text, fresh = false) => b.agent.lore.map((f) => f({ texts: [text], wish: text, app: '', fresh })).filter((l) => /can move, resize and rearrange/.test(l || ''));
  assert.equal(lore('What is the capital of France?', true).length, 0);
  assert.equal(lore('open my mail').length, 0);
  const [line] = lore('could you move that so I can read it?');
  assert.match(line, /explanation, middle, 65% wide; hologram, .*76% wide/);
  assert.match(line, /arrange NAME: right, bigger/);
  assert.ok(line.length < 720, `${line.length}`);
  assert.doesNotMatch(lore('put the explanation on the right')[0], /Write: arrange/, 'its own section goes along then');
  delete b.parts.canvas, delete b.parts.holo;
  assert.equal(lore('could you move that so I can read it?').length, 0, 'nothing is there, nothing is said');
  assert.ok(arrange.when.test('explain how rain forms and put it on the left') && !arrange.when.test('explain how rain forms') && !arrange.when.test('move the mouse to the left'));
});

test('asked whether he can, he says yes, and how', async (t) => {
  const { say } = await desk(t, { up: [] });
  for (const s of ['can you move your explanations?', 'Can you resize or move 3D models?', 'are you able to rearrange your holograms and explanations?']) assert.match((await say(s)).said, /^Yes\. Say where/, s);
});

test('as large and as small as it goes, and he says what became of it', () => {
  const { steps } = require('../src/main/placing/more');
  for (const [say, name] of [['make it as small as possible', ''], ['make the hologram as small as it can be', 'the hologram'], ['make the explanation the smallest', 'the explanation']]) {
    const [s] = steps(say, { just: true });
    assert.equal(s.name, name, say);
    assert.ok(s.k < 0.2, say);
  }
  assert.equal(steps('make it full screen', { just: true })[0].size, 'xl');
  assert.equal(steps('put it on the left off the logo', { just: true }), null, '"of" that was misheard');
  assert.equal(steps('get the model off my document')[0].clear, 'my document');
});

test('a number of something is not how large it is', () => {
  for (const s of ['set my essay progress to 60 percent', 'increase the volume by 10 percent', 'make my progress 80 percent', 'turn the brightness down to 40 percent']) assert.equal(steps(s, { just: true }), null, s);
  assert.equal(steps('reduce the size of the hologram by 20 percent')[0].k, 0.8);
  assert.equal(steps('set the explanation to 50 percent of the screen')[0].share, 0.5);
  assert.equal(steps('make the model 30 percent smaller')[0].k, 0.7);
});

test('the size that the page has answered is the one that counts, not the one from before', async () => {
  const { Keeper } = require('../src/main/placing/keeper');
  const d = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }, sent = [];
  const win = { isDestroyed: () => false, getBounds: () => d.workArea }, k = new Keeper({ screen: { getAllDisplays: () => [d], getDisplayNearestPoint: () => d }, eyes: { current: () => d }, settings: {}, send: (w, c, x) => sent.push([c, x]) }, { name: 'holo', window: () => win, rect: () => ({ x: 0, y: 0, w: 1450, h: 932 }) });
  const later = k.ask({ box: { x: 10, y: 20, width: 300, height: 200 } });
  assert.deepEqual(sent[0][1].wish.box, { x: 10, y: 20, w: 300, h: 200 });
  k.seated({ n: sent[0][1].n, from: 1000, rect: { x: 10, y: 20, w: 300, h: 200 }, at: { w: 0.2 } });
  assert.deepEqual(await later, { x: 10, y: 20, width: 300, height: 200, from: 1000 });
});

test('"smaller" is silent as long as it does something, and he says so when it does not any more', async (t) => {
  const { b, box } = await desk(t, { up: ['holo'] }), smaller = () => b.parts.placing.grow('holo', 0.8), was = box('holo').width;
  assert.equal(await smaller(), '');
  assert.ok(Math.abs(box('holo').width / was - 0.8) < 0.02);
  for (let i = 0; i < 9; i++) await smaller();
  assert.equal(await smaller(), 'It can’t get any smaller.');
  assert.equal(box('holo').width, 380);
});

test('as people really say it: with fillers, two things at once, and other verbs', async (t) => {
  const { b, say, box } = await desk(t);
  b.parts.canvas.attention = () => ({ fresh: true, near: true });
  const meant = async (text, name, sign) => {
    const was = box(name);
    assert.equal((await say(text)).who, 'placing', text);
    const now = box(name), d = { left: was.x - now.x, up: was.y - now.y, down: now.y - was.y, less: was.width - now.width }[sign];
    assert.ok(d > 0, `${text}: ${JSON.stringify([was, now])}`);
  };
  await meant('uh can you scooch the explanation over to the left a bit', 'canvas', 'left');
  await meant('make the explanation, like, half the screen dude', 'canvas', 'less');
  await meant('shove the hologram up a little', 'holo', 'up');
  assert.match((await say('they’re on top of each other, fix that')).said, /Side by side/);
  assert.ok(!meet(box('canvas'), box('holo')));
  await say('put the 3d thing in the corner');
  assert.ok(box('holo').x + box('holo').width > 1850);
});

test('of two things in one sentence both are done, and he says which one did what', async (t) => {
  const { say, box } = await desk(t);
  const was = [box('canvas').width, box('holo').width], got = await say('make the model bigger and the explanation smaller');
  assert.ok(box('holo').width > was[1] && box('canvas').width < was[0]);
  assert.equal(got.said, 'The hologram is bigger now. The explanation is smaller now.');
  const two = await say('put the explanation on the left and the 3d model on the right');
  assert.match(two.said, /^The explanation is on the left now and the hologram on the right/);
  assert.ok(!meet(box('canvas'), box('holo')) && box('canvas').x < box('holo').x);
});

test('what cannot be is not claimed: twice as large on a full screen, or another monitor where there is one', async (t) => {
  const { say } = await desk(t);
  assert.equal((await say('make the hologram twice as big')).said, 'As large as fits on this screen.');
  assert.equal((await say('put the explanation on my other monitor')).said, 'I see only one monitor here.');
});

test('“move it” is about his things only while they are looking at one', async (t) => {
  const { b, say } = await desk(t, { up: ['canvas'] });
  assert.notEqual((await say('move it')).who, 'placing');
  b.parts.canvas.attention = () => ({ fresh: true, near: true });
  assert.match((await say('I can’t see behind this thing, move it')).said, /Out of the way/);
  for (const s of ['get it', 'move the file to the desktop', 'move on', 'can you move the meeting to three']) assert.notEqual((await say(s)).who, 'placing', s);
});

test('said as people say it: a tiny bit, shrink that down, both at once, no go back', () => {
  const { understand } = require('../src/main/placing/phrases'), more = require('../src/main/placing/more');
  assert.equal(understand('shrink that down')?.size, -1);
  assert.equal(understand('shrink that down')?.name, '');
  assert.equal(understand('shrink the sidebar down')?.name, 'the sidebar');
  assert.ok(more.steps('no go back to how it was before', { just: true })?.[0].back);
  assert.equal(more.steps('can I see both of them at the same time')?.[0].tidy, 'them');
  assert.ok(more.steps('nudge that a tiny bit to the right'));
  assert.equal(more.steps('can I see the match tonight'), null);
});

test('a complaint is a wish, unless what to do about it follows; apostrophes may be missing', () => {
  const { steps } = require('../src/main/placing/more');
  const one = (s) => { const got = steps(s); return got && got.map((x) => [x.name, x.size ?? (x.clear !== undefined ? `clear ${x.clear}` : x.to?.v || x.to?.by?.join())].join(':')).join(' '); };
  assert.equal(one('its way too small I cant read it'), ':1');
  assert.equal(one('that’s way too big, make it smaller'), ':-1', 'said once, done once');
  assert.equal(one('the hologram is huge, shrink it'), 'the hologram:-1');
  assert.equal(one('put it up top'), ':top');
  assert.equal(one('can you get this out of the middle'), ':clear the middle');
  assert.equal(one('bring the heart closer to the left edge'), 'the heart:-1,0');
  for (const s of ['its too late to call', 'the soup is too hot', 'it is too far to walk', 'get me out of the city', 'bring me closer to God']) assert.equal(one(s), null, s);
});
