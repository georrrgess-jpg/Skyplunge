'use strict';
// What he does out there: the show at the beginning, what he is told to do, what is done to him with the mouse, and how he
// keeps out of the way. Pretend windows, a clock that is turned by hand, and the paths that his page really follows.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, word, display } = require('./play-rig');
const show = require('../src/main/play/show');
const { R, stage, platforms, corners, onWords, floor } = require('../src/main/play/stage');

const two = [display(1, 0, 0, 1440, 900), display(2, 1440, 0, 1280, 720)];
const trick = (b) => b.scene()?.trick, over = (b, most = 12000) => { for (let t = 0; t < most && trick(b); t += 100) b.clock.pass(100); };
const how = (b) => trick(b)?.steps.map((s) => s.how);

test('the first ten seconds are a show all over the screen, and it begins at once', () => {
  for (const [width, height] of [[1440, 900], [2560, 1400], [900, 1440], [700, 560]]) {
    const windows = [word({ frame: { x: width * 0.1, y: height * 0.3, w: width * 0.5, h: height * 0.4 } })];
    const b = rig({ desktop: { displays: [display(1, 0, 0, width, height)], windows } });
    b.ctx.windows().island.getBounds = () => ({ x: width / 2 - 100, y: 0, width: 200, height: 100 });
    b.request('Come out of the taskbar and jump around');
    b.ready();
    const { steps, name } = trick(b), xs = steps.map((s) => s.x), ms = show.total(steps);
    assert.equal(name, 'entrance');
    assert.equal(steps[0].how, 'squeeze');
    assert.ok(ms > 7000 && ms < 14000, `${width}: ${ms}`);
    assert.ok(Math.max(...xs) - Math.min(...xs) > width * 0.5, 'from one side to the other');
    assert.ok(steps[0].ms + steps[1].ms < 2200, 'down on the screen within two seconds');
    for (const kind of ['fall', 'hop', 'flip', 'roll', 'sway']) assert.ok(steps.some((s) => s.how === kind), kind);
    for (const s of steps) assert.ok(s.x >= R && s.x <= width - R && s.y <= height - 40 && s.ms > 0 && Number.isFinite(s.ms), JSON.stringify(s));
    b.clock.pass(ms + 300);
    assert.equal(trick(b)?.name, 'bounce', 'and then he jumps around, as he was asked to');
    b.quit();
  }
});

test('what he plays is one path without a gap, inside the screen, and he ends where he is said to be', async () => {
  const { route } = await import('../src/renderer/play-flight.js');
  const room = { left: 0, right: 1440, top: 0, bottom: 860 }, seats = [{ kind: 'floor', x: 700, y: 860 }, { kind: 'title', id: 7, x: 300, y: 100, from: 200, to: 600 }];
  const rails = [{ kind: 'title', id: 7, x: 500, y: 300, from: 300, to: 800 }];
  const rows = [[{ x: 720, y: 65 }, show.entrance({ room, rails, from: { x: 720, y: 65 }, end: rails[0] })], [{ x: 720, y: 820 }, show.entrance({ room, rails: [], from: { x: 720, y: 820 }, end: seats[0], calm: true })]];
  for (const calm of [false, true]) for (const seat of seats) {
    for (const what of ['jump', 'high', 'flip', 'spin', 'dance', 'roll', 'race', 'bounce', 'wave', 'bow', 'look', 'funny']) for (const dice of [0.1, 0.4, 0.6, 0.9]) {
      const did = show.move(what, { room, seat, rails, calm, dice }), last = did.steps.at(-1);
      assert.deepEqual([last.x, last.y], [did.seat.x, did.seat.y], what);
      rows.push([seat, did.steps, what]);
    }
    rows.push([seat, show.farewell({ room, seat, to: { x: 720, y: 65 }, calm })], [seat, show.travel({ room, seat, to: { x: 1200, y: 860 }, calm })]);
  }
  for (const [from, steps, what = steps[0].how] of rows) {
    const path = route(from, steps);
    assert.equal(path.duration, show.total(steps));
    let was = path.at(0);
    for (let t = 0; t <= path.duration; t += 5) {
      const p = path.at(t);
      assert.ok([p.x, p.y, p.tilt, p.squash, p.shadow].every(Number.isFinite), what);
      assert.ok(Math.hypot(p.x - was.x, p.y - was.y) < 22, `${what}: ${Math.hypot(p.x - was.x, p.y - was.y)} pixels at once after ${t} ms`);
      assert.ok(p.x >= R - 1 && p.x <= room.right - R + 1 && p.y - 2 * R > -14 && p.y <= room.bottom + 0.01, `${what} at ${p.x}, ${p.y}`);
      was = p;
    }
    const end = path.at(path.duration + 1), last = steps.at(-1);
    assert.deepEqual([end.x, end.y, end.tilt, end.squash], [last.x, last.y, 0, 0], what);
  }
});

