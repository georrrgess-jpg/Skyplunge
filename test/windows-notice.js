'use strict';
// He notices what the person does and what moves, on a real Windows desktop: the news that Windows itself sends, a button that
// they press while he asks about it, a sign-in that they finish, and a window that closes. The model is a stand-in.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const raw = require('../src/main/input/win32');
const { aside } = require('./small-model');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
/** A mail that can be sent, and after that a page to sign in. The title counts how often Send was pressed. */
const THEIRS = (x, y) => `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'New message - Pretend'; $f.StartPosition = 'Manual'; $f.Left = ${x}; $f.Top = ${y}; $f.Width = 460; $f.Height = 320
$script:sent = 0
$send = New-Object Windows.Forms.Button; $send.Text = 'Send'; $send.Left = 30; $send.Top = 40; $send.Width = 140; $send.Height = 44
$pass = New-Object Windows.Forms.TextBox; $pass.AccessibleName = 'Password'; $pass.UseSystemPasswordChar = $true; $pass.Left = 30; $pass.Top = 120; $pass.Width = 240; $pass.Visible = $false
$next = New-Object Windows.Forms.Button; $next.Text = 'Continue'; $next.Left = 30; $next.Top = 170; $next.Width = 140; $next.Height = 44; $next.Visible = $false
$send.Add_Click({ $script:sent++; $f.Text = 'Sign in - Pretend ' + $script:sent; $send.Visible = $false; $pass.Visible = $true; $next.Visible = $true })
$next.Add_Click({ $f.Text = 'Inbox - Pretend ' + $script:sent; $pass.Visible = $false; $next.Visible = $false })
$f.Controls.AddRange(@($send, $pass, $next)); $f.Add_Shown({ $f.Activate() })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, socket, agent, talk, wake, parts, input, uia, eyes, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000);
  const script = [], asked = [], captions = [], procs = [];
  socket.ready = async () => {};
  socket.prewarm = null;
  socket.create = aside(async (body, { onDelta }) => {
    asked.push(JSON.stringify(body.input?.slice(-1) || '').replace(/data:image[^"]+/g, '…'));
    const text = script.length ? script.shift() : 'done ok\n';
    onDelta('tool', text);
    return { id: `r${asked.length}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [{ type: 'custom_tool_call', call_id: 'c1' }] };
  });
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  const hand = async (x, y) => {
    raw.moveTo(x, y);
    await sleep(120);
    raw.button('left', true);
    await sleep(90);
    raw.button('left', false);
  };
  try {
    settings.set({ onboarded: true, check: 'off', learning: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    const { hub } = parts.notice, news = [], release = hub.hold();
    hub.on('moved', (list) => news.push(...list.map((e) => ({ ...e, at: Date.now() }))));
    await sleep(1200);
    check('Windows tells him what moves', !!hub.worker);
    procs.push(spawn('powershell.exe', ['-NoProfile', '-Command', THEIRS(200, 260)], { stdio: 'ignore', windowsHide: false }));
    const form = await until(() => find(/^New message - Pretend/), 20000);
    if (!check('the window is open', form, raw.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without it');
    const tells = (what) => until(() => news.some((e) => e.what === what && String(e.id) === String(form.id)), 1500);
    check('he hears that it came to the front', await tells('front'), news.map((e) => e.what).slice(-12).join(' '));
    // He notes windows by text, and Windows only knows them by number.
    const { eyes: notes } = parts.notice;
    check('he can tell its title from what he has noted', notes.title(String(form.id)) === 'New message - Pretend' && !!notes.frame(String(form.id)), notes.title(String(form.id)));
    await wake({ quiet: true });
    raw.focusWindow(form.id);
    await sleep(600);
    // A window of PowerShell can take seconds until it says for the first time what is in it. This is about what he does with a Send that he finds.
    const from = Date.now(), seen = await until(() => uia.find(form.id, ['Send']), 20000);
    check('the button can be read', seen?.name === 'Send', `${Date.now() - from} ms`);
    let gap = 0, last = Date.now(); // how long this thread was held up at the most
    const beat = setInterval(() => ((gap = Math.max(gap, Date.now() - last)), (last = Date.now())), 5);
    const heard = [];
    hub.on('press', (p) => heard.push(`${p.on ? 'worker' : 'main'} ${p.x},${p.y} ${p.on?.title || ''}`));
    const area = raw.area(form.id), scale = input.windowInfo(form.id)?.scale || 1, at = (x, y) => [area.x + Math.round(x * scale), area.y + Math.round(y * scale)];

    // --- they press Send while he asks ---
    script.push('press Send\n', 'say Please sign in, then I’ll go on.\nwatch\n', 'done You’re in.\n');
    talk.submit('please send the message that is open here and then look at my inbox');
    check('he asks before he sends', await until(() => agent.approval, 15000), `${captions.join(' | ')} / told: ${asked[1] || ''}`.slice(0, 900));
    gap = 0;
    await sleep(500);
    await hand(...at(100, 62));
    let t = Date.now();
    check('their own press takes the question back', await until(() => !agent.approval, 4000), `${Date.now() - t} ms, held up for ${gap} ms at most, still asks: ${agent.approval?.question || 'nothing'}, heard: ${heard.join(' ; ')}`);
    check('he hears of the new title', await tells('title'));
    check('and it was sent once', await until(() => /^Sign in - Pretend 1$/.test(find(/Pretend/)?.title || ''), 1000), find(/Pretend/)?.title);

    // --- they sign in ---
    check('he waits for them to sign in', await until(() => agent.watching, 15000), captions.join(' | '));
    await sleep(700);
    await hand(...at(120, 132));
    await sleep(1600);
    const calls = asked.length;
    check('a pause in the password field is no sign', agent.watching);
    // What came when: what Windows told of this window, and what the window said each time that he asked it, and how long that took.
    const course = [], pressedAt = Date.now(), tell = (what, at = Date.now()) => course.length < 80 && course.push(`${at - pressedAt} ${what}`), { outline } = uia;
    const onNews = (list) => list.filter((e) => String(e.id) === String(form.id)).forEach((e) => tell(`Windows: ${e.what}`));
    hub.on('moved', onNews);
    uia.outline = async function (...args) {
      const asks = Date.now(), list = await outline.apply(this, args);
      tell(`${Date.now() - asks} ms for ${list ? list.items.map((r) => `${r.name}${r.password ? ' (password)' : ''}`).join('/') || 'an empty list' : 'no answer'}`, asks);
      return list;
    };
    await hand(...at(100, 192));
    // They are in once the window has gone on to the inbox. How long that takes is up to PowerShell, and he can only see it from then on.
    check('the window goes on to the inbox', await until(() => /^Inbox/.test(raw.titleOf(form.id)), 10000), `${Date.now() - pressedAt} ms`);
    tell('the title has changed');
    t = Date.now();
    const on = check('he goes on when they are in', await until(() => !agent.watching, 4000), `${Date.now() - t} ms, ${calls} calls so far; ${course.join(', ')}`);
    check('and says so', await until(() => captions.some((c) => /signed in/i.test(c)), 1000), captions.join(' | '));
    if (!on) console.log(`note  he went on ${(await until(() => !agent.watching, 12000)) ? `after ${Date.now() - t} ms` : 'not at all'}: ${course.join(', ')}; ${captions.join(' | ')}`);
    hub.off('moved', onNews);
    delete uia.outline;
    check('and is through with it', await until(() => !agent.running, 8000), captions.join(' | '));
    fs.writeFileSync(path.join(OUT, 'notice.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    check('nothing was pressed a second time', /^Inbox - Pretend 1$/.test(find(/Pretend/)?.title || ''), find(/Pretend/)?.title);

    // --- "tell me when this window closes" ---
    raw.focusWindow(form.id);
    await sleep(400);
    const before = captions.length;
    await talk.submit('tell me when this window closes');
    check('he promises to tell', await until(() => captions.slice(before).some((c) => /I’ll tell you when “Inbox/.test(c)), 2000), captions.slice(before).join(' | '));
    procs[0].kill();
    t = Date.now();
    check('a window that closes is told', await until(() => captions.some((c) => /is closed/.test(c)), 6000), `${Date.now() - t} ms: ${captions.slice(before).join(' | ')}`);
    release();
    clearInterval(beat);
  } catch (e) {
    check('no errors', false, e.stack);
  }
  procs.forEach((p) => p.kill());
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
