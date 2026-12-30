// The critic's card in the real bar: the number, a bar for each point, what to better first, the versions side by side, and
// buttons that say which thing they are about. In both looks, narrow and at double size. Offline.
//   BOB_SHOTS=/some/folder node --test test/critic-ui.js     also saves pictures of it
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const view = require('../src/main/critic/card');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

const image = (file) => `data:image/${file.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(path.join(__dirname, '..', file)).toString('base64')}`;
const PICTURES = { a: image('windows-menu/package/images/logo44.png'), b: image('assets/drawn-by-bob.jpg') };
const act = (label, what) => ({ label, send: 'island:critic', data: { id: 'x1', do: what }, said: 'On it' });
const MADE = view.card({
  title: 'Jazz night', kind: 'picture', score: 8.6, pick: 2, findings: [], rounds: [{ n: 1, score: 5.4, picture: 'a' }, { n: 2, score: 8.6, picture: 'b' }],
  points: [['wish', 9, 'says what, when and where'], ['layout', 9, 'one thing leads'], ['type', 8, 'two sizes that differ'], ['color', 9, 'night and one light'], ['craft', 8, 'clean edges']].map(([name, score, why]) => ({ name, score, why })),
}, { show: (f) => PICTURES[f], acts: [act('Open', 'open'), act('Better it once more', 'again'), act('Good as it is', 'good')] });
const JUDGED = view.card({
  title: 'Social media and teenagers', kind: 'text', score: 4.5, rounds: [], points: [['wish', 6, 'on the topic'], ['thread', 5, 'a list, no line of thought'], ['substance', 3, 'nothing is shown'], ['style', 4, 'passive all the way'], ['voice', 4, 'could be by anybody']].map(([name, score, why]) => ({ name, score, why })),
  findings: [{ place: 'the first sentence', what: 'a stock phrase that a thousand essays begin with', fix: 'begin with one person on one evening' }, { place: 'the third paragraph', what: '“Studies show” without saying which', fix: 'tell of your own nights, or name the study' }, { place: 'the end', what: 'only repeats what was said', fix: 'say what you would do' }],
}, { acts: [act('Fix the first two', 'fix'), { label: 'See it all', send: 'island:home', data: 'crew#side-1' }] });

async function open(t, { width = 560, height = 900, look = 'dark', textSize = 100, motion = 'less' } = {}) {
  const p = await browser.page(t);
  await p.open('island', width, height, (ease) => {
    const listeners = {};
    window.actions = [];
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on(channel, fn) { (listeners[channel] ||= []).push(fn); }, send(channel, data) { if (channel === 'island:ready') window.ready = true; if (/^island:(?:critic|home)$/.test(channel)) actions.push([channel, data]); } };
  }, easeOf({ textSize, motion }));
  await p.evaluate(async (look) => {
    tell('settings', { look, accent: '#FFB020', shortcut: 'Control+Shift+Space' });
    tell('state', { state: 'ready' });
    tell('mode', { typing: true, voice: true, muted: false });
    await document.fonts.ready;
  }, look);
  return p;
}
const show = (p, card, text) => p.evaluate(({ card, text }) => tell('caption', { kind: 'done', title: card.title, text, card, acts: card.acts }), { card, text });
async function shot(p, name) {
  if (!process.env.BOB_SHOTS) return;
  await new Promise((r) => setTimeout(r, 500));
  fs.writeFileSync(path.join(process.env.BOB_SHOTS, `${name}.png`), await p.screenshot());
}

for (const [name, how] of Object.entries({ dark: {}, light: { look: 'light' }, narrow: { width: 368, height: 760 }, large: { textSize: 200, width: 640, height: 1300 } })) {
  test(`a thing that he made, ${name}`, async (t) => {
    const p = await open(t, how);
    await show(p, MADE, '“Jazz night” is ready.');
    await p.waitFor(() => document.querySelectorAll('.critic img').length === 2 && [...document.querySelectorAll('.critic img')].every((i) => i.naturalWidth));
    const got = await p.evaluate(() => {
      const card = document.querySelector('.critic'), box = card.getBoundingClientRect(), all = [...card.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().width);
      return { number: card.querySelector('header strong').textContent, bars: [...card.querySelectorAll('.points li')].map((li) => Math.round((li.querySelector('.track i').getBoundingClientRect().width / li.querySelector('.track').getBoundingClientRect().width) * 100)),
        out: all.filter((x) => x.getBoundingClientRect().right > box.right + 1).length, pictures: [...card.querySelectorAll('img')].map((i) => [i.complete && i.naturalWidth > 0, !!i.alt]), opinion: /opinion/i.test(card.textContent), wide: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.match(got.number, /^8\.6/);
    assert.deepEqual(got.bars, [90, 90, 80, 90, 80]);
    assert.deepEqual([got.out, got.opinion, got.wide], [0, true, true]);
    assert.deepEqual(got.pictures, [[true, true], [true, true]]);
    await shot(p, `critic-made-${name}`);
    await p.evaluate(() => [...document.querySelectorAll('#acts button, .critic ~ * button, button')].find((b) => b.textContent.trim() === 'Better it once more').click());
    assert.deepEqual(await p.evaluate(() => actions), [['island:critic', { id: 'x1', do: 'again' }]]);
    assert.deepEqual(p.errors, []);
  });
  test(`an essay of theirs, ${name}`, async (t) => {
    const p = await open(t, how);
    await show(p, JUDGED, 'I’d give it 4.5 out of 10. The weakest place is the first sentence: a stock phrase. Should I fix the first two?');
    await p.waitFor(() => document.querySelector('.critic'));
    assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.critic .wrong li').length, document.querySelectorAll('.critic .low').length, document.querySelectorAll('.critic img').length]), [3, 3, 0]);
    await shot(p, `critic-judged-${name}`);
    assert.deepEqual(p.errors, []);
  });
}

test('a picture that is no picture is not asked for', async (t) => {
  const p = await open(t);
  await show(p, { ...MADE, pictures: [{ label: 'Now', score: '8', url: 'https://example.com/a.png' }] }, 'x');
  await p.waitFor(() => document.querySelector('.critic'));
  assert.equal(await p.evaluate(() => document.querySelector('.critic img').getAttribute('src')), '');
  assert.deepEqual(p.errors, []);
});

test('words of a page in it stay words', async (t) => {
  const p = await open(t);
  await show(p, { ...JUDGED, title: '<img src=x onerror=actions.push(1)>', findings: [{ place: '<b>x</b>', what: '<script>actions.push(2)</script>', fix: '' }] }, 'x');
  await p.waitFor(() => document.querySelector('.critic'));
  assert.deepEqual(await p.evaluate(() => [actions.length, document.querySelectorAll('.critic img, .critic script, .critic .wrong b b').length]), [0, 0]);
});
