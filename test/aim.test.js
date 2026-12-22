'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { pretend, MENU } = require('./pretend-uia');
const { Uia } = require('../src/main/uia');
const { boxBy } = require('../src/main/packs/apps');
const { parseLine } = require('../src/main/parser');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, ITEM = 50007, RADIO = 50013, WORDS = 50020, GROUP = 50026, ROW = 50029, PAGE = 50030;
const el = (type, name, x, y, more = {}) => ({ name, type, x, y, w: 80, h: 24, ...more });

/**
 * The rig with a window full of things, and the real code all the way down to
 * a pretend UI Automation. `lag` is how long the program takes to get to each
 * click and key, which wait in one queue. `took` is how long Windows takes to answer.
 */
async function desk(t, things, options) {
  const r = rig(t, options), { uia, input } = r, { changed } = uia;
  Object.assign(pretend, { things, did: [], coarse: false, framework: 'Chrome', guess: 0, last: null });
  Object.defineProperty(r, 'things', { get: () => pretend.things, set: (list) => (pretend.things = list) });
  Object.assign(r, { lag: 0, took: {}, asked: {}, did: pretend.did });
  input.windows = [{ id: 1, title: 'App', exe: 'app', front: true }];
  input.injectedAt = 0;
  for (const k of Object.keys(uia)) delete uia[k];
  Object.setPrototypeOf(uia, Uia.prototype);
  Object.assign(uia, new Uia(), { changed, desk: { windowInfo: () => ({ x: 0, y: 0, width: 1000, height: 1000, scale: 1 }), exeOfWindow: () => 'app', popupsOver: () => (r.things.some((e) => e.front) ? [MENU] : []) } });
  for (const worker of [uia, uia.scout, uia.lister]) {
    let queue = Promise.resolve(); // each does one thing at a time
    worker.ready = true;
    worker.ask = (m, patience = 180) => {
      r.asked[m.kind] = (r.asked[m.kind] || 0) + 1;
      const ms = r.took[m.kind];
      const job = (queue = queue.then(() => ms && sleep(ms)).then(() => pretend.ask(m)));
      return ms ? Promise.race([job, sleep(patience).then(() => null)]) : job;
    };
  }

  let queue = Promise.resolve();
  const sent = (fn) => ((input.injectedAt = Date.now()), r.lag ? void (queue = queue.then(() => sleep(r.lag)).then(fn)) : fn());
  const active = () => r.things.find((e) => e.focused);
  const write = (s) => {
    const e = active();
    if (!e) return;
    e.value = (e.all ? '' : e.value || '') + (e.mangle ? e.mangle(s) : s);
    e.all = false;
    e.onType?.();
  };
  input.click = async (x, y, o = {}) => sent(() => {
    const e = pretend.at(x, y);
    r.log.push(`${o.count === 2 ? 'double' : o.button || 'left'} ${e?.name}`);
    let into = e;
    while (into?.in && !into.onClick && ![BUTTON, CHECK, LIST, EDIT].includes(into.type)) into = into.in;
    r.things.forEach((k) => (k.focused = k === into && [EDIT, LIST].includes(k.type)));
    if (into?.type === CHECK && !into.stubborn) into.toggle = into.toggle ? 0 : 1;
    into?.onClick?.();
  });
  const { combo } = input;
  input.combo = async (k) => {
    await combo(k);
    const keys = k.join('+');
    sent(() => {
      const e = active();
      if (keys === 'ctrl+a' && e) (e.all = true), e.onSelect?.();
      if (keys === 'delete' && e?.all) e.value = '';
      if (keys === 'ctrl+v') write(r.pasted.at(-1)['text/plain']);
    });
  };
  input.type = async (s) => (r.log.push(`type ${s}`), sent(() => write(s)));
  const { grab } = r.agent.screen;
  r.agent.screen.grab = async () => ({ ...(await grab()), bounds: { x: 0, y: 0, width: 1000, height: 500 } });
  await r.talk.start();
  /** Runs commands as the model would write them, after it was given the list. */
  r.run = async (...lines) => {
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.talk.submit('please do it');
    await sleep(30);
    for (let i = 0; i < 400 && r.agent.running && !r.agent.approval; i++) await sleep(5);
    if (!r.agent.approval) await r.idle();
    return JSON.stringify(r.requests.at(-1).input);
  };
  /** The same, saying yes to every question. Returns the questions. */
  r.runAndAgree = async (...lines) => {
    const before = r.questions.length, agree = () => setTimeout(() => r.agent.answer(true), 5);
    r.talk.on('approval', (a) => a && agree());
    r.script.push({ text: `${lines.join('\n')}\n` }, { text: 'done ok\n' });
    r.talk.submit('please do it');
    await sleep(30);
    await r.idle();
    return r.questions.slice(before).map((q) => q.question);
  };
  r.number = async () => (await uia.outline(1)).text({ w: 1000, h: 1000, bounds: { x: 0, y: 0, width: 1000, height: 1000 } });
  return r;
}

