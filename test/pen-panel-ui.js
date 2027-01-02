'use strict';
// The page of the typing controls with the real part behind it, in a browser: what is pressed there reaches the pen,
// what he types is seen there, and everything can be read, reached and named. Pictures with BOB_EDITOR_CAPTURE=folder.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { nameless, look } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { rig, until, sleep } = require('./pen-rig');
const { model } = require('./pen-bench');

const TEXT = 'Dear all,\n\nthis is the **first** sentence of it. Here comes the second one, which is a little longer. And the third one ends it.';
const SLOW = { liveStyle: 'own', liveOwn: { speed: 60, slips: 0, thinks: 0, steady: 90, rephrase: 0 } };
let browser;
test.before(() => (browser = launch()));
test.after(() => browser.close());

function preload({ ease }) {
  const heard = {};
  window.sentOut = [];
  window.hear = (all) => all.forEach(([channel, data]) => (heard[channel] || []).forEach((fn) => fn(data ?? undefined)));
  window.bobApi = { ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send: (channel, data) => (channel === 'pen:ready' && (window.ready = true), window.sentOut.push([channel, data])) };
}
async function open(t, { settings = SLOW, ...more } = {}) {
  let waiting = [], pumping = true;
  const r = rig({ settings, ...more, bridge: (channel, data) => waiting.push([channel, data]) }), p = await browser.page(t);
  await r.part.open(more.view ? { view: more.view } : {});
  const { width, height } = r.wins[0].bounds;
  await p.open('pen-panel', width, height, preload, { ease: easeOf({ ...r.values }, () => ({})) });
  const pump = (async () => {
    while (pumping) {
      const out = waiting;
      waiting = [];
      for (const [channel, data] of await p.evaluate((all) => (window.hear(all), window.sentOut.splice(0)), out)) r.heard[channel]?.(data);
      await sleep(15);
    }
  })().catch(() => {});
  t.after(async () => { pumping = false; await pump; r.end(); });
  await p.waitFor(() => getComputedStyle(document.getElementById('fresh')).visibility === 'visible' && document.querySelectorAll('.place').length > 1);
  const click = (selector) => p.evaluate((s) => {
    const el = document.querySelector(s), b = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2, pointerId: 1 };
    el.dispatchEvent(new PointerEvent('pointerdown', at));
    if (el.matches('input, textarea, [contenteditable]')) el.focus();
    el.click();
  }, selector);
  const shot = async (name) => process.env.BOB_EDITOR_CAPTURE && fs.writeFileSync(path.join(process.env.BOB_EDITOR_CAPTURE, `pen-${name}.png`), await p.screenshot());
  return { r, p, click, shot };
}
const begin = async ({ r, p, click }) => {
  await click('#fresh');
  await p.waitFor(() => document.activeElement.id === 'fresh');
  await p.type(TEXT);
  await p.waitFor(() => !document.getElementById('start').disabled);
  await click('#start');
  await until(() => r.pen.now?.arrived && r.doc.text.length > 5, 8000);
};

