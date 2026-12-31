'use strict';
// The page "Studio" as people use it, in Chromium: asking for something, watching it, telling him what should be different,
// comparing versions, the programs, and all of it by keyboard, large, narrow, in high contrast and with far too much of
// everything. And the same things in the Workshop. BOB_DOCUMENTS_SHOTS=folder keeps a picture of each.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { studio, open, drawings, engine, until, skip } = require('./studio-rig');
const { clean } = require('./documents-home');
const { walk } = require('./access-checks');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

const FOX = ['title: Fox on a stump\n```\nfox 1\n```', 'score: 4.5\nwrong: the ears are too small | flat grey light\n```\nfox 2\n```', 'score: 7\nwrong: the background is empty\n```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone Your fox is ready.'];
const WISH = 'Make a low-poly fox sitting on a tree stump', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-studio-ui-'));
let browser, shots;
const T = { skip, timeout: 60e3 };
test.before(async () => { if (!skip) { browser = await engine.chromium.launch(); shots = await drawings(browser, dir); } });
test.after(async () => { await browser?.close(); fs.rmSync(dir, { recursive: true, force: true }); });
const rig = (t, options) => studio(t, { shots, settings: { critic: 'strict' }, ...options });
/** One of each kind. */
async function filled(b) {
  await b.make('slides', 'Make eight slides on how volcanoes work', ['title: How volcanoes work\n```\ndeck\n```', 'score: 8.5\nwrong: nothing\ndone Ready.']);
  await b.make('music', 'Make a calm lo-fi beat with soft piano', ['title: Rainy window\n```\nsong\n```']);
  await b.make('picture', 'Make a poster for a summer street party', ['title: Summer street party\n```\nposter 2\n```', 'score: 9\nwrong: nothing\ndone Ready.']);
  return b.make('blender', WISH, [...FOX]);
}

test('nothing made yet: one field, ideas that go with this PC, and a click on one begins', T, async (t) => {
  const b = await rig(t, { ms: 500 }), w = await open(t, browser, b), { p } = w;
  b.answers.push({ re: /./, replies: ['title: First thing\n```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone Ready.'] });
  await p.getByText('Nothing made yet').waitFor();
  assert.equal(await p.locator('.st-ideas .say').count(), 3);
  const names = (await b.studio.view()).tools.filter((x) => x.here).map((x) => x.name);
  for (const small of await p.locator('.st-ideas .say small').allTextContents()) assert.ok(names.includes(small), `${small} is on this PC`);
  const before = await p.locator('.st-ideas:not(.parting *)').innerText();
  await w.press('Other ideas');
  assert.notEqual(await p.locator('.st-ideas:not(.parting *)').innerText(), before);
  await clean(w, 'studio empty');
  await p.locator('.st-ideas .say').first().click();
  await p.locator('.st-job').waitFor();
  assert.equal(b.ctx.talk.jobs.asides.length, 1);
  await p.locator('.st-card').waitFor();
  assert.equal(await p.locator('.st-job').count(), 0);
  w.fine();
});

test('watching it: stage, versions, score, a word in between, pause and stop', T, async (t) => {
  const b = await rig(t, { ms: 700 }), w = await open(t, browser, b), { p } = w;
  b.answers.push({ re: /low-poly fox/, replies: [...FOX] });
  await p.getByRole('textbox', { name: 'What shall I make?' }).fill(WISH);
  await p.keyboard.press('Enter');
  const job = p.locator('.st-job');
  await job.waitFor();
  await p.waitForFunction(() => document.querySelectorAll('.st-strip button').length === 2 && document.querySelector('.st-job .st-glass img'));
  assert.match(await job.innerText(), /Fox on a stump/, 'its own name takes the place of the wish');
  assert.match(await job.innerText(), /The ears are too small|the background is empty/i);
  // Somebody writes while it goes on: what stands there stays, and so does the place in it.
  const box = job.getByRole('textbox', { name: 'What should be different?' });
  await box.fill('Give it a red scarf');
  await w.press(/^Pause/);
  await job.getByText('Paused').waitFor();
  assert.equal(await box.inputValue(), 'Give it a red scarf');
  await clean(w, 'studio at work'); // held back, so that it does not go on while it is looked at
  await box.press('Enter');
  await until(() => w.calls.some((c) => c.name === 'tell' && c.data.text === 'Give it a red scarf'));
  await w.press(/^Resume/);
  await p.locator('.st-card').waitFor();
  assert.equal(await p.locator('.st-card').count(), 1);
  // And one that is not wanted any more.
  b.answers.push({ re: /desk lamp/, replies: ['title: Lamp\n```\nfox 1\n```'] });
  await p.getByRole('textbox', { name: 'What shall I make?' }).fill('Make a cozy desk lamp in 3D');
  await p.getByRole('combobox', { name: 'What to make it with' }).selectOption('blender');
  await w.press('Make it');
  await job.waitFor();
  await job.getByRole('button', { name: /^Stop/ }).click();
  await job.waitFor({ state: 'detached' });
  assert.equal(b.craft.list().length, 1);
  w.fine();
});