test('a number and a near name are understood as commands', () => {
  assert.deepEqual(parseLine('press #14'), { op: 'press', id: 14, names: ['#14'], bare: false });
  assert.equal(parseLine('click #14').id, 14);
  assert.equal(parseLine('right #3').how, 'right');
  assert.equal(parseLine('click 14 20 label').x, 14);
  assert.deepEqual(parseLine('set "Time: from": 9:00'), { op: 'set', names: ['Time: from'], text: '9:00', enter: false });
  assert.deepEqual(parseLine('set Search: cats\\n'), { op: 'set', names: ['Search'], text: 'cats', enter: true });
  assert.throws(() => parseLine('set nothing'));
});

test('an item is pressed by its number, without another look when nothing has changed', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Back', 50, 50), el(BUTTON, 'Next', 200, 50)]);
  await r.number();
  await r.run('press #2');
  assert.deepEqual(r.log, ['left Next']);
  assert.equal(r.asked.outline, 1);
});

test('a number follows its row, and is refused when that is no longer certain', async (t) => {
  const row = (name, y) => [el(ROW, name, 300, y, { w: 400 }), el(BUTTON, 'Star it', 600, y)];
  const r = await desk(t, [...row('Anna', 100), ...row('Tom', 140), ...row('Zoe', 180)]);
  await r.number(); // 1 Anna, 2 her button, 3 Tom, 4 his button ...
  const zoe = r.things.slice(4);
  r.things = [...row('Tom', 100), ...row('Zoe', 140)]; // Anna's went, so the rest moved up
  r.input.injectedAt = Date.now() + 5;
  r.uia.nameAt = async () => '';
  await r.run('press #4');
  assert.deepEqual(r.log, ['left Star it']);
  assert.equal((await r.uia.at(600, 100)).name, 'Star it');
  // Now for one whose row is gone. Another button stands in the same place.
  await r.number();
  r.things = row('Eve', 100).concat(row('Zoe', 140));
  r.input.injectedAt = Date.now() + 5;
  const told = await r.run('press #2');
  assert.match(told, /has gone or moved/);
  assert.equal(r.log.length, 1);
  assert.ok(zoe);
});

test('a near name is pressed when there is only one, and the model is told', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Next page', 50, 50), el(BUTTON, 'Help', 200, 50)]);
  const told = await r.run('press next');
  assert.deepEqual(r.log, ['left Next page']);
  assert.match(told, /closest to/);
});

test('when several fit, their numbers are told and can be used at once', async (t) => {
  const r = await desk(t, [el(ROW, 'Anna', 300, 100, { w: 400 }), el(BUTTON, 'Edit', 600, 100), el(ROW, 'Tom', 300, 140, { w: 400 }), el(BUTTON, 'Edit', 600, 140)]);
  const told = await r.run('press Edit');
  assert.match(told, /2 things fit/);
  assert.match(told, /#4 Edit \(beside \\\\?"Tom/);
  assert.deepEqual(r.log, []);
  await r.run('press #4');
  assert.deepEqual(r.log, ['left Edit']);
});

test('what is not there is answered with what is', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Send later', 50, 50), el(BUTTON, 'Help', 200, 50)]);
  const told = await r.run('press Send message');
  assert.match(told, /nothing called .*Send message.* was found by name; there is #1 Send later/);
});

test('what is further down is scrolled to first', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Top', 50, 50), el(BUTTON, 'Imprint', 200, 5000, { away: true })]);
  await r.run('press Imprint');
  assert.deepEqual(r.did, ['scroll Imprint']);
  assert.deepEqual(r.log, ['left Imprint']);
});

test('what is covered is pressed without the mouse, but never without asking first', async (t) => {
  const bubble = () => el(BUTTON, 'Chat with us', 215, 60, { w: 120, h: 40 });
  const r = await desk(t, [el(BUTTON, 'Next', 200, 50), bubble()]);
  const told = await r.run('press Next');
  assert.deepEqual(r.log, []);
  assert.deepEqual(r.did, ['invoke Next']);
  assert.match(told, /Next.* lies under .*Chat with us/);

  const s = await desk(t, [el(BUTTON, 'Send', 200, 50), bubble()]);
  s.script.push({ text: 'press Send\n' }, { text: 'done ok\n' });
  s.talk.submit('please do it');
  for (let i = 0; i < 200 && !s.questions.length; i++) await sleep(5);
  assert.match(s.questions[0].question, /Send/);
  assert.deepEqual(s.did, []);
  s.agent.answer(false);
  await s.idle();
  assert.deepEqual([s.did, s.log], [[], []]);

  const u = await desk(t, [el(BUTTON, 'Next', 200, 50, { invokes: false }), bubble()]);
  assert.match(await u.run('press Next'), /covered by .*Chat with us/);
  assert.deepEqual(u.log, []);
});

