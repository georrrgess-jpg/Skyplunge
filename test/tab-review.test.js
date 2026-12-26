'use strict';
// A synthetic strip, independent of the user's browsers, tabs and UI Automation.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Tabs } = require('../src/main/desk/tabs');

function browser(n = 13, duplicates = false) {
  const b = {
    at: 0, pid: 27, front: true, popup: false, review: false, calls: [], clicks: [], closed: [],
    strip: Array.from({ length: n }, (_, i) => ({
      runtime: 'r' + i, name: duplicates ? 'Report' : 'Page ' + i, url: duplicates ? 'docs/report?personal=secret' : 'example/' + i,
    })),
  };
  const input = {
    listWindows: () => [{ id: 7, exe: 'chrome', title: b.strip[b.at].name + ' - Google Chrome', front: b.front }],
    foreground: () => b.front ? 7 : 19, programOf: () => ({ pid: b.pid }), windowInfo: () => ({}),
    popupsOver: () => b.popup ? [9] : [],
    click(x, y, options) {
      assert.equal(options.button, undefined);
      b.clicks.push(x);
      if (!b.ignoreClick) b.at = x;
    },
    combo() { throw new Error('No untargeted keyboard input'); },
  };
  const uia = b.uia = {
    async tabs(id, info, { identity }) {
      assert.ok(identity);
      return b.strip.map(({ url, ...tab }, x) => ({ ...tab, x, y: 2, selected: x === b.at }));
    },
    async address() { return { address: b.strip[b.at].url }; },
    async closeTab(id, info, target) {
      assert.equal(id, 7);
      assert.equal(target.runtime, b.strip[b.at].runtime);
      assert.ok(!b.strip[b.at].pinned);
      b.closed.push(target.runtime);
      if (b.close) return b.close();
      b.strip.splice(b.at, 1);
      b.at = Math.max(0, b.at - 1);
      return true;
    },
  };
  b.tabs = new Tabs({ input, uia, agent: {} });
  b.tabs.review = () => ({
    current: () => ({ review: b.review }),
    files: async (rows, signal, kind) => {
      assert.equal(kind, 'tabs');
      assert.deepEqual(b.closed, []);
      b.calls.push(rows);
      return b.choose?.(rows);
    },
  });
  return b;
}

test('eleven other tabs prompt for review, skip the pinned tab and only close checked runtime IDs', async () => {
  const b = browser();
  b.strip[1].pinned = true;
  b.choose = (rows) => {
    assert.equal(rows.length, 11);
    assert.equal(rows[0].title, 'Page 2');
    assert.equal(rows[10].title, 'Page 12');
    return new Set([0, 10]);
  };
  assert.equal(await b.tabs.others(), 2);
  assert.deepEqual(b.closed, ['r2', 'r12']);
  assert.equal(b.strip[b.at].runtime, 'r0');
  assert.ok(b.strip.some((t) => t.runtime === 'r1'));
});

test('small cleanups keep their scope and respect pinned or unsaved indicators', async () => {
  for (const review of [false, true]) {
    const b = browser(5);
    b.review = review;
    b.strip[2].name += ' - Pinned';
    b.strip[3].name = '*Report';
    b.choose = () => new Set([1]);
    assert.equal(await b.tabs.others(), review ? 1 : 2);
    assert.equal(b.calls.length, Number(review));
    assert.deepEqual(b.closed, review ? ['r4'] : ['r1', 'r4']);
  }
});

test('a changed strip, process, selection, focus or popup after the checklist stops every close', async () => {
  for (const alter of [
    (b) => b.strip.reverse(), (b) => (b.strip[1].runtime = 'replacement'), (b) => (b.strip[1].name = 'Renamed'),
    (b) => b.pid++, (b) => (b.at = 2), (b) => (b.front = false), (b) => (b.popup = true), (b) => (b.strip[1].pinned = true),
  ]) {
    const b = browser();
    b.choose = () => { alter(b); return new Set([0]); };
    await assert.rejects(b.tabs.others(), { told: true });
    assert.deepEqual(b.closed, []);
  }
});

test('no menu fallback when review, stable identity or a scoped close is missing', async () => {
  for (const alter of [
    (b) => (b.tabs.review = undefined), (b) => (b.choose = () => null), (b) => (b.uia.closeTab = undefined),
    (b) => (b.strip[1].runtime = ''), (b) => (b.strip[2].runtime = b.strip[3].runtime),
  ]) {
    const b = browser();
    alter(b);
    await assert.rejects(b.tabs.others(), { told: true });
    assert.deepEqual([...b.closed, ...b.clicks], []);
  }
  const b = browser();
  b.choose = () => { throw Object.assign(new Error('Cancelled'), { refused: true }); };
  await assert.rejects(b.tabs.others(), { refused: true });
  assert.deepEqual(b.closed, []);
});

test('stalled selection or closing, wrong removal and an interrupted batch never cause a retry', async () => {
  const stale = browser(3);
  stale.ignoreClick = true;
  await assert.rejects(stale.tabs.others(), { told: true });
  assert.deepEqual(stale.closed, []);
  for (const close of [() => true, () => false, (b) => (b.strip.pop(), true), (b) => (b.popup = true)]) {
    const b = browser(4);
    b.close = () => close(b);
    await assert.rejects(b.tabs.others(), { told: true });
    assert.deepEqual(b.closed, ['r1']);
  }
  const b = browser(4), controller = new AbortController();
  b.close = () => (controller.abort(), true);
  await assert.rejects(b.tabs.others(controller.signal), { refused: true });
  assert.deepEqual(b.closed, ['r1']);
});

test('duplicate reviews keep the selected tab, never show addresses, and verify the remaining copy', async () => {
  const b = browser(12, true);
  b.at = 4;
  b.choose = (rows) => {
    assert.equal(b.at, 4);
    assert.equal(rows.length, 11);
    assert.match(rows[0].detail, /tab 1 .*tab 5/i);
    assert.doesNotMatch(JSON.stringify(rows), /personal|secret|docs/);
    return new Set([0, 10]);
  };
  assert.equal(await b.tabs.duplicates(), 2);
  assert.deepEqual(b.closed, ['r0', 'r11']);
  assert.equal(b.strip[b.at].runtime, 'r4');
  for (const index of [0, 1]) {
    const other = browser(2, true);
    other.review = true;
    other.choose = () => { other.strip[index].url = 'docs/replaced'; return new Set([0]); };
    await assert.rejects(other.tabs.duplicates(), { told: true });
    assert.deepEqual(other.closed, []);
  }
});
