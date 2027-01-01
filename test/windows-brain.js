'use strict';
// Surprises on a real Windows desktop, with a real Chrome and the real list of
// controls: a cookie box, a button of another name, an order that is locked, a
// button that is late. The model is scripted, and gets one reply for each job.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

const PAGE = `<!doctype html><title>Orders 0</title><style>body{margin:40px;font:20px sans-serif}button{font:inherit;margin:6px;padding:12px 20px}#wall{position:fixed;inset:0;background:#fff;padding:40px}</style>
<div id="wall"><p>We use cookies on this site.</p><button onclick="shut('Accepted')">Accept all</button><button onclick="shut('Rejected')">Reject all</button></div>
<div id="list"></div><p id="price">Price: $219</p>
<script>const done=[];const shut=(w)=>{wall.remove();done.push(w);show();for(const n of [1,2,3,4,5]){if(n===3)continue;const b=document.createElement('button');b.textContent='Check order '+n;b.onclick=()=>{done.push(n);show();b.disabled=true};list.append(b)}};
const show=()=>document.title='Orders '+done.join(' ');
addEventListener('keydown',(e)=>{if(e.key==='F9'){e.preventDefault();done.push('finished');show();setTimeout(()=>{const b=document.createElement('button');b.textContent='Close the day';b.onclick=()=>{done.push('closed');show()};list.append(b)},1800)}})</script>`;

module.exports = async ({ app, settings, input, uia, eyes, socket, agent, talk, wake, setTyping, windows, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 200000);
  const script = [];
  let told = [], pictures = [];
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (body, { onDelta, signal }) => {
    const input = JSON.stringify(body.input);
    pictures.push(Math.round((input.match(/data:image[^"]*/g) || []).join('').length / 1000)); // kB; a small part that changed costs next to nothing
    told.push(input.replace(/data:image[^"]*/g, ''));
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[^]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  const run = async (ask, ...replies) => {
    [told, pictures] = [[], []];
    script.splice(0, Infinity, ...replies);
    const t = Date.now();
    talk.submit(ask);
    await sleep(50);
    while (agent.running) await sleep(15);
    return Date.now() - t;
  };
  const front = () => input.listWindows().find((w) => w.front)?.title || '';
  const until = async (ok, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (ok()) return true;
    return false;
  };

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);
    await browsers.load?.();
    const file = path.join(OUT, 'orders.html');
    fs.writeFileSync(file, PAGE);
    const data = fs.mkdtempSync(path.join(OUT, 'chrome-'));
    spawn(browsers.find('chrome').file, ['--no-first-run', '--no-default-browser-check', `--user-data-dir=${data}`, `file:///${file.replace(/\\/g, '/')}`], { detached: true, stdio: 'ignore' }).unref();
    check('the page is there', await until(() => /^Orders/.test(front()), 20000), front());
    await sleep(1500);

    // Should the box stay, this tells whether Chrome had shown Bob what is in the page.
    const saw = [], { outline } = uia, t0 = Date.now();
    uia.outline = async function (...args) {
      const from = Date.now(), list = await outline.apply(this, args);
      saw.push(`${from - t0}+${Date.now() - from} ms ${list ? `${list.items.length}${list.items.some((r) => r.name === 'Reject all') ? ' with it' : ''}` : 'no answer'}`);
      return list;
    };
    let ms = await run('work through the five orders on this page', 'each 1 | 2 | 3 | 4 | 5\npress Check order {item}\nelse skip\nend\n', 'done ok\n');
    fs.writeFileSync(path.join(OUT, 'brain-orders.png'), await eyes.full());
    check('the cookie box is refused, not accepted', /Orders Rejected/.test(front()), `${ms} ms, ${front()}`);
    if (!/Rejected/.test(front())) console.log('note ', saw.join(', '), '| the words:', await uia.sees(input.foreground(), ['cookies']), '| front:', input.listWindows().find((w) => w.front)?.title);
    uia.outline = outline;
    check('every order that can be checked is checked', /Rejected 1 2 4 5\b/.test(front()), front());
    console.log('note  he told the model:', (/(?:All \d+ rounds|The repetition|round \d|Round \d|Left out)[^"]{0,500}/.exec(told.at(-1)) || [told.at(-1).slice(-900)])[0]);
    check('the model hears which one was left out', /Left out: 3 \(3\)/.test(told.join()), agent.lastReport);

    ms = await run('finish the work on this page', 'press Finish the lot\nelse key f9\nexpect finished\npress Close the day\nread for price\n', 'done ok\n');
    check('the other way is taken without asking', /finished/.test(front()), `${ms} ms, ${front()}`);
    check('a button that comes two seconds late is pressed', await until(() => /closed/.test(front()), 1500), `${front()}, ${told.at(-1).slice(-500)}`); // the title follows the press a moment later
    check('only the lines asked for are read', /Price: \$219/.test(told.at(-1)) && told.at(-1).length < 2500, `${told.at(-1).length} letters`);
    check('no large picture is sent after reading', pictures.at(-1) < 80, `${pictures.join(' and ')} kB`);
  } catch (e) {
    check('no error', false, e.stack);
  }
  try {
    execFileSync('taskkill', ['/F', '/IM', 'chrome.exe'], { stdio: 'ignore' }); // the test machine has no other Chrome
  } catch {}
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