test('every move that he can be asked for begins at once and ends by itself', () => {
  const b = rig();
  b.settled('sit on the taskbar');
  for (const [said, name, kinds] of [
    ['Jump', 'jump', ['hop']], ['Higher', 'high', ['hop']], ['Do a backflip', 'flip', ['flip']], ['Spin around', 'spin', ['spin']], ['Dance for me', 'dance', ['dance']],
    ['Roll over', 'roll', ['roll']], ['Race across the screen', 'race', ['dash']], ['Wave', 'wave', ['sway']], ['Take a bow', 'bow', ['bow']], ['Bounce around', 'bounce', ['hop']],
    ['Do something funny', 'funny', []], ['Peekaboo', 'peek', ['slide']],
  ]) {
    assert.equal(b.request(said), true, said);
    assert.equal(trick(b)?.name, name, said);
    for (const kind of kinds) assert.ok(how(b).includes(kind), `${said}: ${how(b)}`);
    over(b);
    assert.equal(trick(b), undefined, said);
  }
  b.quit();
});

test('“higher” goes higher each time, “again” does it once more, and two wishes are done in a row', () => {
  const b = rig();
  b.settled('sit on the taskbar');
  const highs = ['Jump higher', 'Higher', 'Even higher'].map((s) => (b.request(s), trick(b).steps.at(-1).high));
  assert.ok(highs[0] < highs[1] && highs[1] < highs[2], String(highs));
  b.request('Do a backflip and then dance');
  assert.equal(trick(b).name, 'flip');
  b.clock.pass(show.total(trick(b).steps) + 400);
  assert.equal(trick(b).name, 'dance');
  over(b);
  const { id } = (b.request('Spin'), trick(b));
  over(b);
  b.request('Again');
  assert.equal(trick(b).name, 'spin');
  assert.notEqual(trick(b).id, id);
  b.quit();
});

test('he goes where he is told: to a side, up to a corner, onto a window by its name, to the taskbar', () => {
  const b = rig({ desktop: { windows: [word(), word({ id: 9, exe: 'chrome', title: 'News - Google Chrome', front: false, frame: { x: 900, y: 420, w: 430, h: 330 } })] } });
  b.settled();
  const goes = (said) => { b.request(said); over(b); return [b.scene().x, b.scene().y]; };
  assert.ok(goes('Go to the left')[0] < 100);
  assert.ok(goes('Go to the right')[0] > 1340);
  const [x, y] = goes('Go to the top right corner');
  assert.ok(x > 1340 && y < 120);
  b.clock.pass(30000);
  assert.deepEqual([b.scene().x, b.scene().y], [x, y], 'and he stays there');
  assert.equal(goes('Sit on Chrome')[1], 420);
  assert.equal(goes('Sit on this window')[1], 160);
  const was = b.scene().x;
  b.desk.windows[0].frame = { x: 200, y: 260, w: 680, h: 460 };
  b.clock.pass(300);
  assert.deepEqual([b.scene().x, b.scene().y], [was + 60, 260], 'he rides along with it');
  assert.equal(goes('Sit on the taskbar')[1], 860);
  b.request('Sit on Spotify');
  assert.match(b.said(), /don’t see a window called spotify/);
  assert.doesNotMatch(JSON.stringify(b.sends), /chrome|News/i, 'names stay in the main process');
  b.quit();
});

