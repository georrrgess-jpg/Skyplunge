'use strict';
// How long he waits on a real screen: with a film playing beside the work, for what came up before he waited, and for
// a page that takes its time. The first half watches a window of the app itself, the second works in Chrome.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { BrowserWindow, screen } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const FILM = '#f{position:fixed;left:55%;top:5%;width:40%;height:42%;background:conic-gradient(red,blue,lime,red)}@keyframes t{to{filter:hue-rotate(360deg)}}#f.on{animation:t .6s linear infinite}';
const PAGE = `<style>body{margin:0;background:#eee}${FILM}#b{position:fixed;left:5%;top:55%;width:30%;height:35%;background:#235;opacity:0;transition:opacity .2s}#b.on{opacity:1}</style><div id=f></div><div id=b></div>`;
// "Continue" brings the next page after 0.7 s, and until then nothing tells that it is coming. "Dead" does nothing. "Delivery" is a link, and the server takes 0.9 s.
const SHOP = `<title>Shop 0</title><style>body{margin:0;font:40px sans-serif}button{position:fixed;left:5%;width:240px;height:90px;font:28px sans-serif}#n{top:20%}#d{top:45%}h1{position:fixed;left:5%;top:65%}a{position:fixed;left:40%;top:20%}a:hover{color:red}</style><a href="/slow">Delivery</a><button id=n>Continue</button><button id=d>Dead</button><h1>Page 0</h1><script>let k=0;n.onclick=()=>setTimeout(()=>{k++;document.title='Shop '+k;document.querySelector('h1').textContent='Page '+k;document.body.style.background='hsl('+k*70+' 60% 80%)'},700)</script>`;