test('a cover is known by what it belongs to, however large or small it is', async (t) => {
  const page = el(PAGE, 'Shop', 500, 500, { w: 1000, h: 1000 });
  // A layer of the same size as the button, with its words inside the button's bounds.
  const layer = { w: 260, h: 44, in: page, mute: true };
  const r = await desk(t, [page, el(BUTTON, 'Hidden away', 200, 60, { ...layer, mute: false }), el(GROUP, '', 200, 60, layer), el(WORDS, 'Cookies cover this', 180, 60, { w: 180, h: 20, in: page })]);
  await r.run('press Hidden away');
  assert.deepEqual([r.log, r.did], [[], ['invoke Hidden away']]);
  // A banner that is larger than the button, with nothing of its own at that point.
  const s = await desk(t, [page, el(BUTTON, 'Continue', 200, 450, { w: 120, h: 40, in: page }), el(GROUP, 'Cookie banner', 500, 430, { w: 1000, h: 140, in: page })]);
  await s.run('press Continue');
  assert.deepEqual([s.log, s.did], [[], ['invoke Continue']]);
  // A layer without words: the browser then tells of the page that the button is in too.
  const u = await desk(t, [page, el(BUTTON, 'Continue', 200, 60, { in: page }), el(GROUP, '', 200, 60, layer)]);
  await u.run('press Continue');
  assert.deepEqual([u.log, u.did], [[], ['invoke Continue']]);
});

test('the first answer of a browser about a point is only a guess, and is not relied on', async (t) => {
  const page = el(PAGE, 'Shop', 500, 500, { w: 1000, h: 1000 });
  const button = (more) => {
    const b = el(BUTTON, 'Continue', 200, 450, { w: 200, h: 40, in: page, ...more });
    return [b, el(WORDS, 'Continue', 200, 450, { w: 180, h: 20, in: b })];
  };
  const banner = el(GROUP, 'Cookie banner', 500, 430, { w: 1000, h: 140, in: page });
  // By its place alone, the text in the button fits better than the banner on top of it.
  const r = await desk(t, [page, ...button(), banner]);
  pretend.guess = 15;
  await r.run('press Continue');
  assert.deepEqual([r.log, r.did], [[], ['invoke Continue']]);
  // The same for the part of a button that sticks out: another thing may lie on that.
  const wide = el(BUTTON, 'Checkout', 500, 200, { w: 400, h: 40, in: page }), chat = el(BUTTON, 'Chat', 500, 200, { in: page }), tip = el(GROUP, 'Tip', 348, 200, { in: page });
  const q = await desk(t, [page, wide, el(WORDS, 'Checkout', 500, 200, { w: 390, h: 20, in: wide }), chat, tip]);
  pretend.guess = 15;
  await q.runAndAgree('press Checkout');
  assert.deepEqual([q.log, q.did], [['left Checkout'], []]);
  // The browser remembers the text it was last asked about, but a banner has come up since.
  const s = await desk(t, [page, ...button({ onClick: () => s.things.push(banner) })]);
  pretend.guess = 15;
  await s.run('press Continue');
  await s.run('press Continue');
  assert.deepEqual([s.log, s.did], [['left Continue'], ['invoke Continue']]);
  // And the other way round: a bare button on top of some text is not covered by it.
  const article = el(GROUP, '', 500, 300, { w: 800, h: 400, in: page });
  const u = await desk(t, [page, article, el(WORDS, 'A long story', 500, 300, { w: 700, h: 300, in: article }), el(BUTTON, 'Next', 500, 300, { in: page })]);
  pretend.guess = 15;
  await u.run('press Next');
  assert.deepEqual([u.log, u.did], [['left Next'], []]);
  // Nor is it relied on for telling whether a click by position needs a yes.
  const v = await desk(t, [page, article, el(WORDS, 'A long story', 500, 300, { w: 700, h: 300, in: article }), el(BUTTON, 'Send', 500, 300, { in: page })]);
  pretend.guess = 15;
  assert.deepEqual(await v.runAndAgree('click 500 300'), ['Click “Send”?']);
  assert.deepEqual(v.log, ['left Send']);
});

test('a button is not covered by what is in it, nor by a program that does not look closely', async (t) => {
  const card = el(BUTTON, 'Upgrade to Pro', 300, 200, { w: 300, h: 120 }), inner = el(GROUP, '', 300, 200, { w: 200, h: 80, in: card });
  const r = await desk(t, [card, inner, el(WORDS, 'Only 5 a month', 300, 200, { w: 90, h: 20, in: inner })]);
  await r.run('press Upgrade to Pro');
  assert.deepEqual([r.log, r.did], [['left Only 5 a month'], []]);
  // Some older programs only ever tell of the whole window.
  const s = await desk(t, [el(BUTTON, 'Apply', 300, 200)]);
  Object.assign(pretend, { coarse: true, framework: 'Win32' });
  await s.run('press Apply');
  assert.deepEqual([s.log, s.did], [['left Apply'], []]);
});

test('the part that sticks out is clicked, and a covered box still gets the cursor', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Checkout', 300, 200, { w: 400 }), el(BUTTON, 'Chat', 300, 200)]);
  assert.match((await r.runAndAgree('press Checkout')).join(), /Checkout/);
  assert.deepEqual([r.log, r.did], [['left Checkout'], []]);
  const s = await desk(t, [el(EDIT, 'City', 300, 200, { value: '' }), el(GROUP, 'Tip of the day', 300, 200, { w: 90, h: 40 })]);
  await s.run('set City: Oslo');
  assert.equal(s.things[0].value, 'Oslo');
});