test('to another monitor he runs off one edge and comes in at the other', () => {
  const b = rig({ desktop: { displays: two, windows: [] } });
  b.settled();
  b.request('Go to the other monitor');
  assert.match(b.said(), /Off to the right monitor/);
  assert.ok(trick(b).steps.at(-1).x > 1380, 'to the edge that lies on its side');
  b.clock.pass(3000);
  const came = b.receive('play:scene').find((s) => s?.enter);
  assert.equal(came.room, '2');
  assert.ok(came.launch.x < 0, 'from the left');
  assert.equal(b.made.length, 1);
  assert.equal(b.made[0].bounds.x, 1440);
  b.clock.pass(20000);
  assert.equal(b.scene().room, '2', 'he stays where he was sent');
  b.request('Go to the other screen');
  b.clock.pass(3000);
  assert.equal(b.scene().room, '1');
  // Straight out onto it
  b.request('Go home');
  b.clock.pass(2000);
  b.request('Come out on the other monitor');
  b.ready();
  assert.equal(b.scene().room, '2');
  b.quit();
  const one = rig();
  one.settled();
  one.request('Go to the other monitor');
  assert.match(one.said(), /only one monitor/);
  one.quit();
});

test('he comes along to the monitor where they have been working for a while, but not after every glance', () => {
  const windows = [word({ frame: { x: 0, y: 0, w: 1440, h: 860 }, maximized: true }), word({ id: 20, front: false, frame: { x: 1520, y: 170, w: 700, h: 365 } })];
  const b = rig({ desktop: { displays: two, windows } });
  b.settled();
  b.desk.windows = [{ ...windows[1], front: true }, { ...windows[0], front: false }];
  b.clock.pass(3000);
  assert.equal(b.scene().room, '1', 'the pointer is still here');
  b.desk.pointer = { x: 1700, y: 300 };
  b.clock.pass(2500);
  assert.equal(b.scene().room, '1', 'not at once');
  b.clock.pass(4500);
  assert.equal(b.scene().room, '2');
  b.request('Stay here');
  b.desk.windows = windows;
  b.desk.pointer = { x: 300, y: 300 };
  b.clock.pass(30000);
  assert.equal(b.scene().room, '2', 'told to stay, he stays');
  b.quit();
});

test('hide and seek: he hides, is found by the pointer or by a click, and comes out by himself in the end', () => {
  for (const dice of [0.1, 0.99]) for (const by of ['pointer', 'click', 'nobody']) {
    const b = rig({ dice });
    b.settled('sit on the taskbar');
    b.request('Let’s play hide and seek');
    assert.match(b.said(), /find me/);
    b.clock.pass(100);
    assert.match(b.scene().say.text, /find me/);
    over(b);
    assert.equal(b.scene().say, undefined, 'no bubble that tells where he is');
    const { clip, x, y } = b.scene();
    assert.ok(clip && ['left', 'right', 'below'].includes(clip.hide), 'only part of him shows');
    b.clock.pass(5000);
    assert.deepEqual([b.scene().x, b.scene().y], [x, y], 'he keeps still in there');
    if (by === 'pointer') b.desk.pointer = { x: x + 4, y: y - 30 }, b.clock.pass(400);
    if (by === 'click') b.touch('grab'), b.touch('poke'), b.clock.pass(100);
    if (by === 'nobody') b.clock.pass(61000);
    const said = b.receive('play:scene').findLast((s) => s?.say)?.say.text;
    assert.match(said, by === 'nobody' ? /I win/ : /found me/);
    over(b);
    assert.equal(b.scene().clip, undefined);
    b.quit();
  }
});

test('he chases the pointer for a while, says so when he has it, and never moves it', () => {
  const b = rig({ desktop: { windows: [] } });
  b.settled('sit on the taskbar');
  b.desk.pointer = { x: 200, y: 500 };
  b.request('Chase my mouse');
  b.clock.pass(400);
  assert.equal(trick(b)?.name, 'chase');
  assert.ok(Math.abs(trick(b).steps.at(-1).x - 200) < 5);
  b.desk.pointer = { x: 1200, y: 840 };
  b.clock.pass(6000);
  assert.ok(Math.abs(b.scene().x - 1200) < 5);
  assert.match(b.receive('play:scene').findLast((s) => s?.say).say.text, /Got you/);
  b.clock.pass(30000);
  assert.notEqual(trick(b)?.name, 'chase');
  b.quit();
});

