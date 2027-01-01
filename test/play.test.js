'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { rig, word, display } = require('./play-rig');
const { R, stage, floor, platforms, beside, gaze, Playground } = require('../src/main/play/stage');

test('cold start, page visits, other jobs, reminders and corrections have no authority to start play', async () => {
  const b = rig(), { talk, page, desk } = b;
  // His own window may send him out and home: those are its buttons. Opening the page does nothing.
  assert.deepEqual(Object.keys(page).sort(), ['home', 'out', 'say', 'view']);
  assert.equal(page.view().active, false);
  assert.equal(talk.play.match('go home'), null, 'ordinary navigation stays available');
  for (const text of [
    'Play', 'Play a game', 'Tell Sue to come out and play',
    '“come out and play”', '"come out and play"', 'never come out and play', 'come out and play tomorrow',
    'if I say come out and play', 'open come out and play', 'type come out and play', 'Reminder: come out and play',
    'play Come Out and Play by The Offspring', 'come out and play and open Edge',
    'go home page', 'please play music', 'what does come out and play mean?', '', null, {},
  ]) assert.equal(talk.play.match(text), null, String(text));
  for (const source of [undefined, null, true, {}, 'voice', 'task', 'job', 'typed ']) talk.play.match('come out and play').run(source);
  talk.skill.match('come out and play').run('typed'); // skill, retry or automation cannot pass credentials
  assert.equal(b.input.listenerCount('glide'), 1, 'only the existing Desk listener');
  assert.equal(b.input.listenerCount('click'), 0);
  b.talk.emit('state', { state: 'acting' });
  b.ipc['play:ready'](false);
  b.clock.pass(4 * 3600e3);
  assert.equal(page.home().active, false);
  assert.deepEqual([desk.reads, desk.looks, desk.scans, b.made.length, b.clock.count()], [0, 0, 0, 0, 0]);
});

test('the real Session routes only direct, complete text or speech before other handlers', async () => {
  const { Session } = require('../src/main/session');
  const b = rig(), submit = (text, about) => Session.prototype.submit.call(b.talk, text, about);
  // Use the same per-request boundaries as the real session. No queued work
  // owns these requests, so only the input source can authorize play.
  Object.assign(b.talk, {
    account: 0, requests: new (require('node:async_hooks').AsyncLocalStorage)(),
    jobs: { submitting: () => null }, notes: { open() {}, close() {} }, dispatch: Session.prototype.dispatch, accept: Session.prototype.accept,
    fromPreviousAccount: Session.prototype.fromPreviousAccount, localTask: Session.prototype.localTask,
  });
  b.talk.otherVoice = () => false;
  for (const options of [{}, { spoken: true }, { direct: 'typed', by: { id: 7 } }, { direct: 'spoken', whole: true }, { direct: 'typed', reviewed: true }, { heard: true, by: { id: 7 } }, { heard: true, reviewed: true }]) {
    await submit('Come out and play.', options);
    assert.equal(b.api.view().active, false);
  }
  await submit('Hey Bob, come out and play!', { direct: 'typed' });
  assert.equal(b.api.view().active, true);
  b.ready();
  await submit('Go home.', { direct: 'spoken', spoken: true, turn: {} });
  assert.equal(b.api.view().active, false);
  const turn = {};
  await submit('Could you please come out and play?', { direct: 'spoken', spoken: true, turn });
  assert.equal(turn.play, true);
  assert.equal(b.api.view().active, true);
  await submit('Go home.', { direct: 'typed' });
  // What the microphone heard just now is theirs too when a filler was cut off it, or when it is one of two wishes.
  await submit('come out of the taskbar', { spoken: true, turn: {} });
  assert.equal(b.api.view().active, true);
  await submit('Go home.', { direct: 'typed' });
  await submit('come out of the taskbar', { heard: true, whole: true });
  assert.equal(b.api.view().active, true);
  b.quit();
});

test('one of two wishes in a sentence reaches him, said or typed', async (t) => {
  for (const typed of [true, false]) {
    const r = require('./rig').rig(t), b = rig();
    t.after(b.quit);
    r.talk.play = b.talk.play;
    r.talk.use(b.talk.skill);
    await r.talk.start();
    if (typed) await r.talk.submit('Come out of the taskbar and mute the sound', { direct: 'typed' });
    else r.say('Come out of the taskbar and mute the sound.'), await new Promise((done) => setTimeout(done, 60));
    assert.equal(b.made.length, 1, typed ? 'typed' : 'spoken');
  }
});

