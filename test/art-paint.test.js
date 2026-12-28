'use strict';
// Bob's hand in Paint, on a pretend one of each make: the right brush, the exact colour, looks at what has come of it,
// and lets go when the user takes the mouse.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bench } = require('./art-bench');
const { PretendPaint, install, plan } = require('./pretend-paint');
const { distance } = require('../src/main/art/paint-eye');

/** A picture with colours that no square in Paint has: sky, sun and grass. */
function scene(w = 240, h = 160) {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(Math.hypot(x - 170, y - 45) < 24 ? [240, 176, 48] : y > 110 ? [80, 144, 64] : [144, 192, 224], (y * w + x) * 4);
  return { width: w, height: h, data };
}
async function ready(t, options = {}, { there = true, ...o } = {}) {
  const b = await bench(t, { sources: { given: null, find: async () => ({ image: 'data:x', name: 'the photo you copied', whose: 'theirs' }), ...o.sources }, ...o });
  const paint = install(b, new PretendPaint(options), { there });
  b.b.pixels = scene();
  b.studio.planner = { plan: async (...a) => plan(...a), touchUp: null, ...o.planner };
  b.paint = paint;
  b.draw = (more = {}) => b.studio.inPaint({ title: 'the photo', wish: 'the photo', style: null }, { ref: { image: 'data:x', name: 'the photo' }, ...more });
  return b;
}

for (const [make, inside] of [['ribbon', false], ['new', false], ['new', true]]) {
  test(`${make}${inside ? ' with its dialogs inside the window' : ''}: exact colours, a set brush, and a sheet as large as there is room for`, async (t) => {
    const b = await ready(t, { make, inside });
    const r = await b.draw();
    assert.ok(r.ok, r.text || r.note);
    const d = distance(b.paint.picture, scene());
    assert.ok(d < 14, `it looks like the picture: ${d.toFixed(1)}`);
    assert.ok(b.paint.sheet.w * b.paint.sheet.h > 700 * 420 * 1.4, `larger than the sheet it came with: ${b.paint.sheet.w} x ${b.paint.sheet.h}`);
    assert.ok(Math.abs(b.paint.sheet.w / b.paint.sheet.h - 1.5) < 0.03, 'in the shape of the picture');
    assert.equal(b.paint.sizes.brush, 10);
    assert.ok(b.paint.seen.dialogs <= 4, `each colour is mixed once: ${b.paint.seen.dialogs}`);
    assert.equal(b.fake.requests?.length || 0, 0, 'nothing went to the image model');
  });
}

test('a Paint that loses corners is drawn in more slowly', async (t) => {
  const b = await ready(t, { cuts: true }), paces = [];
  const stroke = b.input.stroke;
  b.input.stroke = (p, s, pace) => (paces.push(pace.step), stroke(p, s, pace));
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(paces.at(-1) <= 20, `step at the end: ${paces.at(-1)}`);
});

test('lines that never arrived are drawn again', async (t) => {
  const b = await ready(t, { drops: 0.1 });
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(distance(b.paint.picture, scene()) < 16);
});

test('an unresponsive Paint receives no more strokes, no restart and no clearing', async (t) => {
  const b = await ready(t);
  let probes = 0;
  b.paint.after = async (n) => {
    if (n === 30) b.input.raw = { responsive: () => { probes++; return false; } };
  };
  const r = await b.draw();
  assert.equal(r.ok, false);
  assert.match(r.text, /stopped responding/);
  assert.equal(b.paint.seen.lines, 30);
  assert.ok(probes > 1 && probes < 10);
  assert.ok(!b.paint.seen.keys.includes('delete'));
});

