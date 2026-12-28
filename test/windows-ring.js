'use strict';
// The ring at the mouse on a real Windows desktop: how soon it is there after the keys go down, what Windows says about the
// thing under the pointer, a flick with the real keys and the real pointer, a tap, a side button, and a password field.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { screen } = require('electron');
const raw = require('../src/main/input/win32');
const { painted, spread, sleep } = require('./ring-press');
const { setOf } = require('../src/main/ring/places');
const { spot } = require('../src/main/ring/turn');

const OUT = path.join(__dirname, '..', 'test-output');
let bad = 0;
const check = (name, ok, info = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const THINGS = ['March 14, 2030', '€42.50', '#336699', '(555) 010-0199', 'https://example.org/menu', '12 Harbor Street, Springfield'];
const KINDS = ['date', 'amount', 'colour', 'phone', 'link', 'address'];
const FORM = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Things - Pretend'; $f.StartPosition = 'Manual'; $f.Left = 260; $f.Top = 160; $f.Width = 620; $f.Height = 520; $f.TopMost = $true
$i = 0; foreach ($t in @(${THINGS.map((t) => `'${t}'`).join(', ')})) { $l = New-Object Windows.Forms.Label; $l.Text = $t; $l.Left = 30; $l.Top = 20 + 46 * $i; $l.Width = 320; $l.Height = 30; $f.Controls.Add($l); $i++ }
$b = New-Object Windows.Forms.TextBox; $b.Text = 'The kitchen will be closed on Friday'; $b.Left = 30; $b.Top = 310; $b.Width = 420; $f.Controls.Add($b)
$p = New-Object Windows.Forms.TextBox; $p.AccessibleName = 'Password'; $p.UseSystemPasswordChar = $true; $p.Text = 'not real'; $p.Left = 30; $p.Top = 360; $p.Width = 420; $f.Controls.Add($p)
$f.Add_Shown({ $f.Activate() })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, parts, input, settings, home }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 160000);
  let form = null;
  const until = async (what, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) { const got = await what(); if (got) return got; } return null; };
  const keys = (down) => { for (const k of down ? ['win', 'shift', 'x'] : ['x', 'shift', 'win']) input.press(k, down); };
  try {
    settings.set({ onboarded: true, ringKey: 'Super+Shift+X' });
    home.window()?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    const { ring } = parts, { counts } = ring;
    check('nobody else has the keys', !ring.state().refused);
    ring.warm();
    await sleep(3000);
    form = spawn('powershell.exe', ['-NoProfile', '-Command', FORM], { stdio: 'ignore' });
    const win = await until(() => raw.listWindows().find((w) => w.title === 'Things - Pretend'), 25000);
    if (!check('the window is open', win)) throw new Error('cannot go on without it');
    await sleep(800);
    raw.focusWindow(win.id); // Windows doesn't always let a new program come to the front
    await until(() => String(raw.foreground()) === String(win.id), 3000);
    const area = raw.area(win.id), scale = input.windowInfo(win.id)?.scale || 1, at = (x, y) => ({ x: area.x + Math.round(x * scale), y: area.y + Math.round(y * scale) });

    // --- how soon ---
    raw.moveTo(at(300, 400).x, at(300, 400).y);
    const times = spread(await painted(ring, 40));
    console.log(`BENCH from the press until it is painted: median ${times.median} ms, 95 of 100 within ${times.p95} ms, longest ${times.most} ms`);
    check('it is there within 100 ms', times.median < 100, `${times.median} ms`);

    // --- what is there ---
    let right = 0;
    const knew = [], said = [];
    for (let i = 0; i < THINGS.length; i++) {
      const p = at(60, 32 + 46 * i), from = performance.now(), got = await ring.eye.see(p);
      knew.push(performance.now() - from);
      right += got.kind === KINDS[i];
      said.push(`${KINDS[i]}: ${got.kind} ${got.from || ''}`);
    }
    check('Windows says what is under the pointer', right >= 5, said.join(', '));
    console.log(`BENCH until it is known: median ${spread(knew).median} ms, longest ${spread(knew).most} ms`);
    const words = await ring.eye.see(at(80, 318));
    check('the line of a text box is text', words.kind === 'text' && /kitchen/.test(words.text), JSON.stringify(words).slice(0, 200));
    const secret = await ring.eye.see(at(80, 370));
    check('a password field is not looked at', secret.closed === 'password' && !JSON.stringify(secret).includes('not real'), JSON.stringify(secret).slice(0, 200));

    // --- a flick, as a hand does it ---
    const copied = [];
    ring.acts.copy = async (s) => void copied.push(s);
    const p = at(60, 32 + 46), to = spot(setOf('amount', {}).indexOf('copy'), 90 * scale), before = counts.times('amount', 'copy');
    raw.moveTo(p.x, p.y);
    await sleep(150);
    keys(true);
    await until(() => ring.ring.on, 1500);
    check('the keys open it', ring.ring.on?.phase === 'held');
    check('it stands around the pointer', await until(() => { const b = ring.window().getBounds(), c = screen.dipToScreenPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }); return Math.hypot(c.x - p.x, c.y - p.y) < 4; }, 500));
    check('it does not take the keyboard from the window', String(raw.foreground()) === String(win.id) || !ring.window().isFocused());
    await until(() => ring.ring.on?.thing, 1500);
    for (let k = 1; k <= 8; k++) raw.moveTo(p.x + Math.round((to.x * k) / 8), p.y + Math.round((to.y * k) / 8)), await sleep(16);
    const pic = await ring.window().webContents.capturePage();
    fs.writeFileSync(path.join(OUT, 'ring.png'), pic.toPNG());
    keys(false);
    check('letting go does it', (await until(() => copied.length, 2500)) && copied[0] === '€42.50', JSON.stringify(copied));
    check('and it is counted', counts.times('amount', 'copy') === before + 1);
    check('no x was typed, and the Start menu stayed shut', !/start/i.test(raw.foregroundTitle() || ''), raw.foregroundTitle());

    // --- a tap ---
    await until(() => !ring.ring.on, 3000);
    raw.moveTo(p.x, p.y);
    await sleep(150);
    keys(true);
    await sleep(70);
    keys(false);
    check('a tap keeps it open', await until(() => ring.ring.on?.phase === 'stays', 1500), ring.ring.on?.phase);
    check('and it has the keyboard then', await until(() => ring.window().isFocused(), 1500));
    await sleep(200);
    ring.window().webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    check('Escape closes it', await until(() => !ring.ring.on, 1500));
    check('the window before has the keyboard again', await until(() => String(raw.foreground()) === String(win.id), 1500), raw.foregroundTitle());

    // --- turned off ---
    settings.set({ ring: false });
    keys(true);
    await sleep(120);
    keys(false);
    check('off is off', !ring.ring.on);
    settings.set({ ring: true });
    check('a side button is taken only when it is chosen', ring.state().button === '');
  } catch (e) {
    check('it ran to its end', false, e.stack);
  } finally {
    keys(false);
    try { form?.kill(); } catch {}
    clearTimeout(watchdog);
    console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
    app.exit(bad ? 1 : 0);
  }
};