test('a final spoken invitation and return through the speech pipeline stay entirely local', async (t) => {
  const r = require('./rig').rig(t), b = rig();
  r.talk.play = b.talk.play;
  r.talk.use(b.talk.skill);
  await r.talk.start();
  r.talk.onPartial('Come out and play', true);
  assert.equal(b.made.length, 0, 'even a confident partial is not permission');
  r.say('Come out and play.');
  assert.equal(b.made.length, 1);
  b.ready();
  r.say('Go home.');
  assert.equal(b.api.view().active, false);
  assert.deepEqual([r.requests, r.asides, r.log], [[], [], []]);
});

test('one protected, non-focusable, transparent window is shown inactive after readiness only', () => {
  const b = rig();
  b.request('PLEASE come  out and PLAY!', 'spoken');
  b.request();
  assert.equal(b.made.length, 1);
  const [win] = b.made;
  assert.equal(win.name, 'play');
  assert.deepEqual(win.options, { width: 1440, height: 899, x: 0, y: 0, show: false, transparent: true, focusable: false, frame: false, skipTaskbar: true, title: 'Bob at play' });
  assert.equal(win.visible, false);
  assert.deepEqual(b.receive('play:away'), []);
  assert.deepEqual(b.captions, [], 'nothing is promised yet');
  b.ready();
  assert.deepEqual(b.calls, [['pass', true], ['protected', true], ['top', true, 'floating'], ['top', true, 'screen-saver', 3], ['showInactive']]);
  assert.equal(b.desk.scans, 2, 'checked at invitation and before showing');
  assert.deepEqual([b.receive('play:away'), b.captions, b.api.view().visible], [[], [], false], 'open is not yet seen');
  b.clock.pass(2);
  assert.match(b.said(), /Here I come/);
  b.ipc['island:ready']();
  assert.deepEqual(b.receive('play:away'), [true, true]);
  assert.equal(b.request('go home please', 'typed'), true);
  assert.equal(b.api.view().active, false);
  assert.equal(b.desk.disposed, 1, 'nothing looks at the desktop on the way back');
  assert.equal(b.scene().trick.name, 'farewell');
  assert.deepEqual(b.receive('play:away'), [true, true], 'his face is in the bar only when he is back');
  b.clock.pass(1600);
  assert.deepEqual(b.receive('play:away'), [true, true, false]);
  assert.equal(win.destroyed, true);
  assert.equal(b.desk.disposed, 1);
  assert.equal(b.clock.count(), 0);
  assert.equal(rig().page.view().active, false, 'a new process has no saved invitation');
});

test('idle has no animation messages, pointer changes only his gaze, no screen data leaves the main process', () => {
  const b = rig({ desktop: { windows: [] } });
  b.settled('sit on the taskbar');
  const spot = b.scene(), sent = b.receive('play:scene').length;
  assert.equal(spot.y, 860);
  b.desk.scans = 0;
  b.clock.pass(120000);
  assert.equal(b.receive('play:scene').length, sent);
  assert.ok(b.desk.scans < 145, b.desk.scans);
  b.desk.pointer = { x: 1390, y: 740 };
  b.clock.pass(310);
  assert.equal(b.scene().x, spot.x);
  assert.ok(spot.look.x < 0 && b.scene().look.x > 0);
  assert.doesNotMatch(JSON.stringify(b.sends), /winword|Private note|foreground|pointer|frame|title/);
  b.page.home();
  b.clock.pass(2000);
  const before = { ...b.desk };
  b.clock.pass(3 * 3600e3);
  assert.deepEqual(b.desk, before);
});

test('he rides a title bar, falls vertically on a real close and stays long enough to laugh', () => {
  const b = rig();
  b.settled();
  assert.equal(b.scene().y, 160);
  assert.doesNotMatch(JSON.stringify(b.sends), /winword|Private note/);
  const was = b.scene().x;
  b.desk.windows[0].frame = { x: 177, y: 198, w: 680, h: 460 };
  b.clock.pass(140);
  assert.equal(b.scene().move, 'ride');
  assert.equal(b.scene().x, was + 37);
  b.desk.windows = [];
  b.clock.pass(140);
  assert.deepEqual([b.scene().x, b.scene().y, b.scene().move], [was + 37, 860, 'fall']);
  b.desk.windows = [word({ id: 8 })];
  b.clock.pass(3300);
  assert.equal(b.scene().y, 860);
  b.clock.pass(60000);
  assert.ok(b.receive('play:scene').slice(-20).some((s) => s.y === 160), 'and up on the next one some time');
  assert.equal(b.receive('play:scene').filter((s) => s.move === 'fall').length, 1);
  b.quit();
});

test('a minimized, obscured or temporarily missing window is not a close', () => {
  for (const mode of ['minimized', 'obscured', 'absent']) {
    const b = rig();
    b.settled();
    assert.equal(b.scene().y, 160);
    if (mode === 'minimized') b.desk.windows[0].minimized = true;
    if (mode === 'obscured') b.desk.windows.unshift(word({ id: 2, frame: { x: 0, y: 0, w: 1440, h: 860 } }));
    if (mode === 'absent') { b.desk.windows = []; b.desk.alive = true; }
    b.clock.pass(1050);
    assert.equal(b.scene().move, 'hop', mode);
    assert.equal(b.scene().y, 860);
    b.quit();
  }
});

