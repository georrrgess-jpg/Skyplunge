'use strict';
// How quick the hands are, without the model: works on older versions too, so
// that two versions can be compared on the same machine. It only measures.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGE = `<title>Pad 0</title><style>body{margin:0}button{position:fixed;width:140px;height:70px;font:24px sans-serif}</style><body><script>let n=0;const show=()=>{document.title='Pad '+n+' at '+[screenX+(outerWidth-innerWidth)/2,screenY+outerHeight-innerHeight,innerWidth,innerHeight].map(Math.round).join()};setInterval(show,300);for(let i=0;i<12;i++){const b=document.createElement('button');b.textContent='Key '+i;b.style.left=8+(i%4)*24+'%';b.style.top=15+Math.floor(i/4)*25+'%';b.onclick=()=>{n++;show();b.style.background='hsl('+n*47+' 80% 60%)'};document.body.append(b)}</script>`;

const { GLIDE_MS } = require('../src/main/input'); // not there before 2.0

module.exports = async ({ app, settings, input, eyes, uia, socket, agent, talk, wake, setTyping, windows, browsers }) => {
  setTimeout(() => app.exit(1), 100000);
  fs.mkdirSync(OUT, { recursive: true });
  const script = [], calls = [];
  let closes = 60;
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = async (_body, { onDelta }) => {
    calls.push(Date.now());
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    onDelta('written', ''); // versions before 3.2 take no notice
    await sleep(closes); // the reply is closed a moment after its last word
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  };
  const run = async (...replies) => {
    script.push(...replies);
    calls.length = 0;
    talk.submit('scripted test request');
    await sleep(5);
    while (agent.running) await sleep(2);
  };
  const front = () => input.listWindows().find((w) => w.front);
  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();
    const file = path.join(OUT, 'pad.html');
    fs.writeFileSync(file, PAGE);
    spawn(browsers.find('chrome').file, ['--no-first-run', '--no-default-browser-check', '--start-maximized', `file:///${file.replace(/\\/g, '/')}`], { detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 200 && !/^Pad/.test(front()?.title || ''); i++) await sleep(50);
    await sleep(1500);
    const shot = await eyes.grab(), b = shot.bounds;
    const spots = [];
    const names = async () => !!(await uia.find(input.foreground(), ['Key 5']))?.x;
    const first = await names();
    await uia.nameAt(b.x + b.width / 2, b.y + b.height / 2);
    await sleep(600);
    console.log(`note  a button in a fresh Chrome is found by name: ${first}, after looking at a point: ${await names()}`);
    // The page says where it is, so the buttons need no finding.
    const [left, top, width, height] = / at (-?\d+),(-?\d+),(\d+),(\d+)/.exec(front().title).slice(1).map(Number);
    for (let i = 0; i < 12; i++) {
      const x = left + ((8 + (i % 4) * 24) / 100) * width + 70, y = top + ((15 + Math.floor(i / 4) * 25) / 100) * height + 35;
      spots.push(`${Math.round(((x - b.x) / b.width) * shot.w)} ${Math.round(((y - b.y) / b.height) * shot.h)}`);
    }
    const middle = (list) => list.sort((x, y) => x - y)[Math.floor(list.length / 2)];
    const count = () => Number(/\d+/.exec(front()?.title)?.[0]);
    const order = [0, 7, 2, 9, 4, 11, 1, 6, 3, 8, 5, 10];

    const batches = [];
    for (let k = 0; k < 4; k++) {
      const clicked = [];
      const click = input.click.bind(input);
      input.click = async (...a) => (await click(...a), clicked.push(Date.now()));
      await run(`${order.map((i) => `click ${spots[i]} key`).join('\n')}\n`);
      input.click = click;
      batches.push((clicked.at(-1) - clicked[0]) / 11);
    }
    await sleep(400);
    const before = count();
    const steps = [];
    for (let k = 0; k < 3; k++) {
      await run(...order.slice(0, 8).map((i) => `click ${spots[i]} key\n`));
      for (let i = 1; i < calls.length; i++) steps.push(calls[i] - calls[i - 1] - 60);
    }
    await sleep(400);
    console.log(`note  SPEED ${app.getVersion()}: ${Math.round(middle(batches))} ms per click in a row; ${Math.round(middle(steps))} ms of overhead per step; ${before} and ${count() - before} of 48 and 24 clicks landed`);
    // As it is when OpenAI takes its time to close a reply: by then the hands are done, so next to nothing should be left.
    closes = 400;
    const late = [];
    for (let k = 0; k < 2; k++) {
      await run(...order.slice(0, 8).map((i) => `click ${spots[i]} key`));
      for (let i = 1; i < calls.length; i++) late.push(calls[i] - calls[i - 1] - closes);
    }
    closes = 60;
    await sleep(400);
    console.log(`note  LATE CLOSE ${Math.round(middle(late))} ms of overhead per step when the reply is closed 400 ms after its last word`);
    // Whether a quicker pointer is as sure. If all 48 land here too, GLIDE_MS.fast in src/main/input can be 45.
    if (GLIDE_MS) {
      const usual = GLIDE_MS.fast, from = count();
      GLIDE_MS.fast = 45;
      const all = Date.now();
      for (let k = 0; k < 4; k++) await run(`${order.map((i) => `click ${spots[i]} key`).join('\n')}\n`);
      GLIDE_MS.fast = usual;
      await sleep(400);
      console.log(`note  QUICKER POINTER, 45 instead of ${usual}: ${count() - from} of 48 clicks landed in ${Date.now() - all - 400} ms`);
    }
    // By name, and what the window says is in it (not in versions before 2.0)
    const at = count(), t = Date.now();
    await run(`${order.slice(0, 8).map((i) => `press Key ${i}`).join('\n')}\n`);
    const pressing = (Date.now() - t - 60) / 8, looks = [];
    await sleep(400);
    for (let i = 0; i < 9 && uia.outline; i++) {
      const from = Date.now();
      await uia.outline(input.foreground(), { patience: 1500 });
      looks.push(Date.now() - from);
    }
    console.log(`note  BY NAME: ${Math.round(pressing)} ms per press, ${count() - at} of 8 landed; the list of what is on screen takes ${looks.length ? middle(looks) : '-'} ms`);
    // A repetition by name, checked after every round, and a wait for what each press brings about.
    if (require('../src/main/ops').OPS.has('repeat')) {
      const from = count(), t0 = Date.now();
      await run('repeat 10\npress Key {n}\nend\n');
      const rounds = Date.now() - t0;
      await sleep(400);
      const t1 = Date.now(), at = count();
      await run(`press Key 1\nexpect Pad ${at + 1}\npress Key 2\nexpect Pad ${at + 2}\npress Key 3\nexpect Pad ${at + 3}\n`);
      console.log(`note  REPEAT ${Math.round(rounds / 10)} ms a round, ${at - from} of 10 landed, ${calls.length} turns; ROUTE ${Math.round((Date.now() - t1) / 3)} ms a stage, ${count() - at} of 3 landed`);
      // What a round pays for its look, next to a whole picture; and whether a stop and "carry on" press each button exactly once.
      const cost = async (f) => { const t = Date.now(); for (let i = 0; i < 10; i++) await f(); return Math.round((Date.now() - t) / 10); };
      const k0 = Date.now();
      await run('repeat 10\nkey down\nend\n');
      const k1 = Date.now();
      await run('key down\n'.repeat(10));
      console.log(`note  ARROWS ${Math.round((k1 - k0) / 10)} ms a round, ${Math.round((Date.now() - k1) / 10)} ms a key written out`);
      if (eyes.look) console.log(`note  LOOK ${await cost(() => eyes.look())} ms, a whole picture ${await cost(() => eyes.grab())} ms`);
      await sleep(400);
      const start = count(), going = run('repeat 10\npress Key {n}\nend\n');
      await sleep(30);
      while (agent.running && count() < start + 4) await sleep(10);
      talk.stopEverything();
      await going;
      await sleep(600);
      const stopped = count() - start;
      const { parked } = agent, w = agent.front();
      const why = parked ? { part: parked.part, line: parked.line, same: w?.id === parked.place?.id, was: parked.place?.title, is: w?.title, idle: Math.round(input.userIdleFor()), since: Date.now() - parked.time, latest: talk.jobs.paused === parked } : 'nothing is paused';
      calls.length = 0;
      await talk.submit('Carry on.');
      while (agent.running) await sleep(5);
      await sleep(400);
      console.log(`note  CARRY ON ${count() - start} of 10 landed, stopped after ${stopped}, ${calls.length} turns (0 unless somebody touched the mouse)`);
      if (calls.length) console.log(`note  he asked the model because of ${JSON.stringify(why)}`);
    }
  } catch (e) {
    console.log(`note  speed test failed: ${e.stack}`);
  }
  try {
    require('child_process').execFileSync('taskkill', ['/F', '/IM', 'chrome.exe'], { stdio: 'ignore' });
  } catch {}
  app.exit(0);
};
