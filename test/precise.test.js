'use strict';
// Finding, clicking, typing and checking on awkward screens. The screens are in precise-world.js, which the bench counts as well.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cases, play, world } = require('./precise-world');
const { desk, el, KINDS } = require('./aim-rig');
const { split, choose, texted, mark } = require('../src/main/which');
const { meaning } = require('../src/main/looks');
const { stirred, harmless } = require('../src/main/again');
const { sort } = require('../src/main/outline');
const { BUTTON, EDIT, WORDS } = KINDS;
const LINK = 50005;

for (const group of [...new Set(cases.map((c) => c.group))]) {
  test(`right the first time: ${group}`, async (t) => {
    for (const c of cases.filter((k) => k.group === group)) {
      const r = await play(t, c);
      const what = `${c.name}: set off [${r.hits.join(', ')}], sent [${r.log.join(', ')}], told ${r.told}`;
      assert.ok(r.hit, what);
      assert.equal(r.needless, 0, `needless, ${what}`);
    }
  });
}

/** What stands around, the way Windows would list it, and `many` of one name in it. */
function around(name, things) {
  const all = sort(things, { box: { x: 0, y: 0, width: 1000, height: 1000, scale: 1 } });
  return { all, many: all.items.filter((r) => r.name === name) };
}
const row = (label, y, x = 100) => [el(WORDS, label, x, y, { w: 160, h: 20 }), el(BUTTON, 'Delete', x + 500, y)];

test('a name and the place where it stands are told apart, and a name that only sounds like that is left whole', () => {
  assert.deepEqual(split('Delete in the row of Invoice 3')[0], { what: 'Delete', where: 'Invoice 3' });
  assert.deepEqual(split('second Open'), [{ what: 'Open', nth: 2 }]);
  assert.deepEqual(split('Save under “Billing address”'), [{ what: 'Save', where: 'Billing address' }]);
  assert.deepEqual(split('Save'), []);
  for (const name of ['Log in with Google', 'Sign in on this device', 'Turn on notifications']) assert.deepEqual(split(name), [], name);
});

test('“First name” is not the first of all that have name in it, and “second result” is the second', async (t) => {
  const names = ['Full name', 'Company name', 'Result 1', 'Result 2', 'Result 3'];
  const r = await desk(t, names.map((n, i) => el(i < 2 ? EDIT : LINK, n, 300, 100 + i * 60, { w: 200, ...(i < 2 ? { value: '' } : {}) })));
  for (const name of ['First name', 'Last name']) assert.match(await r.run(`press ${name}`), /nothing called/, name);
  assert.deepEqual(r.log, []);
  await r.run('press second Result');
  assert.deepEqual(r.log, ['left Result 2']);
});

test('one of several is chosen by what the user has said, and never when that fits two of them', () => {
  const { all, many } = around('Delete', [row('Invoice 3', 200), row('Invoice 33', 240), row('Report', 280)].flat());
  const by = (wish) => choose({ wish }, 1, many, all);
  assert.equal(by('delete invoice 3 please').item.y, 200);
  assert.equal(by('delete invoice 33').item.y, 240);
  assert.equal(by('delete the report').item.y, 280);
  assert.equal(by('delete invoice 3 and the report'), null);
  assert.equal(by('delete it'), null);
  assert.equal(mark(many[1], many, texted(all)), 'beside “Invoice 33”');
});

test('two links to one address are one and the same, and two to different ones are not', () => {
  const links = (a, b) => around('Pricing', [el(LINK, 'Pricing', 100, 100, { url: a }), el(LINK, 'Pricing', 100, 800, { url: b })]);
  const same = links('https://a.example/p', 'https://a.example/p'), other = links('https://a.example/p', 'https://a.example/q');
  assert.equal(choose({}, 1, same.many, same.all).item.y, 100);
  assert.equal(choose({}, 1, other.many, other.all), null);
});

test('the question before something risky says which one of several it is about', async (t) => {
  const r = await desk(t, [row('Invoice 3', 200), row('Invoice 4', 240)].flat());
  assert.deepEqual(await r.runAndAgree('press Delete in Invoice 4'), ['Click “Delete” beside “Invoice 4”?']);
  assert.deepEqual(r.log, ['left Delete']);
});

test('the names of icons are known by what they show, and other names are not bent', () => {
  assert.ok(meaning('gear icon').test('settings'));
  assert.ok(meaning('trash can').test('delete'));
  assert.equal(meaning('gear shop'), null);
  assert.equal(meaning('delete'), null);
});