test('the window takes the mouse only while the pointer is on him, and never the keyboard', () => {
  const b = rig({ desktop: { windows: [] } });
  b.settled('sit on the taskbar');
  const pass = () => b.calls.findLast(([op]) => op === 'pass')[1], { x, y } = b.scene();
  assert.equal(b.made[0].options.focusable, false);
  assert.equal(pass(), true);
  b.desk.pointer = { x: x + 100, y: y - 20 };
  b.clock.pass(400);
  assert.equal(pass(), true, 'beside him everything goes through');
  b.desk.pointer = { x: x + 5, y: y - 25 };
  b.clock.pass(400);
  assert.equal(pass(), false);
  b.touch('left');
  assert.equal(pass(), true);
  b.clock.pass(100);
  assert.equal(pass(), false);
  b.desk.pointer = { x: 20, y: 20 };
  b.clock.pass(400);
  assert.equal(pass(), true);
  // Bob's own hand clicks through him.
  b.input.bobMovedLast = true;
  b.desk.pointer = { x: x + 5, y: y - 25 };
  b.clock.pass(400);
  assert.equal(pass(), true);
  b.quit();
});

test('picked up and dropped he stays where he lands, on a window or on the floor, and on another monitor', () => {
  const b = rig({ desktop: { displays: two } });
  b.settled();
  b.touch('grab');
  assert.equal(b.scene().held, true);
  assert.deepEqual(b.scene().rails.map((r) => r.y), [160]);
  assert.doesNotMatch(JSON.stringify(b.scene()), /winword|Private/);
  assert.match((b.request('Dance'), b.said()), /Let go of me/);
  b.touch('drop', { x: 300, y: 90 });
  b.touch('landed', { x: 300, y: 160 });
  assert.deepEqual([b.scene().x, b.scene().y, b.scene().held], [300, 160, undefined]);
  b.clock.pass(5000);
  assert.deepEqual([b.scene().x, b.scene().y], [300, 160]);
  b.touch('grab');
  b.touch('drop', { x: 1000, y: 500 });
  b.touch('landed', { x: 1000, y: 860 });
  assert.deepEqual([b.scene().x, b.scene().y], [1000, 860]);
  // Let go over the other monitor: he falls there.
  b.touch('grab');
  b.desk.pointer = { x: 1900, y: 200 };
  b.touch('drop', { x: 1410, y: 200 });
  b.clock.pass(50);
  const came = b.receive('play:scene').find((s) => s?.enter === 'fall');
  assert.equal(came.room, '2');
  assert.deepEqual(came.launch, { x: 460, y: 200 });
  // Whatever a page may send, he stays on the screen.
  for (const bad of [null, {}, { kind: 'landed', x: NaN, y: 'x' }, { kind: 'landed', x: 1e9, y: -1e9 }, { kind: 'nonsense' }]) b.ipc['play:touch'](bad);
  assert.ok(b.scene().x >= R && b.scene().x <= 1280 - R && b.scene().y <= 680);
  // A page that never tells where he landed does not leave him in the air.
  b.touch('grab');
  b.touch('drop', { x: 200, y: 200 });
  b.clock.pass(9000);
  assert.equal(b.scene().held, undefined);
  b.quit();
});

test('poked and stroked he answers, and after minutes alone he naps until somebody comes near', () => {
  const b = rig({ desktop: { windows: [] } });
  b.settled('sit on the taskbar');
  b.touch('pet');
  b.clock.pass(100);
  assert.equal(b.scene().state, 'happy');
  for (let i = 0; i < 4; i++) b.touch('grab'), b.touch('poke'), b.clock.pass(300);
  assert.match(b.scene().say.text, /What can I do for you/);
  b.desk.pointer = { x: 40, y: 40 };
  b.clock.pass(5 * 60e3);
  assert.equal(b.scene().state, 'off', 'asleep');
  const looks = b.desk.looks;
  b.clock.pass(60e3);
  assert.ok(b.desk.looks - looks < 260, `${b.desk.looks - looks} looks at the pointer in a minute of sleep`);
  b.desk.pointer = { x: b.scene().x + 60, y: 830 };
  b.clock.pass(800);
  assert.equal(b.scene().state, 'ready', 'awake');
  b.request('Sleep');
  b.clock.pass(100);
  assert.equal(b.scene().state, 'off');
  b.talk.emit('hearing', true);
  b.clock.pass(100);
  assert.equal(b.scene().state, 'hearing');
  b.quit();
});

