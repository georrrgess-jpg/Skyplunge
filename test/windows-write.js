'use strict';
// Templates and the proofreader on a real Windows desktop: a mark that is typed in a program of somebody else becomes the text,
// nothing happens in a password box, a mistake in Notepad gets its line after a pause and is put right with a key, and while
// somebody types no program is asked anything. No model is needed for any of it.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
/** A box for words and one for a password. The title says how many letters stand in the second. */
const FORM = (x, y) => `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Pretend 0'; $f.StartPosition = 'Manual'; $f.Left = ${x}; $f.Top = ${y}; $f.Width = 480; $f.Height = 320
$box = New-Object Windows.Forms.TextBox; $box.AccessibleName = 'Message'; $box.Multiline = $true; $box.Left = 20; $box.Top = 20; $box.Width = 420; $box.Height = 120
$pass = New-Object Windows.Forms.TextBox; $pass.AccessibleName = 'Password'; $pass.UseSystemPasswordChar = $true; $pass.Left = 20; $pass.Top = 170; $pass.Width = 240
$pass.Add_TextChanged({ $f.Text = 'Pretend ' + $pass.Text.Length })
$f.Controls.AddRange(@($box, $pass)); $f.Add_Shown({ $f.Activate(); $box.Focus() })
[Windows.Forms.Application]::Run($f)`;

