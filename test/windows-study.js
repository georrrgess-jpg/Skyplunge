'use strict';
// The study coach on a real Windows desktop: notes from a document, a quiz in the bar and on the page,
// other requests meanwhile, and all of it still there afterwards. What the model would say is scripted.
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
const NOTES = 'Mitochondria make most of the energy of a cell.\n\nThe nucleus holds the DNA of the cell.\n\nThe cell was discovered by Robert Hooke in 1665, when he looked at cork under a microscope.\n';
const CARDS = { cards: [
  { q: 'What makes most of a cell’s energy?', a: 'Mitochondria', also: [], hint: 'It has folds inside', topic: 'Parts', from: 'Mitochondria make most of the energy of a cell.' },
  { q: 'What does the nucleus hold?', a: 'The DNA', also: ['genes'], hint: '', topic: 'Parts', from: 'The nucleus holds the DNA of the cell.' },
  { q: 'When was the cell discovered?', a: '1665', also: [], hint: '', topic: 'History', from: 'The cell was discovered by Robert Hooke in 1665' },
] };

module.exports = async ({ app, settings, socket, talk, wake, parts, home, files }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 58000);
  const captions = [], errors = [], sent = [], script = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    if (body.prompt_cache_options?.prewarm) return { id: 'warm', usage: { input_tokens: 9000, output_tokens: 0 }, output: [] }; // his instructions go into the cache; nothing is asked
    const text = script.length ? script.shift() : '{}';
    sent.push(JSON.stringify(body));
    onDelta('text', text);
    return { id: `r${Math.random()}`, usage: { input_tokens: 800, output_tokens: 200 }, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
  };
  talk.on('caption', (c) => captions.push(c.text || ''));
  const { study } = parts, said = (re, ms) => until(() => captions.some((c) => re.test(c)), ms);
  const say = async (text, re) => {
    captions.length = 0;
    talk.submit(text);
    check(text, await said(re, 6000), captions.at(-1));
  };
  try {
    settings.set({ onboarded: true, learning: false, budget: 50, voice: 'off' });
    await wake({ keyboard: true });
    const file = path.join(OUT, 'Biology notes.txt');
    fs.writeFileSync(file, NOTES);
    files.find = async () => [{ file, score: 5, time: Date.now() }];
    script.push(JSON.stringify(CARDS));
    await say('quiz me on my biology notes', /Here’s the first\.\n/);
    check('the notes went out once', sent.length === 1 && sent[0].includes('Robert Hooke'), sent.length);

    home.open('study');
    check('the page is there', await until(() => home.window()?.isVisible(), 8000));
    const page = (code) => home.window().webContents.executeJavaScript(code, true).catch((e) => e.message);
    check('with the card on it', await until(() => page(`!!document.querySelector('.st-card h2')`), 8000));
    await sleep(500);
    fs.writeFileSync(path.join(OUT, 'study-quiz.png'), (await home.window().webContents.capturePage()).toPNG());
    await say('hint', /folds inside/);
    await say('it’s the mitochondria', /nucleus hold/);
    const windows = study.quiz.now.done;
    await say('what is 12 times 12', /144/);
    check('that was no answer to the card', study.quiz.now?.done === windows);
    await page(`(() => { const i = document.querySelector('.st-answer input'); i.value = 'dna'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
    check('answered on the page', await until(() => study.quiz.now?.done === 2), study.quiz.now?.done);
    check('nobody was asked about it', sent.length === 1, sent.length);
    check('and how it was stays there', await until(() => page(`!!document.querySelector('.st-card.done .st-foot')`)));
    await say('I don’t know', /It’s 1665\./);
    await say('sixteen sixty-five', /That’s it: 1 of 3 right/);
    check('what was missed is for tomorrow', study.decks.decks[0].cards.every((c) => c.due === study.decks.today + 1));
    await say('I have a biology exam in 5 days', /Biology notes is/);
    await sleep(700);
    fs.writeFileSync(path.join(OUT, 'study-page.png'), (await home.window().webContents.capturePage()).toPNG());
    await page(`window.bobApi.invoke('home:call', { page: 'study', name: 'example' }).then(() => true)`);
    await say('multiple choice quiz on the solar system', /\bA[,.:)]? /);
    check('with its options on the page', await until(() => page(`document.querySelectorAll('.st-card .option').length >= 3`)));
    fs.writeFileSync(path.join(OUT, 'study-choice.png'), (await home.window().webContents.capturePage()).toPNG());
    talk.submit('stop the quiz');
    check('it stops', await until(() => !study.quiz.going));
    await say('test me like an exam on the solar system, 10 questions, 10 minutes', /10 questions/);
    check('the exam is on the page', await until(() => page(`document.querySelectorAll('.st-play .dots > *').length === 10`)));
    fs.writeFileSync(path.join(OUT, 'study-exam.png'), (await home.window().webContents.capturePage()).toPNG());
    study.decks.save();
    const { Decks } = require('../src/main/study/store'), again = new Decks(study.decks.file);
    check('all of it is in the file', again.named('Biology notes')?.cards.length === 3 && again.named('Biology notes').exam === study.decks.today + 5);
  } catch (e) {
    check('no trouble on the way', false, e.stack);
  }
  check('no errors', !errors.length, errors.join('\n').slice(0, 600));
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