test('a program is started for the first time only after a yes, which stands on the card', T, async (t) => {
  const b = await rig(t, { settings: { critic: 'off', craftOk: [] } }), w = await open(t, browser, b), { p } = w;
  b.answers.push({ re: /low-poly fox/, replies: [FOX[0]] });
  await p.getByRole('textbox', { name: 'What shall I make?' }).fill(WISH);
  await w.press('Make it');
  await p.getByText('May I start Blender out of sight?').first().waitFor();
  await p.waitForFunction(() => { const b = document.querySelector('.st-question')?.getBoundingClientRect(); return b && b.top > 0 && b.bottom < innerHeight; });
  await p.locator('.st-question').getByRole('button', { name: 'Yes' }).click();
  await p.locator('.st-card').waitFor();
  await clean(w, 'studio allowed');
  assert.deepEqual(b.set.craftOk, ['blender']);
  w.fine();
});

test('one thing: its versions side by side, its files, a change, and forgetting it', T, async (t) => {
  const b = await rig(t);
  const fox = await filled(b), w = await open(t, browser, b), { p } = w;
  await clean(w, 'studio shelf');
  await p.getByRole('button', { name: /^Fox on a stump/ }).click();
  await p.locator('.st-glass.large img').waitFor();
  await clean(w, 'studio one');
  const large = () => p.locator('.st-glass.large img').getAttribute('src'), newest = await large();
  await p.locator('.st-versions button').first().click();
  await p.getByText('This is version 1, 4.5 out of 10.').waitFor();
  assert.notEqual(await large(), newest);
  await w.press('Newest');
  await p.waitForFunction((src) => document.querySelector('.st-glass.large img')?.src === src, newest);
  await w.press('Open', { exact: true });
  await until(() => b.opened.length === 1);
  await p.getByRole('button', { name: /^Show in folder/ }).last().click();
  await until(() => b.shown.length === 1);
  b.answers.unshift({ re: /longer tail/, replies: ['```\nlight\n```', 'score: 9.5\nwrong: nothing\ndone Changed.'] });
  await p.getByRole('textbox', { name: 'What should be different?' }).fill('Give it a longer tail');
  await w.press('Change it');
  await until(() => b.craft.list()[0].version === 2);
  assert.equal(b.craft.list()[0].id, fox.id);
  await p.getByRole('button', { name: /^Fox on a stump/ }).click();
  await p.getByText('You: Give it a longer tail').waitFor();
  await w.press('Forget it');
  await p.getByRole('button', { name: /^Fox on a stump/ }).waitFor({ state: 'detached' });
  await w.press('Undo');
  await p.getByRole('button', { name: /^Fox on a stump/ }).waitFor();
  w.fine();
});

