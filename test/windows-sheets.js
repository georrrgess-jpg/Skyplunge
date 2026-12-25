'use strict';
// Worksheets on a real Windows desktop: one made by voice, worked on with help and on the page, marked, then as a PDF and
// for Word, and all of it still there afterwards. What the model would say is scripted.
const fs = require('fs');
const path = require('path');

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
const SHEET = { title: 'Speed and way', subject: 'Physics', intro: 'Show your working.', questions: [
  { type: 'number', q: 'A train goes 90 km/h for 2 h. How far does it get?', value: 180, unit: 'km', formula: 'v*t', values: { v: 90, t: 2 }, topic: 'Way', points: 2, level: 1, hints: ['Way is speed times time.', 'Every hour it gets 90 km further.'], steps: [{ do: '$90 * 2 = 180$', why: 'Speed times time.' }], mistake: 'Dividing.' },
  { type: 'solve', q: 'Solve $3t = 12$ for the time.', answer: 't = 4', test: '3*t = 12', topic: 'Time', points: 2, level: 2, hints: ['Undo the 3.'], steps: [{ do: '$t = 4$', why: 'Divide both sides by 3.' }] },
  { type: 'choice', q: 'Which unit is one of speed?', choices: ['km', 'm/s', 'kg', 's'], right: [1], topic: 'Units', points: 1, level: 1, hints: ['A way in a time.'], steps: [{ do: 'm/s is a way in a time.', why: 'That is what speed is.' }] },
] };

module.exports = async ({ app, settings, socket, talk, wake, parts, home }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const captions = [], errors = [], sent = [], script = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    if (body.prompt_cache_options?.prewarm) return { id: 'warm', usage: { input_tokens: 9000, output_tokens: 0 }, output: [] };
    const text = script.length ? script.shift() : '{}';
    sent.push(JSON.stringify(body));
    for (let i = 0; i < text.length; i += 60) onDelta('text', text.slice(i, i + 60)), await sleep(2);
    return { id: `r${Math.random()}`, usage: { input_tokens: 800, output_tokens: 900 }, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
  };
  talk.on('caption', (c) => captions.push(c.text || ''));
  const { sheets, coach } = parts.sheets;
  const say = async (text, re) => {
    captions.length = 0;
    talk.submit(text);
    check(text, await until(() => captions.some((c) => re.test(c)), 6000), captions.at(-1));
  };
  const picture = async (name) => fs.writeFileSync(path.join(OUT, name), (await home.window().webContents.capturePage()).toPNG());
  const page = (code) => home.window().webContents.executeJavaScript(code, true).catch((e) => e.message);
  try {
    settings.set({ onboarded: true, learning: false, budget: 50, voice: 'off' });
    await wake({ keyboard: true });
    script.push(JSON.stringify(SHEET));
    await say('make me a worksheet on speed, 3 questions', /Your worksheet is ready: Speed and way, 3 questions/);
    check('one question made all of it', sent.length === 1, sent.length);
    check('the page is there with the first one', await until(() => home.window()?.isVisible(), 8000) && await until(() => page(`!!document.querySelector('.sh-q input')`), 8000));
    await sleep(600);
    await picture('sheets-question.png');
    await say('hint', /speed times time/i);
    await say('is it 180 km?', /right|that’s it|yes/i);
    await say('next question', /Question 2/);
    await page(`(() => { const [w] = document.querySelectorAll('.sh-q textarea'), f = document.querySelector('.sh-final input'); w.value = 't = 12 / 3'; w.dispatchEvent(new Event('input')); f.value = '4'; f.dispatchEvent(new Event('input')); })()`);
    check('what is typed is kept', await until(() => coach.sheet?.work[coach.q.id]?.a?.final === '4', 3000));
    await say('check my answer', /right|that’s it|yes/i);
    check('nobody was asked for that', sent.length === 1, sent.length);
    await say('go to question 3', /Question 3/);
    await say('hand it in', /still empty/);
    await say('hand it in', /You have 4 of 5 points/);
    await sleep(700);
    await picture('sheets-result.png');

    const { id } = coach.sheet, invoke = (name, data) => page(`window.bobApi.invoke('home:call', { page: 'sheets', name: ${JSON.stringify(name)}, data: ${JSON.stringify(data)} })`);
    for (const [as, head] of [['pdf', '%PDF'], ['docx', 'PK']]) {
      const got = await invoke('saveAs', { id, as, key: true }), file = got?.value;
      const ok = typeof file === 'string' && fs.existsSync(file);
      check(`saved as ${as}`, ok && fs.readFileSync(file).subarray(0, head.length).toString() === head, ok ? fs.statSync(file).size : JSON.stringify(got).slice(0, 200));
      if (ok) fs.copyFileSync(file, path.join(OUT, `sheets.${as}`)), fs.unlinkSync(file);
    }
    sheets.close();
    const { Sheets } = require('../src/main/sheets/store'), again = new Sheets(sheets.dir), kept = again.get(id);
    check('all of it is in the file', kept?.done > 0 && kept.questions.length === 3 && again.sum(kept).got === 4);
  } catch (e) {
    check('no trouble on the way', false, e.stack);
  }
  check('no errors', !errors.length, errors.join('\n').slice(0, 600));
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
