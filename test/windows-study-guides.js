'use strict';
// Study guides on a real Windows desktop: one written from a document, read on the page, explained back, and really put on
// paper, the cheat sheet on exactly one page. What the model would say is scripted.
const fs = require('fs');
const path = require('path');
const { NOTES, GUIDE, HEARD, TOLD } = require('./pretend-guide');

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
const sheets = (pdf) => (pdf.toString('latin1').match(/\/Type\s*\/Page(?!s)/g) || []).length;

module.exports = async ({ app, settings, socket, talk, wake, parts, home, files }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const captions = [], errors = [], sent = [], script = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    if (body.prompt_cache_options?.prewarm) return { id: 'warm', usage: { input_tokens: 9000, output_tokens: 0 }, output: [] };
    const text = script.length ? script.shift() : '{}';
    sent.push(JSON.stringify(body));
    for (let i = 0; i < text.length; i += 400) onDelta('text', text.slice(i, i + 400)), await sleep(5);
    return { id: `r${Math.random()}`, usage: { input_tokens: 800, output_tokens: 200 }, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
  };
  talk.on('caption', (c) => captions.push(c.text || ''));
  const { guides } = parts['study-guides'], paper = require('../src/main/study-guides/paper'), { subject, figure } = parts.learn;
  const picture = async (name) => fs.writeFileSync(path.join(OUT, name), (await home.window().webContents.capturePage()).toPNG());
  try {
    settings.set({ onboarded: true, learning: false, budget: 50, voice: 'off' });
    await wake({ keyboard: true });
    check('the one to begin with is there', guides.all.length === 1 && guides.all[0].kind === 'example');
    const file = path.join(OUT, 'Biology notes.txt');
    fs.writeFileSync(file, NOTES);
    files.find = async () => [{ file, score: 5, time: Date.now() }];
    script.push(JSON.stringify(GUIDE));
    talk.submit('make a study guide from my biology notes');
    const mine = () => guides.all.find((g) => g.kind === 'notes' && g.parts.length === GUIDE.parts.length && g.todo === null);
    check('a guide from a document', await until(mine, 9000), captions.at(-1));
    check('the notes went out once', sent.length === 1, sent.length);
    check('its page is open', await until(() => home.window()?.isVisible(), 8000));
    const page = (code) => home.window().webContents.executeJavaScript(code, true).catch((e) => e.message);
    check('with all its parts', await until(async () => (await page(`document.querySelectorAll('.sg-part').length`)) === GUIDE.parts.length, 8000));
    check('and a drawing', await page(`document.querySelectorAll('.sg-part .figure svg').length`) > 0);
    await sleep(600);
    await picture('study-guide.png');

    const g = mine();
    for (const a4 of [true, false]) {
      const pdf = await paper.print(paper.dress(g, { subject, figure }, a4), 'sheet');
      fs.writeFileSync(path.join(OUT, `cheat-sheet-${a4 ? 'a4' : 'letter'}.pdf`), pdf);
      check(`the cheat sheet is one page, ${a4 ? 'A4' : 'Letter'}`, sheets(pdf) === 1, sheets(pdf));
    }
    const whole = await paper.print(paper.dress(g, { subject, figure }, true), 'guide');
    fs.writeFileSync(path.join(OUT, 'study-guide.pdf'), whole);
    check('the guide prints on several', sheets(whole) > 1, sheets(whole));
    check('nothing is left in the temporary folder', await until(() => !fs.readdirSync(app.getPath('temp')).some((f) => f.startsWith(`bob-guide-${process.pid}-`)), 2000));

    talk.submit('let me explain it to you');
    check('he listens', await until(() => page(`!!document.querySelector('.sg-mouth textarea')`), 6000), captions.at(-1));
    script.push(JSON.stringify(HEARD));
    talk.submit(TOLD);
    talk.submit('that’s it');
    check('and says what was missing', await until(() => page(`!!document.querySelector('.sg-points li')`), 8000), captions.at(-1));
    await sleep(500);
    await picture('study-guide-explained.png');
    const { Guides } = require('../src/main/study-guides/store');
    check('all of it is in the file', await until(() => new Guides(guides.file).all.some((x) => x.id === g.id && x.parts.some((p) => p.taught.length)), 4000));
  } catch (e) {
    check('no trouble on the way', false, e.stack);
  }
  check('no errors', !errors.length, errors.join('\n').slice(0, 600));
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