test('part of a name never presses the opposite or something else that starts the same', async (t) => {
  for (const [wish, there] of [['save', "Don't save"], ['send', 'Sender details'], ['subscribe', 'Unsubscribe'], ['allow', 'Do not allow']]) {
    // In view, and also when it is only found by the search through all of the window.
    for (const away of [false, true]) {
      const r = await desk(t, [el(BUTTON, there, 200, 50, { away }), el(BUTTON, 'Help', 300, 50)]);
      const told = await r.run(`press ${wish}`);
      assert.deepEqual([r.log, r.did], [[], []], `${wish} / ${there}`);
      assert.match(told, /nothing called/);
    }
  }
  const r = await desk(t, [el(BUTTON, 'Next page', 200, 5000, { away: true }), el(BUTTON, 'Help', 300, 50)]);
  assert.match(await r.run('press Next'), /Pressed .*Next page.*closest to/, 'a near name further down is told as such');
});

test('a whole name further down is better than a part of one in view, unless it cannot be reached', async (t) => {
  const things = () => [el(BUTTON, 'Print preview', 200, 50), el(BUTTON, 'Print', 200, 5000, { away: true })];
  const r = await desk(t, things());
  await r.run('press Print');
  assert.deepEqual(r.log, ['left Print']);
  const s = await desk(t, things());
  s.things[1].fixed = true;
  await s.run('press Print');
  assert.deepEqual(s.log, ['left Print preview']);
});

test('a window that is slow to list what is in it does not hold up a press', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Save', 200, 50), el(BUTTON, 'Close', 300, 50)]);
  Object.assign(r.took, { outline: 2000, named: 60 });
  r.uia.outline(1).catch(() => {}); // as when the user starts to speak
  await sleep(20);
  let at = performance.now();
  await r.run('press Save');
  assert.deepEqual(r.log, ['left Save']);
  assert.ok(performance.now() - at < 700, `${performance.now() - at} ms`);
  // From then on it is known to be slow.
  await sleep(120);
  at = performance.now();
  await r.run('press Close');
  assert.deepEqual(r.log, ['left Save', 'left Close']);
  assert.ok(performance.now() - at < 350, `${performance.now() - at} ms`);
  assert.ok(r.asked.outline <= 2);
});

test('waiting behind another list does not make a window count as slow', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Save', 200, 50)]), click = async () => ((r.input.injectedAt = Date.now()), await sleep(5));
  r.took.outline = 650; // not quick, but not slow either
  const first = r.uia.outline(1, { patience: 3000 });
  await sleep(30);
  await click();
  const second = r.uia.outline(1, { patience: 3000 });
  await sleep(480);
  assert.equal(r.uia.slow(1), true, 'the first one is taking long right now, so nobody waits for it');
  await click();
  r.uia.outline(1); // the one that has not begun yet will show what this click did
  assert.ok(await first);
  await sleep(20);
  assert.equal(r.uia.slow(1), false, 'the second has only just begun');
  assert.ok(await second);
  assert.equal(r.uia.heavy, null);
  assert.equal(r.asked.outline, 2);
  // One that takes too long does count, and stays so when the next one finds the worker being replaced.
  const { lister } = r.uia;
  lister.ask = async () => (lister.ready ? (await sleep(850), (lister.ready = false), null) : null);
  r.uia.outline(1, { patience: 3000 });
  await sleep(5);
  await click();
  assert.equal(await r.uia.outline(1, { patience: 3000 }), null);
  assert.equal(r.uia.slow(1), true);
});

test('a list that was begun before a click is not taken for how things are after it', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Next', 200, 50)]);
  // What is asked first is read at once and told late.
  const { ask } = r.uia.lister;
  r.uia.lister.ask = (m) => ask(m).then(async (found) => (await sleep(r.late || 0), found));
  r.late = 80;
  const before = r.uia.outline(1);
  await sleep(10);
  await r.input.click(200, 50);
  r.things = [el(BUTTON, 'Finish', 200, 50)];
  await sleep(5);
  r.late = 0;
  const after = r.uia.outline(1);
  assert.deepEqual((await before).items.map((i) => i.name), ['Next']);
  assert.deepEqual((await after).items.map((i) => i.name), ['Finish']);
  await sleep(100);
  assert.equal(r.uia.seen.items[0].name, 'Finish', 'nor does it replace the newer one when it comes in late');
});

