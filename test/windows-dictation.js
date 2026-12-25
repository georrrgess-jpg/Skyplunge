'use strict';
// "Take dictation" on a real Windows desktop: what is said goes into the real Notepad, with signs and changes by voice.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await ok()) return true;
  return false;
};

module.exports = async ({ app, parts, settings, input, uia, socket, talk, wake, eyes }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const errors = [], captions = [];
  let asked = 0;
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.create = async (body) => ((asked += body.prompt_cache_options?.prewarm ? 0 : 1), { id: 'r', usage: {}, output: [] });
  talk.on('caption', (c) => c.text && captions.push(c.text));
  let pad;
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, budget: 50, approval: 'risky', voice: 'off' });
    await wake({ keyboard: true });
    const file = path.join(OUT, 'dictated.txt');
    fs.writeFileSync(file, '');
    pad = spawn('notepad.exe', [file], { stdio: 'ignore' });
    const window = () => input.listWindows().find((w) => /dictated/i.test(w.title) && /notepad/i.test(`${w.title} ${w.exe}`));
    check('Notepad is open', await until(window, 15000));
    const { id } = window(), { scribe } = parts.dictation;
    input.focusWindow(id);
    await until(() => window()?.front);
    await sleep(600);
    const text = async () => String((await uia.text(id).catch(() => '')) || '').replace(/\r\n?/g, '\n').trimEnd();
    const said = async (...list) => {
      for (const s of list) {
        talk.onFinal(s, {});
        await sleep(30);
        await scribe.busy;
      }
      await sleep(200);
    };
    const is = async (name, wanted) => {
      let got;
      check(name, await until(async () => (got = await text()) === wanted, 2500), got);
    };
    await said('Take dictation.');
    check('it is on', scribe.active, captions.at(-1));
    const t = Date.now();
    await said('Dear Anna, comma, new line.', 'Thank you for the flowers.');
    console.log(`      two sentences in ${Date.now() - t - 200} ms`);
    await is('signs and lines', 'Dear Anna,\nThank you for the flowers');
    await said('And for the cake.', 'We loved both of them.');
    await is('a pause does not end a sentence', 'Dear Anna,\nThank you for the flowers and for the cake. We loved both of them');
    await said('Scratch that.');
    await is('“scratch that”', 'Dear Anna,\nThank you for the flowers and for the cake.');
    await said('Tom took two pieces.', 'Change Tom to Peter.');
    await is('“change Tom to Peter”', 'Dear Anna,\nThank you for the flowers and for the cake. Peter took two pieces');
    await sleep(2600);
    await is('the full stop comes by itself', 'Dear Anna,\nThank you for the flowers and for the cake. Peter took two pieces.');
    fs.writeFileSync(path.join(OUT, 'dictation.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    // They put the cursor somewhere else: nothing there is erased.
    for (const down of [true, false]) input.raw.keyEvent('home', down);
    await sleep(500);
    const before = await text();
    await said('Scratch that.');
    await is('with the cursor elsewhere nothing is erased', before);
    for (const down of [true, false]) input.raw.keyEvent('end', down);
    await sleep(500);
    await said('We went home.');
    await is('at another place he sees that a space and a capital are wanted', `${before} We went home`);
    await said('Stop dictation.');
    check('“stop dictation” ends it', await until(() => !scribe.active, 2000), captions.at(-1));
    check('no model was asked', asked === 0, asked);
  } catch (e) {
    errors.push(e.stack);
  }
  pad?.kill();
  check('no unexpected errors', !errors.length, errors.join('\n'));
  clearTimeout(watchdog);
  console.log(`${results.filter((x) => !x).length} of ${results.length} failed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