test('a delayed Paint catches up before any more input and resumes with a slower brush', async (t) => {
  const b = await ready(t);
  let probes = 0, before, after;
  const stroke = b.input.stroke;
  b.input.stroke = async (points, signal, pace) => {
    if (b.paint.seen.lines === 29) before = pace.wait;
    if (b.paint.seen.lines === 30) {
      assert.ok(probes >= 4);
      after = pace.wait;
    }
    return stroke(points, signal, pace);
  };
  b.paint.after = async (n) => {
    if (n === 30) b.input.raw = { responsive: () => ++probes > 3 };
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(after > before);
  assert.ok(distance(b.paint.picture, scene()) < 15);
});

test('a long layer that stops landing halfway through is not drawn over and over', async (t) => {
  const b = await ready(t);
  b.paint.after = async (n) => { if (n === 30) b.paint.drops = 1; };
  const r = await b.draw();
  assert.equal(r.ok, false);
  assert.match(r.text, /strokes/);
  assert.ok(b.paint.seen.lines < 65, String(b.paint.seen.lines));
  assert.ok(!b.paint.seen.keys.includes('delete'));
});

test('when calibration fails twice, the last drawing is left in place', async () => {
  const { PaintHand } = require('../src/main/art/paint-hand');
  const hand = new PaintHand({ input: { foreground: () => 1, area: () => ({ x: 0, y: 0, w: 400, h: 300 }) }, box: { w: 200, h: 150 }, app: { id: 1, inFront: true } });
  let runs = 0, wipes = 0;
  hand.steps = async () => { runs++; return 'again'; };
  hand.wipe = async () => { wipes++; };
  await assert.rejects(hand.draw({ steps: [] }), /left the drawing in place/);
  assert.equal(runs, 2);
  assert.equal(wipes, 1);
});

test('repeated takeovers in the same operation do not cause an endless restart', async () => {
  const { PaintHand } = require('../src/main/art/paint-hand');
  const { Aborted } = require('../src/main/input');
  const hand = new PaintHand({ box: { w: 200, h: 150 } });
  hand.ready = hand.yields = async () => {};
  let times = 0;
  await assert.rejects(hand.hold(async () => { times++; throw new Aborted('user'); }), /mouse kept moving/);
  assert.equal(times, 3);
});

test('when all of it lands beside its place, it is seen and begun again in the right one', async (t) => {
  const b = await ready(t, { offset: [9, 6] });
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  const d = distance(b.paint.picture, scene());
  assert.ok(d < 17, `${d.toFixed(1)}`);
});

test('someone else’s drawing is left alone: a new Paint is opened beside it', async (t) => {
  const b = await ready(t, { dirty: true }), old = b.paint.sheet.data.slice();
  let kept = null;
  b.paint.renew = () => {
    kept = b.paint.sheet.data;
    b.paint.paper(700, 420);
    b.paint.sheet.data.fill(255);
    const list = b.input.listWindows, id = 90;
    b.input.listWindows = () => list().map((w) => (w.exe === 'mspaint' ? { ...w, id } : w)).concat({ id: 71, title: 'Untitled - Paint', exe: 'mspaint', front: false });
    const { area, foreground } = b.input;
    b.input.foreground = () => (foreground() === 71 ? id : foreground());
    b.input.area = (x) => area(x === id ? 71 : x);
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened, 1);
  assert.deepEqual(Buffer.from(kept), Buffer.from(old), 'not a dot of it was changed');
});

test('a Paint that starts without its title and loses the front for a moment is waited for', async (t) => {
  const b = await ready(t, {}, { there: false }), list = b.input.listWindows, front = b.input.foreground;
  let looks = 0, asked = 0;
  b.input.listWindows = () => list().map((w) => (w.exe === 'mspaint' && ++looks < 4 ? { ...w, title: 'Paint' } : w));
  b.input.foreground = () => (b.paint.shown && looks >= 4 && ++asked < 4 ? 1 : front());
  const r = await b.draw();
  assert.ok(r.ok, r.text || r.note);
  assert.equal(b.paint.opened, 1);
  assert.ok(looks >= 4 && asked >= 4);
});

test('the pointer over an empty sheet is no drawing, and a small drawing under the pointer still is one', async (t) => {
  for (const drawn of [false, true]) {
    const b = await ready(t), look = b.paint.look.bind(b.paint), aside = [];
    const at = { x: b.paint.place.x + 100, y: b.paint.place.y + 100 };
    b.input.at = b.input.expected = { ...at };
    b.input.glide = async (x, y) => void (aside.push([x, y]), (b.input.at = b.input.expected = { x, y }));
    // The cross that Paint has for a pointer is in every picture of the screen, wherever it is just then.
    b.paint.look = (area) => {
      const px = look(area), p = b.input.at;
      for (const [u, v] of [[0, 0], [-9, 0], [9, 0], [0, -9], [0, 9]]) {
        const x = p.x + u - area.x, y = p.y + v - area.y;
        if (x >= 0 && y >= 0 && x < px.width && y < px.height) px.data.set([0, 0, 0], (y * px.width + x) * 4);
      }
      return px;
    };
    if (drawn) for (let i = 0; i < 9; i++) b.paint.sheet.data.set([0, 0, 0], (100 * b.paint.sheet.w + 100 + i) * 3);
    const { PaintApp } = require('../src/main/art/paint-app');
    const app = new PaintApp({ agent: b.agent, look: (a) => b.studio.dots(a), pause: async () => {} });
    assert.ok(await app.recognise(b.input.front().id, b.paint.title));
    const paper = await app.paper();
    assert.equal(aside.length, 1, 'moved out of the way once');
    assert.equal(paper.ink > 0, drawn);
  }
});

test('“on this canvas” with something on it asks first', async (t) => {
  const b = await ready(t, { dirty: true }), old = Buffer.from(b.paint.sheet.data);
  const job = b.draw({ here: true });
  await b.asked(1);
  assert.match(b.questions[0].question, /draw over it/);
  b.agent.answer(false);
  assert.equal((await job).refused, true);
  assert.ok(Buffer.from(b.paint.sheet.data).equals(old), 'not a dot was changed');
});

test('a fill that would run out is not made, and a closed one is', async (t) => {
  const { PaintHand } = require('../src/main/art/paint-hand');
  const b = await ready(t, {});
  const ring = (gap) => Array.from({ length: gap ? 34 : 41 }, (_, i) => ({ x: Math.round(250 + 80 * Math.cos((i / 40) * 2 * Math.PI)), y: Math.round(330 + 80 * Math.sin((i / 40) * 2 * Math.PI)) }));
  for (const gap of [false, true]) {
    b.paint.paper(700, 420);
    b.paint.sheet.data.fill(255);
    b.paint.seen.fills = b.paint.seen.floods = 0;
    b.studio.planner.plan = async (image, box) => ({ expected: null, ms: 400, steps: [
      { tool: 'brush', size: 5, rgb: [0, 0, 0], strokes: [ring(gap)], ms: 200, layer: 0 }, { tool: 'fill', size: 0, rgb: [80, 144, 64], strokes: [[{ x: 250, y: 330 }]], ms: 200, layer: 1 }] });
    b.studio.patience.say = () => {};
    const r = await b.draw();
    assert.ok(r.ok, r.text);
    assert.equal(b.paint.seen.fills, gap ? 0 : 1, gap ? 'open' : 'closed');
    assert.equal(b.paint.seen.floods, 0);
  }
  assert.ok(PaintHand);
});

test('the user takes the mouse: he waits, says so, and goes on where he stopped', async (t) => {
  const b = await ready(t, {}), states = [];
  b.studio.agent.emit = ((emit) => (...a) => (states.push(a), emit.apply(b.studio.agent, a)))(b.studio.agent.emit);
  let taken = 0, during = 0;
  b.paint.after = async (n) => {
    if (n !== 40) return;
    taken = n;
    b.input.at = { x: 900, y: 30 };
    b.input.idle = 0;
    setTimeout(() => { during = b.paint.seen.lines; b.input.idle = 1e6; }, 150);
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.equal(taken, 40);
  assert.ok(during - taken <= 1, `not a line while they had it: ${during - taken}`);
  assert.ok(distance(b.paint.picture, scene()) < 15, 'and nothing is missing');
  assert.match(r.note, /used the mouse/);
});

test('wait, go on, how long and that’s enough are for the hand while it draws', async (t) => {
  const b = await ready(t, {});
  const heard = [];
  b.paint.after = async (n) => {
    if (n === 30) { heard.push(b.studio.steerPaint('left').answer); b.studio.steerPaint('wait'); setTimeout(() => { heard.push(b.paint.seen.lines); b.studio.steerPaint('on'); }, 120); }
    if (n === 60) b.studio.steerPaint('enough');
  };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.match(heard[0], /^About .* left\.$/);
  assert.equal(heard[1], 30, 'he waited');
  assert.ok(b.paint.seen.lines < 90, `he left it at that: ${b.paint.seen.lines}`);
  assert.equal(b.studio.brush, null);
});

test('Paint’s window is moved while he draws: the lines go along', async (t) => {
  const b = await ready(t, {});
  b.paint.after = async (n) => { if (n === 40) b.paint.at = { x: 0, y: 24 }; };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(distance(b.paint.picture, scene()) < 16);
});

test('without the dialog for colours he takes the nearest squares', async (t) => {
  const b = await ready(t, { custom: false });
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(distance(b.paint.picture, scene()) < 60);
});

test('a dialog whose boxes have to be typed into works as well', async (t) => {
  const b = await ready(t, {});
  b.paint.stiff = true;
  assert.ok((await b.draw()).ok);
  assert.ok(distance(b.paint.picture, scene()) < 14);
});

test('a dialog that takes the numbers but not the colour is noticed, and then typed into', async (t) => {
  const b = await ready(t, {});
  b.paint.deaf = true;
  assert.ok((await b.draw()).ok);
  assert.ok(b.paint.typed >= 3, 'typed');
  assert.ok(distance(b.paint.picture, scene()) < 14);
});

test('a sheet that is zoomed is shown at its full size first', async (t) => {
  for (const zoom of [50, 200]) {
    const b = await ready(t, { make: 'new', zoom });
    const r = await b.draw();
    assert.ok(r.ok, r.text);
    assert.equal(b.paint.zoom, 100);
    assert.ok(distance(b.paint.picture, scene()) < 14, `${zoom} %`);
  }
});

test('after the layers a closer look mends what is still wrong, twice at most', async (t) => {
  let looks = 0;
  const b = await ready(t, {}, { planner: {
    plan: async (image, box, o) => { const p = plan(image, box, o); return { ...p, steps: p.steps.slice(0, 1) }; },
    touchUp: async (image, _seen, box, o) => { looks++; return plan(image, box, { ...o, tools: b.tools }).steps; },
  } });
  b.tools = { sizes: [10] };
  const r = await b.draw();
  assert.ok(r.ok, r.text);
  assert.ok(looks >= 1 && looks <= 2, `${looks}`);
  assert.ok(distance(b.paint.picture, scene()) < 14);
});

test('canvas WISH needs no corners, opens Paint by itself, and the old form still goes there', async (t) => {
  const b = await ready(t, {}, { there: false });
  b.script.push({ text: 'canvas a cat, keep it free\ndone Drawn.\n' });
  await b.ask('please do that cat thing now in the painting program for my nephew');
  assert.equal(b.paint.opened, 1);
  assert.ok(b.paint.seen.lines > 20, `${b.paint.seen.lines}`);
  const { ops } = require('../src/main/packs/art');
  assert.equal(ops.canvas.parse('a cat').points, undefined);
  assert.equal(ops.canvas.parse('10 20 300 400 a cat').points.length, 2);
});

test('said in everyday words it works without the model', async (t) => {
  for (const text of ['copy this photo in Paint', 'open paint and draw a cat', 'draw a house in ms paint with my mouse']) {
    const b = await ready(t, {}, { there: false });
    await b.ask(text);
    assert.equal(b.requests.length, 0, `${text}: no model`);
    assert.equal(b.paint.opened, 1, text);
    assert.ok(b.paint.seen.lines > 20, `${text}: ${b.paint.seen.lines}`);
  }
});

test('a question in between is answered, and the drawing goes on to its end', async (t) => {
  const b = await ready(t, {}, { there: true });
  b.chats.push('Ottawa is the capital.');
  let asked = 0;
  b.paint.after = async (n) => { if (n === 40 && !asked++) b.talk.submit('what is the capital of Canada?'); if (n > 40 && n < 90) await new Promise((r) => setTimeout(r, 4)); };
  await b.ask('copy this photo in Paint');
  assert.equal(asked, 1);
  assert.ok([...b.captions, ...b.spoken].some((x) => /Ottawa/.test(x)), 'answered');
  assert.ok(distance(b.paint.picture, scene()) < 15, `finished: ${distance(b.paint.picture, scene()).toFixed(1)}`);
});

test('typing in his bar does not leave him waiting: he takes Paint to the front again', async (t) => {
  const b = await ready(t, {}, { there: true });
  b.input.programOf = (id) => ({ pid: id === 1 ? process.pid : 5 });
  const area = b.input.area;
  b.input.area = (id) => (id === 1 ? { x: 400, y: 0, w: 400, h: 60 } : area(id));
  b.paint.after = async (n) => { if (n === 40) b.paint.behind = true; };
  const r = await b.draw();
  assert.ok(r.ok && !/unfinished/.test(r.note), r.note);
  assert.ok(distance(b.paint.picture, scene()) < 15);
});

test('on somebody’s own drawing he never clears the sheet, not even when his lines land beside their place', async (t) => {
  const b = await ready(t, { dirty: true, offset: [9, 6] });
  b.agent.askApproval = async () => ({ yes: true });
  const r = await b.draw({ here: true });
  assert.ok(r.ok, r.text);
  assert.ok(b.paint.seen.lines > 20);
  assert.ok(!b.paint.seen.keys.some((k) => /^(?:delete|ctrl\+a|ctrl\+e|ctrl\+n)$/.test(k)), b.paint.seen.keys.join(' '));
  assert.equal(b.paint.sheet.w, 700, 'nor is it made larger or smaller');
  assert.equal(b.paint.seen.fills, 0);
});

test('stop means stop', async (t) => {
  const b = await ready(t, {});
  b.paint.after = async (n) => { if (n === 30) b.studio.job.stop.abort(); };
  const r = await b.draw();
  assert.equal(r.ok, false);
  assert.ok(b.paint.seen.lines <= 31, `${b.paint.seen.lines}`);
  assert.equal(b.studio.brush, null);
});

test('closed in the middle of it: he says so and does not go on elsewhere', async (t) => {
  const b = await ready(t, {});
  b.paint.after = async (n) => { if (n === 30) b.paint.shown = false; };
  const r = await b.draw();
  assert.match(r.text, /closed/);
  assert.ok(b.paint.seen.lines <= 31);
});

test('the picture on the left is looked for on the left, and never in a private window', async () => {
  const { Sources } = require('../src/main/art/sources');
  const make = (beside) => { const s = new Sources({ copied: async () => null, front: () => ({ id: 9, title: 'Untitled - Paint', exe: 'mspaint' }), chosen: async () => [], files: { find: async () => [] }, look: async (w) => ({ src: 'x', area: { x: 0, y: 0, w: 1, h: 1 }, pointer: { x: 0, y: 0 }, id: w.id }), region: async (shot) => ((s.cut = shot), 'picture'), beside: async (side) => ((s.side = side), beside) }); return s; };
  const wide = make({ id: 3, title: 'Shop', exe: 'chrome', half: 'left' });
  assert.equal((await wide.find({ kind: 'front', side: 'left', clear: true, paint: true })).image, 'picture');
  assert.equal(wide.side, 'left');
  assert.deepEqual([wide.cut.id, wide.cut.area.w, wide.cut.pointer], [3, 0.5, null]);
  const under = make({ id: 4, title: 'Beach', exe: 'chrome' });
  await under.find({ kind: 'front', paint: true });
  assert.equal(under.cut.id, 4, 'Paint in front is not the picture');
  assert.match((await make({ id: 5, title: 'New tab - InPrivate', exe: 'msedge' }).find({ kind: 'front', side: 'left' })).text, /private/);
  assert.equal((await make(null).find({ kind: 'front', paint: true })).none, true);
});

test('what is said to his hand gets there, whether he was asked directly or draws as part of a task', async (t) => {
  for (const [by, words] of [['himself', 'copy this photo in Paint'], ['a task', 'please do that cat thing now in the painting program for my nephew']]) {
    const b = await ready(t, {});
    if (by === 'a task') b.script.push({ text: 'canvas a cat, keep it free\ndone Drawn.\n' });
    b.paint.after = async (n) => {
      if (n === 25) b.talk.submit('how long will it take?');
      if (n === 45) b.talk.submit('that’s enough');
      if (n >= 25) await new Promise((r) => setTimeout(r, 6));
    };
    const before = b.requests.length;
    await b.ask(words);
    assert.ok([...b.captions, ...b.spoken].some((x) => /^About .* left\.$/.test(x)), `${by}: ${b.captions.join(' | ')}`);
    assert.ok(b.paint.seen.lines < 80, `${by}: he left it at that after ${b.paint.seen.lines}`);
    assert.ok(b.requests.length - before <= 2, `${by}: not a matter for the model`);
  }
});

test('a mixed colour whose place has gone to another one is mixed again', async (t) => {
  const { PaintApp } = require('../src/main/art/paint-app');
  const b = await ready(t, {}), app = new PaintApp({ agent: b.agent, look: (a) => b.studio.dots(a), pause: async () => {} });
  assert.ok(await app.recognise(71));
  const tint = (i) => [10 + i * 17, 90, 200 - i * 11];
  for (let i = 0; i < 14; i++) await app.colour(tint(i), { often: true });
  for (const i of [13, 0, 6, 1]) {
    await app.colour(tint(i), { often: true });
    assert.deepEqual(b.paint.rgb, tint(i), `colour ${i}`);
  }
  const { dialogs } = b.paint.seen;
  await app.colour(tint(13));
  assert.equal(b.paint.seen.dialogs, dialogs, 'one that is still there takes a single press');
});

test('the mouse is taken while he is still getting Paint ready: he waits and begins properly', async (t) => {
  // In the middle of the dialog for the size of the sheet, and while he tries the brush.
  for (const when of ['dialog', 'dialog inside', 'trial']) {
    const b = await ready(t, { inside: when === 'dialog inside' }), take = () => { b.input.at = { x: 900, y: 700 }; b.input.idle = 0; setTimeout(() => (b.input.idle = 1e6), 120); };
    // On a slow PC he may notice it only after they have let go again; since then time goes by for that as well.
    b.input.noteUser = () => { b.input.idle = 0; setTimeout(() => (b.input.idle = 1e6), 120); };
    let taken = 0;
    const { click } = b.input;
    b.input.click = async (...a) => { await click(...a); if (when === 'trial' || taken || b.paint.dialog?.kind !== 'colour') return; taken++; take(); };
    b.paint.after = async (n) => { if (when === 'trial' && n === 1 && !taken++) take(); };
    const r = await b.draw();
    assert.ok(r.ok, `${when}: ${r.text}`);
    assert.equal(taken, 1, when);
    assert.equal(b.paint.dialog, null, when);
    assert.ok(distance(b.paint.picture, scene()) < 15, `${when}: ${distance(b.paint.picture, scene()).toFixed(1)}`);
  }
});

// The planner has tests of its own; here it is about the two fitting together.
const planner = process.env.MOUSE_PLAN || path.join(__dirname, '..', 'src', 'main', 'art', 'mouse-plan.js');
test('hand and planner together: on the sheet is what was planned', { skip: !fs.existsSync(planner) && 'the planner is not here yet' }, async (t) => {
  const { planPicture, touchUp } = require(planner);
  for (const make of ['ribbon', 'new']) {
    const b = await ready(t, { make }), looks = [];
    let made;
    b.studio.planner = { plan: async (image, box, o) => (made = planPicture(image, box, o)), touchUp: async (image, seen, box, o) => { const r = touchUp(image, seen, box, o); looks.push(r.steps.length); return r; } };
    const r = await b.draw({ seconds: 60 });
    assert.ok(r.ok, r.text);
    assert.ok(distance(b.paint.picture, made.expected) < 4, `${make}: ${distance(b.paint.picture, made.expected).toFixed(1)} from the plan`);
    assert.ok(distance(b.paint.picture, scene()) < 8, `${make}: ${distance(b.paint.picture, scene()).toFixed(1)} from the picture`);
    assert.ok(b.studio.lastPainted.again < 5, `${b.studio.lastPainted.again} drawn twice`);
  }
});