test('a number without # is a name first, and never a guess', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Delete', 50, 80), el(BUTTON, 'Archive', 150, 80), el(BUTTON, 'Page 2', 400, 400), el(BUTTON, 'Page 3', 500, 400)]);
  await r.number();
  const told = await r.run('press 2');
  assert.deepEqual(r.log, []);
  assert.match(told, /#2 Archive, #3 Page 2; press the right one with #/);
  await r.run('press #3');
  assert.deepEqual(r.log, ['left Page 2']);
  await r.number();
  await r.run('press 1');
  assert.deepEqual(r.questions.map((q) => q.question), ['Click “Delete”?'], 'nothing else is called that, so it is number 1');
  r.agent.answer(false);
  await r.idle();
  // A list of another window says nothing about this one.
  const s = await desk(t, [el(BUTTON, 'Back', 50, 80), el(BUTTON, 'Next', 200, 80), el(BUTTON, 'Help', 300, 80)]);
  await s.number();
  s.input.windows = [{ id: 2, title: 'Calculator', exe: 'calculatorapp', front: true }];
  s.things = [el(BUTTON, 'Three', 100, 100), el(BUTTON, 'Two', 200, 100)];
  const bar = [];
  s.agent.on('state', (_state, label) => label && bar.push(label));
  await s.run('press 3');
  assert.deepEqual(s.log, ['left Three']);
  assert.ok(bar.includes('Pressing 3') && !bar.some((l) => /Help/.test(l)), `the bar said ${bar.join()}`);
});

test('the bar says what a number stands for', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Back', 50, 80), el(EDIT, 'City', 200, 80, { value: '' })]);
  await r.number();
  const bar = [];
  r.agent.on('state', (_state, label) => label && bar.push(label));
  await r.run('press 1', 'press #1', 'set #2: Oslo');
  assert.deepEqual(bar.filter((l) => /^(?:Pressing|Filling)/.test(l)), ['Pressing Back', 'Pressing Back', 'Filling in City']);
});

test('set fills in boxes by name, replaces what is there and checks it', async (t) => {
  const r = await desk(t, [el(EDIT, 'First name', 200, 50, { value: '' }), el(EDIT, 'E-mail address *', 200, 100, { value: 'old@x.com' }), el(EDIT, 'Phone', 200, 150, { value: '', mangle: (s) => `(${s.slice(0, 3)}) ${s.slice(3)}` })]);
  const told = await r.run('set first name: Sam', 'set email: sam@x.com', 'set Phone: 5551234');
  assert.deepEqual(r.things.map((e) => e.value), ['Sam', 'sam@x.com', '(555) 1234']);
  assert.ok(!r.log.slice(0, r.log.indexOf('type Sam')).includes('key ctrl+a'), 'an empty box needs no clearing');
  assert.doesNotMatch(told, /now reads/);
});

test('set says when a box did not take the text', async (t) => {
  const r = await desk(t, [el(EDIT, 'Amount', 200, 50, { value: '', mangle: () => '0' })]);
  assert.match(await r.run('set Amount: many'), /Amount.*now reads .*0.* Check it/);
});

test('set never types a password and never replaces a long text', async (t) => {
  const r = await desk(t, [el(EDIT, 'Password', 200, 50, { password: true }), el(EDIT, 'Message', 200, 100, { value: 'word '.repeat(100) })]);
  assert.match(await r.run('set Password: secret'), /password field/);
  assert.match(await r.run('set Message: hi'), /already holds a long text/);
  assert.ok(!r.log.some((l) => /^type|ctrl\+a/.test(l)), r.log.join());
});

test('set does not type when the cursor went somewhere else', async (t) => {
  const r = await desk(t, [el(EDIT, 'City', 200, 50, { value: '' }), el(EDIT, 'Notes', 200, 150, { value: 'mine' })]);
  const { click } = r.input;
  r.input.click = async (...a) => (await click(...a), r.things.forEach((e) => (e.focused = e.name === 'Notes')));
  r.uia.act = async () => '';
  assert.match(await r.run('set City: Paris'), /cursor did not go into/);
  assert.equal(r.things[1].value, 'mine');
});

test('set never types into the box that was clicked just before', async (t) => {
  const r = await desk(t, [el(EDIT, 'Email', 200, 50, { value: 'old@x.com', focused: true }), el(EDIT, 'Notes', 200, 150, { value: 'keep me' })]);
  r.lag = 25;
  await r.run('click 200 150 notes', 'set Email: sam@x.com');
  await sleep(200);
  assert.deepEqual(r.things.map((e) => e.value), ['sam@x.com', 'keep me']);
  // Nor where a key sent it that the program has not got to yet.
  const s = await desk(t, [el(EDIT, 'Email', 200, 50, { value: 'old@x.com', focused: true }), el(EDIT, 'Notes', 200, 150, { value: 'keep me' })]);
  s.lag = 25;
  const { combo } = s.input;
  s.input.combo = async (k) => (await combo(k), k[0] === 'tab' && setTimeout(() => s.things.forEach((e) => (e.focused = e.name === 'Notes')), 20));
  await s.run('key tab', 'set Email: sam@x.com');
  await sleep(200);
  assert.deepEqual(s.things.map((e) => e.value), ['sam@x.com', 'keep me']);
});

