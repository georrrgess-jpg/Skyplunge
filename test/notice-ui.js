// The bar when Bob has seen for himself that a step is done: the question goes, and a tick stands beside his words.
'use strict';
require('./own-home');
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

for (const [look, textSize, motion, width, height] of [['dark', 100, 'auto', 460, 320], ['light', 100, 'auto', 460, 320], ['light', 200, 'less', 720, 520], ['dark', 200, 'less', 368, 520]]) {
  test(`the tick beside his words, ${look} at ${textSize}% in ${width}px`, async (t) => {
    const p = await browser.page(t), ease = easeOf({ textSize, motion });
    await p.open('island', width, height, (ease) => {
      const listeners = {};
      window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
      window.bobApi = { ease, on(channel, fn) { (listeners[channel] ||= []).push(fn); }, send(channel) { if (channel === 'island:ready') window.ready = true; } };
    }, ease);
    await p.evaluate(async (look) => {
      tell('settings', { look, accent: '#FFB020', shortcut: 'Control+Shift+Space' });
      tell('state', { state: 'asking' });
      tell('approval', { id: 1, question: 'Send “Minutes of the meeting” to Dana?', risk: 'out' });
      await document.fonts.ready;
    }, look);
    const shoot = async (name) => process.env.BOB_SHOTS && fs.writeFileSync(`${process.env.BOB_SHOTS}/${name}-${look}-${textSize}-${width}.png`, await p.screenshot());
    await new Promise((r) => setTimeout(r, 400));
    await shoot('asks');
    await p.evaluate(() => {
      tell('approval', null);
      tell('state', { state: 'acting', detail: 'Pressing' });
      tell('caption', { kind: 'say', text: 'You’ve sent it yourself. Going on.', noticed: true });
    });
    await new Promise((r) => setTimeout(r, 600));
    await shoot('settled');
    const got = await p.evaluate(() => {
      const c = document.getElementById('caption'), tick = getComputedStyle(c, '::after'), box = c.getBoundingClientRect();
      return { asks: !document.getElementById('approval').hidden, words: c.textContent, hidden: c.hidden, tick: tick.content !== 'none' && tick.clipPath.startsWith('polygon'), cut: c.scrollWidth > c.clientWidth || box.right > innerWidth };
    });
    assert.deepEqual(got, { asks: false, words: 'You’ve sent it yourself. Going on.', hidden: false, tick: true, cut: false });
    await p.evaluate(() => tell('caption', { kind: 'say', text: 'Now the next one.' }));
    assert.equal(await p.evaluate(() => document.getElementById('caption').classList.contains('noticed')), false, 'the next words are ordinary ones');
  });
}
