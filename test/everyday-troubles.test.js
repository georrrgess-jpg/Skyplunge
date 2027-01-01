'use strict';
// Two everyday troubles that have him behind them: he turned the sound down himself and now nothing can be heard, and a
// program that he was to close asks whether to save.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { day } = require('./helpful-rig');

/** A day with the speakers of a PC: the keys move them by two percent. */
async function loud(t, level) {
  const is = { level, muted: false }, b = await day(t, { pc: { getVolume: () => ({ ...is }), setVolume: (n) => ((is.level = n), true), setMuted: (m) => ((is.muted = m), true) } });
  const { combo } = b.input;
  b.input.combo = async (keys, ...rest) => {
    const key = [].concat(keys).join('+');
    if (key === 'volumedown') is.level = Math.max(0, is.level - 2);
    if (key === 'volumeup') is.level = Math.min(100, is.level + 2);
    if (key === 'volumemute') is.muted = !is.muted;
    return combo?.call(b.input, keys, ...rest);
  };
  return { b, is };
}

test('what he turned down himself is the first thing he looks at when nothing can be heard', async (t) => {
  const { b, is } = await loud(t, 60);
  await b.tell('Quieter.');
  assert.equal(is.level, 50);
  const more = await b.tell('Bit more.');
  assert.equal(more.asked.length, 0);
  assert.ok(is.level < 50, String(is.level));
  const got = await b.tell('Now I can’t hear anything.');
  assert.match(got.said.join(' '), /That was me.*60%/);
  assert.equal(is.level, 60);
  // Still nothing: then it was not that.
  assert.match((await b.tell('I can’t hear anything')).said.join(' '), /another speaker/);
});

test('back how it was at the start is all of it, however many steps it took', async (t) => {
  const { b, is } = await loud(t, 40);
  for (const s of ['Louder', 'a little bit more', 'and a touch more']) assert.equal((await b.tell(s)).asked.length, 0, s);
  assert.ok(is.level > 50);
  assert.match((await b.tell('Oh, just put it back how it was at the start.')).said.join(' '), /40%/);
  assert.equal(is.level, 40);
});

test('a program that asks whether to save: the question is passed on, and only a yes saves', async (t) => {
  for (const [answer, left] of [['yes please', 0], ['no', 1]]) {
    const b = await day(t), { input, uia } = b, pressed = [];
    input.windows = [{ id: 10, title: 'Cover letter - Word', exe: 'winword', front: true }, { id: 12, title: 'Trains - Google Chrome', exe: 'chrome' }];
    let asks = false;
    const shut = input.closeWindow;
    input.closeWindow = (id) => (id === 10 ? ((asks = true), true) : shut?.(id));
    const names = ['Save', "Don't save", 'Cancel'];
    uia.outline = async () => ({ items: asks ? names.map((name, n) => ({ n, name, front: true, type: 50000, x: 300 + n * 90, y: 300, w: 80, h: 30 })) : [] });
    uia.find = async (id, want) => (asks && names.find((n) => want.includes(n)) ? { name: names.find((n) => want.includes(n)) } : null);
    uia.pressIn = async (id, hit) => (pressed.push(hit.name), (input.windows = input.windows.filter((w) => w.id !== 10)), true);
    const first = await b.tell('Close this.');
    assert.match(first.said.join(' '), /Word asks whether to save your changes to “Cover letter”\. Shall I save them\?/);
    assert.equal(first.asked.length, 0);
    const then = await b.tell(answer);
    assert.equal(input.windows.filter((w) => w.id === 10).length, left);
    assert.deepEqual(pressed, left ? [] : ['Save']);
    if (!left) assert.match(then.said.join(' '), /saved, and “Cover letter” is closed/);
  }
});

test('“more” is about what was done last', async (t) => {
  const { b, is } = await loud(t, 40);
  await b.tell('Turn the volume up');
  await b.tell('Scroll down');
  const now = is.level;
  assert.match((await b.tell('more')).said.join(' '), /Scrolled/);
  assert.equal(is.level, now);
});