test('what he answers stands in a bubble beside him, short; a question for permission stays in the bar', () => {
  const b = rig();
  b.settled('sit on the taskbar');
  b.talk.emit('caption', { kind: 'done', text: 'It is 7 PM in Tokyo.' });
  b.clock.pass(50);
  assert.equal(b.scene().say.text, 'It is 7 PM in Tokyo.');
  const { id } = b.scene().say;
  b.clock.pass(300);
  assert.equal(b.scene().say.id, id);
  b.talk.emit('caption', { kind: 'say', text: `The first sentence tells what it is about and that is enough here. ${'And there is much more of it. '.repeat(20)}` });
  b.clock.pass(50);
  assert.ok(b.scene().say.text.length <= 190 && /^The first.*\.$/.test(b.scene().say.text), b.scene().say.text);
  b.clock.pass(13000);
  assert.equal(b.scene().say, undefined);
  b.talk.emit('approval', { question: 'Send 400 dollars to somebody?' });
  b.clock.pass(50);
  assert.match(b.scene().say.text, /in my bar/);
  assert.doesNotMatch(JSON.stringify(b.sends), /400/);
  b.quit();
});

test('a job goes first: he works where it is done, says so to a wish for a trick, and may still be sent aside', () => {
  const b = rig();
  b.settled();
  b.talk.emit('state', { state: 'acting' });
  b.input.emit('click', { x: 610, y: 480 });
  b.clock.pass(60);
  assert.equal(b.scene().floating, true);
  b.request('Do a backflip');
  assert.match(b.said(), /finish helping you first/);
  assert.equal(trick(b), undefined);
  b.request('Get out of the way');
  over(b);
  assert.equal(b.scene().y, 860);
  b.clock.pass(1000);
  assert.equal(b.scene().y, 860, 'and he stays aside until it is done');
  assert.equal(b.scene().state, 'acting', 'still showing that he works');
  b.talk.emit('state', { state: 'ready' });
  b.clock.pass(200);
  b.request('Do a backflip');
  assert.equal(trick(b).name, 'flip');
  b.quit();
});

test('while they type he does nothing by himself, and stands nowhere on the words', () => {
  const b = rig({ desktop: { windows: [] } });
  b.settled();
  Object.assign(b.desk, { idle: 300, caret: { x: b.scene().x, y: 830, w: 2, h: 20 } });
  const was = b.scene().x;
  b.clock.pass(3000);
  const gone = b.scene().x, moves = b.receive('play:scene').length;
  assert.ok(Math.abs(gone - was) > 100, 'a hop to the side');
  b.clock.pass(60000);
  assert.equal(b.scene().x, gone);
  assert.equal(b.receive('play:scene').length, moves, 'nothing moves beside the text');
  b.desk.idle = 60000;
  b.clock.pass(60000);
  assert.ok(b.receive('play:scene').length > moves, 'afterwards he is lively again');
  b.quit();
});

test('left alone he does something small now and then, less and less often', () => {
  const b = rig({ desktop: { pointer: { x: 20, y: 20 } }, dice: 0.3 });
  b.settled();
  const seen = () => new Set(b.receive('play:scene').map((s) => s?.trick?.id).filter(Boolean)).size;
  const begun = seen();
  b.clock.pass(60e3);
  const first = seen() - begun;
  b.request('Wave'); // somebody is there
  b.clock.pass(3 * 60e3);
  const middle = seen();
  b.clock.pass(60e3);
  assert.ok(first >= 4, `${first} in the first minute`);
  assert.ok(seen() - middle < first, `${seen() - middle} in the fifth`);
  b.request('Calm down');
  b.clock.pass(2000);
  const calm = seen();
  b.clock.pass(60e3);
  assert.equal(seen(), calm, 'calm is calm');
  b.quit();
});

