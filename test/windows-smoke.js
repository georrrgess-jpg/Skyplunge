'use strict';
// Drives the real app on a real Windows desktop with a scripted stand-in for
// the model, so it needs no API key. Run: npm run smoke
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { nativeImage } = require('electron');
const backend = require('../src/main/input/win32');
const { changes, cuts, imageTokens, RULER } = require('../src/main/sight');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

const pixels = new Map();
const grey = (image, x, y) => {
  if (!pixels.has(image)) pixels.set(image, image.toBitmap());
  const i = (y * image.getSize().width + x) * 4, d = pixels.get(image);
  return (d[i] + d[i + 1] + d[i + 2]) / 3;
};

const FORM = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Bob target'; $f.StartPosition = 'Manual'; $f.Left = 80; $f.Top = 120; $f.Width = 420; $f.Height = 260; $f.TopMost = $true
$p = New-Object Windows.Forms.TextBox; $p.UseSystemPasswordChar = $true; $p.Left = 20; $p.Top = 20; $p.Width = 300
$b = New-Object Windows.Forms.Button; $b.Text = 'Delete forever'; $b.Left = 20; $b.Top = 80; $b.Width = 200; $b.Height = 50
$b.Add_Click({ $f.Text = 'Bob target CLICKED' })
$f.Controls.Add($p); $f.Controls.Add($b); $f.Add_Shown({ $f.Activate(); $p.Focus() })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, settings, input, eyes, apps, uia, socket, agent, talk, wake, setTyping, windows, rest, speaker, parts }) => {
  const fake = await require('./fake-openai').start();
  process.env.BOB_API_BASE = fake.base;
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 180000);
  const script = [];
  let turns = 0; // how often the model was asked
  socket.ready = async () => {};
  socket.prewarm = null; // what is kept warm for later takes none of the answers below
  socket.create = aside(async (_body, { onDelta, signal }) => {
    turns++;
    const text = script.length ? script.shift() : 'done ok\n';
    for (const part of text.match(/[\s\S]{1,9}/g)) {
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' }); // as the real connection does
      onDelta('tool', part);
      await sleep(2);
    }
    return { id: 'r' + Math.random(), usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  const captions = [];
  let approvals = [], approve = false, byHand = false;
  talk.on('caption', (c) => captions.push(c));
  talk.on('approval', (a) => {
    if (!a || byHand) return;
    approvals.push(a.question);
    setTimeout(() => agent.answer(approve), 150);
  });
  const run = async (...replies) => {
    script.push(...replies);
    talk.submit('scripted test request');
    await sleep(50);
    while (agent.running) await sleep(15);
  };

  const doubleEscape = async () => {
    for (let i = 0; i < 2; i++) {
      backend.keyEvent('esc', true);
      await sleep(45);
      backend.keyEvent('esc', false);
      await sleep(90);
    }
  };

  try {
    settings.set({ onboarded: true });
    await sleep(2500);
    windows().settingsWindow?.close();
    await wake({ keyboard: true });
    setTyping(false);
    await sleep(500);

    // Pointer precision across the whole screen
    const b = eyes.physicalBounds(eyes.current());
    let worst = 0;
    for (const [fx, fy] of [[0.01, 0.01], [0.5, 0.5], [0.33, 0.77], [0.99, 0.98]]) {
      const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
      backend.moveTo(x, y);
      await sleep(20);
      const p = backend.cursor();
      worst = Math.max(worst, Math.abs(p.x - x), Math.abs(p.y - y));
    }
    input.expected = backend.cursor();
    input.lastUserAt = 0;
    check('mouse lands on the exact pixel', worst <= 1, `off by ${worst}px on ${b.width}x${b.height}`);

    // Screen
    let t = Date.now();
    const shot = await eyes.grab();
    const firstGrab = Date.now() - t;
    t = Date.now();
    for (let i = 0; i < 10; i++) await eyes.grab();
    const image = nativeImage.createFromDataURL(shot.dataUrl);
    fs.writeFileSync(path.join(OUT, 'what-bob-sees.jpg'), image.toJPEG(90));
    check('live screen stream', eyes.live !== null && image.getSize().width === shot.w, `first ${firstGrab} ms, then ${(Date.now() - t) / 10} ms each`);

    // Apps, typing, unicode
    await apps.load();
    check('finds installed apps', apps.list.length > 7, `${apps.list.length} apps`);
    const text = 'Hello from Bob! Café, naïve, 25°, “quotes”, 日本, 🙂';
    t = Date.now();
    await run('open notepad\n', `type ${text}\\nSecond line\nkey ctrl+a ctrl+c\ndone Typed it.\n`);
    await sleep(300);
    const got = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -Compress ([string](Get-Clipboard -Raw))'], { encoding: 'utf8' }) || '""').replace(/\r\n?/g, '\n').trimEnd();
    check('opens Notepad and types any text', got === `${text}\nSecond line`, `${Date.now() - t} ms, got ${JSON.stringify(got)}`);
    // After a small change the model gets only that part, in its right place
    await run('key ctrl+end\ndone ok\n');
    await sleep(400);
    const was = await eyes.grab();
    await run('type  And three more words\ndone ok\n');
    await sleep(400);
    const is = await eyes.grab();
    const { parts: pieces, tokens } = cuts(changes(was.look, is.look), is);
    const [big, small] = [is.dataUrl, pieces.length ? await eyes.part(is, pieces[0]) : is.dataUrl].map((url) => nativeImage.createFromDataURL(url));
    let off = 0;
    for (let y = 4; y < (pieces[0]?.h || 0); y += 5) {
      for (let x = 4; x < pieces[0].w; x += 5) off += Math.abs(grey(small, x + RULER.left, y + RULER.top) - grey(big, x + pieces[0].x, y + pieces[0].y));
    }
    const each = off / Math.max(1, Math.floor(pieces[0]?.w / 5) * Math.floor(pieces[0]?.h / 5));
    if (pieces.length) fs.writeFileSync(path.join(OUT, 'what-changed.jpg'), small.toJPEG(90));
    check('shows the model only what changed', pieces.length && each < 6 && tokens < imageTokens(is.w, is.h) / 2, `${tokens} tokens instead of ${imageTokens(is.w, is.h)}, ${each.toFixed(1)} shades off`);
    // Escape has to work in the middle of a long stretch of typing too
    let lastKey = 0, chunks = 0, panicAt = 0;
    const typeChunk = backend.typeChunk;
    backend.typeChunk = (c) => {
      typeChunk(c);
      chunks++;
      lastKey = Date.now();
    };
    input.once('panic', () => (panicAt = Date.now()));
    script.push(`type ${'All work and no play makes Bob a dull boy. '.repeat(400)}\\n`);
    talk.submit('type a lot');
    await sleep(700);
    const typing = chunks > 5 && Date.now() - lastKey < 100;
    await doubleEscape();
    await sleep(700);
    backend.typeChunk = typeChunk;
    check('Esc Esc stops him mid-typing', typing && panicAt && lastKey - panicAt < 60 && !agent.running, `typing: ${typing}, noticed: ${panicAt > 0}, last key ${lastKey - panicAt} ms after, still running: ${agent.running}`);
    check('sees open windows', input.listWindows().some((w) => /notepad/i.test(w.title)), input.listWindows().map((w) => w.title).join(' | '));

    // What is under the pointer, and the approval gate
    const ps = spawn('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(FORM, 'utf16le').toString('base64')], { stdio: 'ignore' });
    for (let i = 0; i < 80 && !input.listWindows().some((w) => w.title === 'Bob target'); i++) await sleep(100);
    await sleep(700);
    const target = input.listWindows().find((w) => /^Bob target/.test(w.title));
    check('test window is up', target);
    if (target) {
      input.focusWindow(target.id);
      await sleep(300);
      check('brings a window to the front', /^Bob target/.test(input.foregroundTitle()), input.foregroundTitle());
      check('recognises a password box', await uia.focusedIsPassword(), JSON.stringify(await uia.focused()));
      const bx = 80 + 8 + 20 + 100, by = 120 + 31 + 80 + 25;
      const name = await uia.nameAt(bx, by);
      check('reads the real button name', name === 'Delete forever', name);
      const sx = Math.round(((bx - b.x) / b.width) * shot.w), sy = Math.round(((by - b.y) / b.height) * shot.h);
      const title = () => input.listWindows().find((w) => /^Bob target/.test(w.title))?.title;

      await run('type hunter2\ndone Typed the password.\n', 'done Stopped.\n');
      check('refuses to type passwords', /password field/.test(agent.lastReport) || captions.at(-1)?.text === 'Stopped.', agent.lastReport);

      approve = false;
      approvals = [];
      await run(`click ${sx} ${sy} blue button\n`, 'done Okay.\n');
      check('asks before a risky click, even when mislabelled', approvals.length === 1 && title() === 'Bob target', approvals[0]);
      approve = true;
      await run(`confirm Delete it?\nclick ${sx} ${sy} blue button\ndone Deleted.\n`);
      const clicked = Date.now();
      while (title() === 'Bob target' && Date.now() - clicked < 3000) await sleep(20);
      check('clicks once approved, asking only once', approvals.length === 2 && title() === 'Bob target CLICKED', `${title()} after ${Date.now() - clicked} ms, ${approvals.length} questions, ${agent.lastReport}`);
    }
    ps.kill();
    await sleep(400);

    // Double Escape, pressed the way a person would. It is the emergency stop, so once is not enough of a test.
    const { escape } = backend, slowest = [], misses = [];
    for (let i = 0; i < 12; i++) {
      const seen = [], began = Date.now(), at = () => Date.now() - began;
      let stoppedAt = 0, looked = 0, gap = 0, was = '';
      backend.escape = () => {
        const r = escape(), now = `${+r.down}${+r.tapped}`;
        if (looked) gap = Math.max(gap, at() - looked);
        looked = at();
        if (now !== was) seen.push(`${looked}:${(was = now)}`);
        return r;
      };
      const user = (e) => seen.push(`${at()}:user${e.pressed ? ' pressed' : ` ${e.x},${e.y}`}`), panic = () => seen.push(`${at()}:panic`), caption = (c) => {
        seen.push(`${at()}:“${c.text}”`);
        if (c.text === 'Stopped.') stoppedAt = Date.now();
      };
      input.on('user', user).on('panic', panic);
      talk.on('caption', caption);
      script.length = 0;
      script.push(`${'wait 9000\n'.repeat(8)}move 200 200\n`); // a wait is over as soon as the picture rests, so one alone may not last
      talk.submit('something slow');
      await sleep(500);
      const running = agent.running, from = at();
      await doubleEscape();
      const pressed = Date.now() - 135;
      await sleep(250);
      const asked = turns, spot = backend.cursor();
      while (agent.running && at() < 3000) await sleep(10); // a picture that was on its way may still have to arrive
      await sleep(150);
      const after = agent.running || turns !== asked || backend.cursor().x !== spot.x;
      if (stoppedAt && stoppedAt - pressed < 250 && running && !after) slowest.push(stoppedAt - pressed);
      else misses.push(`${i}: running before ${running}, anything after ${after}, pressed from ${from}, longest look ${gap}, ${seen.join(' ')}`);
      input.off('user', user).off('panic', panic);
      talk.off('caption', caption);
      if (agent.running) talk.stopEverything();
      await sleep(300);
    }
    backend.escape = escape;
    script.length = 0;
    check('Esc Esc stops everything', !misses.length, misses.join(' | ') || `12 times, at most ${Math.max(...slowest)} ms after the second press`);

    // Instant commands: no model, so nothing may be left in the script
    const powershell = (code) => execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', code], { encoding: 'utf8' }).trim();
    t = Date.now();
    await talk.submit('Take a screenshot.');
    const shotMs = Date.now() - t;
    const size = powershell('Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $i=[Windows.Forms.Clipboard]::GetImage(); if($i){"$($i.Width)x$($i.Height)"}');
    check('a screenshot is ready to paste', size === `${b.width}x${b.height}`, `${shotMs} ms, clipboard holds ${size || 'no picture'}`);

    const chrome = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].find((f) => fs.existsSync(f));
    check('Chrome is here to test with', chrome);
    if (chrome) {
      const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bob-chrome-'));
      const pages = ['Alpha', 'Beta', 'Gamma', 'Delta'].map((n) => {
        fs.writeFileSync(path.join(dir, `${n}.html`), `<title>${n} page</title><h1>${n}</h1><div role="tablist"><div role="tab">Beta inside the page</div></div><div id="box" contenteditable role="textbox" aria-label="Message" style="height:420px;border:1px solid"></div><script>box.focus();box.onpaste=(e)=>{document.title="Pasted "+[...e.clipboardData.items].map((i)=>i.type).join()}</script>`);
        return `file:///${path.join(dir, `${n}.html`).replace(/\\/g, '/')}`;
      });
      const child = spawn(chrome, [`--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen', ...pages], { stdio: 'ignore' });
      const win = () => input.listWindows().find((w) => w.exe === 'chrome');
      for (let i = 0; i < 300 && !/page/.test(win()?.title || ''); i++) await sleep(100);
      await sleep(1500);
      const names = async () => (await uia.tabs(win().id, input.windowInfo(win().id))).map((x) => x.name.split(' ')[0]).join(',');
      t = Date.now();
      const before = await names(), asked = turns;
      check('reads the browser tabs, and only those', before === 'Alpha,Beta,Gamma,Delta', `${before} in ${Date.now() - t} ms`);
      t = Date.now();
      await talk.submit('Close the beta tab.');
      const closeMs = Date.now() - t;
      await sleep(700);
      check('closes a tab by name', (await names()) === 'Alpha,Gamma,Delta', `${await names()} after ${closeMs} ms; ${captions.at(-1)?.text}`);
      const target2 = input.listWindows().find((w) => /notepad/i.test(w.exe));
      if (target2) input.focusWindow(target2.id);
      await sleep(400);
      t = Date.now();
      await talk.submit('Close the Chrome tab.');
      const closeMs2 = Date.now() - t;
      await sleep(700);
      check('closes a Chrome tab from another app', (await names()).split(',').length === 2, `${await names()} after ${closeMs2} ms`);
      await talk.submit('Switch to the gamma tab.');
      await sleep(600);
      check('switches tabs by name', /Gamma/.test(win()?.title), win()?.title);
      // Paste into a real page, then find out whether the picture arrived.
      await run('done ok\n');
      const box = input.windowInfo(win().id);
      await input.click(box.x + Math.min(300, box.width / 2), box.y + 400 * box.scale);
      await sleep(400);
      let ready = null;
      for (let i = 0; i < 8 && ready !== true; i++) {
        ready = await uia.focusedIsEditable();
        await sleep(150);
      }
      check('knows when a text box is ready', ready === true, `${ready}, ${JSON.stringify(await uia.ask({ kind: 'focus' }))}`);
      t = Date.now();
      await talk.submit('Take a screenshot and paste it into the chat.');
      const pasteMs = Date.now() - t;
      while (agent.running) await sleep(15);
      await sleep(400);
      check('screenshots and pastes into a web page', /^Pasted.*image\/png/.test(win()?.title), `${pasteMs} ms, page says ${win()?.title}`);
      await talk.submit('Close Chrome.');
      for (let i = 0; i < 40 && win(); i++) await sleep(100);
      check('closes an app by name', !win(), win()?.title || 'closed');
      // Once for the scripted "done ok", once for what to do with the picture on the clipboard.
      check('none of that needed the model', !script.length && turns - asked <= 1, `asked ${turns - asked} times, ${script.length} answers left over`);
      child.kill();
    }

    // Things people ask for by name, done without the model
    const system = require('../src/main/system');
    // Speakers have {0.0.0. in their name and microphones {0.0.1. A machine on GitHub may have neither.
    const speakers = Number(powershell("@(Get-PnpDevice -Class AudioEndpoint -Status OK -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like '*{0.0.0.*' }).Count"));
    const loud = system.getVolume();
    if (!speakers && !loud) console.log('SKIP  volume and mute  (this PC has no speakers)');
    else {
      check('reaches the volume of Windows', loud, `${speakers} speakers, ${JSON.stringify(loud)}`);
      await talk.submit('Set the volume to 37 percent.');
      check('sets an exact volume', system.getVolume().level === 37, `from ${loud.level}% to ${system.getVolume().level}%`);
      await talk.submit('Mute the sound.');
      await talk.submit('Mute the sound.');
      check('muting twice stays muted', system.getVolume().muted);
      await talk.submit('I can’t hear anything.');
      check('finds out why nothing can be heard and puts it right', system.getVolume() && !system.getVolume().muted, JSON.stringify(system.getVolume()));
      await talk.submit('Mute the sound.');
      await talk.submit('Unmute.');
      check('and the sound comes back', system.getVolume() && !system.getVolume().muted);
      if (loud) system.setVolume(loud.level);
    }
    // Dark mode there and back. Shutting down and sleep are only looked for: they would end this test.
    const light = () => { try { return Number(/AppsUseLightTheme\s+REG_DWORD\s+0x(\d)/.exec(execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize']).toString())?.[1] ?? 1); } catch { return 1; } };
    const wasLight = light();
    await talk.submit(wasLight ? 'Turn on dark mode.' : 'Turn on light mode.');
    check('switches dark mode', light() === 1 - wasLight, `from ${wasLight} to ${light()}`);
    await system.setDark(!wasLight);
    check('and back', light() === wasLight);
    let sleeps = false;
    try { sleeps = !!require('koffi').load('powrprof.dll').func('bool __stdcall SetSuspendState(bool hibernate, bool force, bool noWake)'); } catch {}
    check('could shut down and sleep', sleeps && fs.existsSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'shutdown.exe')));
    // A machine on GitHub has no battery. The lock is only looked for: a locked screen would end the rest of this test.
    const charge = system.battery();
    check('reads the battery, or that there is none', charge && (charge.none || (charge.level >= 0 && charge.level <= 100)), JSON.stringify(charge));
    check('finds the lock of Windows', (() => { try { return !!require('koffi').load('user32.dll').func('bool __stdcall LockWorkStation()'); } catch { return false; } })());
    const bright = () => parseInt(powershell('(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction SilentlyContinue | Select-Object -First 1).CurrentBrightness'), 10);
    const lit = bright();
    if (Number.isNaN(lit)) console.log('SKIP  brightness  (this screen does not take it from Windows)');
    else {
      await talk.submit('Set the brightness to 40 percent.');
      await sleep(800);
      const now = bright();
      await system.setBrightness({ level: lit });
      check('sets the brightness', Math.abs(now - 40) <= 5, `from ${lit}% to ${now}%`);
    }
    await talk.submit('Put Notepad on the left.');
    await sleep(900);
    const side = input.windowInfo(input.foreground());
    check('puts a window on one half of the screen', /notepad/i.test(input.foregroundExe()) && Math.abs(side.width - b.width / 2) < b.width * 0.1 && side.x < b.x + 30, `${input.foregroundTitle()} at ${side.x}, ${side.width} of ${b.width} wide`);
    // Windows offers the other windows for the free half after the first one, which must not swallow the second.
    spawn('explorer.exe', ['C:\\Windows'], { stdio: 'ignore' });
    const folder = () => input.listWindows().find((w) => w.exe === 'explorer' && /^Windows\b/i.test(w.title)), pad = () => input.listWindows().find((w) => /notepad/i.test(w.exe));
    for (let i = 0; i < 80 && !folder(); i++) await sleep(100);
    await talk.submit('Put File Explorer on the left and Notepad on the right.');
    await sleep(1200);
    const halves = [folder(), pad()].map((w) => w && input.windowInfo(w.id));
    check('puts two windows side by side', halves.every((r, i) => r && Math.abs(r.width - b.width / 2) < b.width * 0.1 && Math.abs(r.x - (b.x + (i * b.width) / 2)) < b.width * 0.05), `${JSON.stringify(halves)} he said “${captions.at(-1)?.text}”, ${input.listWindows().map((w) => `${w.id} ${w.exe} “${w.title}” ${JSON.stringify(input.frame(w.id))}`).join('; ')}`);
    await talk.submit('Minimise this window.');
    await sleep(500);
    const gone = !/notepad/i.test(input.foregroundExe());
    await talk.submit('Bring it back.');
    await sleep(500);
    check('brings back the window he minimised', gone && /notepad/i.test(input.foregroundExe()), `${gone}, ${input.foregroundTitle()}`);
    if (folder()) input.closeWindow(folder().id);
    await talk.submit('Open Bluetooth settings.');
    const inSettings = () => input.listWindows().find((w) => /^Settings$/.test(w.title));
    for (let i = 0; i < 80 && !inSettings(); i++) await sleep(100);
    check('opens a page of the Windows settings', inSettings(), input.listWindows().map((w) => w.title).join(' | '));
    await talk.submit('Close settings.');
    while (agent.running) await sleep(15);

    // His voice, from the stand-in server through the real speaker path
    const speaking = [];
    require('electron').ipcMain.on('island:speaking', (_e, kind) => speaking.push([kind, Date.now()]));
    rest();
    wake();
    await sleep(900);
    t = Date.now();
    speaker.say('Opening Chrome.', { stock: true });
    for (let i = 0; i < 100 && speaking.length < 2; i++) await sleep(50);
    check('speaks out loud and knows when he is done', speaking[0]?.[0] === 'soft' && speaking[1]?.[0] === '', `started after ${speaking[0]?.[1] - t} ms, spoke for ${speaking[1]?.[1] - speaking[0]?.[1]} ms`);
    speaking.length = 0;
    speaker.say('This is a long line that should be cut off when you start to talk over him, right away.');
    for (let i = 0; i < 60 && !speaking.length; i++) await sleep(20);
    talk.speechStart();
    t = Date.now();
    for (let i = 0; i < 60 && speaking.length < 2; i++) await sleep(5);
    check('goes quiet when you talk over him', speaking[1]?.[0] === '', `${speaking[1]?.[1] - t} ms`);
    talk.speechEnd(false);
    rest();
    // Nothing on the bar moves while he rests, so it must not cost anything either.
    await sleep(2500);
    const cpu = () => app.getAppMetrics().find((m) => m.pid === windows().island.webContents.getOSProcessId()).cpu.cumulativeCPUUsage;
    let resting = Infinity;
    for (let i = 0; i < 3 && resting >= 1; i++) { // something that moves shows every time, a machine that was busy once does not
      const spentAt = cpu();
      await sleep(4000);
      resting = Math.min(resting, ((cpu() - spentAt) / 4) * 100);
    }
    check('the bar uses no processor time at rest', resting < 1, `${resting.toFixed(2)}% of one core`);

    // The mouse is flung to the very top edge of the screen: he must come out once, stay, and take the click.
    const rects = [];
    require('electron').ipcMain.on('island:rect', (_e, r) => rects.push(r.height));
    backend.moveTo(b.x + Math.round(b.width / 2), b.y);
    input.bobMovedLast = false; // it is the user's hand this time
    await sleep(1500);
    check('he does not flicker with the mouse at the top edge', rects.length === 1, `${rects.length} changes`);
    const bar = windows().island.webContents;
    await bar.executeJavaScript(`window.felt = []; for (const k of ['pointerdown', 'pointerup', 'click']) addEventListener(k, (e) => felt.push(k + ' on ' + (e.target.id || e.target.className || e.target.nodeName) + ' at ' + Math.round(performance.now())), true); 0`);
    const lies = `window ${backend.windowAt(b.x + Math.round(b.width / 2), b.y)}, his ${windows().island.getNativeWindowHandle().readInt32LE(0)}`, hitAt = Date.now();
    const own = require('electron').BrowserWindow.getAllWindows().map((w) => `${w.getNativeWindowHandle().readInt32LE(0)} ${w.isVisible() ? 'shown' : 'hidden'} ${w.isAlwaysOnTop() ? 'on top' : ''} ${w.webContents.getURL().split('/').pop()}`).join(', '), top = backend.windowAt(b.x + Math.round(b.width / 2), b.y);
    const whose = `${JSON.stringify(backend.programOf(top))} ${JSON.stringify(backend.frame?.(top) || null)}, own: ${own}`;
    backend.button('left', true);
    backend.button('left', false);
    while (!talk.active && Date.now() - hitAt < 3000) await sleep(20);
    check('a click at the top edge wakes him', talk.active, `after ${Date.now() - hitAt} ms, ${lies}, asked again: ${(input.leaks || []).join(', ') || 'never'}, ${talk.active ? '' : `${backend.styles(windows().island.getNativeWindowHandle().readInt32LE(0), top)} ${whose}`} he felt ${await bar.executeJavaScript('felt.join(", ")')}`);
    rest();
    await sleep(300);
    await wake({ keyboard: true });
    await sleep(400);
    // Typing across a question, with a real keyboard: only a yes and Enter is a yes, and a key that is still down says nothing.
    const page = (code) => windows().island.webContents.executeJavaScript(code);
    const tap = async (k) => {
      backend.keyEvent(k, true);
      await sleep(30);
      backend.keyEvent(k, false);
      await sleep(40);
    };
    const typed = async (words) => {
      for (const c of words) await tap(c === ' ' ? 'space' : c);
    };
    let told = null;
    byHand = true;
    const asks = (question) => {
      told = null;
      agent.halted = false;
      agent.askApproval(question).then((a) => (told = a.yes));
    };
    await typed('and then ');
    asks('Delete the report?');
    await typed('send it ');
    await sleep(1200);
    await tap('enter');
    check('what you are typing does not answer a question', told === null, `${told}, with “${await page('document.getElementById("text").value')}” in the box`);
    for (let i = 0; i < 20; i++) await tap('backspace');
    await typed('yes');
    backend.keyEvent('enter', true);
    await sleep(300);
    const first = told;
    asks('And the next one?');
    for (let i = 0; i < 40; i++) {
      backend.keyEvent('enter', true); // still down
      await sleep(40);
    }
    backend.keyEvent('enter', false);
    check('a typed yes is a yes, and Enter held down does not answer the next question', first === true && told === null, `${first}, then ${told}`);
    agent.answer(false);
    byHand = false;
    setTyping(false);
    await sleep(400);

    // The user grabs the mouse mid-move
    let yielded = false;
    talk.on('state', (s) => (yielded ||= s.state === 'yielding'));
    input.speed = 'slow';
    backend.moveTo(b.x + 100, b.y + 400);
    input.expected = backend.cursor();
    input.lastUserAt = 0;
    script.push(`click ${shot.w - 200} ${shot.h - 200} far away\ntype should not appear\n`, 'done Resumed.\n');
    talk.submit('go');
    await sleep(330);
    backend.moveTo(b.x + 150, b.y + 700);
    while (agent.running) await sleep(20);
    check('gives way when you take the mouse', yielded && /took the mouse/.test(agent.lastReport + captions.map((c) => c.text)) | yielded, `yielded ${yielded}`);
    input.speed = 'fast';

    if (parts.tasks) await require('./windows-tasks')({ check, parts, talk, input, eyes, backend });
    if (parts.explain) await require('./windows-visuals')({ check, parts, agent, input, eyes, backend, windows });

    // A diagram on the board: written in one reply, the focus stays where it was, his own screenshots do not show it.
    const focusBefore = input.foregroundTitle();
    t = Date.now();
    await run('diagram flow Coffee order\n| Order -> In stock?\n| In stock? -> Make it: yes\n| In stock? -> Say sorry: no\nboard copy\ndone There it is.\n');
    for (let i = 0; i < 100 && (agent.running || !parts.canvas.current()); i++) await sleep(50);
    const drawnMs = Date.now() - t;
    await sleep(1200);
    const board = require('electron').BrowserWindow.getAllWindows().find((w) => w.getTitle() === 'Bob board');
    const pasted = powershell('Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $i=[Windows.Forms.Clipboard]::GetImage(); if($i){"$($i.Width)x$($i.Height)"}');
    check('draws a diagram and copies it as a picture', parts.canvas.current()?.title === 'Coffee order' && /^\d{3,}x\d{3,}$/.test(pasted), `${drawnMs} ms, clipboard holds ${pasted || 'no picture'}, ${agent.lastReport || ''}`);
    check('the board leaves the focus alone', input.foregroundTitle() === focusBefore, `${focusBefore} > ${input.foregroundTitle()}`);
    const middle = async () => {
      const img = nativeImage.createFromDataURL((await eyes.grab()).dataUrl), { width, height } = img.getSize(), i = (Math.round(height / 2) * width + Math.round(width / 2)) * 4;
      return [...img.toBitmap().subarray(i - 400, i + 400)];
    };
    const without = await middle();
    board.setContentProtection(false);
    await sleep(700);
    const withIt = await middle();
    check('the board is not in his own screenshots', without.reduce((n, v, i) => n + (Math.abs(v - withIt[i]) > 12 ? 1 : 0), 0) > 40);
    fs.writeFileSync(path.join(OUT, 'diagram-on-windows.png'), await eyes.full());
    // Beside the panel, a click goes to what is underneath.
    const { workArea } = eyes.current(), under = new (require('electron').BrowserWindow)({ x: workArea.x + 10, y: workArea.y + workArea.height - 170, width: 180, height: 160, frame: false, show: false });
    await under.loadURL('data:text/html,<title>waiting</title><body style="height:100vh" onmousedown="document.title=`clicked`">');
    under.showInactive();
    under.moveTop(); // whatever other program is open there: the click is about the board and what lies right under it
    board.moveTop();
    await sleep(500);
    const beside = { x: workArea.x + 100, y: workArea.y + workArea.height - 90 }, real = process.platform === 'win32' ? require('electron').screen.dipToScreenPoint(beside) : beside;
    const there = input.windowAt(real.x, real.y);
    await input.click(real.x, real.y);
    await sleep(400);
    check('a click beside the diagram reaches the program underneath', under.getTitle() === 'clicked', `${under.getTitle()}, at that point was “${backend.titleOf?.(there) || there}”, in front now “${input.foregroundTitle()}”`);
    under.destroy();
    // Its buttons, while another program has the keyboard.
    const cross = await board.webContents.executeJavaScript(`(() => { const r = document.querySelector('[data-act="close"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const pressAt = async (win, p) => {
      const at = { x: Math.round(win.getBounds().x + p.x), y: Math.round(win.getBounds().y + p.y) }, dot = process.platform === 'win32' ? require('electron').screen.dipToScreenPoint(at) : at;
      backend.moveTo(dot.x, dot.y);
      input.bobMovedLast = false; // the user's own hand
      await sleep(500);
      backend.button('left', true);
      await sleep(40);
      backend.button('left', false);
      await sleep(600);
    };
    await pressAt(board, cross);
    check('a click on its cross closes the board', !parts.canvas.current(), `focus ${input.foregroundTitle()}`);
    parts.canvas.close();
    await sleep(700);
    // His face wakes him, whatever program is in front, and leaves the keyboard there.
    rest();
    await sleep(500);
    const front = input.foregroundTitle();
    await pressAt(windows().island, await windows().island.webContents.executeJavaScript(`(() => { const r = document.getElementById('face').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`));
    check('a click on his face wakes him over another program', talk.active, `${front} > ${input.foregroundTitle()}`);
    rest();
    await sleep(400);
    await wake({ keyboard: false });
    await sleep(300);

    // Bob must not see himself. Then unprotect him for the photo album.
    talk.emit('approval', { question: 'Send “Running ten minutes late, sorry!” to Dana?' });
    talk.setState('asking');
    talk.emit('draw', { op: 'circle', x: 300, y: 300, r: 40, label: 'Click here first', shot });
    await sleep(1200);
    const px = (img, x, y) => {
      const { width } = img.getSize(), d = img.toBitmap(), i = (y * width + x) * 4;
      return [d[i + 2], d[i + 1], d[i]];
    };
    const hidden = nativeImage.createFromDataURL((await eyes.grab()).dataUrl);
    const { island, overlay } = windows();
    island.setContentProtection(false);
    overlay.setContentProtection(false);
    await sleep(900);
    const shown = nativeImage.createFromDataURL((await eyes.grab()).dataUrl);
    const at = [Math.round(shot.w / 2 + 60), Math.round(shot.h * (16 / (b.height)))];
    const diff = px(hidden, ...at).reduce((s, v, i) => s + Math.abs(v - px(shown, ...at)[i]), 0);
    check('Bob is invisible in his own screenshots', diff > 40, `pixel under the bar ${px(hidden, ...at)} vs ${px(shown, ...at)}`);
    fs.writeFileSync(path.join(OUT, 'hidden-from-capture.jpg'), hidden.toJPEG(90));
    fs.writeFileSync(path.join(OUT, 'bob-on-windows.png'), await eyes.full());

    // The live picture is closed when nobody needs it, and is back in no time.
    const heavy = () => app.getAppMetrics().find((m) => m.pid === windows().capture.webContents.getOSProcessId())?.memory.privateBytes / 1024;
    const before = heavy();
    for (let i = 0; i < 60; i++) await eyes.grab();
    console.log(`note  60 pictures of the screen took ${Math.round(heavy() - before)} MB in the hidden page`);
    await eyes.release();
    await sleep(500);
    t = Date.now();
    await eyes.ensure();
    const opened = Date.now() - t;
    await eyes.grab();
    check('sees again soon after his eyes were closed', eyes.live !== null && Date.now() - t < 2500, `open after ${opened} ms, a picture after ${Date.now() - t} ms`);
    // A page that crashes comes back by itself.
    for (const name of ['island', 'overlay', 'capture']) {
      const { webContents } = windows()[name], back = new Promise((r) => webContents.once('did-finish-load', () => r(true)));
      webContents.forcefullyCrashRenderer();
      check(`${name} comes back after a crash`, await Promise.race([back, sleep(8000).then(() => false)]));
    }
    await sleep(1500);
    check('and sees the screen again', (await eyes.grab()).look?.length > 0 && eyes.live !== null);

    // Key storage
    settings.setKey('sk-test-abcdefghijklmnopqrstuvwxyz');
    const raw = fs.readFileSync(settings.file, 'utf8');
    check('the API key is encrypted on disk', !raw.includes('abcdefghij') && settings.secret.length > 40);
    settings.clearKey();
  } catch (e) {
    check('no unexpected errors', false, e.stack);
  }
  clearTimeout(watchdog);
  await fake.close();
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
