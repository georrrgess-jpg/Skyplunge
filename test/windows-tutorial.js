'use strict';
// A tutorial on a real Windows desktop, from the first press to the finished video: real keys and clicks in Notepad and in a
// form with a password, pictures of the real screen, what is covered in them, the page, and a video that Windows can play.
// Alone: BOB_TEST=test/windows-tutorial.js with electron. Takes about a minute.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { BrowserWindow, nativeImage } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, info = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) if (await ok()) return true;
  return false;
};
// The password can be read in this box: only the cover keeps it out of the pictures.
const FORM = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Sign the report'; $f.StartPosition = 'Manual'; $f.Left = 620; $f.Top = 120; $f.Width = 380; $f.Height = 260
$l = New-Object Windows.Forms.Label; $l.Text = 'Password'; $l.Left = 20; $l.Top = 30; $l.Width = 90
$t = New-Object Windows.Forms.TextBox; $t.AccessibleName = 'Password'; $t.Left = 120; $t.Top = 28; $t.Width = 200
$b = New-Object Windows.Forms.Button; $b.Text = 'Sign'; $b.Left = 120; $b.Top = 90; $b.Width = 120; $b.Height = 44; $b.Add_Click({ $f.Text = 'The report is signed' })
$f.Controls.AddRange(@($l, $t, $b)); [Windows.Forms.Application]::Run($f)`;

/** How far apart the brightest and the darkest place in a part of a picture are. */
function spread(file, { x, y, w, h }) {
  const image = nativeImage.createFromPath(file), { width, height } = image.getSize(), bits = image.toBitmap();
  let low = 255, high = 0;
  for (let py = Math.ceil((y + h * 0.2) * height); py < (y + h * 0.8) * height; py++) {
    for (let px = Math.ceil((x + w * 0.05) * width); px < (x + w * 0.95) * width; px++) {
      const v = bits[(py * width + px) * 4 + 1];
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
  }
  return high - low;
}

module.exports = async ({ app, settings, input, uia, wake, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000), { raw } = input, tutorials = parts.tutorials;
  let pad, form;
  try {
    settings.set({ onboarded: true, learning: false });
    await wake({ keyboard: true });
    const file = path.join(OUT, 'minutes.txt');
    fs.writeFileSync(file, '');
    pad = spawn('notepad.exe', [file], { stdio: 'ignore' });
    form = spawn('powershell.exe', ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(FORM, 'utf16le').toString('base64')], { stdio: 'ignore' });
    const window = (title) => input.listWindows().find((w) => title.test(w.title));
    check('Notepad and the form are open', (await until(() => window(/minutes/i), 20000)) && (await until(() => window(/Sign the report/), 15000)));
    const note = window(/minutes/i).id, sign = window(/Sign the report/).id;
    const at = async (id, names, types) => {
      let hit = null; // the first look at a new window can take its time
      await until(async () => (hit = await uia.find(id, names, types && { types: new Set(types) }))?.x !== undefined, 8000);
      return hit;
    };
    const box = await at(sign, ['Password'], [50004]), button = await at(sign, ['Sign'], [50000]);
    check('the password box and the button are found', box && button);
    input.focusWindow(note);
    await until(() => window(/minutes/i)?.front);
    await sleep(500);

    // Not through Bob's own Input, which would mark it as his.
    const press = async (k) => { raw.keyEvent(k, true); await sleep(25); raw.keyEvent(k, false); await sleep(40); };
    const click = async (p) => { raw.moveTo(p.x, p.y); await sleep(220); raw.button('left', true); await sleep(40); raw.button('left', false); await sleep(500); };
    const ready = new Promise((r) => tutorials.watch.once('ready', () => r(true)));
    tutorials.begin('how to write and sign the minutes');
    check('he is watching', await Promise.race([ready, sleep(5000).then(() => false)]));
    await sleep(500);
    const area = input.area(note);
    await click({ x: Math.round(area.x + area.w * 0.4), y: Math.round(area.y + area.h * 0.5) });
    for (const k of 'all went well') await press(k === ' ' ? 'space' : k);
    await sleep(700);
    raw.keyEvent('ctrl', true);
    await press('s');
    raw.keyEvent('ctrl', false);
    await sleep(500);
    input.focusWindow(sign);
    await until(() => window(/Sign the report/)?.front);
    await sleep(400);
    await click(box);
    for (const k of 'hushhush') await press(k);
    await sleep(700);
    await click(button);
    await sleep(500);
    check('the sign is on the screen', tutorials.panel.win?.isVisible());
    const made = await tutorials.finish(), titles = made?.steps.map((s) => s.title) || [];
    console.log(`note  ${titles.join(' | ')}`);
    check('typing and saving are steps', titles.some((s) => /all went well/i.test(s)) && titles.some((s) => /Ctrl\+S/.test(s)));
    check('the press on the button is one, with its place', made.steps.some((s) => /“Sign”/.test(s.title) && s.spot && s.box));
    const dir = path.join(tutorials.store.dir, made.id), pics = made.steps.filter((s) => s.pic).map((s) => tutorials.store.picture(made.id, s.pic));
    pics.forEach((p, i) => fs.copyFileSync(p, path.join(OUT, `tutorial-${i + 1}.jpg`)));
    check('every step has a picture', pics.length === made.steps.length, `${pics.length} of ${made.steps.length}`);
    check('the password is nowhere in the words', !/hush/.test(fs.readFileSync(path.join(dir, 'tutorial.json'), 'utf8')));
    const step = made.steps.find((s) => /password/i.test(s.title)), places = made.steps.filter((s) => s.pic && made.steps.indexOf(s) >= made.steps.indexOf(step)).map((s) => spread(tutorials.store.picture(made.id, s.pic), step.box));
    check('and covered in every picture from then on', step?.box && places.every((d) => d < 24), places.join());

    await tutorials.savePage(made, path.join(OUT, 'tutorial.html'));
    check('the page is saved', fs.statSync(path.join(OUT, 'tutorial.html')).size > 50000);
    // A tone in place of his voice: this PC has no key.
    settings.set({ voice: 'natural' });
    const tone = (text) => {
      const pcm = Buffer.alloc(Math.round((text.length / 15) * 24000) * 2);
      for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(4000 * Math.sin(i * 0.0576)), i * 2);
      return pcm;
    };
    const { key } = settings;
    settings.key = () => 'sk-test';
    tutorials.narrator.lines = async (all) => ((settings.key = key), { sounds: all.map(tone), failed: false }); // nobody is asked with that key
    const began = Date.now(), film = await tutorials.makeFilm(made, OUT);
    check('the video is made', fs.existsSync(film), `${path.extname(film)}, ${Math.round(fs.statSync(film).size / 1024)} KB in ${((Date.now() - began) / 1000).toFixed(1)} s`);
    check('as an MP4 with H.264 and AAC', path.extname(film) === '.mp4' && fs.readFileSync(film).includes('mp4a'));

    const view = new BrowserWindow({ show: false, width: 960, height: 540 }), player = path.join(OUT, 'player.html');
    fs.writeFileSync(player, `<video src="${encodeURIComponent(path.basename(film))}" muted preload="auto"></video>`);
    await view.loadFile(player);
    const told = await view.webContents.executeJavaScript(`new Promise((done) => {
      const v = document.querySelector('video'), bad = () => done({ error: v.error?.message || 'nothing' });
      setTimeout(bad, 10000); v.onerror = bad;
      const go = () => { v.onseeked = () => done({ long: v.duration, at: v.currentTime, w: v.videoWidth, h: v.videoHeight }); v.currentTime = v.duration * 0.6; };
      v.readyState ? go() : (v.onloadedmetadata = go);
    })`);
    check('it plays, and can be wound forward', told.w === 1920 && told.h === 1080 && told.long > 15 && Math.abs(told.at - told.long * 0.6) < 0.1, JSON.stringify(told));
    view.destroy();
  } catch (e) {
    check('it ran to the end', false, e.stack);
  } finally {
    await tutorials.cancel();
    pad?.kill();
    form?.kill();
  }
  clearTimeout(watchdog);
  app.exit(failed ? 1 : 0);
};