test('a text is given, typed and changed on its way, all from the panel', async (t) => {
  const it = await open(t), { r, p, click, shot } = it;
  await shot('new');
  assert.equal(await p.evaluate(() => document.querySelector('.place[aria-checked=true] span').textContent), 'Letter.docx - Word');
  assert.equal(await p.evaluate(() => document.querySelector('.place:disabled span').textContent), 'Numbers.xlsx - Excel');
  await begin(it);
  await p.waitFor(() => !document.getElementById('stage').hidden && document.body.classList.contains('types'));
  await p.waitFor(() => !document.getElementById('v-rhythm').hidden);
  // The words ahead, without the signs for bold.
  assert.match(await p.evaluate(() => document.getElementById('next').textContent), /first sentence of it/);
  assert.match(await p.evaluate(() => document.getElementById('was').textContent), /^Dear /);
  await shot('rhythm');
  const at = r.pen.lettersLeft();
  await click('#t-text');
  await click('#text');
  await until(() => r.pen.view().state === 'holds');
  assert.ok(r.pen.lettersLeft() <= at);
  // A new end, written over the last sentence, with a line of its own.
  await p.evaluate(() => {
    const words = document.getElementById('text').firstChild, range = document.createRange();
    range.setStart(words, words.data.indexOf('And the third'));
    range.setEnd(words, words.length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await p.type('It ends here');
  await p.keyboard.press('Enter');
  await p.type('Yours');
  await until(() => /It ends here\nYours$/.test(r.pen.remains()));
  await shot('text');
  await p.keyboard.press('Escape');
  await until(() => r.pen.view().state === 'types' && r.input.window === 7);
  await click('#t-rhythm');
  await p.evaluate(() => {
    const speed = document.getElementById('s-speed');
    speed.value = 240;
    speed.dispatchEvent(new Event('input', { bubbles: true }));
    speed.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await until(() => r.pen.view()?.speed === 240);
  await until(() => !r.pen.now, 20000);
  assert.equal(r.doc.text, 'Dear all,\nthis is the first sentence of it. Here comes the second one, which is a little longer. It ends here\nYours');
  await p.waitFor(() => /it reads as it should/.test(document.getElementById('note').textContent) && document.getElementById('stage').hidden);
  assert.equal(await p.evaluate(() => document.getElementById('fresh').value), '', 'the box is free for the next one');
  assert.deepEqual(p.errors, []);
});

test('play, stop and going on, also when it shows as little as can be', async (t) => {
  const it = await open(t), { r, p, click, shot } = it;
  await begin(it);
  await click('#small');
  await p.waitFor(() => document.body.classList.contains('is-small') && !document.getElementById('full').offsetHeight);
  await until(() => r.panel.box().height < 200);
  await shot('small');
  await click('#play');
  await until(() => r.pen.view().state === 'waits');
  await p.waitFor(() => document.getElementById('play').getAttribute('aria-label') === 'Go on typing');
  await click('#play');
  await until(() => r.pen.view().state === 'types');
  await click('#stop');
  await until(() => !r.pen.now);
  await p.waitFor(() => !document.getElementById('left').hidden && /words are left after/.test(document.getElementById('leftWords').textContent));
  await shot('left');
  await click('#goOn');
  await until(() => r.pen.now);
  r.pen.steer('rest');
  await until(() => !r.pen.now, 20000);
  assert.deepEqual(p.errors, []);
});

for (const [name, settings, large] of [['dark', { look: 'dark' }, 1], ['light', { look: 'light' }, 1], ['large', { look: 'dark', textSize: 200, motion: 'less' }, 2]]) {
  test(`everything has a name, is whole and large enough: ${name}`, async (t) => {
    const it = await open(t, { settings: { ...SLOW, ...settings }, large }), { p, click, shot } = it;
    await begin(it);
    for (const tab of ['rhythm', 'text', 'new']) {
      await click(`#t-${tab}`);
      if (tab === 'rhythm') await click('#more');
      await sleep(350);
      const { bad, all } = await nameless(p);
      assert.deepEqual(bad, [], tab);
      assert.ok(all > 8);
      const seen = await p.evaluate(look);
      assert.deepEqual(seen.small, [], `too small, ${tab}`);
      assert.deepEqual(seen.cut, [], `cut off, ${tab}`);
      assert.ok(seen.wide <= 1, 'nothing beside the panel');
      await shot(`${name}-${tab}`);
    }
    // What it is for is read without scrolling, also while a text is being typed.
    if (large === 1) assert.ok(await p.evaluate(() => {
      const line = [...document.querySelectorAll('p')].find((e) => e.checkVisibility() && /Made to be watched/.test(e.textContent)).getBoundingClientRect();
      return line.bottom <= document.getElementById('panel').getBoundingClientRect().bottom - 4;
    }), 'the honest line is under the edge');
    assert.deepEqual(p.errors, []);
  });
}

test('with the keys alone: arrows go through tabs and styles, and what cannot be chosen is left out', async (t) => {
  const { r, p } = await open(t);
  await p.evaluate(() => document.getElementById('t-new').focus());
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.id), 't-rhythm');
  await p.evaluate(() => document.querySelector('#styles [aria-checked=true]').focus());
  await p.keyboard.press('ArrowUp');
  await until(() => r.values.liveStyle === 'demo');
  await p.waitFor(() => document.querySelector('#styles [aria-checked=true]').textContent === 'Demo' && document.activeElement.textContent === 'Demo');
  await p.evaluate(() => (document.getElementById('t-new').click(), document.querySelector('.place[aria-checked=true]').focus()));
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.v), 'click', 'over the spreadsheet');
  assert.deepEqual(p.errors, []);
});

test('level, dialect and style: for a new text, for what is still to come, and for what is selected', async (t) => {
  const it = await open(t), { r, p, click } = it, asked = [], does = r.heard['pen:do'];
  r.heard['pen:do'] = (d) => (asked.push([d.what, d.value]), does(d));
  const named = (box) => p.evaluate((b) => [...document.querySelectorAll(`#${b} .mp-pill`)].filter((x) => !x.closest('.parting')).map((x) => x.getAttribute('aria-label')), box);
  // A dialect costs nothing, a level asks OpenAI, and that is said before.
  await click('#newReads [data-k=dialect]');
  await click('#newReads [data-v=en-GB]');
  await p.waitFor(() => /for nothing/.test(document.querySelector('#newReads > .help').textContent));
  await click('#newReads [data-k=level]');
  await click('#newReads [data-v=simple]');
  await p.waitFor(() => /asks OpenAI once/.test(document.querySelector('#newReads > .help').textContent));
  assert.deepEqual(await named('newReads'), ['Level: Simple', 'English: British', 'Style: as it is']);
  await click('#t-text');
  await click('#over');
  await click('#textReads [data-k=level]');
  await click('#textReads [data-v=""]');
  await click('#t-new');
  await begin(it);
  await until(() => asked.some(([w]) => w === 'start'));
  const sent = (w) => asked.filter(([x]) => x === w).map(([, v]) => v);
  assert.deepEqual(sent('over'), [{ choice: { dialect: 'en-GB', level: 'simple' } }]);
  assert.deepEqual(sent('start').map((v) => v.choice), [{ dialect: 'en-GB' }]);
  await click('#t-text');
  await click('#textReads [data-k=style]');
  await click('#textReads [data-v=friendly]');
  await until(() => asked.some(([w]) => w === 'choose'));
  assert.deepEqual(sent('choose'), [{ tone: 'friendly' }]);
  assert.equal(await p.evaluate(() => document.getElementById('overIt').checkVisibility()), false, 'one text at a time');
  assert.deepEqual(p.errors, []);
});

test('chosen while he types: the rest is British at once and for nothing, what stands there on a press, and a level goes through the model', async (t) => {
  const writer = model({ first: 60, say: (text) => text.replace(/one comes last\b/, 'one is the last') });
  const it = await open(t, { writer }), { r, p, click } = it;
  const COLOURS = 'The color of the door is gray, as it was before. My neighbor likes that color very much. The center of town has many colors. A gray one comes last of all here.';
  await click('#fresh');
  await p.waitFor(() => document.activeElement.id === 'fresh');
  await p.type(COLOURS);
  await p.waitFor(() => !document.getElementById('start').disabled);
  await click('#start');
  await until(() => r.doc.text.length > 24, 8000);
  await click('#t-text');
  await click('#textReads [data-k=dialect]');
  await click('#textReads [data-v=en-GB]');
  await until(() => /neighbour likes that colour/.test(r.pen.remains()), 6000);
  assert.equal(writer.asked.length, 0);
  await p.waitFor(() => document.getElementById('held').checkVisibility() && /British/.test(document.querySelector('#textReads [data-k=dialect]').getAttribute('aria-label')));
  await click('#held');
  await p.waitFor(() => !document.getElementById('held').checkVisibility());
  await click('#textReads [data-k=level]');
  await click('#textReads [data-v=simple]');
  await until(() => writer.asked.length, 8000);
  assert.ok(!/door is gray/.test(writer.asked[0].text), 'only what is still to come goes to the model');
  r.pen.now.how.speed = 2000;
  await until(() => !r.pen.now && /colour of the door/.test(r.doc.text), 40000);
  assert.match(r.doc.text, /^The colour of the door is grey, as it was before\. My neighbour likes that colour very much\. The centre of town has many colours\. A grey one is the last of all here\./);
  assert.deepEqual(p.errors, []);
});

test('what is selected is rewritten live through the rewriter, in their window, and nothing selected is said', async (t) => {
  const it = await open(t), { r, p, click } = it, got = [];
  const said = () => p.evaluate(() => document.getElementById('note')?.textContent || document.body.textContent);
  r.ctx.parts.text.inside.lane = { async start({ live, choice }) { got.push([{ live, choice }, r.input.foreground()]); return got.length > 1 ? null : { answer: 'Made it simple.' }; } };
  await click('#t-text');
  await click('#textReads [data-k=level]');
  await click('#textReads [data-v=simple]');
  await click('#over');
  await until(() => got.length);
  assert.deepEqual(got[0], [{ live: true, choice: { level: 'simple' } }, 7]);
  await until(async () => /Made it simple\./.test(await said()));
  await sleep(300);
  await click('#over');
  await until(async () => /Select the text in your document first/.test(await said()));
  assert.deepEqual(p.errors, []);
});
