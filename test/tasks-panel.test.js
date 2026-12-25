'use strict';
// Where the panel stands, when it leaves, and that it only takes the mouse and
// the keyboard when the user reaches for it.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Panel, placeFor, WIDTH, PAD } = require('../src/main/tasks/panel');
const { readWhen, whenText } = require('../src/main/tasks/when');
const pack = require('../src/main/packs/tasks');

const screenOf = (id, x, y, width, height, bar = 40) => ({ id, bounds: { x, y, width, height }, workArea: { x, y, width, height: height - bar } });
const big = screenOf(1, 0, 0, 1920, 1080), second = screenOf(2, 1920, 0, 2560, 1440), small = screenOf(3, 0, 0, 1024, 640);

const inside = (p) => {
  const w = p.display.workArea;
  assert.ok(p.x >= w.x && p.x + WIDTH <= w.x + w.width, `x ${p.x} on ${JSON.stringify(w)}`);
  assert.ok(p.y >= w.y && p.y + p.max <= w.y + w.height, `y ${p.y}, ${p.max} high`);
  assert.ok(p.max >= 200, `only ${p.max} high`);
};

test('it opens right beside the bar, or under it where there is no room', () => {
  const p = placeFor(null, [big], big);
  assert.deepEqual([p.x, p.y], [1246, 10]);
  const q = placeFor(null, [small], small);
  assert.ok(q.y >= 90, 'clear of the bar');
  // The bar was moved: beside it all the same, on the side that has room.
  assert.equal(placeFor(null, [big], big, 0).x, 596);
  const far = placeFor(null, [big], big, 1);
  assert.equal(far.x + WIDTH + 16, 1920 - 620 / 2 - 270);
  inside(far);
  [p, q].forEach(inside);
});

test('it comes back where it was left, on the right monitor', () => {
  const spot = { id: 2, bounds: second.bounds, x: 300, y: 200 };
  assert.deepEqual([placeFor(spot, [big, second], big)].map((p) => [p.x, p.y]), [[2220, 200]]);
  // Windows gives monitors new numbers now and then; the same place in the row is the same monitor.
  assert.equal(placeFor(spot, [big, { ...second, id: 77 }], big).x, 2220);
});

test('it is never lost off the screen', () => {
  const lost = placeFor({ id: 2, bounds: second.bounds, x: 300, y: 200 }, [big], big);
  assert.equal(lost.x, 1246, 'the monitor is gone, so back beside the bar');
  for (const [x, y] of [[-5000, -5000], [5000, 5000], [1900, 1060], [0, 0]]) {
    inside(placeFor({ id: 1, bounds: big.bounds, x, y }, [big], big));
    inside(placeFor({ id: 3, bounds: small.bounds, x, y }, [small], small));
  }
});

test('with words twice as large it is larger too, still beside the bar where there is room, and never off the screen', () => {
  const wide = screenOf(4, 0, 0, 3840, 2160), p = placeFor(null, [wide], wide, 0.5, 2);
  assert.deepEqual([p.x, p.y], [1920 + 2 * 270 + 16, 10]);
  for (const s of [big, small]) {
    const q = placeFor(null, [s], s, 0.5, 2), w = Math.min(2 * WIDTH, Math.max(WIDTH, s.workArea.width - 48));
    assert.ok(q.x >= 0 && q.x + w <= s.bounds.width && q.y >= 90, JSON.stringify([q.x, q.y, w]));
  }
});

test('it stays as long as they have chosen, and until it is closed when they close it themselves', (t) => {
  for (const [stay, shown] of [[1, false], [2, true], [0, true]]) {
    const { panel } = stand(), from = Date.now();
    t.after(() => panel.close());
    panel.ctx.stays = (ms) => ms * (stay || Infinity);
    panel.show(['a'], { stay: 7000 });
    t.mock.method(Date, 'now', () => from + 7500);
    panel.look();
    assert.equal(panel.shown, shown, `stay ${stay}`);
    t.mock.restoreAll();
    if (!stay) assert.equal(panel.until, Infinity);
  }
});

