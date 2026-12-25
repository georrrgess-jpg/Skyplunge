'use strict';
// Windows, monitors and tabs on a real Windows with its one monitor: Notepad, Paint and Chrome are
// put on halves, thirds and corners with one sentence each, to the pixel and without Snap Assist,
// swapped, put back, and a tab is taken out of its window. No model is asked for any of it.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { part } = require('../src/main/desk/layout');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const PAGES = { '/rivers': 'Rivers and deltas', '/lakes': 'Lakes of the north', '/hills': 'Hills in the rain' };
const near = (a, b, by = 4) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= by);
const at = (p) => p && `${p.x},${p.y} ${p.w}x${p.h}`;

module.exports = async ({ app, socket, talk, wake, parts, input, eyes, settings, windows, agent }) => {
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
  const { monitors, mover, desk, labels } = parts.desk;
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  const find = (re, exe) => input.listWindows().find((w) => re.test(w.title) && (!exe || w.exe === exe));
  const all = () => input.listWindows().map((w) => `${w.exe}: ${w.title}`).join(' | ');
  let heard = '';
  talk.on('caption', (c) => c.text && c.kind !== 'say' && (heard = c.text));
  const say = async (text, done, ms = 4000) => {
    heard = '';
    const from = Date.now();
    talk.submit(text);
    const ok = await until(done || (() => heard), ms);
    return { ok, ms: Date.now() - from };
  };
  const server = http.createServer((req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<title>${PAGES[req.url] || 'Nothing'}</title><h1>${PAGES[req.url] || ''}</h1>`));
  try {
    settings.set({ look: 'dark', onboarded: true });
    windows().home?.close();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`, notes = path.join(app.getPath('temp'), 'bob desk notes.txt');
    fs.writeFileSync(notes, 'Rivers carry sand.\r\n');
    for (const w of input.listWindows()) input.showForeground('minimize', w.id);

    // --- the monitor ---
    const [m] = monitors.list(), { work } = m, own = input.monitorAt(m.x + 5, m.y + 5);
    check('the monitor is known, with its number and the part above the taskbar', monitors.list().length === 1 && m.primary && work.h <= m.h && /DISPLAY\d+$/.test(own?.device || ''), `${own?.device} ${at(m)}, work ${at(work)}`);
    check('and both ways of asking agree', near(own, m) && near(own.work, work), `${at(own)}, ${at(own?.work)}`);

    // --- three programs ---
    spawn('notepad.exe', [notes], { detached: true, stdio: 'ignore' }).unref();
    const chrome = agent.browsers.find('chrome');
    spawn(chrome.file, [...chrome.args(), '--new-window', `${base}/rivers`, `${base}/lakes`, `${base}/hills`], { detached: true, stdio: 'ignore' }).unref();
    const pad = await until(() => find(/bob desk notes/i)), web = await until(() => find(/rivers and deltas|lakes of the north|hills in the rain/i, 'chrome'), 20000);
    if (!check('Notepad and Chrome are open', pad && web, all())) throw new Error('cannot go on without them');
    await wake({ quiet: true });
    await sleep(1500);
    const frame = (w) => input.frame(w.id), fills = (w, spot) => near(frame(w), part(spot, work));

    // --- one sentence each ---
    let r = await say('Put Notepad on the left and Chrome on the right', () => fills(pad, 'left') && fills(web, 'right'));
    check('two windows side by side, to the pixel', r.ok, `${r.ms} ms, ${at(frame(pad))} and ${at(frame(web))}`);
    check('they meet without a gap', Math.abs(frame(pad).x + frame(pad).w - frame(web).x) <= 2);
    await sleep(700);
    check('and no Snap Assist took the keyboard', [pad.id, web.id].map(String).includes(String(input.foreground())), input.foregroundTitle());
    await shot('desk-split');
    r = await say('Swap them', () => fills(pad, 'right') && fills(web, 'left'));
    check('swapped', r.ok, `${r.ms} ms`);
    r = await say('Put it back', () => fills(pad, 'left') && fills(web, 'right'));
    check('and put back', r.ok, `${r.ms} ms, ${heard}`);
    for (const [text, spot] of [['Move Notepad to the top right corner', 'topright'], ['Make Notepad take up the left two thirds', 'left23'], ['Put Notepad in the bottom half of the screen', 'bottom']]) {
      r = await say(text, () => fills(pad, spot));
      check(text, r.ok, `${r.ms} ms, ${at(frame(pad))}`);
    }
    r = await say('Maximize Notepad on my main monitor', () => input.placement(pad.id)?.state === 'max');
    check('full size on the main monitor', r.ok, heard);
    r = await say('Put these two side by side', () => fills(pad, 'left') && fills(web, 'right'));
    check('the last two that were used, out of full size as well', r.ok, `${at(frame(pad))} and ${at(frame(web))}, ${heard}`);

    // --- several at once, an exact size, and one on top of all ---
    const { grid, topmost } = require('../src/main/desk/many'), many = mover.windows().filter((w) => !w.minimized).length, cells = grid(many, work); // the runner may have a window of its own
    const cellOf = (w) => cells.findIndex((c) => near(frame(w), c)), inGrid = () => cellOf(pad) >= 0 && cellOf(web) >= 0 && cellOf(pad) !== cellOf(web);
    await say('Move Notepad to the top right corner', () => fills(pad, 'topright'));
    const moves = [], frames = mover.frames.bind(mover), seen = () => mover.windows().map((w) => `${w.exe}${w.minimized ? ' (away)' : ` ${at(input.frame(w.id))}`}`).join(', ');
    moves.push(`before: ${seen()}`);
    const hands = require('../src/main/input/win32'), began = Date.now(), name = (id) => (String(id) === String(pad.id) ? 'notepad' : String(id) === String(web.id) ? 'chrome' : id);
    for (const k of ['setFrame', 'setState', 'raise', 'focusWindow', 'unfold']) {
      const was = hands[k];
      hands[k] = (id, ...a) => {
        if (Date.now() - began < 4000) moves.push(`${Date.now() - began} ms ${k} ${name(id)} ${k === 'setFrame' ? `${at(a[0])} by ${/at (?:async )?(\S+)/.exec(new Error().stack.split('\n')[2])?.[1]}` : ''}`);
        return was(id, ...a);
      };
    }
    let last = '';
    const watch = setInterval(() => (at(frame(pad)) !== last && moves.push(`${Date.now() - began} ms notepad is at ${(last = at(frame(pad)))}`), Date.now() - began > 4000 && clearInterval(watch)), 20);
    mover.frames = async (jobs) => {
      moves.push(`wanted: ${jobs.map((j) => `${j.name} ${at(j.goal)}`).join(', ')}`);
      const done = await frames(jobs);
      return moves.push(`after: ${seen()}`), done;
    };
    r = await say('Tile all my windows', inGrid);
    await sleep(r.ok ? 1500 : 0); // it has to stay there as well
    r.ok &&= inGrid();
    console.log(`INFO  ${moves.join(' | ')} | now: ${seen()}`);
    check('all windows in a grid that fills the screen', r.ok, `${many} windows, ${r.ms} ms, ${at(frame(pad))} and ${at(frame(web))}, ${heard}`);
    r = await say('Only show Notepad', () => input.placement(web.id)?.state === 'min' && input.placement(pad.id)?.state === 'normal');
    check('only one of them is left on the screen', r.ok, heard);
    r = await say('Put it back', inGrid);
    check('and the others come back where they were', r.ok, `${at(frame(web))}, ${heard}`);
    r = await say('Make Notepad 900 by 600', () => Math.abs(frame(pad).w - 900) <= 2 && Math.abs(frame(pad).h - 600) <= 2);
    check('an exact size', r.ok, `${at(frame(pad))}, ${heard}`);
    const top = topmost();
    await say('Keep Notepad on top');
    await mover.front(web.id);
    check('one stays above the others while another has the keyboard', top?.is(pad.id) && input.foreground() !== pad.id, heard);
    await say('Stop keeping Notepad on top');
    check('and is a window like any other again', top && !top.is(pad.id), heard);
    r = await say('Put these two side by side', () => fills(pad, 'left') && fills(web, 'right'));

    // --- how quick it is without the sentence ---
    const times = [];
    for (const spot of ['right', 'left', 'topleft', 'right13', 'left']) {
      const from = process.hrtime.bigint();
      await mover.put([{ id: pad.id, name: 'Notepad', to: m, spot }]);
      times.push(Number(process.hrtime.bigint() - from) / 1e6);
      if (!fills(pad, spot)) check(`a move to ${spot}`, false, at(frame(pad)));
    }
    check('a move takes well under a tenth of a second', [...times].sort((a, b) => a - b)[2] < 100, times.map((n) => n.toFixed(0)).join(', '));

    // --- what is not open yet ---
    r = await say('Split my screen between Notepad and Paint', () => {
      const paint = find(/paint/i, 'mspaint');
      return paint && fills(pad, 'left') && frame(paint).x >= work.x + work.w / 2 - 200 && paint;
    }, 25000);
    if (find(/paint/i, 'mspaint') || agent.apps.find('Paint', 80)) check('Paint is opened and put next to it', r.ok, `${r.ms} ms, ${at(r.ok && frame(r.ok))}, ${heard}`);
    else console.log('SKIP  there is no Paint on this machine');
    await shot('desk-opened');

    // --- one monitor and what cannot be ---
    await say('Move Notepad to the other monitor');
    check('with one monitor there is no other', /only one monitor/i.test(heard), heard);
    await say('What monitors do I have?');
    check('it tells what there is', /^One/i.test(heard), heard);
    await say('Identify my monitors');
    const sign = await until(() => [...labels.open.values()][0]?.win.isVisible() && [...labels.open.values()][0].win);
    check('a big number, which leaves the keyboard alone', sign && !sign.isFocused(), heard);

    // --- tabs ---
    const t0 = Date.now(), trace = [], { tabs } = parts.desk;
    for (const [o, k] of [[tabs, 'strip'], [tabs, 'find'], [tabs, 'show'], [agent, 'bring'], [input, 'click'], [agent, 'vet']]) {
      const was = o[k].bind(o);
      o[k] = async (...a) => {
        const from = Date.now() - t0;
        try {
          const r = await was(...a);
          trace.push(`${k} ${from}-${Date.now() - t0} ${Array.isArray(r) ? JSON.stringify(r.map((x) => [x.name, x.x, x.y])) : k === 'click' ? `${a[0]},${a[1]}` : ''}`);
          return r;
        } catch (e) {
          trace.push(`${k} ${from}-${Date.now() - t0} failed: ${e.message}`);
          throw e;
        }
      };
    }
    await say('Go to the tab about lakes', () => /lakes of the north/i.test(input.foregroundTitle()), 8000);
    check('a tab by what it is about', /lakes of the north/i.test(input.foregroundTitle()), `${input.foregroundTitle()}, ${heard}`);
    for (const line of trace) console.log(`note  ${line}`);
    const before = input.listWindows().filter((w) => w.exe === 'chrome').length;
    r = await say('Move this tab to its own window', () => input.listWindows().filter((w) => w.exe === 'chrome').length === before + 1, 9000);
    check('a tab gets a window of its own', r.ok && find(/lakes of the north/i, 'chrome'), `${r.ms} ms, ${heard}, ${all()}`);
    await sleep(600);
    r = await say('Put the hills tab side by side with the rivers tab', () => /side by side/.test(heard) && heard, 15000);
    const hills = find(/hills in the rain/i, 'chrome'), rivers = find(/rivers and deltas/i, 'chrome');
    check('two tabs side by side', r.ok && hills && rivers && fills(hills, 'left') && fills(rivers, 'right'), `${heard}, ${all()}`);
    await shot('desk-tabs');
    check('and all of it without the model', asked === 0, `${asked} requests`);
    if (desk.following) await desk.following;
  } catch (e) {
    check('no surprises', false, e.stack);
    await shot('desk-failed');
  }
  server.close();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length}`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