test('set stops when the cursor leaves the box, before or while it types', async (t) => {
  const leave = (r) => r.things.forEach((e) => (e.focused = e.name === 'Notes'));
  const things = () => [el(EDIT, 'Email', 200, 50, { value: 'old@x.com' }), el(EDIT, 'Notes', 200, 150, { value: 'keep me' })];
  const r = await desk(t, things());
  r.things[0].onSelect = () => leave(r);
  assert.match(await r.run('set Email: sam@x.com'), /cursor left .*Email.* before the text was in/);
  assert.deepEqual(r.things.map((e) => e.value), ['old@x.com', 'keep me']);
  const s = await desk(t, things());
  s.things[0].onType = () => (Object.assign(s.things[0], { value: 'sa' }), leave(s));
  assert.match(await s.run('set Email: sam@x.com', 'press Save'), /failed: the cursor left .*Email.* while typing/);
  // A box that hands on the cursor once it is full is fine.
  const u = await desk(t, things());
  u.things[0].onType = () => leave(u);
  assert.doesNotMatch(await u.run('set Email: sam@x.com'), /cursor left/);
  assert.equal(u.things[0].value, 'sam@x.com');
});

test('set scrolls to a box further down', async (t) => {
  const r = await desk(t, [el(EDIT, 'Name', 200, 50, { value: '' }), el(EDIT, 'Postcode', 200, 4000, { value: '', away: true })]);
  await r.run('set Postcode: 0150');
  assert.deepEqual(r.did, ['scroll Postcode']);
  assert.equal(r.things[1].value, '0150');
});

test('someone who approves everything is asked once for a box, and again before Enter', async (t) => {
  const r = await desk(t, [el(EDIT, 'City', 200, 50, { value: '' }), el(CHECK, 'News', 200, 90, { toggle: 0 })], { approval: 'always' });
  assert.deepEqual(await r.runAndAgree('set City: Paris', 'set News: on'), ['Filling in City with “Paris”?', 'Setting News to “on”?']);
  assert.deepEqual([r.things[0].value, r.things[1].toggle], ['Paris', 1]);
  assert.deepEqual(await r.runAndAgree('set City: Rome\\n', 'press News'), ['Filling in City with “Rome”?', 'Pressing enter?', 'Clicking News?']);
});

test('someone who approves everything sees what will be typed and where, but never a password', async (t) => {
  const r = await desk(t, [el(EDIT, 'Company name', 200, 50, { value: 'Old' }), el(EDIT, 'Password', 200, 90, { password: true }), el(EDIT, 'Notes', 200, 130, { value: '' })], { approval: 'always' });
  assert.deepEqual(await r.runAndAgree('set name: Acme', 'set Company name: '), ['Filling in Company name with “Acme”?', 'Emptying Company name?'], 'the box it goes into, not what the model called it');
  const [long] = await r.runAndAgree(`set Notes: ${'one two '.repeat(30)}`);
  assert.match(long, /^Filling in Notes with “one two one two .*…”\?$/);
  assert.ok(long.length < 120, `${long.length} letters`);
  assert.deepEqual(await r.runAndAgree('set Password: hunter2'), []);
  assert.deepEqual(await r.runAndAgree('write Dear Anna,\\nSee you', 'paste a, b', 'fill B2 Tea | 3'), ['Writing “Dear Anna, See you”?', 'Pasting “a, b”?', 'Filling in from B2 with “Tea | 3”?']);
  // By the time they answer they may have ticked it themselves, or things may have moved.
  const u = await desk(t, [el(CHECK, 'News', 200, 50, { toggle: 0 })], { approval: 'always' });
  u.talk.on('approval', (a) => a && (u.things[0].toggle = 1));
  await u.runAndAgree('set News: on');
  assert.deepEqual([u.things[0].toggle, u.log], [1, []]);
  const s = await desk(t, [el(EDIT, 'City', 200, 50, { value: '' }), el(EDIT, 'Street', 200, 300, { value: '' })], { approval: 'always' });
  s.talk.on('approval', (a) => a && s.things.forEach((e, i) => (e.y = [300, 50][i])));
  await s.runAndAgree('set City: Oslo');
  assert.deepEqual(s.things.map((e) => e.value), ['Oslo', '']);
});

test('a numbered text box is filled in right after the yes, without a whole new list', async (t) => {
  const r = await desk(t, [el(EDIT, 'City', 200, 50, { value: '' }), el(EDIT, 'Street', 200, 90, { value: '' })], { approval: 'always' });
  await r.run('list');
  const lists = r.asked.outline;
  await r.runAndAgree('set #1: Oslo');
  assert.deepEqual(r.things.map((e) => e.value), ['Oslo', '']);
  assert.equal(r.asked.outline, lists);
});

test('a second look into a browser counts the time the first one took', async () => {
  const uia = new Uia(), began = [];
  uia.at = async () => (began.push(Date.now()), await sleep(200), { name: 'Save', type: BUTTON, guess: true });
  await uia.lookAt(5, 5);
  assert.equal(began.length, 2);
  assert.ok(began[1] - began[0] < 235, `${began[1] - began[0]} ms`); // the first look, and none of the 40 on top
});

