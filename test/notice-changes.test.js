'use strict';
// What changes while Bob thinks or works: they have pressed the next button already, or a box has come up that he knows nothing of.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, thing, sleep } = require('./notice-world');

const told = (d) => JSON.stringify(d.requests.at(-1).input.filter((i) => i.role !== 'developer'));
/** The model takes a moment for its first reply, and `meanwhile` happens. */
async function thinks(t, reply, open, meanwhile, options) {
  const d = await desk(t, options), pressed = [];
  d.pressedBy = pressed;
  open(d, (name, x, y, does) => thing('button', name, x, y, { does: (who) => { pressed.push(`${name} ${who}`); does?.(who); } }));
  const { create } = d.agent.socket;
  let first = true;
  d.agent.socket.create = (body, o) => {
    if (o.aside || !first) return create(body, o);
    first = false;
    return sleep(300).then(() => create(body, o));
  };
  d.talk.active = true;
  d.script.push({ text: reply }, { text: 'done ok\n' });
  d.agent.send('go through this form');
  await sleep(80);
  await meanwhile(d);
  await d.idle();
  return d;
}

test('they press Next while he thinks of pressing it: it is pressed once, and he goes on with what comes after', async (t) => {
  const d = await thinks(t, 'press Next\npress Agree\n', (w, button) => w.world.open(1, 'Form', { items: [button('Next', 100, 100), button('Agree', 300, 100)] }, { exe: 'form' }),
    (w) => w.person.click('Next', { takes: 0 }));
  assert.deepEqual(d.pressedBy, ['Next person', 'Agree bob']);
  assert.match(told(d), /pressed “Next” themselves/);
});

test('and one that they pressed before he looked counts as nothing', async (t) => {
  const d = await desk(t), pressed = [];
  d.world.open(1, 'Form', { items: [thing('button', 'Next', 100, 100, { does: (who) => pressed.push(who) })] }, { exe: 'form' });
  await d.person.click('Next', { takes: 0 });
  await sleep(60);
  d.talk.active = true;
  d.script.push({ text: 'press Next\n' }, { text: 'done ok\n' });
  d.agent.send('go on');
  await d.idle();
  assert.deepEqual(pressed, ['person', 'bob']);
});

test('they send it while he thinks: he does not even ask whether he shall', async (t) => {
  const d = await thinks(t, 'press Send\n', (w, button) => w.world.open(1, 'New message - Mail', { items: [button('Send', 100, 100, () => w.world.page(1, 'Inbox - Mail'))] }),
    (w) => w.person.click('Send', { takes: 0 }));
  assert.deepEqual(d.pressedBy, ['Send person']);
  assert.deepEqual(d.questions, []);
});

test('a Send that did nothing when they pressed the words in it is not taken for sent', async (t) => {
  let asked = false;
  const d = await thinks(t, 'press Send\n', (w, button) => w.world.open(1, 'New message - Mail', { items: [button('Send', 100, 100)] }), async (w) => {
    const { lookAt } = w.uia;
    w.uia.lookAt = async (x, y) => ({ ...(await lookAt(x, y)), type: 50020, w: 30, h: 14, buttonType: 50000 }); // as Windows tells of a word in a button
    w.agent.on('approval', ({ id }) => ((asked = true), w.agent.answer(false, 'no', id)));
    await w.person.click('Send', { takes: 0 });
  });
  assert.ok(asked, 'he asks, as ever');
  assert.ok(!d.captions.some((c) => /sent it yourself/.test(c)), d.captions.join(' | '));
});

test('a Send in another tab of the same window is not the one he means, and neither is the Delete of another row', async (t) => {
  const tab = await thinks(t, 'press Send\n', (w, button) => w.world.open(1, 'Letter to Dana - Mail', { items: [button('Send', 100, 100)] }), async (w) => {
    w.agent.on('approval', ({ id }) => w.agent.answer(false, 'no', id));
    w.world.page(1, 'Chat with Eve - Team', { items: [thing('button', 'Send', 300, 300, { does: () => w.world.page(1, 'Chat with Eve - Team', { items: [thing('field', 'Message', 300, 200)] }) })] });
    await w.person.click('Send', { takes: 0 });
    await sleep(150);
    w.world.page(1, 'Letter to Dana - Mail', { items: [thing('button', 'Send', 100, 100, { does: () => w.log.push('sent') })] });
  });
  assert.ok(!tab.captions.some((c) => /sent it yourself/.test(c)), tab.captions.join(' | '));
  assert.equal(tab.questions.length, 1, 'he asks about his own');
  const row = await thinks(t, 'press Delete\n', (w, button) => w.world.open(1, 'Files', { items: [button('Delete', 100, 100), button('Delete', 100, 400, () => w.world.page(1, 'Files', { items: [button('Delete', 100, 100)] }))] }), async (w) => {
    w.agent.on('approval', ({ id }) => w.agent.answer(false, 'no', id));
    const [, second] = w.input.windows[0].page.items;
    w.person.at(second.x, second.y);
    second.does('person');
  });
  assert.ok(!row.captions.some((c) => /deleted it yourself/.test(c)), row.captions.join(' | '));
});

