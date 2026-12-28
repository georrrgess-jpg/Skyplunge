'use strict';
// The page "Videos" and the card of a step that waits, with the real part behind them: dark and light, narrow and wide,
// large words, and what the buttons do. BOB_DOCUMENTS_SHOTS=folder keeps the pictures.
const { open, clean, skip } = require('./documents-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { Tape } = require('./video-tape');

const FILM = {
  title: 'Fix a dark photo in ten minutes', by: 'Mara’s Darkroom', length: 754,
  chapters: [{ at: 0, title: 'Hello' }, { at: 38, title: 'Crop it first' }, { at: 205, title: 'Light and color' }, { at: 431, title: 'Sharpen' }, { at: 610, title: 'Save for the web' }],
  rows: [[2, 'hi everybody and welcome to my darkroom'], [40, 'open the image menu and choose crop to selection'], [52, 'set the width to 1600 and press apply'], [206, 'now go to colors, color temperature'], [214, 'I set the warmth to 35 because this was a cloudy day'], [240, 'press OK'], [433, 'under filters choose sharpen'], [440, 'I leave the amount at 0.6'], [612, 'go to file, export as'], [620, 'choose the quality 85 and press export']].map(([at, t]) => [at, at + 9, t]),
};
const STEPS = { title: 'Fix a dark photo', program: 'GIMP', version: '2.10', file: 'photo', steps: [
  { at: 40, does: 'menu', path: ['Image', 'Crop to Selection'], label: 'Crop to Selection', words: 'Crop the photo to what you selected', changes: 'only the selected part is left', see: ['Crop'] },
  { at: 52, does: 'set', label: 'Width', value: '1600', words: 'Make it 1600 pixels wide', changes: 'the size in the box changes' },
  { at: 206, does: 'menu', path: ['Colors', 'Color Temperature'], label: 'Color Temperature', words: 'Open the color temperature', changes: 'a small window opens' },
  { at: 214, does: 'set', label: 'Warmth', value: '35', words: 'Make it warmer', taste: true, why: 'it depends on the light in your photo' },
  { at: 240, does: 'press', label: 'OK', words: 'Close the window' },
  { at: 434, does: 'hand', label: '', words: 'Paint over the eyes with the brush', changes: 'the eyes are brighter' },
  { at: 612, does: 'menu', path: ['File', 'Export As'], label: 'Export As', words: 'Save it for the web', changes: 'the window for saving opens' },
] };
const once = async (body) => {
  const text = body.input[0].content.map((c) => c.text || '').join('\n'), n = (w) => Number(/\[(\d+)\]/.exec(text.split(/\n|","/).find((l) => l.toLowerCase().includes(w)) || '')?.[1] || 0);
  const data = /list of steps/.test(body.instructions) ? STEPS
    : /main points/.test(body.instructions) ? { about: 'How to rescue a dark photo in a few steps.', points: [{ at: n('crop to selection'), text: 'Crop first, so that you judge only what stays.', quote: 'open the image menu and choose crop to selection' }, { at: n('cloudy day'), text: 'Warmer light takes away the gray of a cloudy day.', quote: 'I set the warmth to 35 because this was a cloudy day' }, { at: n('sharpen'), text: 'Sharpen at the end, and only a little.', quote: 'under filters choose sharpen' }, { at: n('quality 85'), text: 'Quality 85 is enough for the web.', quote: 'choose the quality 85 and press export' }] }
      : /You see one still/.test(body.instructions) ? { shows: 'different', text: '38' }
        : /warm/i.test(text) ? { found: true, answer: 'She sets the warmth to 35, because it was a cloudy day.', at: n('cloudy day'), quote: 'I set the warmth to 35 because this was a cloudy day', value: '35', kind: 'number' } : { found: false };
  return { usage: {}, output: [{ type: 'message', content: [{ text: JSON.stringify(data) }] }] };
};
async function videos(t, options = {}) {
  const agent = Object.assign(new EventEmitter(), { limit: 5, spent: 0, running: false, socket: { once }, thrift: { pick: () => ({ model: 'gpt-6.1-terra', tier: 'standard', effort: 'low' }), cost: () => 0.004 }, front: () => ({ id: 1, exe: 'gimp', title: 'harbor.png-1.0 - GIMP' }), input: { foregroundTitle: () => '', listWindows: () => [] }, halt() {} });
  const input = agent.input;
  const learned = [{ id: 'a', name: 'Fix a dark photo', runs: 3, last: 1, lines: ['a', 'b', 'c'], params: [], how: { clean: 2, program: 'GIMP', video: { title: 'x' }, steps: [] } }];
  const skills = { store: { items: options.learned ? learned : [], get: () => null }, talk: {} };
  const r = await open(t, { page: 'video', once, also: ['video'], parts: { skills }, ...options, ctx: { agent, input, apps: { find: () => null }, files: { find: async (name) => [{ file: path.join(options.dir || '/home/me/Pictures', name), score: 9 }], open: async () => {} }, makeWindow: null, listen() {}, onSettings() {} } });
  const part = r.ctx.parts.video, { session, lesson } = part.inside.core();
  const tape = new Tape({ ...FILM, ...options.film });
  session.front = session.visit = async () => tape;
  return { ...r, part, session, lesson, tape };
}
const looks = [['dark', 1180], ['light', 1180], ['dark', 460], ['light', 720]];

test('before anything is open', { skip }, async (t) => {
  for (const [theme, width] of looks.slice(0, 3)) await clean(await videos(t, { theme, width, learned: theme === 'light' }), `video empty ${theme} ${width}`);
});
test('a question, its place, other places and the main points', { skip }, async (t) => {
  for (const [theme, width] of looks) {
    const r = await videos(t, { theme, width }), { p } = r;
    await p.getByLabel('Your question about the video').fill('How warm does she make it?');
    await p.keyboard.press('Enter');
    await p.getByText('She sets the warmth to 35', { exact: false }).first().waitFor();
    assert.match(await p.locator('.vid-answer').innerText(), /picture shows 38 there/);
    assert.deepEqual(r.tape.did.filter((d) => d.do === 'seek').map((d) => d.at), [209]);
    await p.locator('.vid-answer .vid-time').first().click();
    await p.waitForTimeout(50);
    assert.equal(r.tape.did.filter((d) => d.do === 'seek').length, 2);
    await r.press('Main points');
    await p.locator('.vid-points').getByText('Quality 85 is enough').waitFor();
    await clean(r, `video answer ${theme} ${width}`);
    await p.getByText('5 chapters').click();
    await p.getByRole('button', { name: 'Play from 7 minutes 11 seconds: Sharpen' }).click();
    await p.waitForTimeout(50);
    assert.equal(r.tape.f.at, 431);
  }
});
test('the steps of a tutorial: taken out, a value set, and what a run looks like', { skip }, async (t) => {
  for (const [theme, width] of looks) {
    const r = await videos(t, { theme, width }), { p, lesson } = r;
    await r.press('Do what it shows');
    await p.getByText('Crop the photo to what you selected').waitFor();
    assert.match(await p.locator('.vid-file').innerText(), /harbor\.png/);
    await p.getByRole('button', { name: 'Step 2: take it out' }).click();
    await p.locator('.vid-step.out').waitFor();
    await p.getByLabel('Step 4: your value').fill('20');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(60);
    assert.equal(lesson.values.s4, '20');
    assert.equal(lesson.kept.length, 6);
    await clean(r, `video steps ${theme} ${width}`);
    if (theme === 'light' && width > 1000) continue; // the narrow and the dark one show the rest
    // While it runs, and while a step waits for them
    lesson.phase = 'running';
    lesson.did.add('s1');
    lesson.at = { step: 's3', does: 'search' };
    void lesson.wait({ kind: 'missing', step: lesson.step('s3'), still: '' });
    await p.getByText('I don’t find “Color Temperature” here', { exact: false }).waitFor();
    await clean(r, `video waits ${theme} ${width}`);
    lesson.waiting.end({ kind: 'stop' });
    Object.assign(lesson, { phase: 'done', offerKeep: true, at: null });
    lesson.how.steps.forEach((s) => lesson.did.add(s.id));
    lesson.file.copy = '/home/me/Pictures/harbor (copy).png';
    lesson.changed();
    await p.getByLabel('Name of the skill').waitFor().catch(() => {});
    await p.getByRole('button', { name: 'Keep it' }).waitFor();
    await clean(r, `video done ${theme} ${width}`);
  }
});
test('without captions: what listening costs, and a chapter to choose', { skip }, async (t) => {
  const r = await videos(t, { film: { rows: [] } }), { p } = r;
  await r.press('Read it');
  await p.getByRole('button', { name: 'Listen to it' }).waitFor();
  await clean(r, 'video no captions dark 1180');
  const long = await videos(t, { theme: 'light', film: { length: 5400, chapters: [{ at: 0, title: 'Hello' }, { at: 300, title: 'Crop it first' }, { at: 2000, title: 'Light and color' }] } });
  await long.press('Do what it shows');
  await long.p.getByText('Which chapter?').waitFor();
  await clean(long, 'video chapters light 1180');
});
