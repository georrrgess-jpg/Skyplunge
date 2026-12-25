'use strict';
// Between a click and the next look: a page that is still on its way is waited for, as asking the model with the
// old one costs a turn. And nothing else is waited for longer than before.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');

const DOTS = 384 * 216;
/** Bob in a browser. The screen is one shade, and `b.show` changes it, and the title with it. */
function browser(t, title = 'Orders - Google Chrome') {
  const b = rig(t);
  let shade = 100;
  const look = () => new Uint8Array(DOTS).fill(shade);
  const seen = [];
  Object.assign(b.screen, {
    grab: async () => (seen.push(shade), { w: 1000, h: 500, screens: 1, index: 1, displayId: 1, bounds: { x: 0, y: 0, width: 1000, height: 500 }, dataUrl: 'data:', look: look(), plain: look() }),
    look: async () => look(),
    settle: async () => void (await sleep(5)),
    part: async () => 'data:',
  });
  b.input.windows = [{ id: 1, title, exe: 'chrome', front: true }];
  b.uia.buttons = { Next: { x: 10, y: 10, w: 20, h: 10, type: 50000 }, Mute: { x: 50, y: 10, w: 20, h: 10, type: 50000 } };
  b.show = (to, name) => {
    shade = to;
    if (name) b.input.windows = [{ id: 1, title: `${name} - Google Chrome`, exe: 'chrome', front: true }];
  };
  b.seen = seen;
  b.took = async (...replies) => {
    b.script.push(...replies.map((text) => ({ text })), { text: 'done Finished.\n' });
    await b.talk.submit('go through the orders for me and stop at the last one');
    const from = Date.now();
    await b.idle();
    return Date.now() - from;
  };
  return b;
}
const pressed = (b, fn, ms) => {
  const { click } = b.input;
  b.input.click = async (...a) => (setTimeout(fn, ms), click(...a));
};

test('a page that takes half a second to answer is waited for, instead of shown as it was', async (t) => {
  const b = browser(t);
  pressed(b, () => b.show(30), 500);
  await b.took('press Next\n');
  assert.equal(b.requests.length, 2);
  assert.equal(b.seen.at(-1), 30, 'the model gets the new page');
  assert.doesNotMatch(b.lastText(), /did nothing/);
});

test('once something has moved he does not wait any longer', async (t) => {
  const b = browser(t);
  pressed(b, () => b.show(30), 0);
  assert.ok((await b.took('press Next\n')) < 400);
});

test('a dead button is waited for once, and then said to have done nothing', async (t) => {
  const b = browser(t);
  const ms = await b.took('press Next\n');
  assert.ok(ms >= 900 && ms < 1900, `${ms}`);
  assert.match(b.lastText(), /exactly the same as before/);
});

test('what may well leave the screen as it is, is not waited for', async (t) => {
  for (const line of ['press Mute', 'key ctrl+c', 'scroll down 3']) {
    const b = browser(t);
    assert.ok((await b.took(`${line}\n`)) < 400, line);
  }
});

test('a page that only has its address for a title is waited for until it has a name', async (t) => {
  const b = browser(t);
  const { launch } = b.agent.browsers;
  b.agent.browsers.launch = async (...a) => {
    b.show(200, 'shop.example.com/cart');
    setTimeout(() => b.show(30, 'Your cart'), 400);
    return launch(...a);
  };
  b.screen.settle = async ({ quiet }) => void (await sleep(quiet >= 1000 ? 1000 : 5));
  await b.took('open https://shop.example.com/cart\n');
  assert.equal(b.seen.at(-1), 30);
  assert.ok(b.requests.length === 2);
});

test('"open it, done" does not wait for the page, and a file that is called like an address holds nobody up', async (t) => {
  const b = browser(t);
  b.agent.browsers.launch = async () => (b.show(200, 'shop.example.com'), { exe: 'chrome' });
  b.screen.settle = async ({ quiet }) => void (await sleep(quiet >= 1000 ? 1000 : 5));
  b.script.push({ text: 'open https://shop.example.com\ndone Here it is.\n' });
  const from = Date.now();
  await b.talk.submit('bring up that shop with the nice example things');
  await b.idle();
  assert.ok(Date.now() - from < 500, `${Date.now() - from}`);
  const c = browser(t, 'report.pdf - Google Chrome');
  c.screen.settle = b.screen.settle;
  pressed(c, () => c.show(30), 0);
  assert.ok((await c.took('press Next\n')) < 500);
});