function stand() {
  const calls = [];
  const pointer = { x: 5, y: 900 };
  const win = {
    isDestroyed: () => false, on: () => {}, setAlwaysOnTop: () => {}, setContentProtection: (v) => calls.push(`hidden from capture ${v}`),
    setIgnoreMouseEvents: (v) => calls.push(`through ${v}`), setFocusable: (v) => calls.push(`focusable ${v}`), focus: () => calls.push('focus'),
    showInactive: () => calls.push('showInactive'), moveTop: () => {}, show: () => calls.push('show'), hide: () => {}, setBounds: () => {}, webContents: { focus: () => {} },
  };
  const list = { panel: {}, keepPanel(p) { Object.assign(this.panel, p); } };
  const input = { bobMovedLast: false, foreground: () => 'Excel', focusWindow: (w) => calls.push(`back to ${w}`), focusOwn: (w) => w.focus() };
  const ctx = { makeWindow: () => win, FLOATING: {}, screen: { getAllDisplays: () => [big], getCursorScreenPoint: () => pointer, getDisplayNearestPoint: () => big }, eyes: { current: () => big }, input, send: () => {} };
  const deps = { ringing: false, busy: false, here: true };
  const panel = new Panel({ ctx, list, ringing: () => deps.ringing, busy: () => deps.busy, here: () => deps.here });
  panel.create();
  panel.began();
  panel.rect = { x: PAD, y: PAD, width: WIDTH, height: 200 };
  calls.length = 0;
  return { panel, calls, pointer, input, deps, list };
}

test('showing it takes neither the mouse nor the keyboard', (t) => {
  const { panel, calls, pointer, input } = stand();
  t.after(() => panel.close());
  panel.show(['a']);
  assert.ok(calls.includes('showInactive') && !calls.includes('show') && !calls.includes('focus') && !calls.includes('focusable true'), calls.join());
  panel.rect = { x: PAD, y: PAD, width: WIDTH, height: 200 };
  panel.look();
  assert.equal(panel.over, false);
  Object.assign(pointer, { x: panel.at.x + 30, y: panel.at.y + 30 });
  panel.look();
  assert.equal(panel.over, true);
  input.bobMovedLast = true; // the same place, but it is Bob who is clicking
  panel.look();
  assert.equal(panel.over, false);
  assert.equal(calls.at(-1), 'through true');
});

test('the keyboard goes back to the program that had it', () => {
  const { panel, calls } = stand();
  panel.show();
  panel.type(true);
  assert.ok(calls.includes('focus'));
  panel.close();
  assert.ok(calls.includes('back to Excel'), calls.join());
  assert.ok(calls.lastIndexOf('focusable false') > calls.lastIndexOf('focusable true'));
});

test('it leaves by itself, but not while it is needed', (t) => {
  const { panel, deps, list } = stand();
  t.after(() => panel.close());
  const late = () => {
    panel.until = 1;
    panel.look();
    if (panel.shown) panel.until = 1;
    return panel.shown;
  };
  panel.show();
  deps.busy = true;
  assert.ok(late(), 'a job is about to begin');
  Object.assign(deps, { busy: false, ringing: true });
  assert.ok(late(), 'a reminder waits for its answer');
  deps.ringing = false;
  panel.pin(true);
  assert.ok(late(), 'pinned');
  assert.equal(list.panel.pinned, true);
  panel.pin(false);
  assert.equal(late(), false);
});

test('Bob does not see it on his own pictures', () => {
  const { panel, calls } = stand();
  panel.win = null;
  panel.create();
  assert.ok(calls.includes('hidden from capture true'));
});

test('a time that is shown can be typed back in and means the same', () => {
  const now = new Date(2026, 11, 22, 7, 30).getTime();
  const said = ['tomorrow at 3', 'today at noon', 'on january 5 at 14:30', 'every day at 9', 'every other day at 9', 'every weekday at 8:15', 'every weekend at 10', 'every monday and thursday at 7:30', 'every other friday at 5 pm', 'every month on the 1st at 9', 'on the last day of every month at 9', 'the first monday of every month at 9', 'every 3 months on the 1st at 9', 'every march 5 at 9', 'every 45 minutes', 'every 2 hours', 'when bob starts', 'every day at 9 and 17:00', 'every hour from 9 to 17'];
  for (const text of said) {
    const first = readWhen(text, { now });
    assert.ok(!first.unsure, text);
    for (const h12 of [true, false]) {
      const shown = whenText(first.when, { now, h12 });
      const again = readWhen(shown, { now, h24: !h12 });
      assert.ok(!again.unsure, `${text} is shown as "${shown}", which is not understood`);
      assert.equal(whenText(again.when, { now, h12 }), shown, text);
      const bare = ({ anchor, ...rest }) => rest;
      assert.deepEqual(bare(again.when), bare(first.when), `${text} / ${shown}`);
    }
  }
});

test('the line that is paid for on every request stays short', () => {
  assert.equal(pack.section, undefined);
  assert.ok(pack.brief.length <= 112, `${pack.brief.length} characters`); // about 4 to a token
});
