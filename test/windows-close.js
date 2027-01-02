'use strict';
// Does he hit what he aims at, and is what he closes really gone? On a real Windows, many times over: small
// buttons aimed at a little beside, dialogs and windows closed by voice, and a browser full of tabs.
const fs = require('fs');
const path = require('path');
const { aside } = require('./small-model');
const { spawn, execFileSync } = require('child_process');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const PAIRS = 5;
// A window full of small buttons, whose title tells which was pressed last and how often any was. Then some
// windows with a dialog on top of each, which has a Close button as well as an X.
const TARGETS = `
Add-Type -AssemblyName System.Windows.Forms
$script:n = 0
$f = New-Object Windows.Forms.Form; $f.Text = 'Range 0 none'; $f.StartPosition = 'Manual'; $f.Left = 30; $f.Top = 90; $f.Width = 560; $f.Height = 420
$i = 0
foreach ($row in 0..4) { foreach ($col in 0..5) {
  $b = New-Object Windows.Forms.Button; $b.Text = "T$i"; $b.Font = New-Object Drawing.Font('Arial', 5); $b.Width = 18; $b.Height = 18; $b.Left = 30 + $col * 80; $b.Top = 30 + $row * 65; $b.Tag = "T$i"
  $b.Add_Click({ $script:n++; $f.Text = "Range $($script:n) $($this.Tag)" }); $f.Controls.Add($b); $i++
} }
$f.Add_Shown({ $f.Activate() })
[Windows.Forms.Application]::Run($f)`;
const DIALOGS = `
Add-Type -AssemblyName System.Windows.Forms
foreach ($k in 1..${PAIRS}) {
  $f = New-Object Windows.Forms.Form; $f.Text = "Ledger $k"; $f.StartPosition = 'Manual'; $f.Left = 60 + 40 * $k; $f.Top = 80 + 30 * $k; $f.Width = 520; $f.Height = 380
  $t = New-Object Windows.Forms.TextBox; $t.Left = 20; $t.Top = 20; $f.Controls.Add($t)
  $d = New-Object Windows.Forms.Form; $d.Text = "Notice $k"; $d.StartPosition = 'Manual'; $d.Left = 150 + 40 * $k; $d.Top = 190 + 30 * $k; $d.Width = 300; $d.Height = 160
  $d.FormBorderStyle = 'FixedDialog'; $d.MinimizeBox = $false; $d.MaximizeBox = $false; $d.ShowInTaskbar = $false
  $c = New-Object Windows.Forms.Button; $c.Text = 'Close'; $c.Left = 100; $c.Top = 70; $c.Add_Click({ $this.FindForm().Close() }); $d.Controls.Add($c)
  $f.Show(); $d.Show($f)
}
$timer = New-Object Windows.Forms.Timer; $timer.Interval = 500; $timer.Add_Tick({ if ([Windows.Forms.Application]::OpenForms.Count -eq 0) { [Windows.Forms.Application]::Exit() } }); $timer.Start()
[Windows.Forms.Application]::Run()`;
const PAGE = `<!doctype html><title>Shop</title><style>body{margin:0;font:18px sans-serif;padding:20px}#m{position:fixed;left:30%;top:25%;width:320px;height:180px;background:#fff;border:2px solid #333}#m button{position:absolute;right:4px;top:4px;width:18px;height:18px;padding:0;font-size:12px}</style>
<h1>Things to buy</h1><p>Text <a href="#a">A link</a> <button>Add to basket</button></p><div id="m" role="dialog" aria-modal="true" aria-label="Offer"><button aria-label="Close" onclick="m.remove();document.title='Shop closed the offer'">×</button><p>Ten percent off</p></div>`;