test('platforms use exposed title bar segments in z order and leave room for controls and the face', () => {
  const b = rig(), s = stage(b.ctx.parts.desk.monitors.list()[0], b.desk.displays);
  const cover = word({ id: 6, frame: { x: 120, y: 0, w: 371, h: 240 } });
  const slots = platforms(s, [cover, word(), word({ id: 99, caption: false })]);
  assert.equal(slots.length, 1);
  assert.ok(slots[0].x >= 491 + R && slots[0].x < 820 - 115);
  assert.equal(platforms(s, [word({ frame: { x: 30, y: 55, w: 450, h: 150 } })]).length, 0);
  assert.equal(platforms(s, [word({ frame: { x: 30, y: 150, w: 77, h: 120 } })]).length, 0);
  const second = word({ id: 8, frame: { x: 860, y: 280, w: 553, h: 452 } });
  const ground = new Playground(), place = (now) => ground.place({ room: s, windows: [word(), second], now });
  assert.equal(place(0).kind, 'floor');
  assert.equal(place(2000).id, 7);
  assert.equal(place(25000).id, 8);
  assert.equal(place(50000).kind, 'floor');
});

test('negative origin, independent DPI and taskbar insets all stay local to the selected monitor', () => {
  const left = { ...display(8, -1536, -220, 1536, 864, 1.25), realX: -1920, realY: -220 };
  const b = rig({ desktop: {
    pointer: { x: -1810, y: 83 }, displays: [display(1, 0, 0, 1440, 900), left],
    windows: [word({ frame: { x: -1700, y: 30, w: 880, h: 550 } })],
  } });
  const m = b.ctx.parts.desk.monitors.list()[0], s = stage(m, b.desk.displays);
  assert.deepEqual(s.point({ x: -1820, y: -120 }), { x: 80, y: 80 });
  assert.deepEqual(s.bounds, { x: -1536, y: -220, width: 1536, height: 863 });
  assert.equal(s.bottom, 824);
  assert.equal(floor({ ...s, left: 40 }).x, 78);
  assert.equal(floor({ ...s, right: 1496 }).x, 1458);
  assert.ok(gaze(s, floor(s), { x: 1300, y: 3 }).x > 0);
  assert.equal(stage(null, []), null);
  b.settled();
  assert.equal(b.scene().room, '8');
  assert.equal(b.scene().y, 200);
  b.desk.pointer = { x: 1010, y: 484 };
  b.clock.pass(500);
  assert.equal(b.scene().room, '8', 'the pointer alone never drags him along');
  b.input.emit('glide', { x: 1330, y: 410 });
  b.clock.pass(28);
  assert.equal(b.scene().room, '1');
  assert.equal(b.scene().move, 'place');
  assert.ok(b.scene().x < 1280);
  assert.equal(b.made.length, 1);
  assert.equal(b.made[0].bounds.x, 0);
  b.quit();
});

test('a display is removed or its DPI changes without relying on a stale work area', () => {
  const b = rig();
  b.request();
  b.ready();
  b.desk.displays = [display(3, 0, 0, 1024, 600, 2)];
  b.screen.emit('display-removed');
  assert.equal(b.scene(), null);
  b.clock.pass(360);
  assert.equal(b.scene().room, '3');
  assert.equal(b.scene().y, 560);
  assert.equal(b.made[0].bounds.width, 1024);
  b.desk.displays = [];
  b.screen.emit('display-metrics-changed');
  b.clock.pass(400);
  assert.equal(b.api.view().visible, false);
  b.quit();
});

test('a title carried across the seam keeps him on that title, without a fall or a second window', () => {
  const b = rig({ desktop: { displays: [display(1, 0, 0, 1440, 900), { ...display(2, 1440, 0, 1280, 720, 1.5), realX: 1440 }] } });
  b.settled();
  b.desk.windows[0].frame = { x: 1510, y: 225, w: 810, h: 665 };
  b.clock.pass(140);
  assert.equal(b.scene().room, '2');
  assert.equal(b.scene().y, 150);
  assert.equal(b.scene().move, 'place');
  assert.equal(b.made.length, 1);
  b.quit();
});

