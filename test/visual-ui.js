'use strict';
// The offers under an answer: "Show me", "More detail", "Simpler". In the bar as it is, light and dark, small and large.
// BOB_SHOTS=FOLDER keeps the pictures.
require('./own-home');
const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { chipsFor } = require('../src/main/visual/form');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

const PUMP = ['how does a heat pump work', 'A heat pump takes heat out of the air outside, squeezes the gas that carries it until it is hot, and gives that heat to the water of your heating.'];
const MONEY = ['what does saving 200 a month come to in 10 years', 'Saving 200 a month at 4 percent comes to about 29,450 after 10 years. You put in 24,000 of it, and 5,450 is interest.'];
const acts = ([q, answer]) => chipsFor(q, answer, { chat: true }).map((c, i) => ({ label: c.label, icon: c.icon, send: 'island:visual', data: `v${i}`, quiet: true }));

for (const [look, textSize, motion, width, height] of [['dark', 100, 'auto', 480, 300], ['light', 100, 'auto', 480, 300], ['light', 200, 'less', 760, 620], ['dark', 200, 'less', 400, 760]]) {
  test(`the offers under an answer, ${look} at ${textSize}% in ${width}px`, async (t) => {
    const p = await browser.page(t), ease = easeOf({ textSize, motion });
    await p.open('island', width, height, (ease) => {
      const listeners = {};
      window.sent = [];
      window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
      window.bobApi = { ease, on(channel, fn) { (listeners[channel] ||= []).push(fn); }, send(channel, data) { if (channel === 'island:ready') window.ready = true; window.sent.push([channel, data]); } };
    }, ease);
    const shoot = async (name) => process.env.BOB_SHOTS && fs.writeFileSync(`${process.env.BOB_SHOTS}/${name}-${look}-${textSize}-${width}.png`, await p.screenshot());
    await p.evaluate(async (look) => {
      tell('settings', { look, accent: '#FFB020', shortcut: 'Control+Shift+Space' });
      tell('state', { state: 'idle' });
      await document.fonts.ready;
    }, look);
    for (const [name, exchange] of [['pump', PUMP], ['money', MONEY]]) {
      await p.evaluate(([q, answer, can]) => {
        tell('caption', { kind: 'clear' });
        tell('asked', q);
        tell('caption', { kind: 'done', text: answer });
        tell('caption', { kind: 'acts', acts: can });
      }, [...exchange, acts(exchange)]);
      await new Promise((r) => setTimeout(r, 900));
      await shoot(name);
      const got = await p.evaluate(() => {
        const all = [...document.querySelectorAll('#acts > button')], island = document.getElementById('island') || document.body, box = island.getBoundingClientRect();
        return { labels: all.map((b) => b.textContent), main: all.filter((b) => b.classList.contains('main')).length, signs: all.filter((b) => b.querySelector('svg')).length, tall: all.every((b) => b.getBoundingClientRect().height >= 30), cut: all.some((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > box.right + 1) };
      });
      assert.deepEqual(got, { labels: acts(exchange).map((a) => a.label), main: 0, signs: 1, tall: true, cut: false });
    }
    // With the pointer there the tools of an answer join them. That must not make the bar jump.
    if (textSize === 100) {
      const longest = ['tell me about the French Revolution', 'It began in 1789 with the Bastille. In 1792 the king fell, in 1793 he was executed, and in 1799 Napoleon took power.'];
      const high = await p.evaluate(([q, answer, can]) => {
        tell('caption', { kind: 'clear' });
        tell('asked', q);
        tell('caption', { kind: 'done', text: answer });
        tell('caption', { kind: 'acts', acts: can });
        const before = document.getElementById('acts').getBoundingClientRect().height;
        tell('hover', true);
        return before;
      }, [...longest, acts(longest)]);
      await new Promise((r) => setTimeout(r, 700));
      await shoot('hover');
      const now = await p.evaluate(() => ({ high: document.getElementById('acts').getBoundingClientRect().height, tools: document.querySelectorAll('#acts .signs button').length }));
      assert.ok(now.tools >= 3, 'the tools are there');
      assert.ok(Math.abs(now.high - high) < 3, `${high} high, and ${now.high} with the pointer there`);
    }
    await p.evaluate(() => (document.querySelector('#acts > button').focus(), document.activeElement.click()));
    assert.deepEqual(await p.evaluate(() => window.sent.filter(([c]) => c === 'island:visual')), [['island:visual', 'v0']], 'the keyboard is enough');
  });
}

test('what has to be done still leads, and an offer never makes the bar wide', async (t) => {
  const p = await browser.page(t);
  await p.open('island', 480, 300, (ease) => {
    const listeners = {};
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on(channel, fn) { (listeners[channel] ||= []).push(fn); }, send(channel) { if (channel === 'island:ready') window.ready = true; } };
  }, easeOf({ textSize: 100, motion: 'less' }));
  await p.evaluate((can) => {
    tell('settings', { look: 'dark', accent: '#FFB020', shortcut: 'Control+Shift+Space' });
    tell('state', { state: 'idle' });
    tell('caption', { kind: 'done', text: 'Prices rise over time.', acts: [{ label: 'Read me the rest', send: 'island:readon' }] });
    tell('caption', { kind: 'acts', acts: can });
  }, acts(PUMP));
  await new Promise((r) => setTimeout(r, 500));
  if (process.env.BOB_SHOTS) fs.writeFileSync(`${process.env.BOB_SHOTS}/both.png`, await p.screenshot());
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#acts > button')].map((b) => b.className)), ['main', 'quiet', 'quiet', 'quiet']);
});