test('set works as well in a window that is slow to list what is in it', async (t) => {
  const slow = (r) => ((r.uia.heavy = { hwnd: 1, rest: 60000, until: Date.now() + 60000 }), r);
  const r = slow(await desk(t, [el(CHECK, 'News', 200, 50, { toggle: 0 }), el(CHECK, 'Gift', 200, 90, { toggle: 1 }), el(RADIO, 'Express', 200, 130, { selected: false }), el(EDIT, 'City', 200, 170, { value: '' })]));
  r.things[2].onClick = () => (r.things[2].selected = true);
  const told = await r.run('set News: on', 'set Gift: on', 'set Express: on', 'set City: Oslo');
  assert.deepEqual([r.things[0].toggle, r.things[1].toggle, r.things[2].selected, r.things[3].value], [1, 1, true, 'Oslo']);
  assert.match(told, /Gift.* was already on/);
  assert.doesNotMatch(told, /failed|may not/);
  assert.equal(r.asked.outline, undefined);
  // A box that hands on the cursor once it is full, a list that keeps its choice to itself, and a password.
  const s = slow(await desk(t, [el(EDIT, 'Code', 200, 50, { value: '' }), el(EDIT, 'Notes', 200, 90, { value: 'mine' }), el(EDIT, 'Password', 200, 130, { password: true })]));
  s.things[0].onType = () => s.things.forEach((e) => (e.focused = e.name === 'Notes'));
  assert.doesNotMatch(await s.run('set Code: 1234'), /cursor left/);
  assert.deepEqual(s.things.slice(0, 2).map((e) => e.value), ['1234', 'mine']);
  const before = s.log.length;
  assert.match(await s.run('set Password: hunter2'), /password field/);
  assert.equal(s.log.length, before, 'it is not even clicked');
});

test('a checkbox is never switched on a guess, and its new state is checked', async (t) => {
  const r = await desk(t, [el(CHECK, 'Remember me', 200, 50), el(RADIO, 'Express', 200, 90, { selected: true })]);
  assert.match(await r.run('set Remember me: on'), /does not tell whether it is on/);
  assert.match(await r.run('set Express: off'), /goes off when another one is chosen/);
  assert.deepEqual(r.log, []);
  const s = await desk(t, [el(CHECK, 'Newsletter', 200, 50, { toggle: 1, stubborn: true })]);
  assert.match(await s.run('set Newsletter: off'), /Newsletter.* may not be off now/);
  assert.deepEqual(s.log, ['left Newsletter']);
});

test('the state of a numbered checkbox is looked up again when something has happened since', async (t) => {
  const r = await desk(t, [el(CHECK, 'News', 200, 50, { toggle: 0 }), el(BUTTON, 'Help', 300, 50)]);
  await r.number();
  const told = await r.run('click 200 50 news', 'set #1: on');
  assert.deepEqual([r.things[0].toggle, r.log], [1, ['left News']]);
  assert.match(told, /News.* was already on/);
});

test('a choice that did not take is typed instead, and only choices at the box count', async (t) => {
  // The page has a "Germany" of its own, and the list of choices does nothing when clicked.
  const r = await desk(t, [el(ROW, 'Germany', 800, 100), el(LIST, 'Country', 200, 130, { value: 'France' })]);
  const box = r.things[1];
  box.onClick = () => r.things.length < 3 && r.things.push(el(ITEM, 'Germany', 200, 160, { front: true, onClick: () => ((r.things = r.things.slice(0, 2)), (box.focused = true)) }));
  box.onType = () => (box.onType = () => {});
  const told = await r.run('set Country: Germany');
  assert.equal(box.value, 'Germany');
  assert.ok(!r.log.slice(0, 1).includes('left Germany') && r.log.includes('type Germany'), r.log.join());
  assert.doesNotMatch(told, /may not have taken/);
});

test('a choice far down a long list is taken without the mouse, or typed while the list has the keyboard', async (t) => {
  // As in Chrome: once open, the keyboard is on a choice and no longer in the box.
  const years = (r, tells) => {
    const box = r.things[0], shut = (year) => ((box.value = year), (r.things = [box]), (box.focused = false));
    box.onClick = () => {
      box.focused = false;
      const mark = (year) => (r.things = r.things.filter((e) => e.focused === undefined || e === box).concat(el(ITEM, year, 200, 160, { front: true, focused: true, onClick: () => shut(year), onType: () => mark('2019') })));
      if (tells) r.things.push(el(ITEM, '2019', 200, 2400, { front: true, away: true, selected: false, onClick: () => shut('2019') }));
      mark('1950');
      r.shut = () => shut(r.things.at(-1).name);
    };
    const { combo } = r.input;
    r.input.combo = async (k) => { await combo(k); if (['tab', 'esc'].includes(k.join()) && r.shut) (k[0] === 'tab' ? r.shut() : shut('1950')), (r.shut = null); };
    return box;
  };
  const r = await desk(t, [el(LIST, 'Year', 200, 130, { value: '1950' })]), box = years(r, true);
  assert.doesNotMatch(await r.run('set Year: 2019'), /failed|may not/);
  assert.equal(box.value, '2019');
  assert.ok(r.did.includes('select 2019') && !r.log.some((l) => /type/.test(l)), r.log.join());
  // The same in a program that does not tell what is out of view.
  const s = await desk(t, [el(LIST, 'Year', 200, 130, { value: '1950' })]), shy = years(s, false);
  assert.doesNotMatch(await s.run('set Year: 2019'), /failed|may not/);
  assert.equal(shy.value, '2019');
  assert.ok(s.log.includes('type 2019') && !s.log.includes('ctrl+a'), s.log.join());
  // And one that is not there is not taken for another.
  const u = await desk(t, [el(LIST, 'Year', 200, 130, { value: '1950' })]), none = years(u, false);
  assert.match(await u.run('set Year: 1066'), /has no choice called .*1066/);
  assert.equal(none.value, '1950');
});

