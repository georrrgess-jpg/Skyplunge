'use strict';
// Bob's own window and his bar on a real desktop: every page opens, dark and light reach every window, the list
// in the text box works with real keys, a click on an example is done, a picture he took can be opened, a question
// says what it risks. The model is scripted. Pictures of all of it are kept in test-output.
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app, settings, input, socket, agent, talk, wake, setTyping, windows, home, parts, openSettings }) => {
  fs.mkdirSync(OUT, { recursive: true });
  setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 200000);
  const until = async (ok, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (await ok()) return true;
    return false;
  };
  const js = (w, code) => w.webContents.executeJavaScript(code), bar = (code) => js(windows().island, code), own = (code) => js(home.window(), code);
  const photo = async (w, name) => fs.writeFileSync(path.join(OUT, `ui-${name}.png`), (await w.webContents.capturePage()).toPNG());
  const script = [];
  socket.ready = async () => {};
  socket.create = async (_body, { onDelta }) => {
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    await sleep(20);
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  const press = async (...keys) => {
    for (const keyCode of keys) for (const type of ['keyDown', ...(keyCode.length === 1 || keyCode === 'Enter' ? ['char'] : []), 'keyUp']) windows().island.webContents.sendInputEvent({ type, keyCode });
    await sleep(120);
  };
  try {
    await sleep(2500);
    // --- the introduction, then every page ---
    check('the first start opens the introduction', await until(() => home.window() && own("document.body.dataset.page === 'welcome' && !!document.querySelector('.stepIn h1')")));
    await photo(home.window(), 'welcome');
    settings.set({ onboarded: true, voice: 'off', look: 'dark' });
    openSettings();
    check('the settings are a page of the same window', await until(() => own("document.body.dataset.page === 'settings' && document.querySelectorAll('#settings section').length > 5")));
    check('a setting is shown as it is', await own("document.querySelector('#look [aria-checked=true]')?.dataset.v") === 'dark' || await own("document.querySelector('#voice [aria-checked=true]')?.dataset.v") === 'off');
    for (const look of ['light', 'dark']) {
      await own(`document.querySelector('#look [data-v=${look}]').click()`);
      const all = async () => (await Promise.all([windows().island, windows().overlay, home.window()].map((w) => js(w, 'document.documentElement.dataset.look')))).join();
      check(`${look} reaches every window at once`, await until(async () => (await all()) === [look, look, look].join(), 2500), await all());
      await sleep(300);
      for (const page of home.pages().filter((p) => !['welcome', 'wake'].includes(p)) /* the test of his name is a part of the settings */) {
        home.open(page);
        const there = await until(() => own(`document.body.dataset.page === '${page}'`));
        await sleep(500);
        const text = await own("document.getElementById('page').innerText");
        check(`${page} opens in ${look}`, there && text.length > 20 && !/did not open/.test(text));
        check(`${page} fits its width`, await own("(p => p.scrollWidth <= p.clientWidth + 1)(document.getElementById('page'))"));
        await photo(home.window(), `${page}-${look}`);
      }
      home.open('settings');
      await until(() => own("document.body.dataset.page === 'settings'"));
    }

    // --- an example that is clicked is done ---
    home.open('start');
    await until(() => own("document.querySelectorAll('.say').length > 3"));
    const asked = [];
    agent.on('begin', ({ text }) => asked.push(text));
    script.push('done That is done\n');
    await own("[...document.querySelectorAll('.say')].find((b) => /my screen/.test(b.textContent)).click()");
    check('an example starts when it is clicked', await until(() => asked.some((t) => /screen/i.test(t)), 9000), asked.join());
    check('and the window steps aside', await until(() => home.window().isMinimized()));
    await until(() => !agent.running);

    // --- the list in the text box, with keys ---
    await wake({ quiet: true });
    setTyping(true);
    check('the text box opens', await until(() => bar("!document.getElementById('composer').hidden")));
    await press('/');
    const lines = () => bar("document.querySelectorAll('#palette [role=option]').length");
    check('a slash lists what he can do', (await until(async () => (await lines()) > 10)), await lines());
    await press('t', 'i', 'm');
    check('letters narrow it down', await until(async () => (await lines()) > 0 && (await lines()) < 6), await lines());
    await photo(windows().island, 'palette');
    await press('Enter');
    check('Enter takes the marked line', await until(async () => /^Set a timer for $/.test(await bar("document.getElementById('text').value"))), await bar("document.getElementById('text').value"));
    await press('Escape', 'Escape');

    // --- a question ---
    script.push('confirm Permanently delete the 3 files in “Old”?\n', 'done Left them\n');
    talk.submit('please clean up my old folder for good');
    check('a question shows its risk and names what its yes does', await until(async () => (await bar("document.getElementById('approval').dataset.risk + document.getElementById('yes').textContent")) === 'lostYes, delete', 9000), await bar("document.getElementById('question').textContent + ' ' + document.getElementById('yes').textContent"));
    await sleep(400);
    await photo(windows().island, 'question');
    agent.answer(false);
    await until(() => !agent.running, 6000);

    // --- buttons under an answer ---
    const shell = require('electron').shell, open = shell.openPath, opened = [];
    shell.openPath = async (f) => (opened.push(f), '');
    talk.submit('Take a screenshot');
    const has = () => bar("[...document.querySelectorAll('#acts button')].map((b) => b.textContent).join()");
    check('a picture he took offers to be opened', await until(async () => /^Open/.test(await has()), 9000), await has());
    await photo(windows().island, 'acts');
    await bar("document.querySelector('#acts button')?.click()");
    check('and the button opens it', await until(() => opened.length === 1 && fs.existsSync(opened[0])), opened.join());
    shell.openPath = open;
  } catch (e) {
    check('no errors on the way', false, e.stack);
  }
  console.log(results.every(Boolean) ? `ALL ${results.length} PASS` : `${results.filter((r) => !r).length} FAILED`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
