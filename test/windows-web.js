'use strict';
// Obstacles, on a real Windows desktop with a real Chrome: its welcome and
// profile screens, buttons pressed by name, drawing. The model is scripted.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

const PAGE = `<title>Wall</title><style>body{margin:0;font:20px sans-serif}button{font:inherit;padding:14px 24px}#wall{position:fixed;inset:0;background:#fff;z-index:2;padding:40px}#pad{height:90vh;background:#eef}</style>
<div id="wall"><h1>Sign in to continue</h1><button>Continue with Google</button> <button onclick="wall.remove();document.title='Way clear'">Not now</button></div>
<button onclick="document.title='Sent'">Send now</button><button>Same</button><button>Same</button> <label><input type="checkbox" id="tick"> Agree</label><div id="pad"></div>
<script>let n=0,down=0;pad.onpointerdown=()=>(down=1,n=0);pad.onpointermove=(e)=>down&&e.buttons===1&&n++;pad.onpointerup=()=>{down=0;document.title='Drew '+n}</script>`;

module.exports = async ({ app, settings, input, eyes, uia, socket, agent, talk, wake, setTyping, windows, browsers, weather }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 285000);
  const script = [], captions = [], questions = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (body, { onDelta, signal }) => {
    run.told += ` | ${agent.lastReport || ''}`;
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[^]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  talk.on('caption', (c) => captions.push(c));
  talk.on('approval', (a) => {
    if (!a) return;
    questions.push(a.question);
    setTimeout(() => agent.answer(true), 100);
  });
  const states = [];
  talk.on('state', (s) => states.length < 20 && states.push([Date.now() % 1e5, s.state, s.detail]));
  const launch = browsers.launch.bind(browsers);
  browsers.launch = (...a) => launch(...a).catch((e) => {
    console.log(`note  launch failed: ${e.stack}`);
    throw e;
  });
  const run = async (...replies) => {
    run.told = ''; // everything Bob told the model this time
    script.push(...replies);
    talk.submit('scripted test request');
    await sleep(50);
    while (agent.running) await sleep(15);
  };
  const win = () => input.listWindows().find((w) => w.exe === 'chrome');
  const front = () => input.listWindows().find((w) => w.front);
  const until = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (ok()) return true;
    return false;
  };
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full());
  const closeChrome = async () => {
    try {
      execFileSync('taskkill', ['/IM', 'chrome.exe'], { stdio: 'ignore' }); // politely, so that it writes its settings
    } catch {}
    if (await until(() => !win(), 4000)) await sleep(900);
    try {
      execFileSync('taskkill', ['/F', '/IM', 'chrome.exe'], { stdio: 'ignore' });
    } catch {}
    await sleep(400);
  };

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    check('finds Chrome', chrome, chrome?.file);
    const { spawn } = require('child_process');
    const bare = (...args) => spawn(chrome.file, args, { detached: true, stdio: 'ignore' }).unref();

    // The very first start of Chrome, where it likes to ask you to sign in.
    let t = Date.now();
    await talk.submit('Open YouTube in Chrome.');
    const said = Date.now() - t;
    let ok = await until(() => /youtube/i.test(front()?.title || ''), 25000); // the network there can be slow
    check('a brand new Chrome goes straight to YouTube', ok, `${Date.now() - t} ms, done talking after ${said} ms, front: ${front()?.title}`);
    if (!ok) console.log(`note  ${JSON.stringify({ captions, report: agent.lastReport, windows: input.listWindows(), chromes: execFileSync('tasklist', ['/FI', 'IMAGENAME eq chrome.exe']).toString().split('\n').length, states })}`);
    await photo('youtube');
    await closeChrome();

    // Now with several profiles, where Chrome asks who is using it.
    for (const p of ['Default', 'Profile 1', 'Profile 2']) {
      bare('--no-first-run', '--no-default-browser-check', `--profile-directory=${p}`, 'about:blank');
      await until(win, 6000);
      await sleep(1500);
    }
    await closeChrome();
    bare();
    await until(win, 6000);
    await sleep(1500);
    console.log(`note  a bare Chrome now opens on: ${win()?.title}`);
    await photo('bare-chrome');
    // It is still sitting there when Bob is asked.
    t = Date.now();
    await talk.submit('Open YouTube in Chrome.');
    ok = await until(() => /youtube/i.test(front()?.title || ''), 12000);
    check('gets past an open profile screen', ok, `${Date.now() - t} ms, front: ${front()?.title}`);
    const state = async () => {
      const ask = 'Get-CimInstance Win32_Process | Where-Object { $_.Name -match "chrome|setup|updater" } | ForEach-Object { "$($_.ProcessId) $($_.CreationDate.ToString("HH:mm:ss")) $($_.CommandLine)" }; Get-ChildItem "C:\\Program Files\\Google\\Chrome\\Application" -Name';
      const programs = execFileSync('powershell', ['-NoProfile', '-Command', ask]).toString().split(/\r?\n/).filter((l) => l && !/--type=/.test(l)).map((l) => l.slice(0, 260));
      const id = input.foreground();
      console.log(`note  in front: ${JSON.stringify({ id, title: id && input.windowInfo(id), exe: id && input.exeOfWindow?.(id), called: input.titleOf?.(id), styles: input.styles?.(id), as: input.front?.()?.title })}`);
      const seen = require('electron').nativeImage.createFromBuffer(await eyes.full()).resize({ width: 640 });
      console.log(`PIC ${seen.toJPEG(45).toString('base64')}`);
      console.log(`note  ${JSON.stringify({ now: new Date().toISOString(), report: agent.lastReport, captions: captions.slice?.(-4), windows: input.listWindows(), programs })}`);
    };
    if (!ok) await state();
    await photo('past-profiles');
    await closeChrome();
    t = Date.now();
    await run('open www.wikipedia.org in chrome\ndone Open.\n');
    ok = await until(() => /wikipedia/i.test(front()?.title || ''), 12000);
    check('the model reaches a page in a named browser', ok, `${Date.now() - t} ms, front: ${front()?.title}`);
    if (!ok) await state();

    // A wall on the page itself
    const file = path.join(OUT, 'wall.html');
    fs.writeFileSync(file, PAGE);
    bare('--profile-directory=Default', `file:///${file.replace(/\\/g, '/')}`);
    await until(() => /^Wall/.test(front()?.title || ''), 8000);
    await sleep(1200);
    t = Date.now();
    // A page only gets ready to be asked when it is asked for the first time, which is why Bob always looks twice.
    let hit = null;
    for (let i = 0; i < 10 && !hit; i++) hit = (i && (await sleep(90))) || (await uia.find(input.foreground(), ['Stay signed out', 'not NOW']));
    check('finds a button by its words', hit && /not now/i.test(hit.name), `${JSON.stringify(hit)} in ${Date.now() - t} ms`);
    const twins = await uia.find(input.foreground(), ['Same']);
    check('says when two buttons share a name', twins?.many === 2, JSON.stringify(twins));
    t = Date.now();
    await run('press Stay signed out | Not now\ndone Past it.\n');
    ok = await until(() => /^Way clear/.test(front()?.title || ''), 3000);
    check('presses it and the wall is gone', ok, `${Date.now() - t} ms, ${front()?.title}, ${agent.lastReport || ''}`);
    await run('press Send now\ndone Sent.\n');
    ok = await until(() => /^Sent/.test(front()?.title || ''), 3000);
    check('still asks before pressing Send', ok && questions.some((q) => /Send now/.test(q)), questions.join(' | '));

    // Drawing with the mouse
    const box = input.windowInfo(win().id), b = eyes.physicalBounds(eyes.current());
    const shot = await eyes.grab();
    const at = (x, y) => `${Math.round(((x - b.x) / b.width) * shot.w)} ${Math.round(((y - b.y) / b.height) * shot.h)}`;
    const cx = box.x + box.width / 2, cy = box.y + box.height * 0.6;
    const ring = Array.from({ length: 13 }, (_, i) => at(cx + 90 * Math.cos(i / 2), cy + 90 * Math.sin(i / 2))).join(' ');
    await run(`stroke ${ring}\ndone Drawn.\n`);
    ok = await until(() => /^Drew/.test(front()?.title || ''), 3000);
    check('draws with the mouse in one stroke', ok && Number(/\d+/.exec(front().title)[0]) >= 10, `${front()?.title}, ${agent.lastReport || ''}`);

    // A small tick is a change worth seeing
    const box2 = await uia.find(input.foreground(), ['Agree']);
    script.push(`move ${at(cx, cy)}\n`, `click ${at(box2?.x ?? cx, box2?.y ?? cy)} box\n`, 'done ok\n');
    const ticked = [];
    const plain = socket.create;
    socket.create = (body, o) => (ticked.push(JSON.stringify(body.input).slice(0, 3000)), plain(body, o));
    await run();
    socket.create = plain;
    check('notices one ticked checkbox', box2 && ticked.length === 3 && !/looks exactly/.test(ticked[2]), `${JSON.stringify(box2)}, ${/Ran [^"\\]{0,60}/.exec(ticked[2])?.[0]}`);

    // Notices that nothing happens
    script.push(`click ${at(cx, cy)} nothing\n`, `click ${at(cx, cy)} nothing\n`, 'done ok\n');
    await sleep(600);
    const reports = [];
    const create = socket.create;
    socket.create = (body, o) => (reports.push(JSON.stringify(body.input).slice(0, 3000)), create(body, o));
    const move = input.click;
    input.click = async () => {}; // clicks that do nothing at all
    await run();
    input.click = move;
    check('sees that a click did nothing', reports.some((r) => /looks exactly the same/.test(r)), reports.map((r) => /Ran [^"\\]{0,90}/.exec(r)?.[0]).join(' | '));

    // Pictures and words on the real screen
    const draw = (d) => talk.emit('draw', { shot: { w: 1000, h: 1000 }, ...d });
    draw({ op: 'bubble', x: 300, y: 500, label: 'A bubble', color: '#3D8BFF', size: 40 });
    draw({ op: 'text', x: 700, y: 300, label: 'Big words', color: '#FF4D5E', size: 80 });
    draw({ op: 'circle', x: 700, y: 650, r: 60, fill: true, color: '#2BD576' });
    const { island, overlay } = windows();
    for (const w of [island, overlay]) w.setContentProtection(false);
    await sleep(1200);
    await photo('drawing');
    const shown = await overlay.webContents.executeJavaScript("document.querySelectorAll('.bubble, .words').length + ',' + document.querySelectorAll('#marks path').length");
    check('bubbles, words and shapes are on the screen', /^2,[1-9]/.test(shown), shown);

    await require('./hands-on-windows')({ check, run, until, front, bare, agent, input, uia, eyes, questions, OUT });

    // The real forecast, once
    t = Date.now();
    await talk.submit('What’s the weather in Paris?');
    check('tells the weather', /degrees/.test(captions.at(-1)?.text) && captions.at(-1)?.card, `${Date.now() - t} ms, ${captions.at(-1)?.text}`);
    t = Date.now();
    await talk.submit('Hi Bob');
    check('says hi at once', Date.now() - t < 50, `${Date.now() - t} ms, ${captions.at(-1)?.text}`);
    await closeChrome();
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
