'use strict';
// How quick the hands are, without the model: works on older versions too, so
// that two versions can be compared on the same machine. It only measures.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGE = `<title>Pad 0</title><style>body{margin:0}button{position:fixed;width:140px;height:70px;font:24px sans-serif}</style><script>let n=0;for(let i=0;i<12;i++){const b=document.createElement('button');b.textContent='Key '+i;b.style.left=8+(i%4)*24+'%';b.style.top=15+Math.floor(i/4)*25+'%';b.onclick=()=>{document.title='Pad '+ ++n;b.style.background='hsl('+n*47+' 80% 60%)'};document.body.append(b)}</script>`;

module.exports = async ({ app, settings, input, eyes, uia, socket, agent, talk, wake, setTyping, windows, browsers }) => {
  setTimeout(() => app.exit(1), 80000);
  fs.mkdirSync(OUT, { recursive: true });
  const script = [], calls = [];
  socket.ready = async () => {};
  socket.create = async (_body, { onDelta }) => {
    calls.push(Date.now());
    onDelta('tool', script.length ? script.shift() : 'done ok\n');
    await sleep(60); // the reply is closed a moment after its last word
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
    for (let i = 0; i < 12; i++) {
      let hit = null;
      for (let k = 0; k < 20 && !hit?.x; k++) (hit = await uia.find(input.foreground(), [`Key ${i}`])) || (await sleep(250)); // Chrome gets this ready when first asked
      if (!hit?.x) throw new Error(`Key ${i} not found in ${front()?.title}: ${JSON.stringify(hit)}`);
      spots.push(`${Math.round(((hit.x - b.x) / b.width) * shot.w)} ${Math.round(((hit.y - b.y) / b.height) * shot.h)}`);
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
    const before = count();
    const steps = [];
    for (let k = 0; k < 3; k++) {
      await run(...order.slice(0, 8).map((i) => `click ${spots[i]} key\n`));
      for (let i = 1; i < calls.length; i++) steps.push(calls[i] - calls[i - 1] - 60);
    }
    console.log(`note  SPEED ${app.getVersion()}: ${Math.round(middle(batches))} ms per click in a row; ${Math.round(middle(steps))} ms of overhead per step; ${before} and ${count() - before} of 48 and 24 clicks landed`);
  } catch (e) {
    console.log(`note  speed test failed: ${e.stack}`);
  }
  try {
    require('child_process').execFileSync('taskkill', ['/F', '/IM', 'chrome.exe'], { stdio: 'ignore' });
  } catch {}
  app.exit(0);
};
