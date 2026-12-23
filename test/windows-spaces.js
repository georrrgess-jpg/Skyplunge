'use strict';
// Setups on a real Windows: Notepad with a file, a folder and Chrome with two pages are saved
// with one sentence, closed, and brought back with another, each to the pixel. A private window
// of Chrome must leave no trace. No model is asked for any of it.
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
  return !!ok;
};
const PAGES = { '/rivers': 'Rivers and deltas', '/lakes': 'Lakes of the north', '/hidden': 'Birthday surprise' };
const near = (a, b, by = 4) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= by);
const at = (p) => p && `${p.state || ''} ${p.x},${p.y} ${p.w}x${p.h}`;

module.exports = async ({ app, socket, talk, wake, parts, input, eyes, settings, home, windows, agent, uia }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 200000);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    onDelta('tool', 'done ok\n');
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] };
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const { store, look } = parts.spaces;
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const find = (re, exe) => input.listWindows().find((w) => re.test(w.title) && (!exe || w.exe === exe));
  const all = () => input.listWindows().map((w) => `${w.exe}: ${w.title}`).join(' | ');
  const server = http.createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>${PAGES[req.url] || 'Nothing'}</title><h1>${PAGES[req.url] || ''}</h1>`));
  try {
    settings.set({ look: 'dark', onboarded: true });
    windows().home?.close();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`, dir = path.join(app.getPath('documents'), 'Bob lectures'), notes = path.join(dir, 'bob school notes.txt');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(notes, 'Rivers carry sand.\r\n');
    // Whatever the machine came up with is out of the way.
    for (const w of input.listWindows()) input.showForeground('minimize', w.id);
    spawn('notepad.exe', [notes], { detached: true, stdio: 'ignore' }).unref();
    spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore' }).unref();
    const chrome = agent.browsers.find('chrome');
    check('Chrome is there', !!chrome, chrome?.file);
    const open = (...args) => spawn(chrome.file, [...chrome.args(), ...args], { detached: true, stdio: 'ignore' }).unref();
    open('--new-window', `${base}/rivers`, `${base}/lakes`);
    const pad = await until(() => find(/bob school notes/i)), folder = await until(() => find(/bob lectures/i, 'explorer')), web = await until(() => find(/rivers and deltas|lakes of the north/i, 'chrome'), 25000);
    if (!check('Notepad, the folder and Chrome are open', pad && folder && web, all())) throw new Error('cannot go on without them');

    // --- where windows are, and putting them somewhere ---
    const [screen] = parts.spaces.opener.screens(), { work } = screen, half = Math.round(work.w / 2), tall = Math.round(work.h / 2);
    const WANT = { pad: { x: work.x, y: work.y, w: half, h: tall }, folder: { x: work.x, y: work.y + tall, w: half, h: work.h - tall }, web: { x: work.x + half, y: work.y, w: work.w - half, h: work.h } };
    const ids = { pad: pad.id, folder: folder.id, web: web.id };
    for (const k of Object.keys(WANT)) {
      const t = Date.now(), ok = await input.putWindow(ids[k], { state: 'normal', ...WANT[k] });
      check(`puts a window in its place: ${k}`, ok && (await until(() => near(input.placement(ids[k]), WANT[k]), 1500)), `${at(input.placement(ids[k]))}, wanted ${at(WANT[k])}, ${Date.now() - t} ms`);
    }
    await input.putWindow(ids.folder, { state: 'max', ...WANT.folder });
    check('full size keeps the place that it goes back to', input.placement(ids.folder).state === 'max' && near(input.placement(ids.folder), WANT.folder, 12), at(input.placement(ids.folder)));
    await input.putWindow(ids.folder, { state: 'normal', ...WANT.folder });
    check('and back', await until(() => input.placement(ids.folder).state === 'normal' && near(input.placement(ids.folder), WANT.folder), 1500), at(input.placement(ids.folder)));

    // --- the addresses of tabs ---
    open('--incognito', `${base}/hidden`);
    const hidden = await until(() => find(/birthday surprise/i, 'chrome'), 15000);
    check('a private window is open', !!hidden, hidden?.title);
    if (hidden) check('it is known for what it is', await until(async () => (await uia.address(hidden.id, input.windowInfo(hidden.id)))?.hidden, 6000), JSON.stringify(await uia.address(hidden.id, input.windowInfo(hidden.id))));
    check('and the other one too', (await until(() => uia.address(web.id, input.windowInfo(web.id)), 5000))?.hidden === false, JSON.stringify(await uia.address(web.id, input.windowInfo(web.id))));
    // Chrome writes its history down every ten seconds.
    const seen = await until(async () => ((await look.tabs(web))?.tabs.length === 2 ? look.tabs(web) : null), 25000);
    check('both pages are known by their addresses, without touching them', !!seen, JSON.stringify(seen || (await look.tabs(web))));

    // --- saving ---
    await wake({ quiet: true });
    await sleep(1200);
    let last = '';
    talk.on('caption', (c) => ['done', 'say', 'error'].includes(c.kind) && c.text && (last = c.text));
    const say = async (text, ms = 15000) => {
      last = '';
      const from = Date.now();
      await talk.submit(text);
      await until(() => last, ms);
      return { text: last, ms: Date.now() - from };
    };
    const told = await say('Save this as my school setup'), s = store.items[0];
    check('saves it with one sentence', !!s && /^Saved your school setup/.test(told.text), `${told.text} ${told.ms} ms`);
    if (!s) throw new Error('nothing was saved');
    const text = fs.readFileSync(store.file, 'utf8'), item = (kind, re) => s.items.find((i) => i.kind === kind && re.test(`${i.title} ${i.file || ''}`));
    check('the file is known by its path', item('file', /notes/i)?.file?.toLowerCase() === notes.toLowerCase(), JSON.stringify(s.items.find((i) => /notepad/i.test(i.exe))));
    check('the folder is known by its path', item('folder', /lectures/i)?.file?.toLowerCase() === dir.toLowerCase(), JSON.stringify(s.items.find((i) => i.exe === 'explorer')));
    check('so are the pages', item('browser', /rivers|lakes/i)?.tabs.length === 2, JSON.stringify(s.items.find((i) => i.kind === 'browser')?.tabs));
    check('nothing of the private window is in the file', !/birthday|hidden/i.test(text) && /private window/.test(told.text), told.text);
    await shot('spaces-1-saved');

    // --- opening ---
    if (hidden) input.closeWindow(hidden.id);
    for (const id of [ids.pad, ids.web]) input.closeWindow(id);
    await input.putWindow(ids.folder, { state: 'normal', x: work.x + 90, y: work.y + 90, w: 640, h: 420 });
    check('two of the three are closed', await until(() => !find(/bob school notes/i) && !find(/rivers and deltas|lakes of the north/i)), all());
    const from = Date.now();
    await say('Open my school setup');
    const back = await until(() => /is ready|did not|could not|couldn’t|doesn’t let/.test(last) && last, 45000);
    check('opens it again, and says so when it is done', /is ready\.$/.test(back || ''), `${back} ${Date.now() - from} ms; ${all()}`);
    await sleep(600);
    const now = { pad: find(/bob school notes/i), folder: find(/bob lectures/i, 'explorer'), web: find(/rivers and deltas|lakes of the north/i, 'chrome') };
    for (const k of Object.keys(WANT)) check(`${k} is where it was`, now[k] && near(input.placement(now[k].id), WANT[k], 6), now[k] ? `${at(input.placement(now[k].id))}, wanted ${at(WANT[k])}` : all());
    check('the folder was not opened twice', String(now.folder?.id) === String(ids.folder) && input.listWindows().filter((w) => /bob lectures/i.test(w.title)).length === 1);
    check('Chrome has both pages', now.web && (await until(async () => (await uia.tabs(now.web.id, input.windowInfo(now.web.id))).length === 2)), JSON.stringify(now.web && (await uia.tabs(now.web.id, input.windowInfo(now.web.id))).map((t) => t.name)));
    await shot('spaces-2-opened');
    const undone = await say('Undo that');
    check('“undo that” puts the folder back where it was before', near(input.placement(ids.folder), { x: work.x + 90, y: work.y + 90, w: 640, h: 420 }, 6), `${undone.text} ${at(input.placement(ids.folder))}`);

    // --- once more, with everything there: only moving ---
    const again = await say('Set up for school');
    check('what is there already is only moved, and quickly', /ready/.test(again.text) && again.ms < 6000, `${again.text} ${again.ms} ms`);
    check('tells which there are', (await say('Which setups do I have?')).text === 'One: School.', last);
    home.open('spaces');
    await sleep(2500);
    const page = await windows().home.webContents.executeJavaScript('({ cards: document.querySelectorAll(".setup").length, wins: document.querySelectorAll(".su-win").length, icons: document.querySelectorAll(".su-win img").length })');
    check('the page shows it in small, with the programs’ own signs', page.cards === 1 && page.wins >= 3 && page.icons >= 2, JSON.stringify(page));
    fs.writeFileSync(path.join(OUT, 'spaces-3-page.png'), (await windows().home.webContents.capturePage()).toPNG());
    const gone = await say('Delete my school setup');
    check('deletes it', !store.items.length, gone.text);
    await say('Undo that');
    check('and has it back', store.items.length === 1, last);
    check('no model was asked for any of it', asked === 0, asked);
  } catch (e) {
    check('ran to the end', false, e.stack);
    await shot('spaces-failed');
  }
  server.close();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
