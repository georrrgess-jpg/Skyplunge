'use strict';
// Exercise the desktop visit and the renderer’s actual motion paths with
// synthetic windows, a manual clock and no Electron or native input.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, display } = require('./play-rig');

const jump = 'Hey Bob, could you jump out of your bar?';
const sit = 'Sit on the taskbar';

test('only a complete direct invitation can launch a visit, and tricks require a visit', () => {
  const b = rig();
  for (const text of ['backflip', 'dance', 'bounce', 'jump around', 'roam around', '“sit on the taskbar”',
    'remind me to jump out of the bar', 'sit on the taskbar tomorrow', 'jump out of the bar and open a file']) {
    assert.equal(b.talk.play.match(text), null, text);
  }
  for (const text of [jump, sit]) {
    for (const source of [null, 'job', 'replay', 'voice']) b.request(text, source);
    b.talk.skill.match(text).run('typed');
  }
  assert.deepEqual([b.made.length, b.desk.reads, b.clock.count()], [0, 0, 0]);
  b.request(jump);
  b.ready();
  b.clock.pass(1500);
  for (const text of [sit, 'dance', 'do a backflip', 'bounce across the screen', 'go back to your bar']) {
    b.request(text, 'job');
    b.talk.skill.match(text).run('spoken');
  }
  assert.equal(b.scene().y, 160);
  assert.equal(b.scene().trick, undefined);
  assert.equal(b.api.view().visible, true);
  b.quit();
});

test('a final spoken invitation, trick and return stay local and partial speech never moves Bob', async (t) => {
  const r = require('./rig').rig(t), b = rig();
  t.after(b.quit);
  r.talk.play = b.talk.play;
  r.talk.use(b.talk.skill);
  await r.talk.start();
  r.talk.onPartial('Jump out of the bar', true);
  assert.equal(b.made.length, 0);
  r.say('Jump out of the bar.');
  assert.equal(b.made.length, 1);
  b.ready();
  r.talk.onPartial('Do a backflip', true);
  assert.equal(b.scene().trick, undefined);
  r.say('Do a backflip.');
  assert.equal(b.scene().trick.name, 'flip');
  r.say('Go back to your bar.');
  assert.equal(b.api.view().active, false);
  assert.deepEqual([r.requests, r.asides, r.log], [[], [], []]);
});

test('jump starts once at the real bar on this monitor, never a bar on another display', () => {
  for (const onLeft of [true, false]) {
    const left = { ...display(8, -1200, -150, 1200, 800, 1.5), realX: -1800, realY: -150 };
    const b = rig({ desktop: {
      pointer: { x: -400, y: 200 }, displays: [display(1, 0, 0, 1440, 900), left], windows: [],
    } });
    b.ctx.windows().island.getBounds = () => ({ x: onLeft ? -1000 : 100, y: 10, width: 360, height: 150 });
    b.request(jump);
    b.ready();
    const first = b.scene();
    assert.deepEqual(first.launch, onLeft ? { x: 380, y: 224 } : undefined);
    assert.equal(first.y, left.workArea.height);
    b.desk.pointer = { x: -1700, y: 20 };
    b.clock.pass(400);
    assert.equal(b.scene().launch, undefined);
    assert.deepEqual(b.receive('play:away'), [true]);
    b.quit();
    assert.equal(b.clock.count(), 0);
  }
});

test('sitting is persistent, roaming releases the seat and going home stops every timer', () => {
  const b = rig();
  b.request(sit);
  b.ready();
  b.clock.pass(75000);
  assert.equal(b.scene().y, 860);
  assert.equal(b.receive('play:scene').length, 1);
  b.request('Roam around');
  assert.equal(b.scene().y, 160);
  b.request('Sit on my task bar');
  assert.equal(b.scene().y, 860);
  b.request('Do a dance');
  b.clock.pass(25000);
  assert.equal(b.scene().y, 860);
  assert.equal(b.scene().trick, undefined);
  b.request('go home');
  assert.deepEqual(b.receive('play:away'), [true, false]);
  assert.equal(b.clock.count(), 0);
  assert.equal(b.made.length, 1);
});

test('each trick has a fresh identity and a finite lifetime even without pointer changes', () => {
  const b = rig();
  b.request(sit);
  b.ready();
  const ids = new Set();
  for (const [text, name] of [['Backflip', 'flip'], ['Do another back flip', 'flip'], ['Dance', 'dance'],
    ['Do a little dance', 'dance'], ['Bounce', 'bounce'], ['Jump around the screen', 'bounce']]) {
    assert.equal(b.request(text), true, text);
    const { trick } = b.scene();
    assert.equal(trick.name, name, text);
    assert.ok(!ids.has(trick.id));
    ids.add(trick.id);
    assert.ok(trick.left >= 30 && trick.right <= 1440 - 30 && trick.bottom === 860);
    b.clock.pass(1850);
    assert.equal(b.scene().trick.id, trick.id);
    b.clock.pass(750);
    assert.equal(b.scene().trick, undefined);
  }
  b.quit();
});

