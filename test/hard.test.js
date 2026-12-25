'use strict';
// Situations that used to cost a job its result: slips of the pen in a reply, replies without a command, buttons that do
// nothing, programs that take long to start, a busy clipboard, a window on another monitor.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { world } = require('./world');
const { parseLine, LineStream } = require('../src/main/parser');
const { assess } = require('../src/main/risk');
const { friendly } = require('../src/main/openai');
const { sort } = require('../src/main/outline');
const { times } = require('../src/main/packs/look-ahead');

const keys = (line) => parseLine(line).combos.map((c) => c.join('+')).join(' ');
const on = (r, start, screens) => {
  r.screen.look = async () => (await r.screen.grab()).look;
  return world(r, screens, { start, ms: 40 });
};
const run = async (r, text) => {
  r.agent.send(text);
  await r.idle();
};

test('keys written another way are the same keys, and never a letter typed by itself', () => {
  for (const [said, meant] of [
    ['key Ctrl + S', 'ctrl+s'], ['key ctrl-shift-t', 'ctrl+shift+t'], ['key Control+Enter', 'ctrl+enter'], ['key cmd+c', 'ctrl+c'], ['key page down', 'pagedown'], ['key arrow down', 'down'], ['key ctrl++', 'ctrl+plus'], ['key ctrl+-', 'ctrl+-'],
    ['key down 3', 'down down down'], ['key down x2', 'down down'], ['key tab*2 enter', 'tab tab enter'], ['key tab 5', 'tab 5'], ['key 1 2', '1 2'], ['key ctrl+a, then Delete', 'ctrl+a delete'], ['press F5', 'f5'],
  ]) assert.equal(keys(said), meant, said);
  assert.throws(() => parseLine('key +'));
  // It was "control+enter" to the check for sending, which knew only "ctrl+enter".
  assert.ok(assess(parseLine('key Control+Return'), { windowTitle: 'New message' }));
});

test('a line that can mean only one thing is taken for that', () => {
  assert.deepEqual(parseLine('click Save | Save as'), { op: 'press', names: ['Save', 'Save as'], how: 'click' });
  for (const l of ['click (100, 200) Save', 'click [100,200] Save', 'click x=100 y=200 Save']) assert.deepEqual([parseLine(l).x, parseLine(l).y, parseLine(l).label], [100, 200, 'Save'], l);
  for (const l of ['click here', 'click the button', 'click it']) assert.throws(() => parseLine(l), undefined, l);
  assert.deepEqual(parseLine('scroll down 4'), { op: 'scroll', x: null, y: null, amount: 4, horizontal: false });
  assert.deepEqual(parseLine('scroll 10 20 up 4'), { op: 'scroll', x: 10, y: 20, amount: -4, horizontal: false });
  assert.throws(() => parseLine('scroll 10 20'));
  assert.equal(parseLine('wait 2 seconds').ms, 2000);
  assert.deepEqual(parseLine('wait for Ready'), { op: 'until', names: ['Ready'] });
  assert.equal(parseLine('navigate to https://example.com').target, 'https://example.com');
  assert.throws(() => parseLine('go on with the text'));
});

test('a text that comes on lines of its own is written in full, and ends where the commands go on', () => {
  const cut = (text, n) => {
    const out = [], s = new LineStream((l) => out.push(l));
    for (let i = 0; i < text.length; i += n) s.push(text.slice(i, i + n));
    s.end();
    return out;
  };
  for (const n of [1, 9, 999]) {
    assert.deepEqual(cut('write # Plan\nWe meet.\n\n- Hall\n\ndone It is written.\n', n), ['write # Plan\\nWe meet.\\n\\n- Hall', 'done It is written.']);
    assert.deepEqual(cut('paste def f(x):\n    return x\nif y: z()\nexpect Saved', n), ['paste def f(x):\\n    return x\\nif y: z()', 'expect Saved']);
    assert.deepEqual(cut('write one\\n\nwrite two\nkey enter', n), ['write one\\n', 'write two', 'key enter']);
  }
  const out = [], s = new LineStream((l) => out.push(l));
  s.push('write a line\nkey ');
  assert.deepEqual(out, ['write a line'], 'the first word of the next line is enough to go ahead');
});