module.exports = async ({ app, parts, input, uia, eyes, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 170000), procs = [];
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const find = (re) => raw.listWindows().find((w) => re.test(w.title));
  /** Key by key, as a hand does it: letters that a program puts in as text are never looked at for a mark. */
  const type = async (words, ms = 30) => { for (const c of words) { await input.combo(c === ' ' ? ['space'] : c === '\n' ? ['enter'] : /[A-Z]/.test(c) ? ['shift', c.toLowerCase()] : [c]); await sleep(ms); } };
  const made = [];
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, marks: true, proof: false });
    windows().home?.close();
    for (const w of raw.listWindows()) input.showForeground('minimize', w.id);
    const { inside } = parts.templates;
    for (const [name, mark, text] of [['Test address', ';adr', '12 Oak Street, 04711 Springfield'], ['Test thanks', ';ty', 'Thank you for coming.\nWe will write again soon.']]) made.push(inside.store.save({ name, mark, kind: 'text', text }));
    inside.block([]); // PowerShell is off by itself, and here it stands in for some program
    inside.rescan();
    check('he looks out for the marks', inside.ears?.on);

    // --- marks ---
    procs.push(spawn('powershell.exe', ['-NoProfile', '-Command', FORM(160, 160)], { stdio: 'ignore', windowsHide: false }));
    const form = await until(() => find(/^Pretend \d/), 25000);
    if (!check('the window is open', form, raw.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without it');
    raw.focusWindow(form.id);
    const { x, y } = raw.area(form.id), scale = input.windowInfo(form.id)?.scale || 1, at = (dx, dy) => [x + Math.round(dx * scale), y + Math.round(dy * scale)];
    const click = async (dx, dy) => { raw.moveTo(...at(dx, dy)); await sleep(80); raw.button('left', true); await sleep(60); raw.button('left', false); await sleep(900); };
    const box = async () => String((await uia.focused({ value: true }).catch(() => null))?.value ?? '').replace(/\r\n?/g, '\n');
    await click(120, 60);
    const f = await uia.focused({ value: true }).catch((e) => ({ error: e.message }));
    check('the box has the cursor', f?.name === 'Message', JSON.stringify(f || null).slice(0, 200));
    let t = Date.now(), held = 0, was = Date.now();
    const pulse = setInterval(() => ((held = Math.max(held, Date.now() - was)), (was = Date.now())), 5), due = inside.ears?.due;
    await type('to ;adr');
    const became = await until(async () => /^to 12 Oak Street, 04711 Springfield$/.test(await box()), 5000), took = Date.now() - t;
    clearInterval(pulse);
    t = Date.now();
    const may = became ? '' : `; marks may be noticed there: ${JSON.stringify(await inside.ears?.mayListen(form.id))} after ${Date.now() - t} ms, in front: ${raw.titleOf(raw.foreground())}`;
    check('a mark becomes its text', became, `${took} ms, ${JSON.stringify(await box())}; whether he may look was still open as they began: ${due}, this thread was held up for ${held} ms at most${may}`);
    for (const keys of [['ctrl', 'home'], ['ctrl', 'shift', 'end'], ['delete']]) await input.combo(keys); // a box of this kind with several lines doesn't know Ctrl+A
    await sleep(300);
    await type(';ty');
    check('one with two lines as well', await until(async () => /^Thank you for coming\.\nWe will write again soon\.$/.test(await box()), 6000), JSON.stringify(await box()));
    await click(120, 180);
    await type(';adr');
    await sleep(1200);
    check('never in a password box', /^Pretend 4$/.test(raw.titleOf(form.id)), raw.titleOf(form.id));
    procs[0].kill();

    // --- the proofreader ---
    const reads = [], { writing } = uia;
    uia.writing = function (...a) { reads.push(Date.now()); return writing.apply(this, a); };
    settings.set({ proof: true });
    parts.proof.inside.turn(true);
    check('the proofreader is on', parts.proof.inside.state().active, JSON.stringify(parts.proof.inside.state()).slice(0, 200));
    const file = path.join(OUT, `note-${Date.now().toString(36)}.txt`), name = path.basename(file, '.txt');
    fs.writeFileSync(file, '');
    procs.push(spawn('notepad.exe', [file], { stdio: 'ignore' }));
    const pad = await until(() => raw.listWindows().find((w) => w.title.includes(name)), 25000);
    if (!check('Notepad is open', pad)) throw new Error('cannot go on without it');
    raw.focusWindow(pad.id);
    await until(() => String(raw.foreground()) === String(pad.id));
    await sleep(1500);
    const text = async () => String((await uia.text(pad.id).catch(() => '')) || '').replace(/\r\n?/g, '\n').trim();
    let gap = 0, last = Date.now();
    const beat = setInterval(() => ((gap = Math.max(gap, Date.now() - last)), (last = Date.now())), 5);
    await type('We will ');
    reads.length = 0;
    gap = 0;
    t = Date.now();
    await type('recieve the the letter on Monday', 60);
    const typed = Date.now() - t;
    clearInterval(beat);
    check('while they type no program is asked anything', reads.length === 0, `${reads.length} looks in ${typed} ms, this thread was held up for ${gap} ms at most`);
    await type(' and answer it.');
    const { reader } = parts.proof.inside;
    const shown = await until(() => { const w = windows && require('electron').BrowserWindow.getAllWindows().find((b) => !b.isDestroyed() && b.getTitle() === 'Bob’s lines'); return w?.isVisible() && w; }, 20000);
    check('after a pause the lines are there', shown, JSON.stringify(reader?.open?.()?.marks?.map((m) => m.words) || null));
    fs.writeFileSync(path.join(OUT, 'write-lines.png'), await eyes.full().catch(() => Buffer.alloc(0)));
    if (shown) {
      const b = shown.getBounds(), a = raw.area(pad.id);
      check('and lie over the field', b.x * scale >= a.x - 40 && b.y * scale >= a.y - 40, JSON.stringify([b, a]));
    }
    const right = () => text().then((s) => /receive the letter|receive the the letter|recieve the letter/.test(s) && s);
    await input.combo(['ctrl', '.']);
    const one = await until(right, 5000);
    check('one key takes a correction', one, await text());
    await until(() => shown?.isVisible(), 8000);
    await sleep(400);
    await input.combo(['ctrl', '.']);
    check('and the next one the other', await until(async () => /We will receive the letter on Monday and answer it\./.test(await text()), 8000), await text());
    settings.set({ proof: false });
    parts.proof.inside.turn(false);
    await sleep(300);
    check('off is off', !shown?.isDestroyed?.() ? !shown?.isVisible?.() : true);
  } catch (e) {
    check('no errors', false, e.stack);
  }
  for (const t of made) try { parts.templates.drop(t.id); } catch {}
  procs.forEach((p) => p.kill());
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
