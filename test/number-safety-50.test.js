'use strict';
// Local skill dispatch and the real Run guard with a synthetic, mutable UIA tree.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Agent } = require('../src/main/agent');
const { Outline } = require('../src/main/outline');
const numbers = require('../src/main/parts/numbers');

function rig(t, run = true) {
  const state = { hwnd: 11, over: 11, pid: 42, title: run ? 'Run' : 'First tab', approved: true, mode: 'risky' };
  const button = { x: 450, y: 450, w: 90, h: 30, type: 50000, name: run ? 'OK' : 'Send', automationId: 'first' };
  const edit = { x: 450, y: 520, w: 250, h: 30, type: 50004, name: 'Open:', value: 'calc', runtime: 'field', focused: true, password: false };
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, use: (s) => { talk.skill = s; } });
  const done = [], asked = [], display = { bounds: { x: 0, y: 0, width: 900, height: 900 } };
  const input = {
    foreground: () => state.hwnd, pidOf: () => state.pid, foregroundTitle: () => state.title, foregroundExe: () => run ? 'explorer' : 'chrome',
    titleOf: () => state.title, windowAt: () => state.over, windowInfo: () => display.bounds, cursor: () => ({ x: 450, y: 450 }),
    click: async (x, y, opts) => {
      state.glide?.();
      await opts.sure();
      opts.signal.throwIfAborted();
      done.push(['click', x, y]);
      state.afterClick?.();
    },
    type: async (s) => done.push(['type', s]), button: (down) => done.push(['held', down]), press: (key) => done.push(['key', key]),
  };
  const uia = {
    outline: async () => new Outline([{ ...button }, { ...edit }]), focused: async () => state.focus || { ...edit },
    lookAt: async (x, y, target) => {
      const hit = y === 520 ? edit : button;
      if (hit === button) state.checkingButton?.();
      return { ...hit, mine: !target || (hit.type === target.type && hit.name === target.name && (!target.automationId || target.automationId === hit.automationId)) };
    },
  };
  const settings = { get: () => state.mode };
  const agent = {
    input, uia, settings, inFrontNow: () => String(state.hwnd), guardRunSubmit: Agent.prototype.guardRunSubmit,
    askApproval: async (question, options) => {
      assert.equal(options.local, true);
      asked.push(question);
      state.approving?.();
      return { yes: state.approved };
    },
    yieldToUser: async () => {},
  };
  const panel = numbers({
    talk, input, uia, settings, agent, onQuit: (fn) => t.after(fn), parts: {}, eyes: { current: () => display },
    screen: { getAllDisplays: () => [display] },
  });
  const say = async (text) => {
    const result = await talk.skill.match(text, { direct: 'typed' }).run();
    assert.ok(result, 'consume locally, including after denial or an uncertain input');
    return result.answer || '';
  };
  return { state, button, edit, talk, panel, say, done, asked };
}

test('numbers, grid and pointer all approve the live Run command once, including always mode', async (t) => {
  for (const [show, action] of [['show numbers', 'press 1'], ['show grid', 'click'], ['', 'click here']]) {
    const a = rig(t);
    a.state.mode = 'always';
    if (show) await a.say(show);
    await a.say(action);
    assert.deepEqual(a.asked, ['Run “calc”?'], action);
    assert.deepEqual(a.done, [['click', 450, 450]], action);
  }
});

test('an edit during the last button lookup invalidates even an approved Run command', async (t) => {
  const a = rig(t);
  await a.say('show numbers');
  a.state.approving = () => { a.state.checkingButton = () => { a.edit.value = 'something else'; }; };
  const message = await a.say('press 1');
  assert.deepEqual(a.asked, ['Run “calc”?']);
  assert.equal(a.edit.value, 'something else');
  assert.deepEqual(a.done, []);
  assert.match(message, /changed|could not be verified/);
});

test('no stale Run click after a denial, value change, new target, window, tab, stop or covering layer', async (t) => {
  for (const show of ['show numbers', 'show grid', '']) {
    for (const change of ['denied', 'command', 'control', 'title', 'pid', 'hwnd', 'over', 'stop']) {
      const a = rig(t);
      if (show) await a.say(show);
      a.state.approving = () => {
        if (change === 'denied') a.state.approved = false;
        else if (change === 'command') a.edit.value = 'something else';
        else if (change === 'control') a.button.automationId = 'replaced';
        else if (change === 'stop') a.talk.emit('stopped');
        else a.state[change] = 22;
      };
      const result = await a.talk.skill.match(show === 'show numbers' ? 'press 1' : 'click', { direct: 'typed' }).run();
      assert.equal(result.ok, false, 'a refused or failed action must stop dependent jobs');
      assert.ok(result.reason);
      assert.equal(a.asked.length, 1, change);
      assert.deepEqual(a.done, [], show + ' ' + change);
    }
  }
});

test('focus, type, hold and repeated clicks cannot activate Run OK', async (t) => {
  const a = rig(t);
  await a.say('show numbers');
  for (const command of ['focus 1', 'type hello in 1', 'double click 1', 'hold 1', 'hold down enter', 'hold the mouse button']) await a.say(command);
  assert.deepEqual([a.done, a.asked], [[], []]);
});

test('a tab change before selecting a number or while the pointer moves cancels the request', async (t) => {
  for (const when of ['before', 'glide', 'approval']) {
    const a = rig(t, false);
    await a.say('show numbers');
    const change = () => { a.state.title = 'Second tab'; };
    if (when === 'before') change();
    else if (when === 'glide') a.state.glide = change;
    else a.state.approving = change;
    assert.match(await a.say('press 1'), /changed/);
    assert.deepEqual(a.done, []);
  }
});