test('a verdict with its points, and one click for another round where something is still wrong', T, async (t) => {
  const b = await rig(t), p1 = await b.make('blender', WISH, [FOX[0], 'score: 7.2\nwrong: the background is empty | the tail looks stiff\ndone Ready.']);
  const points = ['Shape', 'Light', 'Color', 'Details', 'Fits the wish'].map((name, i) => ({ name, score: 8 - i / 2, why: i === 3 ? 'The ears are one plain triangle each.' : '' }));
  b.ctx.parts.critic = { guide: () => ({}), keep() {}, drop() {}, of: (id) => (id === p1.id && b.craft.list()[0].version === 1 ? { score: 7.2, points, findings: [{ what: 'the background is empty', fix: 'add trees' }], rounds: [] } : null) };
  for (const how of [{ theme: 'light' }, { width: 760, height: 700 }, { contrast: 'high' }]) {
    const w = await open(t, browser, b, how);
    await w.p.getByRole('button', { name: /^Fox on a stump/ }).click();
    await w.p.locator('.st-points li').nth(4).waitFor();
    await clean(w, `studio points ${Object.values(how)[0]}`, how.contrast ? { least: 7 } : {});
    await w.p.close();
  }
  const w = await open(t, browser, b), { p } = w;
  b.answers.unshift({ re: /Improve it once more/, replies: ['```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone Better.'] });
  await p.getByRole('button', { name: /^Fox on a stump/ }).click();
  await w.press('Improve it', { exact: true });
  await until(() => b.craft.list()[0].version === 2);
  await p.getByRole('button', { name: /^Fox on a stump.*9/ }).click();
  await p.locator('.st-versions').waitFor();
  assert.equal(await p.getByRole('button', { name: 'Improve it', exact: true }).count(), 0, 'a nine is good enough');
  assert.equal(await p.locator('.st-kept').count(), 1);
  w.fine();
});

test('pages of slides are turned, a sound has its wave, and what is gone is said', T, async (t) => {
  const b = await rig(t);
  await filled(b);
  const w = await open(t, browser, b), { p } = w;
  await p.getByRole('button', { name: /^How volcanoes work/ }).click();
  await p.getByText('1 of 3').waitFor();
  const first = await p.locator('.st-glass.large img').getAttribute('src');
  await w.press('Next page');
  await p.getByText('2 of 3').waitFor();
  assert.notEqual(await p.locator('.st-glass.large img').getAttribute('src'), first);
  await w.press('Page 3');
  await p.getByText('3 of 3').waitFor();
  await clean(w, 'studio slides');
  await p.keyboard.press('Alt+ArrowLeft');
  await p.getByRole('button', { name: /^Rainy window/ }).click();
  const place = p.getByRole('slider', { name: 'Place in the sound' });
  await p.waitForFunction(() => Number(document.querySelector('.st-wave')?.getAttribute('aria-valuemax')) > 0);
  await place.focus();
  await p.keyboard.press('ArrowRight');
  assert.equal(await place.getAttribute('aria-valuenow'), '5');
  await clean(w, 'studio sound');
  // On the shelf it has its own wave for a cover, and not the sheet of curves that the critic looked at.
  const song = await b.make('music', 'Make a slow song', ['title: Night train\n```\nchart\n```', 'score: 8\nwrong: nothing\ndone Ready.']), cover = await b.studio.picture({ id: song.id }), sheet = await b.studio.picture({ id: song.id, sheet: true });
  assert.ok(cover.startsWith('data:image/png') && sheet.startsWith('data:image/') && cover !== sheet);
  const w3 = await open(t, browser, b);
  await w3.p.getByRole('button', { name: /^Night train/ }).click();
  await w3.p.locator('.st-sheet img').waitFor();
  assert.equal(await w3.p.locator('.st-sheet img').getAttribute('src'), sheet);
  assert.equal(await w3.p.locator('.st-glass.large').isVisible(), false, 'the player stands in the place of the picture');
  await clean(w3, 'studio song');
  // Somebody has moved all of its files away.
  const poster = b.craft.list().find((x) => x.tool === 'picture');
  poster.files.forEach((f) => fs.unlinkSync(f.path));
  const w2 = await open(t, browser, b);
  await w2.p.getByRole('button', { name: /^Summer street party/ }).click();
  await w2.p.getByText('Its files are gone from where I put them', { exact: true }).waitFor();
  assert.equal(await w2.p.getByRole('button', { name: 'Open', exact: true }).count(), 0);
  await clean(w2, 'studio gone');
  w.fine();
});