test('a drop-down that is right already is left alone', async (t) => {
  const r = await desk(t, [el(LIST, 'Country', 200, 130, { value: 'Germany' })]);
  assert.match(await r.run('set Country: germany'), /Country.* was .*germany.* already/i);
  assert.deepEqual(r.log, []);
});

test('set ticks checkboxes and picks from drop-downs', async (t) => {
  const r = await desk(t, [el(CHECK, 'Gift wrap', 200, 50, { toggle: 0 }), el(CHECK, 'News', 200, 90, { toggle: 1 }), el(LIST, 'Country', 200, 130, { value: 'France' })]);
  r.things[2].onClick = () => r.things.push(el(ITEM, 'Germany', 200, 160, { front: true, onClick: () => (r.things[2].value = 'Germany') }), el(ITEM, 'Spain', 200, 190, { front: true }));
  const told = await r.run('set gift wrap: on', 'set News: on', 'set Country: germany');
  assert.deepEqual([r.things[0].toggle, r.things[1].toggle, r.things[2].value], [1, 1, 'Germany']);
  assert.match(told, /News.* was already on/);
});

test('a box is found by the label next to it or above it', () => {
  const items = [el(EDIT, '', 300, 100, { w: 200 }), el(EDIT, '', 300, 200, { w: 200 })];
  assert.equal(boxBy(el(WORDS, 'Name', 120, 100), items), items[0]);
  assert.equal(boxBy(el(WORDS, 'Street', 240, 172), items), items[1]);
  assert.equal(boxBy(el(WORDS, 'Far away', 120, 500), items), null);
});

test('list tells what there is, and only what was asked for', async (t) => {
  const r = await desk(t, [el(BUTTON, 'Insert chart', 200, 50), el(BUTTON, 'Print', 400, 50)]);
  const said = () => JSON.stringify(r.requests.at(-1).input);
  await r.run('list');
  assert.match(said(), /1 Insert chart[^]*2 Print/);
  await r.run('list chart');
  assert.match(said(), /1 Insert chart/);
  assert.doesNotMatch(said(), /2 Print/);
});

test('typing follows a click on a text box as soon as the cursor is in it', async (t) => {
  const r = await desk(t, [el(EDIT, 'Search', 200, 50, { value: '' })]);
  const at = {};
  const { click, type } = r.input;
  r.input.click = async (...a) => (await click(...a), (at.click = performance.now()));
  r.input.type = async (s) => ((at.type ??= performance.now()), type(s));
  await r.run('click 200 50 search', 'type cats');
  assert.ok(at.type - at.click < 25, `${at.type - at.click} ms`);
  // A page that is slow to move the cursor is waited for.
  const s = await desk(t, [el(EDIT, 'Search', 200, 50, { value: '' })]);
  const old = s.input.click;
  s.input.click = async (...a) => (await old(...a), (s.things[0].focused = false), s.things.push(el(BUTTON, 'x', 900, 900, { focused: true })), setTimeout(() => ((s.things[0].focused = true), s.things.pop()), 120));
  await s.run('click 200 50 search', 'type cats');
  assert.equal(s.things[0].value, 'cats');
});

test('switching to the window that is in front already takes no time', async (t) => {
  const r = await desk(t, []);
  const at = performance.now();
  await r.agent.bring(1);
  assert.ok(performance.now() - at < 10);
  assert.ok(!r.log.includes('focus 1'));
});

test('switching windows goes on once something in the new one has the cursor', async (t) => {
  const r = await desk(t, [el(EDIT, 'Page', 300, 300, { focused: true })]);
  r.input.windows.push({ id: 2, title: 'Other', exe: 'other', front: false });
  r.input.windowInfo = () => ({ x: 0, y: 0, width: 1000, height: 500, scale: 1 });
  let at = performance.now();
  await r.agent.bring(2);
  // A timer on Windows takes at least 16 ms.
  assert.ok(performance.now() - at < (process.platform === 'win32' ? 100 : 45), `${performance.now() - at} ms`);
  r.things[0].type = 50032; // only the window itself, so far
  at = performance.now();
  await r.agent.bring(1);
  assert.ok(performance.now() - at >= 60);
});