module.exports = async ({ app, settings, input, eyes, uia, socket, agent, talk, wake, setTyping, windows, browsers }) => {
  // On a slow machine all of it takes a minute and a half.
  const begun = Date.now(), procs = [];
  let doing = 'the film';
  const watchdog = setTimeout(() => {
    console.log(`FAIL  timed out while he did: ${doing}`);
    app.exit(1);
  }, 200000);
  let late = 0, asked = 0;
  const server = http.createServer((q, a) => {
    a.setHeader('content-type', 'text/html');
    if (q.url === '/slow') setTimeout(() => a.end('<title>Shop 50</title><body style="background:#246;color:#fff"><h1>Checkout page</h1>'), 900);
    else if (q.url === '/late') {
      a.write(`<!doctype html><title>Shop 70</title><body>${' '.repeat(2048)}`); // it has its name at once, and is empty for a while
      setTimeout(() => ((late = Date.now()), a.end('<h1 style="font-size:90px">Here it is</h1><p style="font-size:60px"><a href="/details">Details</a></p>')), 1500);
    } else if (q.url === '/details') {
      asked++;
      setTimeout(() => a.end('<title>Shop 80</title><body style="background:#642;color:#fff"><h1 style="font-size:90px">Paid in full</h1>'), 2300);
    } else a.end(SHOP);
  }).listen(0, '127.0.0.1');
  try {
    fs.mkdirSync(OUT, { recursive: true });
    settings.set({ onboarded: true });
    const { bounds } = screen.getPrimaryDisplay();
    const win = new BrowserWindow({ ...bounds, frame: false });
    await win.loadURL(`data:text/html,${encodeURIComponent(PAGE)}`);
    await sleep(2500);
    windows().settingsWindow?.close();
    await eyes.ensure();
    const js = (s) => win.webContents.executeJavaScript(`${s};0`);
    /** What he waits after something faded in, in ms, five times over. */
    const waits = async (film, act) => {
      await js(`f.className='${film ? 'on' : ''}';b.className=''`);
      await sleep(700);
      const ms = [], ready = [];
      for (let i = 0; i < 5; i++) {
        await eyes.grab();
        eyes.watch(); // as when he waits for the model
        await sleep(900);
        eyes.mark();
        if (act) await js(`b.className='${i % 2 ? '' : 'on'}'`);
        const from = Date.now();
        await eyes.settle({ quiet: 110, max: 1100, ready: true });
        ms.push(Date.now() - from);
        ready.push(!!(await eyes.grab()).ready);
      }
      return { ms, ready };
    };
    const still = await waits(false, true), film = await waits(true, true), idle = await waits(true, false);
    check('what fades in is waited for until it stands still', middle(still.ms) >= 200 && middle(still.ms) < 700, still.ms.join());
    check('a film beside it costs next to nothing', middle(film.ms) >= 200 && middle(film.ms) < 800, `${film.ms.join()}; picture ready ${film.ready.filter(Boolean).length} of 5`);
    check('and when nothing happens, he does not wait for the film', middle(idle.ms) < 600, idle.ms.join());
    await js("f.className='';b.className=''");
    await sleep(700);
    eyes.mark();
    await js("b.className='on'");
    await sleep(500);
    const from = Date.now();
    await eyes.settle({ quiet: 160, max: 3500, expectChange: true });
    check('what was there before he waited counts', Date.now() - from < 700, `${Date.now() - from} ms`);
    win.destroy();

    const script = [], calls = [];
    const number = () => Number(/^Shop (\d+)/.exec(input.foregroundTitle())?.[1] ?? -1);
    socket.ready = async () => {};
    socket.prewarm = null;
    socket.create = async (body, { onDelta }) => {
      calls.push({ at: Date.now(), page: number(), said: JSON.stringify(body.input.filter((i) => i.role !== 'developer')).replace(/"data:[^"]*"/g, '') });
      await sleep(600); // while he thinks, the hands are still
      onDelta('tool', script.shift() || 'done ok\n');
      await sleep(60);
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
    };
    // What he sees while he waits, to be told when something fails.
    const { dots } = require('../src/main/loading'), seen = [], since = () => Date.now() - (calls[0]?.at || 0), { arrives, stirs, fetches, glimpse } = agent;
    agent.glimpse = async function (how) {
      const now = await glimpse.call(this, how);
      if (now && seen.was?.length === now.length) seen.push(`${since()}: page ${dots(seen.was, now, bounds, { x: 0, y: 100, w: bounds.width, h: bounds.height - 180 }, 9)}, tabs ${seen.last ? dots(seen.last, now, bounds, { x: 0, y: 0, w: bounds.width, h: 44 }, 4) : ''}`);
      return (seen.last = now);
    };
    for (const [k, was] of Object.entries({ arrives, stirs, fetches })) {
      agent[k] = async function (batch, ...a) {
        if (k === 'arrives') Object.assign(seen, { length: 0, was: batch.shot.plain, last: null }), seen.push(`awaits ${batch.awaits}, title ${input.foregroundTitle()}`);
        const got = await was.call(this, batch, ...a);
        return seen.push(`${since()}: ${k} ${got ?? ''}`), got;
      };
    }
    const run = async (...replies) => {
      doing = replies.join(' / ').replace(/\n/g, ' ');
      console.log(`INFO  ${((Date.now() - begun) / 1000).toFixed(1)} s: ${doing}`);
      script.push(...replies);
      calls.length = 0;
      talk.submit('scripted test request');
      await sleep(5);
      // One thing that never ends must not hide what comes after it.
      const end = Date.now() + 30000;
      while (agent.running && Date.now() < end) await sleep(2);
      if (agent.running) {
        check('he comes to an end', false, `${doing}: ${calls.length} calls, ${agent.lastReport || 'no report'}`);
        talk.stopEverything();
        for (const stopped = Date.now() + 3000; agent.running && Date.now() < stopped; ) await sleep(20);
      }
      script.length = 0;
    };
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();
    const chrome = spawn(browsers.find('chrome').file, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${path.join(OUT, 'film-profile')}`, '--start-maximized', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
    procs.push(chrome);
    for (let i = 0; i < 160 && number() < 0; i++) await sleep(50);
    await sleep(1500);
    // A fresh Chrome only tells what is in it once it has been asked.
    for (let i = 0; i < 12 && !(await uia.find(input.foreground(), ['Continue']))?.x; i++) await uia.nameAt(bounds.width / 2, bounds.height / 2).then(() => sleep(400));
    await run('press Continue\n', 'press Continue\n');
    check('a page that comes after 0.7 s is in the next picture', calls.length === 3 && calls[1].page === 1 && calls[2].page === 2, calls.map((c) => c.page).join());
    check('and is not waited for longer than it takes', calls.length > 2 && calls[2].at - calls[1].at < 3000, calls.slice(1).map((c, i) => c.at - calls[i].at).join());
    await run('press Dead\n');
    check('of a dead button he is told that nothing has changed', calls.length === 2 && /exactly the same/.test(calls[1].said), calls[1]?.said.slice(-300));
    await run('press Delivery\n');
    console.log(`INFO  ${seen.join(' | ')}`);
    check('a link to a slow page is waited for while the wheel in the tab turns', calls.length === 2 && calls[1].page === 50 && calls[1].at - calls[0].at < 3500, calls.map((c) => `${c.page} after ${c.at - calls[0].at}`).join());
    await run(`open http://127.0.0.1:${server.address().port}/late\n`);
    check('a page that is still empty is not shown to the model', calls.length === 2 && late > 0 && calls[1].at > late && calls[1].at - late < 1500, `asked ${calls[1]?.at - late} ms after the words were sent`);
    console.log(`INFO  ${seen.join(' | ')}`);
    await run('press Details\nexpect Paid in full\ndone It is paid.\n');
    check('a link to a page that takes 2.3 s is pressed once and no more', asked === 1 && calls.length === 1 && number() === 80, `asked for ${asked} times, ${calls.length} calls, page ${number()}`);
    await run(`key ctrl+l\ntype http://127.0.0.1:${server.address().port}/slow\\n\n`);
    console.log(`INFO  ${seen.join(' | ')}`);
    check('an address that is typed and sent off with Enter is waited for as well', calls.length === 2 && calls[1].page === 50, calls.map((c) => `${c.page} after ${c.at - calls[0].at}`).join());
  } catch (e) {
    check('no exceptions', false, e.stack);
  }
  for (const p of procs) try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  server.close();
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
