'use strict';
// Rewind on a real desktop: Notepad, a page in Chrome and one in a private window. What was in front is found
// again by a question and opened, the private page is nowhere, and the file on the disk says nothing to others.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(120)) if (await ok()) return true;
  return false;
};

module.exports = async ({ app, agent, settings, input, socket, talk, wake, parts, browsers, home, eyes }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 200000);
  const captions = [], errors = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => ((asked += body.prompt_cache_options?.prewarm ? 0 : 1), onDelta('tool', 'done ok\n'), { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: 'c' }] });
  talk.on('caption', (c) => captions.push(c.text));
  const server = http.createServer((q, r) => (r.setHeader('content-type', 'text/html'), r.end(q.url.startsWith('/pumps') ? '<title>Heat pump costs</title><h1>What a heat pump costs</h1><p>Installation in an older house.</p>' : '<title>Surprise party</title><p>Nobody may know</p>')));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const at = `http://127.0.0.1:${server.address().port}`;
  const say = async (text) => {
    const n = captions.length;
    talk.submit(text, { during: agent.approval }); // a yes counts for the question that is open while it is said, as in the app
    await until(() => captions.length > n && captions.at(-1), 9000);
    return captions.at(-1) || '';
  };
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    const { store, watcher } = parts.rewind;
    watcher.idle = () => 0; // nobody touches this PC
    await wake({ keyboard: true });
    check('it is off to begin with', !settings.get('rewind') && !watcher.timer);
    check('asked while it is off, he says so', /Rewind is off/.test(await say('what was that site I had open yesterday')), captions.at(-1));
    talk.submit('turn on Rewind');
    check('he asks before he keeps what is on the screen', (await until(() => agent.approval, 9000)) && !settings.get('rewind'));
    check('switched on by a word and a yes', /Rewind is on/.test(await say('yes')) && settings.get('rewind') && !!watcher.timer, `${captions.at(-1)} / set: ${settings.get('rewind')}, runs: ${!!watcher.timer}, still asks: ${!!agent.approval}`);

    const front = async (re) => {
      const w = () => input.listWindows().find((x) => re.test(x.title));
      if (!(await until(w, 20000))) return false;
      input.focusWindow(w().id);
      return until(() => w()?.front, 4000);
    };
    const file = path.join(OUT, 'garden-plan.txt');
    fs.writeFileSync(file, 'Tomatoes by the south wall, beans behind.');
    const pad = spawn('notepad.exe', [file], { stdio: 'ignore' });
    check('Notepad is in front', await front(/garden-plan/));
    check('the document is kept', await until(() => store.within().some((e) => /garden-plan/.test(e.title)), 15000), JSON.stringify(store.within().map((e) => [e.title, e.kind, e.text])));

    const { file: chrome } = browsers.find('chrome');
    const open = (...args) => spawn(chrome, ['--no-first-run', '--no-default-browser-check', '--new-window', ...args], { stdio: 'ignore', detached: true }).unref();
    open(`${at}/pumps`);
    check('Chrome is in front', await front(/^Heat pump costs/));
    await sleep(14000);
    open('--incognito', `${at}/party`);
    check('the private window is in front', await front(/^Surprise party/));
    await sleep(12000);
    const got = await until(async () => (await watcher.prove({ now: true }), store.within().some((e) => /Heat pump/.test(e.title))), 40000);
    check('the page is kept once the history has it', got, JSON.stringify({ kept: store.within().map((e) => e.title), waits: watcher.pending.map((p) => p.what.shown), unproven: [...watcher.unproven] }));
    const page = store.within().find((e) => /Heat pump/.test(e.title));
    check('with its address and its words', page?.url === `${at}/pumps` && /older house/.test(page.text), `${page?.url} ${page?.text}`);
    check('the private one is nowhere', !JSON.stringify([store.within(), watcher.pending]).match(/party|Nobody may/i), store.within().map((e) => e.title).join(' | '));

    check('a question finds it', /Heat pump costs/.test(await say('what was that site about heat pumps I had open today')), captions.at(-1));
    const before = input.listWindows().length;
    await say('open it');
    check('"open it" opens it again', await until(() => input.listWindows().find((w) => w.front && /^Heat pump costs/.test(w.title)) || input.listWindows().length > before, 9000), captions.at(-1));
    store.save();
    const disk = fs.readdirSync(store.dir).map((f) => fs.readFileSync(path.join(store.dir, f)).toString('latin1')).join('');
    check('nobody else can read it from the disk', disk.length > 100 && !/pump|garden/i.test(disk), `${disk.length} bytes`);
    home.open('rewind');
    await until(() => home.window()?.isVisible(), 6000);
    await sleep(1500);
    fs.writeFileSync(path.join(OUT, 'rewind.png'), (await home.window().webContents.capturePage()).toPNG());
    check('"forget the last hour" empties it', /Done/.test(await say('forget the last hour')) && !store.within().length, captions.at(-1));
    check('none of it asked the model', asked === 0, asked);
    pad.kill();
  } catch (e) {
    errors.push(e.stack);
  }
  check('no unexpected errors', !errors.length, errors.join('\n'));
  clearTimeout(watchdog);
  server.close();
  console.log(`${results.filter((x) => !x).length} of ${results.length} failed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