module.exports = async ({ app, socket, agent, talk, wake, input, eyes, settings, windows, uia, browsers }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 200000);
  const script = [], captions = [];
  let turns = 0;
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (_body, { onDelta, signal }) => {
    turns++;
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[\s\S]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  }, () => turns++); // a question to the small one counts as well where none is to be asked
  talk.on('caption', (c) => ['done', 'error'].includes(c.kind) && captions.push(c.text));
  talk.on('approval', (a) => a && setTimeout(() => agent.answer(true), 100));
  const until = async (what, ms = 6000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  const run = async (...replies) => {
    script.push(...replies);
    talk.submit('scripted test request');
    await sleep(40);
    while (agent.running) await sleep(10);
    return agent.lastReport || '';
  };
  /** Says something, and waits for what he answers. */
  const say = async (text) => {
    const before = captions.length, asked = turns, t = Date.now();
    talk.submit(text);
    await until(() => captions.length > before && !agent.running, 9000);
    return { ms: Date.now() - t, asked: turns - asked, said: captions.at(-1) };
  };
  const powershell = (code) => spawn('powershell.exe', ['-NoProfile', '-Command', code], { stdio: 'ignore', windowsHide: false });
  const procs = [];
  const photo = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), await eyes.full().catch(() => Buffer.alloc(0)));
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    await wake({ keyboard: true });
    await sleep(300);

    // --- small targets, aimed at a little beside ---
    procs.push(powershell(TARGETS));
    const range = await until(() => find(/^Range/), 25000);
    if (!check('the range is open', range)) throw new Error('cannot go on without it');
    input.focusWindow(range.id);
    await until(async () => (await uia.outline(range.id, { patience: 1500 }))?.items.length > 20, 5000);
    const list = await uia.outline(range.id, { patience: 1500 }), shot = await eyes.grab();
    const places = Object.fromEntries((list?.items || []).map((r) => [r.name, r]));
    let hits = 0, blind = 0;
    const lost = [], took = [], went = [];
    let clicks = 0;
    input.on('click', (c) => went.push([c.x, c.y, raw.foregroundTitle(), ++clicks]));
    for (let i = 0; i < 30; i++) {
      const it = places[`T${i}`];
      if (!it) { lost.push(`T${i} is not listed`); continue; }
      // As far off as a model reading a smaller picture gets, in every direction.
      const angle = i * 2.4, far = 8 + (i % 4) * 4, p = { x: it.x + Math.cos(angle) * far, y: it.y + Math.sin(angle) * far };
      const q = { x: Math.round(((p.x - shot.bounds.x) / shot.bounds.width) * shot.w), y: Math.round(((p.y - shot.bounds.y) / shot.bounds.height) * shot.h) };
      if (Math.abs(p.x - it.x) <= it.w / 2 && Math.abs(p.y - it.y) <= it.h / 2) blind++;
      const t = Date.now();
      went.length = 0;
      await run(`click ${q.x} ${q.y} T${i}\ndone ok\n`);
      took.push(Date.now() - t);
      const now = await until(() => find(new RegExp(`^Range \\d+ T${i}$`)), 700);
      if (now) hits++;
      else lost.push(`T${i} at ${it.x},${it.y} aimed ${Math.round(far)} px off: ${find(/^Range/)?.title}; ${JSON.stringify({ report: agent.lastReport, went, cursor: raw.cursor(), front: raw.foregroundTitle(), own: raw.partAt(range.id, it.x, it.y), user: Date.now() - input.lastUserAt, clicks })}`);
    }
    check('clicks aimed 8 to 20 pixels beside a button of 18 land on it', hits === 30, `${hits} of 30, where going by the position alone hits ${blind}; ${took.sort((a, b) => a - b)[15]} ms each; ${lost.slice(0, 3).join('; ')}`);
    const total = Number(/^Range (\d+)/.exec(find(/^Range/)?.title || '')?.[1]);
    check('and each is pressed just once', total === hits, `${total} presses`);

    // --- where a window has its X ---
    const spot = raw.closeSpot(range.id), f = raw.frame(range.id);
    check('a window tells where its X is', spot && raw.closerAt(spot.x, spot.y) === range.id && spot.x > f.x + f.w - 60 && spot.y < f.y + 40, JSON.stringify({ spot, f }));
    if (spot) {
      const q = { x: Math.round(((spot.x - 34 - shot.bounds.x) / shot.bounds.width) * shot.w), y: Math.round(((spot.y + 16 - shot.bounds.y) / shot.bounds.height) * shot.h) };
      const told = await run(`click ${q.x} ${q.y} the X of the window\n`, 'done ok\n');
      check('a click 37 pixels beside that X closes the window all the same', await until(() => !find(/^Range/), 1500), told.slice(0, 160));
    }

    // --- by voice: "press close", then "close the application" ---
    procs.push(powershell(DIALOGS));
    await until(() => find(new RegExp(`^Notice ${PAIRS}`)) && find(new RegExp(`^Ledger ${PAIRS}`)), 25000);
    let boxes = 0, apps = 0, others = 0;
    // On a slow machine this has to be known when the next check fails.
    const looks = [], { lister } = uia, { ask } = lister;
    lister.ask = async (m, most) => {
      const from = Date.now(), got = await ask.call(lister, m, most);
      looks.push(`${m.kind} ${Date.now() - from} of ${most} ms${got === null ? ', no answer' : ''}`);
      return got;
    };
    const times = [], notes = [], beside = [];
    for (let k = PAIRS; k >= 1; k--) {
      const box = find(new RegExp(`^Notice ${k}$`)), main = find(new RegExp(`^Ledger ${k}$`));
      if (!box || !main) { notes.push(`${k} is not there`); continue; }
      input.focusWindow(box.id);
      await until(() => raw.foreground() === box.id, 1500);
      const left = raw.listWindows();
      const a = await say('press close on my screen');
      if (!find(new RegExp(`^Notice ${k}$`)) && find(new RegExp(`^Ledger ${k}$`))) boxes++;
      else notes.push(`${k}: ${a.said}`);
      input.focusWindow(main.id);
      await until(() => raw.foreground() === main.id, 1500);
      const b = await say('close the application');
      if (!find(new RegExp(`^Ledger ${k}$`))) apps++;
      else notes.push(`${k}: ${b.said}`);
      // One by one and not by their number: a window that went and another that came would make up for each other. Windows
      // brings up a "PopupHost" of its own whenever it likes, and that one has nothing to do with him.
      const now = raw.listWindows(), name = (w) => `${w.exe}: ${w.title}`;
      const went = left.filter((w) => ![box.id, main.id].includes(w.id) && !now.some((x) => x.id === w.id) && w.title !== 'PopupHost'), came = now.filter((w) => !left.some((x) => x.id === w.id));
      if (went.length || came.some((w) => w.title !== 'PopupHost')) others++;
      if (went.length || came.length) beside.push(`${k}: ${[...went.map((w) => `gone ${name(w)}`), ...came.map((w) => `new ${name(w)}`)].join(', ')}`);
      times.push(a.ms, b.ms);
      if (a.asked || b.asked) notes.push(`${k} asked the model`);
    }
    delete lister.ask;
    console.log(`note  ${require('os').cpus()[0].model}: ${looks.join('; ')}`);
    check('“press close on my screen” closes the dialog, every time', boxes === PAIRS, `${boxes} of ${PAIRS}; ${notes.join('; ')}`);
    check('“close the application” closes the window, every time', apps === PAIRS, `${apps} of ${PAIRS}`);
    check('and nothing else goes with it', others === 0, `${beside.join('; ')} … ${raw.listWindows().map((w) => w.title).join(' | ')}`);
    check('at once and without the model', !notes.some((n) => /model/.test(n)) && times.sort((a, b) => a - b)[PAIRS] < 1500, `${times.join(', ')} ms`);

    // --- unsaved work ---
    const notesFile = path.join(app.getPath('temp'), 'bob close notes.txt');
    fs.writeFileSync(notesFile, '');
    spawn('notepad.exe', [notesFile], { detached: true, stdio: 'ignore' }).unref();
    const pad = await until(() => find(/bob close notes/i), 15000);
    if (check('Notepad is open', pad)) {
      input.focusWindow(pad.id);
      await until(() => raw.foreground() === pad.id, 1500);
      await sleep(300);
      await input.type('not saved yet');
      const r = await say('close notepad');
      await photo('unsaved');
      check('a window that asks about unsaved work is said to be still open', /still open|asks whether to save your changes.*Shall I save them\?/.test(r.said || '') && raw.exists(pad.id), JSON.stringify(r));
      check('and what was typed is not thrown away', fs.readFileSync(notesFile, 'utf8') === '' && raw.exists(pad.id));
      const things = () => uia.outline(raw.foreground(), { patience: 1500 }).then((l) => (l?.items || []).filter((i) => /save|cancel/i.test(i.name)).map((i) => `${i.name}:${i.type}${i.front ? '!' : ''}@${i.x},${i.y}`).join('; '), String);
      const before = `${raw.foregroundTitle()}: ${await things()}`, waysBefore = agent.pressed, from = Date.now();
      let how = '';
      const { touchdown } = agent;
      agent.touchdown = function (...a) { how += ` clicked ${a[0]?.x},${a[0]?.y} after ${Date.now() - from} ms;`; return touchdown.apply(this, a); };
      await run("press Don't save\n", 'done ok\n');
      delete agent.touchdown;
      const answered = await until(() => !raw.exists(pad.id), 2500);
      if (!answered) console.log(`note  before: ${before}; ${how || ' no click;'} ${agent.pressed === waysBefore ? 'nothing pressed' : `pressed ${agent.pressed?.way} ${agent.pressed?.hit?.name}`}; now ${raw.foregroundTitle()}: ${await things()}; pointer ${JSON.stringify(raw.cursor())}`);
      check('its question can be answered then', answered, agent.lastReport);
    }

    // --- a browser full of tabs ---
    await browsers.load?.();
    const chrome = browsers.find('chrome');
    if (check('finds Chrome', chrome)) {
      const file = path.join(OUT, 'offer.html'), url = `file:///${file.replace(/\\/g, '/')}`;
      fs.writeFileSync(file, PAGE);
      const data = path.join(app.getPath('temp'), 'bob-close-chrome');
      spawn(chrome.file, [`--user-data-dir=${data}`, '--no-first-run', '--no-default-browser-check', ...Array(5).fill('about:blank'), url], { detached: true, stdio: 'ignore' }).unref();
      const one = await until(() => find(/chrome/i), 20000);
      input.focusWindow(one.id);
      if (!find(/^Shop/)) await run('key ctrl+9\ndone ok\n');
      await until(() => find(/^Shop/), 5000);
      await until(async () => (await uia.outline(one.id, { patience: 2000 }))?.items.some((r) => r.name === 'Add to basket'), 10000);
      const tabs = async () => (await uia.tabs(one.id, input.windowInfo(one.id))).length, before = await tabs();
      await photo('offer');
      const r = await say('press close');
      check('“press close” closes the offer in the page', await until(() => find(/^Shop closed the offer/), 1500), JSON.stringify({ ...r, title: find(/chrome/i)?.title }));
      check('and leaves every tab alone', before > 3 && (await tabs()) === before, `${before} tabs before, ${await tabs()} after`);
      script.push('done There is nothing to close.\n');
      await say('press close');
      check('with nothing to close in the page, the browser is not closed', raw.exists(one.id), agent.lastReport);
      const c = await say('close chrome');
      check('“close Chrome” closes it', await until(() => !find(/chrome/i), 2000), JSON.stringify(c));
    }
  } catch (e) {
    check('no exceptions', false, e.stack);
    await photo('failed');
  }
  for (const p of procs) try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
  clearTimeout(watchdog);
  const failed = results.filter((r) => !r).length;
  console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