test('programs: what is here, what is missing and how to get it, and who may be started', T, async (t) => {
  for (const count of [3, 12]) {
    const b = await rig(t, { count }), w = await open(t, browser, b), { p } = w;
    await w.press(/^Programs/);
    await p.getByRole('heading', { name: 'Ready' }).waitFor();
    assert.equal(await p.locator('.st-tool').count(), count);
    assert.equal(await p.getByRole('heading', { name: 'Not on this PC' }).count(), count === 3 ? 0 : 1);
    const blender = p.locator('.st-tool', { hasText: 'Blender' }).first();
    await blender.locator('summary').click();
    assert.equal(await blender.locator('.say').count(), 3);
    await blender.getByRole('switch', { name: /I may start Blender/ }).click();
    await until(() => !b.set.craftOk.includes('blender'));
    assert.ok(await blender.evaluate((e) => e.open), 'it stays open when the list is drawn again');
    if (count === 12) {
      await p.locator('.st-tool.away', { hasText: 'DaVinci Resolve' }).locator('summary').click();
      await p.getByText('DaVinci Resolve isn’t on this PC.').waitFor();
      assert.equal(await p.locator('.st-tool.away .say').count(), 0, 'nothing is offered that can’t be done');
    }
    await clean(w, `studio programs ${count}`);
  }
});

test('narrow, large, light and in high contrast', T, async (t) => {
  const b = await rig(t);
  await filled(b);
  for (const [name, how, least] of [['light', { theme: 'light' }], ['narrow', { width: 760, height: 700 }], ['very narrow', { width: 520, height: 700 }], ['large', { text: 1.5, width: 1000 }], ['contrast', { contrast: 'high' }, 7]]) {
    const w = await open(t, browser, b, how);
    await clean(w, `studio ${name}`, { least });
    await w.p.getByRole('button', { name: /^Fox on a stump/ }).click();
    await w.p.locator('.st-glass.large img').waitFor();
    await clean(w, `studio one ${name}`, { least });
    await w.p.close();
  }
});

test('all of it by keyboard, and nothing moves for those who want it calm', T, async (t) => {
  const b = await rig(t);
  await filled(b);
  const w = await open(t, browser, b), { p } = w, { lost, blind } = await walk(p, 200);
  assert.deepEqual([lost, blind], [[], []]);
  await p.getByRole('button', { name: /^Fox on a stump/ }).focus();
  await p.keyboard.press('Enter');
  await p.locator('.st-show').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1', 'the page is read from its title on');
  const one = await walk(p, 200);
  assert.deepEqual([one.lost, one.blind], [[], []]);
  assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length), 0);
  w.fine();
});

test('sixty things and titles without an end do not make it slow or wide', T, async (t) => {
  const b = await rig(t);
  for (let i = 0; i < 60; i++) await b.make('blender', `Make thing number ${i} now`, [`title: Thing ${i}\n\`\`\`\nfox ${1 + (i % 3)}\n\`\`\``, 'score: 9\nwrong: nothing\ndone Ready.']);
  const [one, two] = b.craft.list();
  one.title = 'W'.repeat(10000);
  one.brief = 'word '.repeat(2000);
  two.title = '<img src=x onerror=alert(1)> '.repeat(300);
  const w = await open(t, browser, b, { width: 760, height: 820 }), { p } = w;
  assert.equal(await p.locator('.st-card').count(), 24);
  await w.press('Show all 60');
  assert.equal(await p.locator('.st-card').count(), 60);
  const slow = await p.evaluate(async () => {
    const box = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 400 && /auto|scroll/.test(getComputedStyle(e).overflowY)), gaps = [];
    for (let i = 0, at = performance.now(); i < 80; i++) {
      box.scrollTop += 90;
      await new Promise(requestAnimationFrame);
      gaps.push(performance.now() - at);
      at = performance.now();
    }
    return gaps.sort((a, b) => a - b)[60];
  });
  assert.ok(slow < 50, `three of four frames come in time, ${slow} ms`);
  await p.getByRole('searchbox', { name: /Search/ }).fill('thing 41');
  await p.waitForFunction(() => document.querySelectorAll('.st-card').length === 1);
  await p.getByRole('searchbox', { name: /Search/ }).fill('nothing like that');
  await p.getByText('Nothing here is called “nothing like that”.').waitFor();
  await p.getByRole('searchbox', { name: /Search/ }).fill('WWWW');
  await p.locator('.st-card button').first().click();
  await p.locator('.st-show').waitFor();
  await clean(w, 'studio long title');
});