test('split work follows Bob’s actual task, and only a game on his own monitor hides him', () => {
  const b = rig({ desktop: {
    displays: [display(1, 0, 0, 1440, 900), display(2, 1440, 0, 1280, 720)],
    windows: [word(), word({ id: 20, front: false, frame: { x: 1520, y: 170, w: 700, h: 365 } })],
  } });
  b.input.share = { active: true, home: 20 };
  b.input.listWindows = () => assert.fail('must not use a virtual foreground for game detection');
  b.request();
  b.ready();
  b.talk.emit('state', { state: 'acting' });
  b.clock.pass(50);
  assert.equal(b.scene().room, '2');
  assert.equal(b.scene().y, 170);
  Object.assign(b.desk.windows[0], { exe: 'example-game', frame: { x: 0, y: 0, w: 1440, h: 900 } });
  b.clock.pass(1200);
  assert.equal(b.api.view().visible, true, 'a game on the other monitor is no reason to go');
  Object.assign(b.desk.windows[1], { exe: 'example-game', frame: { x: 1440, y: 0, w: 1280, h: 720 } });
  b.clock.pass(1200);
  assert.equal(b.api.view().visible, false);
  assert.match(b.api.view().reason, /game/);
  b.quit();
});

test('real task, drawing, approval, speech and Doing events govern his place and mood', () => {
  const b = rig();
  b.request();
  b.ready();
  b.talk.emit('state', { state: 'acting' });
  b.talk.emit('jobs', { items: [{ state: 'background' }] });
  b.doing.emit('show', { name: 'write', at: 2, of: 3 });
  b.clock.pass(30);
  assert.deepEqual([b.scene().state, b.scene().doing.name, b.scene().parallel, b.scene().y], ['acting', 'write', true, 160]);
  b.input.emit('click', { x: 610, y: 480, label: 'secret label' });
  b.clock.pass(35);
  assert.ok(b.scene().x >= 700 && b.scene().y < 480);
  assert.doesNotMatch(JSON.stringify(b.scene()), /secret label/);
  b.talk.emit('draw', { x: 400, y: 200, shot: { displayId: 1, w: 720, h: 450 } });
  b.clock.pass(30);
  assert.equal(b.scene().x, 698);
  b.desk.speaking = true;
  b.talk.emit('hearing', true);
  b.clock.pass(30);
  assert.equal(b.scene().state, 'hearing');
  assert.equal(b.scene().speaking, true);
  b.talk.emit('approval', { question: 'sensitive text' });
  b.clock.pass(30);
  assert.equal(b.scene().state, 'asking');
  assert.doesNotMatch(JSON.stringify(b.scene()), /sensitive/);
  b.talk.emit('approval', null);
  b.talk.emit('hearing', false);
  b.talk.emit('state', { state: 'ready' });
  b.talk.emit('caption', { kind: 'done', text: 'task complete' });
  b.clock.pass(50);
  assert.equal(b.scene().state, 'happy');
  b.talk.emit('caption', { kind: 'error', text: 'problem' });
  b.clock.pass(150);
  assert.equal(b.scene().state, 'error');
  b.clock.pass(2100);
  assert.equal(b.scene().state, 'ready');
  b.quit();
});

test('task positions leave space on every edge, including portrait and very small displays', () => {
  for (const [width, height] of [[140, 162], [850, 1480], [2600, 1060]]) {
    const d = display(1, 0, 0, width, height);
    const s = stage({ id: 1, x: 0, y: 0, w: width, h: height, work: { x: 0, y: 0, w: width, h: height - 40 } }, [d]);
    for (const x of [-120, 0, width / 2, width, 9000]) for (const y of [-1000, 0, 50, height, 8000]) {
      const seat = beside(s, { x, y });
      assert.ok(seat.x >= R && seat.x <= width - R);
      assert.ok(seat.y >= 2 * R && seat.y <= s.bottom);
    }
  }
});

test('the finite arc rises and falls under gravity, lands, rebounds and settles exactly', async () => {
  const { flight } = await import(pathToFileURL(path.resolve(__dirname, '../src/renderer/play-flight.js')).href);
  const start = { x: 300, y: 150 }, ground = { x: 300, y: 850 };
  const drop = flight(start, ground, 'fall');
  assert.ok(drop.fall && drop.lands < drop.duration);
  assert.equal(drop.at(drop.lands / 2).y, 325);
  assert.equal(drop.at(drop.lands).y, 850);
  assert.ok(drop.at(drop.lands + 115).y < 850);
  assert.deepEqual(drop.at(drop.duration), { ...ground, tilt: 0, squash: 0, shadow: 1 });
  for (const mode of ['hop', 'ride', 'follow']) {
    const arc = flight(ground, { x: 1060, y: 87 }, mode);
    let top = 1000;
    for (let t = 0; t < arc.duration; t += 4) {
      const p = arc.at(t);
      top = Math.min(top, p.y);
      assert.ok(p.x >= 300 && p.x <= 1060 && p.y >= 70 && p.y <= 850.001);
      assert.ok(p.shadow >= 0 && p.shadow <= 1);
    }
    if (mode === 'hop') assert.ok(top < 87);
    assert.equal(arc.at(arc.duration).y, 87);
  }
});