test('only what does no harm twice is pressed twice', () => {
  const p = (name, type = BUTTON, more = {}) => harmless({ hit: { name, type, ...more }, how: 'click', asked: false });
  for (const name of ['Filters', 'Details', 'Open menu']) assert.ok(p(name), name);
  for (const name of ['Close', 'Merge', 'Deploy', 'Tip', 'Raise', '7', '+', 'Backspace', 'End turn', 'Hinzufügen', 'Place order', 'Pay now', 'Add to basket', 'New', 'Insert row', 'Send', 'Delete', 'Submit', 'Post', 'Next', 'Play', 'Mute', 'Like', 'Zoom in', 'Download', '']) assert.ok(!p(name), name);
  assert.ok(!p('Bold', BUTTON, { on: true }), 'it would be switched back');
  assert.ok(p('Pricing', LINK));
  assert.ok(!p('Add to cart', LINK));
  assert.ok(!p('Close', LINK) && !p('Retweet', LINK));
  const file = (name, opens) => harmless({ hit: { name, type: KINDS.ITEM }, how: 'click', asked: false }, opens);
  assert.ok(file('Report.docx', true) && !file('Report.docx', false), 'a file that was only to be marked is not opened');
  assert.ok(!file('setup.exe', true), 'and a program is not started');
  assert.ok(!harmless({ hit: { name: 'Filters', type: BUTTON }, how: 'click', asked: true }), 'the user was asked about one press');
});

test('a press is not done again when nobody knows how it looked before, or when the picture shows another monitor', async (t) => {
  const panel = (x) => ({ things: [el(BUTTON, 'Filters', x, 300, { key: 'filters', does: (r) => (r.things.length > 1 ? r.things.pop() : r.add(el(WORDS, 'Colour', x, 600, { w: 300 }))) })] });
  const late = (r) => {
    const { screen } = r.agent, { look } = screen;
    screen.look = async () => (await new Promise((go) => setTimeout(go, 260)), look()); // by then it shows what came of it: a browser is asked up to three times before the button goes down, which takes 90
    return ['press Filters', 'expect Price'];
  };
  const slow = await play(t, { wish: 'the filters', lines: late, scene: () => panel(300), right: () => true });
  assert.deepEqual(slow.log, ['left Filters']);
  const away = await play(t, { wish: 'the filters', lines: ['press Filters', 'expect Price'], scene: () => panel(2500), right: () => true });
  assert.deepEqual(away.log, ['left Filters']);
});

test('a file that was marked is not opened because the next step finds nothing', async (t) => {
  const files = () => ({ things: [el(KINDS.ITEM, 'Report.docx', 300, 300, { w: 300, selected: false })] });
  const r = await play(t, { wish: 'delete the report', lines: ['press Report.docx', 'press Bin'], scene: files, right: () => true });
  assert.deepEqual(r.log, ['left Report.docx']);
});

test('as long as the wheel in the tab turns, nothing is pressed a second time, and what is on the new page is found', async (t) => {
  for (const last of ['expect Overview', 'press Read on', 'done Here they are.']) {
    let at = Infinity;
    const c = { wish: 'show the details', lines: ['press Details', last], scene: () => ({ things: [el(LINK, 'Details', 300, 300, { key: 'details', does: (r) => ((at = Date.now()), setTimeout(() => r.add(el(WORDS, 'Overview', 700, 600, { w: 900, h: 500 }), el(LINK, 'Read on', 700, 950, { key: 'on' })), 2300)) })] }) };
    const r = await world(t, c), { screen } = r.agent, { look } = screen;
    r.input.windows[0].exe = 'chrome';
    screen.look = async (how) => {
      const seen = await look(how);
      if (Date.now() < at + 2300) seen[3 * 384 + 20 + (Math.floor(Date.now() / 60) % 3)] = seen[4 * 384 + 20 + (Math.floor(Date.now() / 60) % 3)] = 90;
      return seen;
    };
    await r.run();
    assert.deepEqual(r.hits, last === 'press Read on' ? ['details', 'on'] : ['details'], last);
    if (/^done/.test(last)) assert.equal(r.requests.length, 1, 'and the model is not asked whether it did anything');
    else assert.doesNotMatch(r.told, /has not appeared|did not come up|was found by name/, last);
  }
});

test('a change under the pointer is no sign that something came of a press', () => {
  const was = Buffer.alloc(384 * 216, 100), now = Buffer.from(was), bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  for (let y = 58; y < 62; y++) for (let x = 78; x < 82; x++) now[y * 384 + x] = 180; // 400, 300
  assert.equal(stirred(was, now, bounds, { except: { x: 400, y: 300, w: 80, h: 24 } }), 0);
  assert.equal(stirred(was, now, bounds, {}), 16);
  assert.equal(stirred(was, null, bounds), Infinity);
});