test('without a key it says so, and what goes wrong is said in words', T, async (t) => {
  const b = await rig(t, { key: false }), w = await open(t, browser, b), { p } = w;
  await p.getByText('I need your OpenAI key before I can make anything.').waitFor();
  await p.getByRole('textbox', { name: 'What shall I make?' }).fill(WISH);
  await w.press('Make it');
  await p.getByText('Add your OpenAI key in Settings first.').waitFor();
  assert.equal(await p.getByRole('textbox', { name: 'What shall I make?' }).inputValue(), WISH, 'what was written is still there');
  await clean(w, 'studio keyless');
});

test('the Workshop shows the picture of what is made, and the result is one with two things to do', T, async (t) => {
  const b = await rig(t, { ms: 700 }), w = await open(t, browser, b, { page: 'crew' }), { p } = w;
  b.answers.push({ re: /low-poly fox/, replies: [...FOX] }, { re: /longer tail/, replies: ['```\nlight\n```', 'score: 9\nwrong: nothing\ndone Changed.'] });
  const job = b.craft.start('blender', WISH);
  await p.getByText(/Blender\s+·\s+version 2/).waitFor();
  assert.match(await p.locator('.cw-glass img, .cw-stage img').first().getAttribute('src'), /^data:image\/png/);
  await p.getByRole('button', { name: 'Pause', exact: true }).first().click();
  await p.getByRole('button', { name: 'Resume', exact: true }).first().waitFor();
  await clean(w, 'workshop making');
  await p.getByRole('button', { name: 'Resume', exact: true }).first().click();
  await job.over;
  await p.locator('.cw-over > summary').click(); // what is over lies folded away
  const card = p.locator('.rs-card').first();
  await card.locator('.rs-look img').waitFor();
  await clean(w, 'workshop made');
  await card.getByRole('button', { name: 'Open' }).click();
  await until(() => b.opened.length === 1);
  await card.getByRole('button', { name: 'Change something' }).click();
  await p.keyboard.type('Give it a longer tail');
  await p.keyboard.press('Enter');
  await until(() => b.craft.list()[0].version === 2);
  assert.equal(b.craft.list().length, 1);
  w.fine();
});

test('the bar shows the picture too, in a card that is as high as it, with Open first', T, async (t) => {
  const b = await rig(t);
  await filled(b);
  const cards = b.craft.list().slice(0, 2).map((p) => b.ctx.talk.jobs.cardOf([{ title: p.title, made: p.id, ended: 'done', steps: [] }])), bar = launch();
  try {
    for (const [i, card] of cards.entries()) {
      const p = await bar.page();
      await p.open('island', 620, 640, (ease) => {
        const on = {};
        window.sent = [];
        window.tell = (c, d) => (on[c] || []).forEach((f) => f(d));
        window.bobApi = { ease, on: (c, f) => (on[c] ||= []).push(f), send: (c, d) => (c === 'island:ready' ? (window.ready = true) : c.startsWith('island:') && sent.push([c, d])) };
      }, easeOf({ motion: 'less' }));
      await p.evaluate((card) => {
        tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: 'dark' });
        tell('mode', { typing: false, voice: true, muted: false });
        tell('state', { state: 'ready' });
        tell('caption', { kind: 'say', text: 'It is ready.', card, acts: card.acts });
      }, card);
      await p.waitFor(() => document.querySelector('.jobs-done .thing img')?.naturalWidth > 0);
      await new Promise((r) => setTimeout(r, 500));
      const seen = await p.evaluate(() => {
        const keys = [...document.querySelectorAll('#acts button')], box = keys[0].getBoundingClientRect();
        return { keys: keys.map((k) => k.textContent), there: keys[0].contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)), whole: document.querySelector('.thing img').classList.contains('whole') };
      });
      assert.deepEqual(seen, { keys: ['Open', 'Change something'], there: true, whole: i === 1 });
      assert.deepEqual(p.errors, []);
    }
  } finally { await bar.close().catch(() => {}); }
});