test('a film beside a slow page is no answer to the click', async (t) => {
  const b = browser(t);
  let n = 0;
  const { look } = b.screen;
  // Without the film it is the page alone, see calmed() in still.js.
  b.screen.look = async ({ calm } = {}) => (calm ? look() : (await look()).fill(n++, 0, 9000));
  pressed(b, () => b.show(30), 500);
  await b.took('press Next\n');
  assert.equal(b.seen.at(-1), 30, 'the model gets the new page');
});

test('a link that lights up under the pointer is not the page that it leads to', async (t) => {
  const b = browser(t), dot = (x, y) => Math.floor((y / 500) * 216) * 384 + Math.floor((x / 1000) * 384);
  let at = 0, turn = 0;
  const light = (a) => {
    if (at && Date.now() - at < 700) a.fill(180, dot(480, 250), dot(520, 250)), a.fill(60 + 40 * (turn++ % 4), dot(20, 10), dot(30, 10));
    return a;
  };
  const { look } = b.screen, { click } = b.input;
  b.screen.look = async () => light(await look());
  b.uia.buttons.Orders = { x: 490, y: 245, w: 20, h: 10, type: 50005 };
  b.input.click = async (x, y, how) => {
    b.input.emit('click', { x: 500, y: 250 });
    at = Date.now();
    setTimeout(() => b.show(30), 700);
    return click(x, y, how);
  };
  await b.took('press Orders\n');
  assert.equal(b.requests.length, 2);
  assert.equal(b.seen.at(-1), 30, 'the model gets the new page');
});

test('a page that has its name and is still empty is waited for as long as the wheel turns, unless nobody needs to see it', async (t) => {
  for (const [more, page, most] of [['', true, 1700], ['done Here it is.\n', false, 550]]) {
    const b = browser(t), dot = (x, y) => Math.floor((y / 500) * 216) * 384 + Math.floor((x / 1000) * 384);
    let at = Infinity, turn = 0;
    const paint = (a) => (Date.now() > at + 600 ? a.fill(20, dot(100, 300), dot(100, 400)) : at < Infinity ? a.fill(60 + 40 * (turn++ % 4), dot(20, 10), dot(30, 10)) : a);
    const { look, grab } = b.screen;
    b.screen.look = async () => paint(await look());
    b.screen.grab = async () => (b.seen.full = Date.now() > at + 600, grab());
    b.agent.browsers.launch = async () => (b.show(200, 'Your cart'), (at = Date.now()), { exe: 'chrome' });
    const ms = await b.took(`open https://shop.example.com/cart\n${more}`);
    assert.ok(ms < most, `${ms}`);
    if (page) assert.equal(b.seen.full, true, 'the model gets the page with something on it');
  }
});

test('an address or a search that is sent off with Enter is waited for like a link, and a word that is only typed is not', async (t) => {
  for (const [line, most, there] of [['type cats and dogs\\n', 3000, 30], ['type cats and dogs', 900, 100]]) {
    const b = browser(t), dot = (x, y) => Math.floor((y / 500) * 216) * 384 + Math.floor((x / 1000) * 384), { look } = b.screen, { type } = b.input;
    let at = Infinity, turn = 0;
    // What he types is there at once, in a box on the page, and the page that comes of it only after a while.
    b.screen.look = async () => {
      const a = await look();
      if (at < Infinity && a[dot(500, 400)] !== 30) for (const y of [248, 251, 254]) a.fill(30, dot(420, y), dot(500, y));
      if (Date.now() < at + 800) a.fill(60 + 40 * (turn++ % 4), dot(20, 10), dot(30, 10));
      return a;
    };
    b.agent.clicked = { at: Date.now(), x: 500, y: 250 };
    b.uia.focused = async () => ({ name: 'Search', type: 50004, x: 500, y: 250, w: 200, h: 24, value: '' });
    b.input.type = async (...a) => {
      if (at === Infinity) (at = Date.now()), /n$/.test(line) && setTimeout(() => b.show(30), 800);
      return type(...a);
    };
    const ms = await b.took(`${line}\n`);
    assert.equal(b.seen.at(-1), there, line);
    assert.ok(ms < most, `${line}: ${ms}`);
  }
});
