'use strict';
// Memory and the search in the user's files on a real Windows desktop: SQLite and
// the PDF reader in their own process, inside the packed app's archive too,
// files that are only in the cloud, and files that others hold open. OpenAI is a stand-in.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { put, PAPERS } = require('./pretend-docs');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app, settings, files, home, talk, chat, eyes, windows, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 200000);
  const { library } = parts.library, { memory } = parts.memory;
  const until = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (ok()) return true;
    return false;
  };
  try {
    settings.set({ onboarded: true });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-files-')), many = { ...PAPERS };
    for (let i = 0; i < 400; i++) many[`Documents/Archive/note ${i}.txt`] = `Meeting ${i}. We spoke about the garden, the weather and the price of bread. The next one is on day ${i}.`;
    const roots = put(dir, many);
    files.roots = () => roots;
    // Marked as "only in the cloud", the way OneDrive marks them.
    const cloud = path.join(dir, 'Documents', 'cloud.txt');
    if (process.platform === 'win32') {
      fs.writeFileSync(cloud, 'x');
      require('child_process').execFileSync('fsutil', ['sparse', 'setflag', cloud]);
      fs.truncateSync(cloud, 0);
      fs.truncateSync(cloud, 1 << 20);
    }
    let last = performance.now(), worst = 0;
    const beat = setInterval(() => ((worst = Math.max(worst, performance.now() - last - 10)), (last = performance.now())), 10);
    let t = Date.now();
    await library.update();
    await library.pace(true);
    const read = await until(() => library.status.state === 'idle' && library.status.files >= 400, 90000);
    clearInterval(beat);
    const s = library.status;
    check('reads all documents in a process of its own', read && s.files >= Object.keys(many).length && !s.failed, `${s.files} files in ${Date.now() - t} ms, ${s.failed} failed`);
    check('Bob himself is not held up', worst < 150, `at most ${Math.round(worst)} ms`);
    if (process.platform === 'win32') check('leaves files in the cloud where they are', s.cloud === 1, s.cloud);
    t = performance.now();
    const pdf = await library.search('When does my lease end?');
    check('finds it in a PDF', /31 March 2027/.test(pdf[0]?.text) && /page 1/.test(pdf[0].place), `${Math.round(performance.now() - t)} ms`);
    const given = [], ask = chat.ask;
    chat.ask = async (text, o = {}) => (given.push(o.given), { kind: 'answer', text: 'On 31 March 2027. That is in “Elm Street 14”.' });
    await talk.submit('When does my lease end?');
    await until(() => given.length, 4000);
    check('answers out loud from the papers', /Elm Street 14\.pdf, page 1/.test(given[0] || ''));
    chat.ask = ask;
    await talk.submit('remember that Dana is my manager');
    await sleep(200);
    check('remembers a fact', memory.items.some((f) => /Dana is my manager/.test(f.text)) && fs.existsSync(path.join(app.getPath('userData'), 'memory.json')));
    home.open('files');
    await sleep(1500);
    home.tell('files', { query: 'landlord deposit' });
    await sleep(900);
    const marks = await windows().home.webContents.executeJavaScript('document.querySelectorAll("mark").length');
    check('the page shows the passages', marks > 0, marks);
    fs.writeFileSync(path.join(OUT, 'files-page.png'), await eyes.full());
    talk.emit('prefer', { fileSearch: false });
    const wiped = await until(() => !fs.existsSync(library.file), 8000);
    check('switched off, the index is gone from the disk', wiped);
  } catch (e) {
    check('ran to the end', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