test('a click that did nothing is not called done, and one that did is not held up', async (t) => {
  const r = rig(t);
  on(r, 'form', { form: { title: 'Form', buttons: { Save: null } } });
  r.script.push({ text: 'press Save\ndone Saved it.\n' }, { text: 'done It would not save.\n' });
  await run(r, 'save this form');
  assert.deepEqual(r.captions, ['It would not save.']);
  assert.match(r.lastText(), /nothing on the screen has changed/);

  const live = rig(t);
  on(live, 'form', { form: { title: 'Form', buttons: { Save: 'saved' } }, saved: { title: 'Saved' } });
  live.script.push({ text: 'press Save\ndone Saved it.\n' });
  const from = Date.now();
  await run(live, 'save this form');
  assert.deepEqual([live.requests.length, live.captions], [1, ['Saved it.']]);
  assert.ok(Date.now() - from < 600);

  const silent = rig(t);
  on(silent, 'page', { page: { title: 'Page', buttons: { 'Copy link': null } } });
  silent.script.push({ text: 'press Copy link\ndone Copied.\n' });
  await run(silent, 'copy the link');
  assert.equal(silent.requests.length, 1, 'copying shows nothing');
});

test('a reply that is empty or only announces something does not end the job', async (t) => {
  for (const words of ['', 'Sure, I’ll save it now.', 'press Save\ndone Saved.']) {
    const r = rig(t);
    on(r, 'form', { form: { title: 'Form', buttons: { Save: 'saved' } }, saved: { title: 'Saved' } });
    const { create } = r.agent.socket;
    let first = true;
    r.agent.socket.create = (body, how) => {
      if (!first) return create.call(r.agent.socket, body, how);
      first = false;
      return Promise.resolve({ id: 'x', usage: {}, output: words ? [{ type: 'message', content: [{ text: words }] }] : [] });
    };
    r.script.push({ text: 'press Save\nexpect Saved\ndone Saved.\n' });
    await run(r, 'save this form');
    assert.deepEqual(r.captions, ['Saved.'], words);
  }
  // An answer in words is one, and three empty replies are enough.
  const r = rig(t);
  let n = 0;
  r.agent.socket.create = async () => (n++, { id: 'x', usage: {}, output: [] });
  await run(r, 'save this form');
  assert.equal(n, 3);
  assert.match(r.captions.at(-1), /try again\?$/);
});

test('a program that takes long to start is waited for, and not opened twice', async (t) => {
  const was = { ...times };
  t.after(() => Object.assign(times, was));
  Object.assign(times, { expect: 300, look: 100, start: 3000 });
  const r = rig(t), w = on(r, 'desk', { desk: { title: 'Desk', exe: 'explorer' }, app: { title: 'Untitled - Studio', exe: 'studio' } });
  r.apps.find = () => ({ name: 'Studio' });
  r.apps.launch = async () => void setTimeout(() => w.show('app'), 900);
  r.script.push({ text: 'open Studio\nexpect Studio\nkey ctrl+n\ndone It is open.\n' });
  await run(r, 'open studio and start a new picture');
  assert.deepEqual([r.requests.length, r.log, r.captions], [1, ['key ctrl+n'], ['It is open.']]);

  const gone = rig(t);
  on(gone, 'desk', { desk: { title: 'Desk', exe: 'explorer' } });
  gone.apps.find = () => ({ name: 'Studio' });
  gone.apps.launch = async () => {};
  gone.script.push({ text: 'open Studio\n' }, { text: 'done It does not start.\n' });
  await run(gone, 'open studio and start a new picture');
  assert.match(gone.lastText(), /rather than open it a second time/);
});

test('a button that is greyed out is said to be that', async (t) => {
  const r = rig(t);
  on(r, 'form', { form: { title: 'Form', buttons: {} } });
  const row = (name, x, off) => ({ name, type: 50000, x, y: 50, w: 60, h: 20, off });
  r.uia.outline = async (hwnd) => ({ hwnd, at: Date.now(), ...sort([row('Save', 50, true), row('Cancel', 150)]) });
  r.script.push({ text: 'press Save\ndone Saved.\n' }, { text: 'done The form wants a date first.\n' });
  await run(r, 'save this form');
  assert.match(r.lastText(), /greyed out/);
  assert.deepEqual(r.captions, ['The form wants a date first.']);
});