test('what was typed is read back once and costs no more than that when it is right', async (t) => {
  const r = await desk(t, [el(EDIT, 'Title', 300, 300, { w: 300, value: 'Dear ' })]);
  const told = await r.run('click 300 300 Title', 'type Anna');
  assert.deepEqual([r.log, r.things[0].value], [['left Title', 'type Anna'], 'Dear Anna']);
  assert.doesNotMatch(told, /now reads|half way/);
});

test('a password and a long text are typed as ever', async (t) => {
  const r = await desk(t, [el(EDIT, 'Password', 300, 300, { w: 300, password: true, value: '' })]);
  await r.run('click 300 300 Password', 'type abc');
  assert.equal(r.log.filter((l) => /^type/.test(l)).length <= 1, true);
  const long = 'word '.repeat(90).trim(), s = await desk(t, [el(EDIT, 'Letter', 300, 300, { w: 300, h: 300, value: '' })]);
  await s.run('click 300 300 Letter', `type ${long}`);
  assert.deepEqual([s.log.length, s.things[0].value], [2, long]);
});

test('a box that will not take what is typed is told, and not typed at for ever', async (t) => {
  const r = await desk(t, [el(EDIT, 'Amount', 300, 300, { w: 300, value: '', mangle: (s) => s.replace(/\D/g, '') })]);
  const told = await r.run('click 300 300 Amount', 'type 12 euros');
  assert.match(told, /“Amount” now reads “12” and not what was typed/);
  assert.ok(r.log.filter((l) => /^type/.test(l)).length <= 3, r.log.join());
});

test('a box that hands on the cursor when it is full is left alone', async (t) => {
  const card = el(EDIT, 'Card number', 300, 100, { w: 300, value: '' }), until = el(EDIT, 'Expires', 300, 150, { w: 100, value: '' });
  card.onType = () => ((card.focused = false), (until.focused = true));
  const r = await desk(t, [card, until]);
  const told = await r.run('click 300 100 Card number', 'type 4242424242424242', 'type 1230');
  assert.deepEqual([card.value, until.value], ['4242424242424242', '1230']);
  assert.deepEqual(r.log, ['left Card number', 'type 4242424242424242', 'type 1230']);
  assert.doesNotMatch(told, /half way|now reads/);
});

test('a box that does not tell what is in it is typed into once, and not waited for the next time', async (t) => {
  const got = [], r = await desk(t, [el(EDIT, 'Document', 300, 100, { w: 300, h: 200, value: '', mangle: (s) => (got.push(s), '') })]);
  const told = await r.run('click 300 100 Document', 'type Dear Anna', 'type how are you');
  assert.deepEqual(got, ['Dear Anna', 'how are you']);
  assert.doesNotMatch(told, /now reads/);
});

test('a page that takes what is typed over into another box is not typed at twice', async (t) => {
  const fake = el(EDIT, 'Search the web', 300, 300, { w: 300, value: '' }), bar = el(EDIT, 'Address bar', 300, 20, { w: 500, value: '' });
  fake.onType = () => ((bar.value = fake.value), (fake.value = ''), (fake.focused = false), (bar.focused = true));
  const r = await desk(t, [fake, bar]);
  await r.run('click 300 300 Search the web', 'type cats\\n');
  assert.deepEqual([r.log, bar.value], [['left Search the web', 'type cats', 'key enter'], 'cats']);
});

test('Enter is not pressed when the cursor has gone and does not come back', async (t) => {
  const box = el(EDIT, 'Subject', 300, 100, { w: 300, value: '' }), other = el(EDIT, 'To', 300, 150, { w: 300, value: '' });
  box.onType = () => (box.focused = false);
  const r = await desk(t, [box, other]);
  box.mangle = (s) => ((r.things = [other]), s.slice(0, 2));
  const told = await r.run('click 300 100 Subject', 'type Hello there\\n');
  assert.ok(!r.log.includes('key enter'), r.log.join());
  assert.match(told, /the cursor left “Subject” while typing/);
});

/** Two forms with the same words, whose boxes have no names of their own, as in many older programs. */
const forms = () => [...[['Shipping address', 100], ['Billing address', 300]].flatMap(([title, y]) => [el(WORDS, title, 200, y, { w: 200, h: 24, heading: 2 }), el(WORDS, 'City:', 140, y + 40, { w: 60 }), el(EDIT, '', 300, y + 40, { w: 200, value: '' })])];

test('a box without a name is found by the words before it, also when they are there twice', async (t) => {
  const r = await desk(t, forms());
  const told = await r.run('set City in Billing address: Oslo');
  assert.deepEqual(r.things.filter((e) => e.type === EDIT).map((e) => e.value), ['', 'Oslo'], told);
  assert.doesNotMatch(await r.run('set City: Rome'), /Ran 1 command/);
  assert.deepEqual(r.things.filter((e) => e.type === EDIT).map((e) => e.value), ['', 'Oslo'], 'nobody knows which of the two');
});