test('a queued pointer command cannot click in a new tab, and grid focus cannot become a click', async (t) => {
  const a = rig(t, false);
  const request = a.talk.skill.match('click here', { direct: 'spoken' });
  a.state.title = 'Second tab';
  assert.equal((await request.run()).ok, false);
  await a.say('show grid');
  assert.equal((await a.talk.skill.match('focus 1', { direct: 'spoken' }).run()).ok, false);
  assert.deepEqual([a.done, a.asked], [[], []]);
});

test('typing rechecks the focused field, and an uncertain click is never sent to the model', async (t) => {
  const a = rig(t, false);
  await a.say('show numbers');
  a.state.focus = { ...a.edit, password: true };
  await a.say('type hello in 2');
  assert.deepEqual(a.done, []);
  a.state.focus = null;
  await a.say('type hello in 2');
  assert.deepEqual(a.done, [['type', 'hello']]);
  a.state.afterClick = () => { throw new Error('uncertain'); };
  assert.match(await a.say('click here'), /verify/);
  assert.equal(a.done.length, 2);
});

test('approved numbered labels are transient and spoken only through local accessibility', async (t) => {
  for (const direct of ['typed', 'spoken']) {
    const a = rig(t, false), captions = [], ordinary = [];
    a.button.name = 'Delete private-name';
    a.talk.on('local-caption', (event) => captions.push(event));
    a.talk.on('caption', (event) => ordinary.push(event));
    await a.say('show numbers');
    const result = await a.talk.skill.match('press 1', { direct }).run();
    assert.deepEqual(result, { ok: true, local: true });
    assert.equal(a.asked.length, 1);
    assert.equal(captions.length, 1);
    assert.match(captions[0].text, /Delete private-name/);
    assert.equal(captions[0].read, direct === 'spoken');
    assert.deepEqual(ordinary, []);
    assert.doesNotMatch(JSON.stringify(result), /private-name/);
  }
});

test('a refused ordinary numbered or grid click and an out-of-range number return a failed result', async (t) => {
  for (const [show, action] of [['show grid', 'click'], ['show numbers', 'press 1'], ['show numbers', 'press 3']]) {
    const a = rig(t, false);
    a.state.approved = false;
    await a.say(show);
    const result = await a.talk.skill.match(action, { direct: 'spoken' }).run();
    assert.equal(result.ok, false);
    assert.equal(result.reason, result.answer);
    assert.deepEqual(a.done, []);
  }
});

test('on screens of different scales the taskbar is looked for where it is, and labels and small steps go by their own screen', async (t) => {
  // The first screen has a scale of 1, the second beside it one of 2: it begins at 1000 in dots and in Electron's units.
  const displays = [{ id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 }, scaleFactor: 1 }, { id: 2, bounds: { x: 1000, y: 0, width: 800, height: 600 }, scaleFactor: 2 }];
  const physical = { 1: { x: 0, y: 0, width: 1000, height: 800 }, 2: { x: 1000, y: 0, width: 1600, height: 1200 } };
  const toDip = (p) => (p.x < 1000 ? p : { x: 1000 + (p.x - 1000) / 2, y: p.y / 2 });
  const looked = [], glided = [], drawn = [], talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, use: (s) => { talk.skill = s; } });
  let cursor = { x: 1500, y: 600 };
  const input = {
    foreground: () => 11, pidOf: () => 1, foregroundTitle: () => 'Notes', foregroundExe: () => 'notes', titleOf: () => 'Notes', windowInfo: () => ({ x: 0, y: 0, width: 9, height: 9 }), cursor: () => cursor,
    windowAt: (x, y) => (looked.push([x, y]), x === 1800 && y === 1192 ? 77 : 11), area: () => ({ x: 0, y: 0, w: 9, h: 9 }), listWindows: () => [{ id: 11 }], glide: async (x, y) => glided.push([x, y]),
  };
  // One thing on the first screen reaches onto the second.
  const uia = { outline: async (id) => new Outline(id === 77 ? [{ type: 50000, name: 'Start', x: 1100, y: 1180, w: 80, h: 40 }] : [{ type: 50000, name: 'Wide', x: 900, y: 100, w: 400, h: 40 }]) };
  const settings = { get: () => undefined };
  numbers({ talk, input, uia, settings, toDip, onQuit: (fn) => t.after(fn), agent: { input, uia, settings, inFrontNow: () => '11' }, eyes: { current: () => displays[1], physicalBounds: (d) => physical[d.id] },
    parts: { signals: { show: (d, _kind, what) => drawn.push([d.id, what.labels.map((l) => l.x + l.w + 3)]), clear() {} } }, screen: { getAllDisplays: () => displays, getDisplayNearestPoint: (p) => displays[p.x < 1000 ? 0 : 1] } });
  const say = (s) => talk.skill.match(s, { direct: 'typed' }).run();
  await say('show numbers everywhere');
  assert.deepEqual(looked[0], [1800, 1192], 'the bottom of the second screen, in dots');
  assert.deepEqual(drawn, [[1, [700]], [2, [30]]], 'each number stands right beside its thing, on both screens');
  await say('move the mouse a bit left');
  cursor = { x: 500, y: 300 };
  await say('move the mouse a bit left');
  assert.equal(1500 - glided[0][0], 2 * (500 - glided[1][0]));
});
