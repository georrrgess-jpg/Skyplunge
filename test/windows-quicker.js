'use strict';
// Quicker ways on a real Windows desktop: five presses of a button called Bold in a program called Word, a pause, the card
// beside it, and the keys themselves after that. The program is a little one of our own, built here, that has Word's file name.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const raw = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
const PROGRAM = `using System; using System.Windows.Forms;
public static class P { [STAThread] public static void Main() {
  var f = new Form { Text = "Secret letter to Dana - Pretend", StartPosition = FormStartPosition.Manual, Left = 160, Top = 380, Width = 520, Height = 340 };
  f.Controls.Add(new Button { Text = "Bold", Left = 40, Top = 50, Width = 140, Height = 44 });
  f.Controls.Add(new Button { Text = "Mail the letter", Left = 220, Top = 50, Width = 160, Height = 44 });
  f.Shown += delegate { f.Activate(); }; Application.Run(f); } }`;

module.exports = async ({ app, socket, talk, agent, wake, parts, input, uia, settings }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000);
  const captions = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-quicker-')), exe = path.join(dir, 'winword.exe');
  socket.ready = async () => {};
  socket.prewarm = null;
  let calls = 0;
  socket.create = async () => (calls++, { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
      const got = await what();
      if (got) return got;
    }
    return null;
  };
  const press = async ({ x, y }) => {
    raw.moveTo(x, y);
    await sleep(120);
    raw.button('left', true);
    await sleep(90);
    raw.button('left', false);
    await sleep(260);
  };
  const bold = async () => {
    for (const [k, down] of [['ctrl', true], ['b', true]]) raw.keyEvent(k, down);
    await sleep(160); // as long as a hand holds them
    for (const [k, down] of [['b', false], ['ctrl', false]]) raw.keyEvent(k, down);
    await sleep(200);
  };
  let p;
  try {
    fs.writeFileSync(path.join(dir, 'p.cs'), PROGRAM);
    execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type -TypeDefinition (Get-Content -Raw '${path.join(dir, 'p.cs')}') -ReferencedAssemblies System.Windows.Forms,System.Drawing -OutputAssembly '${exe}' -OutputType WindowsApplication`], { timeout: 60000 });
    p = spawn(exe);
    const form = await until(() => raw.listWindows().find((w) => /Secret letter/.test(w.title)), 15000);
    if (!check('the program is there', !!form)) throw Error('no window');
    const { quicker } = parts, { inside, counts } = quicker;
    raw.focusWindow(form.id);
    const button = await until(() => uia.find(form.id, ['Bold']), 20000), other = await uia.find(form.id, ['Mail the letter']);
    check('its button can be read', button?.name === 'Bold', JSON.stringify(button));
    await press(button);
    check('off, as he comes: nothing is counted', !counts.any);
    await wake({ quiet: true });
    talk.submit('turn on quicker ways');
    check('he says what it counts, and asks first', await until(() => /which buttons you press/i.test(agent.approval?.question), 5000) && settings.get('quicker') !== true, captions.at(-1));
    await talk.submit('yes', { during: agent.approval }); // a yes counts for the question that is open while it is said, as in the app
    await until(() => settings.get('quicker') === true, 5000);
    check('their yes turns it on', settings.get('quicker') === true, captions.at(-1));
    await sleep(1500); // until the presses are listened to
    raw.focusWindow(form.id);
    await sleep(500);
    for (let i = 0; i < 5; i++) await press(button);
    const n = () => counts.uses['word Ctrl+B']?.all || 0;
    check('five presses are five', await until(() => n() === 5, 3000), String(n()));
    const at = Date.now(), card = await until(() => inside.card()?.win?.isVisible?.() && inside.card(), 9000);
    check('the card comes once they pause', !!card && Date.now() - at > 1200, `${Date.now() - at} ms`);
    if (card) {
      const b = card.win.getBounds(), d = require('electron').screen.screenToDipPoint({ x: button.x, y: button.y });
      check('beside the place', Math.abs(b.x - d.x) < 60 && Math.abs(b.y - d.y) < 160, JSON.stringify([b, d]));
      check('it leaves the keyboard where it was', String(raw.foreground()) === String(form.id));
      await sleep(400);
      fs.writeFileSync(path.join(OUT, 'quicker.png'), (await card.win.webContents.capturePage()).toPNG());
      check('and goes by itself', await until(() => !card.win.isVisible(), 9000));
    }
    raw.focusWindow(form.id);
    await sleep(600);
    await bold();
    check('the keys are noticed', await until(() => counts.uses['word Ctrl+B']?.keys === 1, 2000), JSON.stringify(counts.uses));
    await press(other);
    await sleep(300);
    check('“is there a faster way?” is about the last thing', await until(async () => inside.last()?.name === 'Mail the letter', 2000), JSON.stringify(inside.last()));
    await talk.submit('is there a faster way to do this?');
    check('and he offers a routine where there are no keys', await until(() => captions.some((c) => /I know no keys for “Mail the letter” in Word/.test(c)), 3000), captions.slice(-3).join(' | '));
    const kept = fs.readFileSync(path.join(app.getPath('userData'), 'quicker.json'), 'utf8');
    check('no title and no other button is kept', !/Secret|Dana|Mail/.test(kept), kept);
    check('no model was asked', calls === 0, String(calls));
    await talk.submit('turn off quicker ways');
    await press(button);
    await sleep(500);
    check('off again: nothing is counted', n() === 5, String(n()));
  } catch (e) {
    check('no errors', false, e.stack);
  }
  p?.kill();
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} checks passed`);
  app.exit(results.every(Boolean) && results.length ? 0 : 1);
};
