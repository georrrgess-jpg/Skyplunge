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
  setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 240000);
  const until = async (ok, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (await ok()) return true;
    return false;
  };
  const js = (w, code) => w.webContents.executeJavaScript(code), bar = (code) => js(windows().island, code), own = (code) => js(home.window(), code);
  const photo = async (w, name) => fs.writeFileSync(path.join(OUT, `ui-${name}.png`), (await w.webContents.capturePage()).toPNG());
  const script = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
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
    // The sections stand in the page itself; what is set arrives a moment later, on a slow PC after this line.
    check('a setting is shown as it is', await until(async () => await own("document.querySelector('#look [aria-checked=true]')?.dataset.v") === 'dark' || await own("document.querySelector('#voice [aria-checked=true]')?.dataset.v") === 'off'));
    const PART_OF = { quick: 'settings', sidekick: 'play' }; // these two are a part of another page now, see PAGES in home.js
    for (const look of ['light', 'dark']) {
      await own(`document.querySelector('#look [data-v=${look}]').click()`);
      const all = async () => (await Promise.all([windows().island, windows().overlay, home.window()].map((w) => js(w, 'document.documentElement.dataset.look')))).join();
      check(`${look} reaches every window at once`, await until(async () => (await all()) === [look, look, look].join(), 2500), await all());
      await sleep(300);
      for (const page of home.pages().filter((p) => p !== 'welcome')) {
        home.open(page);
        const there = await until(() => own(`document.body.dataset.page === '${PART_OF[page] || page}'`));
        await sleep(500);
        const text = await own("document.getElementById('page').innerText");
        check(`${page} opens in ${look}`, there && text.length > 20 && !/did not open/.test(text));
        check(`${page} fits its width`, await own("(p => p.scrollWidth <= p.clientWidth + 1)(document.getElementById('page'))"));
        await photo(home.window(), `${page}-${look}`);
      }
      home.open('settings');
      await until(() => own("document.body.dataset.page === 'settings'"));
    }
    // What only answers the window has no page. Whoever is led there anyway sees the one it belongs to, never an empty window.
    const beside = home.beside();
    check('what has no page of its own is known', beside.length > 4, beside.map(([name]) => name).join());
    for (const [name, of] of beside) {
      home.open('start');
      await until(() => own("document.body.dataset.page === 'start'"));
      home.open(name);
      check(`${name} is found on ${of}`, await until(async () => await own(`document.body.dataset.page === '${of.split('#')[0]}'`) && (await own("document.getElementById('page').innerText")).length > 20));
    }
    home.open('settings');
    await until(() => own("document.body.dataset.page === 'settings'"));
    // This machine may have no microphone, no speakers and no key that works. The settings say so where it matters.
    const broken = Object.entries(await parts.trouble.report()).filter(([, v]) => v).map(([k, v]) => `${k}: ${v.id}`), tells = "document.querySelectorAll('#settings .note.trouble').length";
    if (broken.length) check('the settings say what does not work here', await until(async () => (await own(tells)) > 0, 9000), `${broken.join()}; ${await own(tells)} said`);
    else console.log('INFO  nothing is broken here, so the settings have nothing to say about it');

    // --- the window comes with its page in it, and the pages come at once ---
    home.window().close();
    await until(() => !home.window());
    const asked0 = Date.now();
    home.open('settings');
    const seen = await new Promise((resolve) => {
      home.window().once('show', async () => resolve({ ms: Date.now() - asked0, page: await own("document.querySelectorAll('#settings section').length + ' sections on ' + document.body.dataset.page") }));
      setTimeout(() => resolve({ ms: Infinity, page: 'never shown' }), 6000);
    });
    check('the window appears with its page in it', /^\d+ sections on settings$/.test(seen.page), `${seen.ms} ms, ${seen.page}`);
    await photo(home.window(), 'appears');
    await sleep(1500);
    const turns = await own(`(async () => {
      const got = [], rest = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const round of [1, 2]) for (const b of document.querySelectorAll('#nav button[data-page]:not([data-page=tasks]), #pins button[data-page]')) {
        const from = performance.now();
        let last = from, worst = 0, swapped = 0;
        b.click();
        while (performance.now() - from < 500) {
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          worst = Math.max(worst, now - last);
          last = now;
          if (!swapped && document.body.dataset.page === b.dataset.page) swapped = now - from;
        }
        if (round === 2) got.push({ page: b.dataset.page, swapped: Math.round(swapped), worst: Math.round(worst) });
        await rest(50);
      }
      return got;
    })()`);
    const middle = (key) => turns.map((x) => x[key]).sort((a, b) => a - b)[turns.length >> 1];
    console.log(turns.map((x) => `      ${x.page}: there after ${x.swapped} ms, longest frame ${x.worst} ms`).join('\n'));
    check('every page comes', turns.length > 8 && turns.every((x) => x.swapped > 0));
    check('and at once', middle('swapped') < 80 && middle('worst') < 80, `${middle('swapped')} ms, longest frame ${middle('worst')} ms`);

    // --- a key that was really saved, encrypted by Windows, can be taken away again ---
    const given = process.env.BOB_OPENAI_KEY;
    delete process.env.BOB_OPENAI_KEY;
    try {
      const onDisk = () => JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')).secret;
      const before = settings.secret, FAKE = 'sk-test-not-a-real-key-000000000000';
      settings.setKey(FAKE);
      check('a saved key is encrypted and can be read again', settings.key() === FAKE && onDisk() && !Buffer.from(onDisk(), 'base64').includes(FAKE));
      home.window().close();
      await until(() => !home.window());
      home.open('settings');
      await until(() => own("document.getElementById('dropKey')?.hidden === false"));
      await own("document.getElementById('dropKey').click()");
      await sleep(200);
      check('one press only asks', settings.key() === FAKE);
      await own("document.getElementById('dropKey').click()");
      check('the second takes it away, from the disk too', (await until(() => !settings.key())) && !onDisk());
      check('and the page says so', await until(() => own("document.getElementById('dropKey').hidden && /gone/.test(document.getElementById('keySaid').textContent)")));
      await photo(home.window(), 'key-gone');
      settings.secret = before;
      settings.save();
    } finally {
      if (given !== undefined) process.env.BOB_OPENAI_KEY = given;
    }

    // --- an example that is clicked is done ---
    home.open('start');
    await until(() => own("document.querySelectorAll('.say').length > 2"));
    const asked = [];
    agent.on('begin', ({ text }) => asked.push(text));
    script.push('done That is done\n');
    await own("(() => { for (let i = 0; i < 20; i++) { const all = [...document.querySelectorAll('button')], b = all.find((x) => x.matches('.say') && /my screen/.test(x.textContent)); if (b) return b.click(); all.find((x) => x.textContent === 'More ideas').click(); } })()"); // three at a time, others with a press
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
    check('letters narrow it down', await until(async () => (await lines()) > 0 && (await lines()) < 9), await lines()); // “tim” stands in timer, times, timeline and the like
    await photo(windows().island, 'palette');
    await press('Enter');
    check('Enter takes the marked line', await until(async () => /^Set a timer for $/.test(await bar("document.getElementById('text').value"))), await bar("document.getElementById('text').value"));
    await press('Escape', 'Escape');

    // --- a question ---
    script.push('confirm Permanently delete the 3 files in “Old”?\n', 'done Left them\n');
    talk.submit('please clean up my old folder for good');
    check('a question shows its risk and names what its yes does', await until(async () => (await bar("document.getElementById('approval').dataset.risk + document.getElementById('yes').textContent")) === 'lostDelete 3 files', 9000), await bar("document.getElementById('question').textContent + ' ' + document.getElementById('yes').textContent"));
    await sleep(400);
    await photo(windows().island, 'question');
    const at = () => bar("document.activeElement.id");
    setTyping(true);
    await until(async () => (await at()) === 'text');
    await sleep(1100);
    const ways = [];
    for (const key of ['Left', 'Right', 'Escape']) ways.push((await press(key), await at()));
    check('the arrows go to the two answers and Esc comes back, answering nothing', ways.join() === 'no,yes,text' && !!agent.approval, ways.join());
    await photo(windows().island, 'question-keys');
    setTyping(false);
    agent.answer(false);
    await until(() => !agent.running, 6000);

    // --- buttons under an answer ---
    const shell = require('electron').shell, open = shell.openPath, opened = [];
    shell.openPath = async (f) => (opened.push(f), '');
    talk.submit('Take a screenshot');
    const has = () => bar("[...document.querySelectorAll('#acts button')].map((b) => b.textContent).join()");
    check('a picture he took offers to be opened', await until(async () => /^Open/.test(await has()), 9000), await has());
    check('the answer stands under what was asked', (await bar("document.getElementById('line').textContent")) === 'Take a screenshot', await bar("document.getElementById('line').textContent"));
    await photo(windows().island, 'acts');
    await bar("document.querySelector('#acts button')?.click()");
    check('and the button opens it', await until(() => opened.length === 1 && fs.existsSync(opened[0])), opened.join());
    shell.openPath = open;

    // --- what is new on the bar: a title, a card that stays, a place of its own ---
    const { BrowserWindow, screen } = require('electron'), before = new Set(BrowserWindow.getAllWindows());
    parts.text.keep({ title: 'Where is my meeting', text: 'In room 204, at 3 PM.' });
    const card = () => BrowserWindow.getAllWindows().find((w) => !before.has(w) && !w.isDestroyed());
    const up = await until(async () => card()?.isVisible() && /room 204/.test(await js(card(), "document.getElementById('body').textContent")));
    const area = screen.getDisplayMatching(windows().island.getBounds()).workArea, b = card()?.getBounds();
    check('an answer that is kept stands in the corner', up && b.x > area.x + area.width / 2 && b.x + b.width <= area.x + area.width + 40 && b.y < area.y + 80, JSON.stringify(b));
    if (up) await photo(card(), 'kept');
    if (up) await js(card(), "document.getElementById('close').click()");
    check('and is gone when it is closed', await until(() => !card()));
    const { bounds } = screen.getDisplayMatching(windows().island.getBounds()), wide = windows().island.getBounds().width;
    const stands = (x) => until(() => Math.abs(windows().island.getBounds().x - x) <= 2 && windows().island.getBounds().width === wide);
    talk.submit('move your bar to the left');
    check('the bar goes to the left when it is told to', await stands(bounds.x), JSON.stringify(windows().island.getBounds()));
    talk.submit('put your bar back in the middle');
    check('and back, as large as it was', await stands(Math.round(bounds.x + (bounds.width - wide) / 2)), JSON.stringify(windows().island.getBounds()));
  } catch (e) {
    check('no errors on the way', false, e.stack);
  }
  console.log(results.every(Boolean) ? `ALL ${results.length} PASS` : `${results.filter((r) => !r).length} FAILED`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