test('a window that lies behind is worked by rows as well, and what is there several times is told apart', async (t) => {
  const r = await desk(t, [row('Invoice 3', 200), row('Invoice 4', 240)].flat().map((e) => (e.type === BUTTON ? { ...e, name: 'Details' } : e)));
  r.uia.quiet = true;
  r.input.windows.push({ id: 2, title: 'Ledger', exe: 'ledger' });
  let told = await r.run('inside Ledger | press Details');
  assert.match(told, /beside “Invoice 3”, beside “Invoice 4”/);
  assert.deepEqual(r.did, []);
  told = await r.run('inside Ledger | press Details in Invoice 4');
  assert.match(told, /Pressed ..Details.. beside “Invoice 4”/);
  assert.equal(r.did.length, 1);
});

test('suggestions that are in the picture only a moment after the letters are noticed all the same', async (t) => {
  const c = cases.find((k) => k.name === 'the first Enter only closes the suggestions'), r = await world(t, c), { screen } = r.agent, { look } = screen, seen = [];
  screen.look = async () => {
    seen.push({ at: Date.now(), now: await look() });
    return (seen.findLast((s) => s.at <= Date.now() - 70) || seen[0]).now;
  };
  await r.run();
  assert.deepEqual(r.hits, ['enter cats'], r.log.join());
});

test('on a slow PC the suggestions may show only after Enter, and the frame of the box as well: they are not taken for what was found', async (t) => {
  const c = cases.find((k) => k.name === 'the first Enter only closes the suggestions');
  let r;
  // The clock is the real one, so a machine that is busy with something else gets three goes.
  for (let go = 0; go < 3 && !r?.hits.length; go++) {
    r = await world(t, c);
    const { screen } = r.agent, { look } = screen, seen = [];
    screen.look = async () => {
      const now = Uint8Array.from(await look());
      if (seen.length) now.fill(77, 384 * 100, 384 * 100 + 90); // the frame has moved from the box before to this one
      seen.push({ at: Date.now(), now });
      const late = (seen.findLast((s) => s.at <= Date.now() - 170) || seen[0]).now;
      if (seen.length > 1) late.fill(77, 384 * 100, 384 * 100 + 90);
      return Uint8Array.from(late);
    };
    await r.run();
  }
  assert.deepEqual(r.hits, ['enter cats'], r.log.join());
});

test('the pointer coming to the page is no sign that the wheel did something', async (t) => {
  const page = el(KINDS.PAGE, 'Shop', 500, 500, { w: 1000, h: 1000, scrolls: 100 }), r = await desk(t, [page]);
  let there = false;
  r.uia.quiet = true;
  r.input.glide = async () => void (there = true);
  r.input.scroll = async () => void (there = true);
  r.agent.screen.look = async () => Buffer.alloc(384 * 216, 100).fill(there ? 200 : 100, 384 * 100, 384 * 100 + 60); // it is in the picture, and a button lights up under it
  assert.match(await r.run('scroll 500 250 5'), /at the end already/);
});

test('a picture that still shows the pointer halfway is no sign that the page moved', async (t) => {
  const page = el(KINDS.PAGE, 'Shop', 500, 500, { w: 1000, h: 1000, scrolls: 100 }), r = await desk(t, [page]);
  r.uia.quiet = true;
  let came = 0;
  r.input.glide = async () => void (came = Date.now());
  // For a moment after it has come the pointer is seen somewhere on its way, far from both ends of it.
  r.agent.screen.look = async () => Buffer.alloc(384 * 216, 100).fill(came && Date.now() - came < 25 ? 200 : 100, 384 * 180 + 300, 384 * 180 + 340);
  assert.match(await r.run('scroll 500 250 5'), /at the end already/);
});

test('a wheel that did nothing is noticed: the page goes on from the inside, or is said to be at its end', async (t) => {
  const page = el(KINDS.PAGE, 'Shop', 500, 500, { w: 1000, h: 1000, scrolls: 0 }), r = await desk(t, [page]);
  r.uia.quiet = true;
  Object.assign(r.agent.screen, { look: async () => Buffer.alloc(384 * 216, page.scrolls) });
  assert.match(await r.run('scroll 500 250 5'), /The wheel did nothing there/);
  assert.ok(page.scrolls > 0);
  page.scrolls = 100;
  assert.match(await r.run('scroll 500 250 5'), /at the end already/);
  r.input.scroll = async () => (page.scrolls -= 40);
  r.did.length = 0;
  assert.doesNotMatch(await r.run('scroll 500 250 up 5'), /already|did nothing there/);
  assert.deepEqual(r.did, [], 'it moved, so nothing else is needed');
});