test('a busy clipboard is tried again, and what the user had copied is never pasted instead', async (t) => {
  for (const [busy, pasted] of [[2, 1], [99, 0]]) {
    const r = rig(t), { clipboard } = r.agent.clip;
    clipboard.held = { 'text/plain': 'my private note' };
    const { writeText } = clipboard;
    let n = 0;
    clipboard.writeText = async (text) => (++n > busy ? writeText(text) : undefined); // Windows says nothing when it does not work
    r.script.push({ text: 'paste hello there\ndone ok\n' });
    await run(r, 'put hello there in this box');
    assert.equal(r.pasted.length, pasted);
    assert.ok(r.pasted.every((p) => p['text/plain'] === 'hello there'));
  }
});

test('OpenAI says how long to wait, and he waits just that', async (t) => {
  assert.equal(friendly(429, 'rate_limit_exceeded', 'Rate limit reached. Please try again in 620ms.').after, 620);
  assert.equal(friendly(429, '', 'Please try again in 1.5s').after, 1500);
  assert.equal(friendly(429, '', 'Please try again in 6m0s').after, 360000);
  assert.equal(friendly(429, '', 'Slow down').after, undefined);
  const r = rig(t), { create } = r.agent.socket;
  let first = true;
  r.agent.socket.create = (body, how) => {
    if (!first) return create.call(r.agent.socket, body, how);
    first = false;
    return Promise.reject(friendly(429, '', 'Please try again in 100ms'));
  };
  const from = Date.now();
  await run(r, 'type hello');
  assert.deepEqual(r.captions, ['ok']);
  assert.ok(Date.now() - from < 1500);
});

test('he looks at the monitor that he has gone to, unless he chose another himself', async (t) => {
  const r = rig(t), looked = [];
  let at = '1';
  r.input.windows = [{ id: 1, title: 'Notes', front: true }, { id: 2, title: 'Budget', front: false }];
  r.agent.desk = { display: (id) => String(id), layout: () => '', on: () => '' };
  r.screen.turnTo = (id) => id !== at && ((at = id), looked.push(id), true);
  r.screen.use = (n) => (at = String(n));
  r.script.push({ text: 'focus Budget\n' }, { text: 'screen 1\n' }, { text: 'done ok\n' });
  await run(r, 'have a look at the figures in the budget and then at my notes');
  assert.deepEqual([looked, at], [['2'], '1']);
  assert.match(JSON.stringify(r.requests[1].input), /You now see monitor/);
});

test('a file that is there already is never replaced without asking', () => {
  const windowTitle = 'Confirm Save As';
  for (const cmd of [parseLine('press Yes'), parseLine('key alt+y')]) assert.match(assess(cmd.op === 'press' ? { op: 'click', label: 'Yes' } : cmd, { windowTitle }) || '', /Replace the file/);
  assert.equal(assess({ op: 'click', label: 'No' }, { windowTitle }), null);
  assert.equal(assess({ op: 'click', label: 'Yes' }, { windowTitle: 'Setup' }), null);
});

test('a clock that moves on beside the taskbar is no effect of a click, a tick in the window is', () => {
  const { moved } = require('../src/main/agent');
  const was = new Uint8Array(384 * 216), shot = { bounds: { x: 1920, y: 0, width: 1920, height: 1200 } }, area = { x: 2000, y: 40, w: 1000, h: 800 };
  const at = (n, x, y) => { const now = was.slice(); for (let i = 0; i < n; i++) now[Math.floor((y * 216) / 1200) * 384 + Math.floor((x - 1920) / 5) + i] = 90; return now; };
  assert.equal(moved(was, at(7, 3700, 1180), shot, area), false, 'the clock');
  assert.equal(moved(was, at(7, 2300, 300), shot, area), true, 'in the window');
  assert.equal(moved(was, at(200, 1920, 1180), shot, area), true, 'much elsewhere, such as a list that opens');
  assert.equal(moved(was, at(7, 3700, 1180), shot, null), true, 'nobody knows where the window is');
  assert.equal(moved(was, at(3, 2300, 300), shot, area), false);
});