test('home he goes with a wave and a leap into his bar; asked out again on the way he turns round', () => {
  const b = rig();
  b.ctx.windows().island.getBounds = () => ({ x: 540, y: 0, width: 360, height: 150 });
  b.settled();
  b.request('Go home');
  assert.deepEqual(how(b), ['sway', 'leap']);
  assert.ok(show.total(trick(b).steps) <= 1600);
  assert.deepEqual([trick(b).steps.at(-1).x, trick(b).steps.at(-1).y], [720, 64], 'where his face is in the bar');
  assert.equal(b.api.view().active, false);
  b.request('Come out');
  assert.deepEqual([b.made.length, b.made[0].destroyed, b.api.view().active], [2, true, true]);
  b.ready();
  b.clock.pass(3000);
  assert.equal(b.api.view().visible, true);
  b.quit();
  assert.equal(b.clock.count(), 0);
});

test('a press on the button in his window brings him out, for that is as direct as it gets', () => {
  const b = rig();
  assert.equal(b.page.out().active, true);
  b.ready();
  b.clock.pass(5);
  assert.equal(b.api.view().visible, true);
  assert.equal(b.page.out().active, true);
  assert.equal(b.made.length, 1);
  b.clock.pass(15000);
  // The examples on that page
  b.page.say('Dance for me');
  assert.equal(trick(b).name, 'dance');
  for (const other of ['open Word', 'delete my files', '', null, { text: 'Come out' }]) assert.equal(b.page.say(other).active, true, 'and nothing but them');
  assert.equal(b.page.home().active, false);
  b.clock.pass(3000);
  b.page.say('Come out and jump around');
  assert.equal(b.page.view().active, true);
  b.quit();
});

test('edges to look out from are real edges, and words under him are told from words beside him', () => {
  const m = { id: 1, x: 0, y: 0, w: 1440, h: 900, work: { x: 0, y: 0, w: 1440, h: 860 } }, room = stage(m, [display(1, 0, 0, 1440, 900)]);
  const a = word({ frame: { x: 200, y: 200, w: 500, h: 400 } }), over_ = word({ id: 8, frame: { x: 600, y: 150, w: 500, h: 500 } });
  assert.deepEqual(corners(room, [a]).map((c) => [c.hide, c.at]), [['left', 700], ['right', 200]]);
  assert.deepEqual(corners(room, [over_, a]).filter((c) => c.id === a.id).map((c) => c.at), [200], 'not where another window lies');
  assert.deepEqual(corners(room, [word({ frame: { x: 0, y: 0, w: 1440, h: 860 } })]), []);
  const seat = floor(room, 700);
  assert.equal(onWords(room, seat, { x: 690, y: 820, w: 2, h: 18 }), true);
  assert.equal(onWords(room, seat, { x: 300, y: 820, w: 2, h: 18 }), false);
  assert.equal(onWords(room, seat, { x: 690, y: 300, w: 2, h: 18 }), false);
  assert.equal(onWords(room, seat, null), false);
  assert.ok(platforms(room, [a])[0].from >= 200 + R);
});

test('thrown he bounces off the walls, rolls out and always comes to rest on something', async () => {
  const { Toss } = await import('../src/renderer/play-flight.js');
  const room = { left: 0, right: 1440, top: 0, bottom: 860 }, rails = [{ from: 300, to: 700, y: 400 }];
  for (const v of [{ x: 0, y: 0 }, { x: 3000, y: -500 }, { x: -9000, y: 200 }, { x: 200, y: -4000 }, { x: 0, y: 5000 }]) {
    const t = new Toss({ x: 500, y: 200 }, v, room, rails);
    let n = 0;
    for (; !t.over && n < 240 * 10; n++) {
      t.step(1 / 240);
      assert.ok(t.x >= R && t.x <= 1440 - R && t.y >= 2 * R && t.y <= 860, `${t.x}, ${t.y}`);
    }
    assert.ok(t.over && n < 240 * 7.5, JSON.stringify(v));
    assert.ok(t.y === 860 || t.y === 400, `${t.y}`);
  }
  const dropped = new Toss({ x: 500, y: 200 }, { x: 0, y: 0 }, room, rails);
  while (!dropped.over) dropped.step(1 / 240);
  assert.equal(dropped.y, 400, 'caught by the title bar below him');
});
