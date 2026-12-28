'use strict';
// The last look before the button goes down: also on the second try, also where he knows of no button, and also when
// another window has come up over that very place.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { browser, BUTTON } = require('./browser-rig');
const { again } = require('../src/main/again');

const PICTURE = 50006, WORDS = 50020;
const clicks = (b) => b.log.filter((l) => l.startsWith('left '));
/** Something happens while the pointer is on its way, the first few times. */
const onTheWay = (b, times, what) => {
  const { click } = b.input;
  let n = 0;
  b.input.click = async (x, y, o = {}) => click(x, y, { ...o, sure: async () => {
    if (n++ < times) what(n);
    await o.sure?.();
  } });
};

test('a page that moves twice does not get a blind click the second time', async (t) => {
  const b = await browser(t, [{ title: 'Shop', boxes: [{ type: BUTTON, name: 'Details', x: 300, y: 300 }, { type: BUTTON, name: 'Order now', x: 300, y: 500 }] }]);
  const [details, order] = b.tab().boxes;
  // Each time the pointer comes the page slides, and the other button lies where this one was.
  onTheWay(b, 2, () => ([details.y, order.y] = [order.y, details.y]));
  await b.wish('show me the details', 'click 300 300 Details');
  assert.deepEqual(clicks(b), ['left Details']);

  const c = await browser(t, [{ title: 'Shop', boxes: [{ type: BUTTON, name: 'Details', x: 300, y: 300 }, { type: BUTTON, name: 'Order now', x: 300, y: 500 }] }]);
  const [d, o] = c.tab().boxes;
  onTheWay(c, 99, () => ([d.y, o.y] = [o.y, d.y]));
  assert.match(await c.wish('show me the details', 'click 300 300 Details'), /“Details” keeps moving, so it was not clicked/);
  assert.deepEqual(clicks(c), []);
});

test('a place in a picture is clicked only while it is the same picture, and not the advert that has come over it', async (t) => {
  const b = await browser(t, [{ title: 'City map', boxes: [{ type: PICTURE, name: 'Map of the city', x: 400, y: 400, w: 600, h: 400 }] }]);
  onTheWay(b, 1, () => (b.tab().boxes.push({ type: PICTURE, name: 'Win a car', x: 400, y: 400, w: 300, h: 200, in: b.tab().page }), b.draw()));
  assert.match(await b.wish('zoom into the old town', 'click 400 400'), /what was at 400,400 has given way to “Win a car”, so nothing was clicked/);
  assert.deepEqual(clicks(b), []);
  // The same with a button that has slid to where another one was.
  const slides = await browser(t, [{ title: 'Shop', boxes: [{ type: BUTTON, name: 'Details', x: 300, y: 300 }, { type: BUTTON, name: 'Order now', x: 300, y: 500 }] }]), [details, order] = slides.tab().boxes;
  onTheWay(slides, 1, () => ([details.y, order.y] = [order.y, details.y]));
  assert.match(await slides.wish('show me more of it', 'click 300 300'), /given way to “Order now”/);
  assert.deepEqual(clicks(slides), []);
  // A clock in it that goes on is no other thing.
  const c = await browser(t, [{ title: 'Race', boxes: [{ type: WORDS, name: '0:01', x: 400, y: 400, w: 100, h: 40 }] }]);
  onTheWay(c, 9, (n) => (c.tab().boxes[0].name = `0:0${n + 1}`));
  await c.wish('stop the clock', 'click 400 400');
  assert.equal(clicks(c).length, 1);
});

test('when another window comes up over that place, nothing is clicked in it', async (t) => {
  for (const boxes of [[{ type: PICTURE, name: 'Map', x: 400, y: 400, w: 600, h: 400 }], [{ type: BUTTON, name: 'Details', x: 400, y: 400 }]]) {
    const b = await browser(t, [{ title: 'Shop', boxes }]);
    let top = 1;
    b.input.windowAt = () => top;
    onTheWay(b, 99, () => top++);
    assert.match(await b.wish('look at it', 'click 400 400'), /keeps moving, so it was not clicked/);
    assert.deepEqual(clicks(b), []);
  }
});

test('whoever says it once more after a look means it', async (t) => {
  const b = await browser(t, [{ title: 'Odd page', boxes: [{ type: BUTTON, name: 'Details', x: 300, y: 300 }] }]);
  const { click } = b.input;
  // Whenever the button is about to go down this page says that something else is there.
  b.input.click = async (x, y, o = {}) => {
    const { lookAt } = b.uia;
    b.uia.lookAt = async () => ({ mine: false, name: 'Veil', type: PICTURE });
    try {
      return await click(x, y, o);
    } finally {
      b.uia.lookAt = lookAt;
    }
  };
  b.script.push({ text: 'click 300 300 Details\n' });
  await b.wish('show me the details', 'click 300 300 Details');
  assert.match(JSON.stringify(b.requests.map((r) => r.input)), /“Details” keeps moving/);
  assert.deepEqual(clicks(b), ['left Details']);
});

test('the second click after one that did nothing falls only on the same thing', async () => {
  for (const comes of [false, true]) {
    const seen = Buffer.alloc(384 * 192), hit = { type: BUTTON, name: 'Show details', x: 300, y: 300, w: 80, h: 24 }, clicked = [];
    let late = false;
    const input = {
      foreground: () => 1, foregroundTitle: () => 'Shop', foregroundExe: () => 'chrome', listWindows: () => [{ id: 1 }], popupsOver: () => [], area: () => null, windowAt: () => 1, lastUserAt: 0,
      click: async (x, y, { sure }) => {
        late = comes; // the page answers the first click just now
        await sure();
        clicked.push(x);
      },
    };
    const lookAt = async () => (late ? { mine: false, type: BUTTON, name: 'Order now' } : { mine: true, type: BUTTON, name: hit.name });
    const bob = {
      input, uia: { lookAt, at: async () => (late ? { type: BUTTON, name: 'Order now', x: 300, y: 300, w: 80, h: 24 } : hit) }, screen: { look: async () => seen }, yieldToUser: async () => false,
      batch: { shot: { bounds: { x: 0, y: 0, width: 1000, height: 500 } } },
      pressed: { look: Promise.resolve({ at: 0, seen }), tries: 0, at: Date.now(), moves: 0, hit, spot: hit, title: 'Shop', windows: 1, hwnd: 1, how: 'click', way: 'mouse' },
    };
    const batch = { ...bob.batch, moves: 0, notes: [], signal: new AbortController().signal };
    assert.equal(await again(bob, batch, { here: true }), !comes);
    assert.deepEqual([clicked, batch.notes.length], comes ? [[], 0] : [[300], 1]);
  }
});