test('reduced motion suppresses the launch and tricks, and takes effect during a bounce', () => {
  for (const setting of ['system', 'renderer', 'settings']) {
    const b = rig({ desktop: { less: setting === 'system', setting: setting === 'settings' ? 'less' : 'auto' } });
    b.ctx.windows().island.getBounds = () => ({ x: 200, y: 0, width: 400 });
    b.request(jump);
    b.ready(setting === 'renderer');
    b.request('Do a backflip');
    assert.equal(b.scene().less, true);
    assert.equal(b.scene().launch, undefined);
    assert.equal(b.scene().trick, undefined);
    assert.match(b.captions.at(-1).text, /motion/i);
    b.quit();
  }
  const b = rig();
  b.request(sit);
  b.ready();
  b.request('Bounce');
  assert.equal(b.scene().trick.name, 'bounce');
  b.settings({ motion: 'less' });
  b.clock.pass(1);
  assert.equal(b.scene().trick, undefined);
  b.settings({ motion: 'auto' });
  b.clock.pass(1000);
  assert.equal(b.scene().trick, undefined);
  b.quit();
});

test('work, an approval or a sharing indicator interrupts a trick without replay', () => {
  for (const event of ['work', 'approval', 'sharing']) {
    const b = rig();
    b.request(sit);
    b.ready();
    b.request('Do a little dance');
    assert.equal(b.scene().trick.name, 'dance');
    if (event === 'work') b.talk.emit('state', { state: 'acting' });
    if (event === 'approval') b.talk.emit('approval', { question: 'Confirm?' });
    if (event === 'sharing') b.desk.reason = 'sharing';
    b.clock.pass(1000);
    if (event === 'sharing') assert.equal(b.scene(), null);
    b.request('Do a backflip');
    assert.equal(b.scene()?.trick, undefined, event);
    b.talk.emit('state', { state: 'ready' });
    b.talk.emit('approval', null);
    b.desk.reason = '';
    b.clock.pass(3500);
    assert.equal(b.api.view().visible, true);
    assert.equal(b.scene().trick, undefined);
    b.quit();
  }
});

test('a failed safety check during a trick never announces a successful move', () => {
  for (const field of ['unprotected', 'error']) {
    const b = rig();
    b.request(jump);
    b.ready();
    b.desk[field] = true;
    b.request('Do a backflip');
    assert.deepEqual([b.api.view().active, b.clock.count(), b.made[0].destroyed], [false, 0, true]);
    assert.doesNotMatch(b.captions.at(-1).text, /here goes/i);
    assert.ok(!b.receive('play:scene').some((s) => s?.trick));
  }
});

test('the renderer lands precisely after a full rotation, four dance beats or three bounces', async () => {
  const { performancePath, seated } = await import('../src/renderer/play-flight.js');
  for (const seat of [{ x: 90, y: 110 }, { x: 860, y: 700 }]) {
    const room = { left: 42, right: 878, bottom: 700 };
    for (const name of ['flip', 'dance', 'bounce']) {
      const path = performancePath(seat, seat, { ...room, name });
      assert.ok(path.duration > 0 && path.duration < 2200);
      assert.deepEqual(path.at(0), seated(seat));
      assert.deepEqual(path.at(path.duration), seated(seat));
      assert.deepEqual(path.at(path.duration + 500), seated(seat));
      const points = Array.from({ length: 240 }, (_, i) => path.at(path.duration * i / 240));
      for (const p of points) {
        assert.ok(Object.values(p).every(Number.isFinite));
        assert.ok(p.x >= room.left && p.x <= room.right && p.y >= 77 && p.y <= room.bottom + .001);
        assert.ok(p.shadow >= 0 && p.shadow <= 1 && Math.abs(p.squash) < .3);
      }
      if (name === 'flip') {
        assert.equal(Math.abs(points[120].tilt), Math.PI);
        assert.equal(Math.abs(points[230].tilt), 2 * Math.PI);
        assert.ok(points[120].y < seat.y);
      } else if (name === 'dance') {
        for (let beat = 0; beat < 4; beat++) {
          assert.equal(points[beat * 60].y, seat.y);
          assert.ok(points[beat * 60 + 30].y < seat.y);
        }
        assert.ok(points.some((p) => p.x < seat.x) && points.some((p) => p.x > seat.x));
      } else {
        assert.deepEqual(points[80], seated({ x: 460, y: 700 }));
        assert.deepEqual(points[160], seated({ x: seat.x > 460 ? room.left : room.right, y: 700 }));
      }
    }
  }
});