test('an error has come up while he was thinking: he takes it in before he does anything else', async (t) => {
  const d = await thinks(t, 'type hello\npress Next\n', (w, button) => w.world.open(1, 'Form', { items: [button('Next', 100, 100)] }, { exe: 'form' }),
    (w) => w.world.box(1, 8, 'Form', { notes: [{ name: 'The file could not be saved. The disk is full.' }], items: [thing('button', 'OK', 420, 260)] }));
  assert.deepEqual(d.pressedBy, []);
  assert.ok(!d.log.some((l) => l.startsWith('type')), 'nothing was typed into it');
  assert.match(told(d), /A box has come up while you were thinking: <<<The file could not be saved/);
});

test('a box that his own step has opened is no surprise', async (t) => {
  const d = await thinks(t, 'press Options\npress Tick\n', (w, button) => w.world.open(1, 'Form', { items: [button('Options', 100, 100, () => w.world.box(1, 8, 'Options', { items: [button('Tick', 420, 260), button('OK', 420, 300)] }))] }, { exe: 'form' }), () => {});
  assert.deepEqual(d.pressedBy, ['Options bob', 'Tick bob']);
});

test('nobody listens to the mouse when nothing is going on, and nothing is left over from a job', async (t) => {
  const d = await thinks(t, 'press Next\n', (w, button) => w.world.open(1, 'Form', { items: [button('Next', 100, 100)] }, { exe: 'form' }), () => {});
  assert.equal(d.notice.hub.holds, 0);
  assert.equal(d.notice.eyes.lists.size, 0);
  const { lookAt } = d.world.asked;
  await d.person.click('Next', { takes: 0 });
  await sleep(60);
  assert.equal(d.world.asked.lookAt, lookAt);
});

test('he waits for the next page, and this one says that it did not work: he hears of it at once', async (t) => {
  const d = await desk(t);
  d.talk.active = true;
  d.world.open(1, 'Order', { notes: [{ name: 'Something went wrong with your last visit.' }], items: [thing('button', 'Next', 100, 100, { does: () => setTimeout(() => d.world.page(1, 'Order', { notes: [{ name: 'Something went wrong with your last visit.' }, { name: 'Please enter a valid postcode.' }] }), 300) })] });
  d.script.push({ text: 'press Next\nuntil Delivery | Shipping\n' }, { text: 'ask Which postcode?\n' });
  const at = Date.now();
  d.agent.send('go on');
  assert.ok(await d.until(() => d.requests.length === 2, 6000), 'before the 15 seconds are over');
  assert.ok(Date.now() - at < 5000);
  await d.idle();
  assert.match(told(d), /Please enter a valid postcode/);
});

test('a window that was noted as text is found by Windows all the same', (t) => {
  const { Input } = require('../src/main/input'), backend = require(process.platform === 'win32' ? '../src/main/input/win32' : '../src/main/input/linux');
  // What Windows does with anything that is not a number, see input/win32.js.
  const strict = (does) => (id) => {
    if (typeof id !== 'number') throw new TypeError(`Unexpected ${typeof id} value, expected number`);
    return does(id);
  };
  const went = [], fake = {
    titleOf: strict((id) => `Window ${id}`), popupsOver: strict((id) => [id + 1]), frame: strict(() => ({ x: 1, y: 2, w: 3, h: 4 })), sizable: strict(() => false),
    windowInfo: strict(() => ({ scale: 1 })), area: strict(() => ({ x: 0, y: 0, w: 9, h: 9 })), programOf: strict((id) => ({ pid: id, path: 'x' })),
    focusWindow: strict((id) => went.push(id)), closeWindow: strict((id) => went.push(-id)), foreground: () => 5, cursor: () => ({ x: 0, y: 0 }),
  };
  const real = Object.fromEntries(Object.keys(fake).map((k) => [k, backend[k]]));
  t.after(() => Object.assign(backend, real));
  Object.assign(backend, fake);
  const input = new Input();
  for (const id of [70, '70']) {
    assert.deepEqual([input.titleOf(id), input.popupsOver(id), input.isBox(id), input.programOf(id).pid, input.area(id).w, input.frame(id).w], ['Window 70', [71], true, 70, 9, 3], typeof id);
    input.focusWindow(id);
    input.closeWindow(id);
  }
  assert.deepEqual(went, [70, -70, 70, -70]);
});
