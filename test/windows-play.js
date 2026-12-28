'use strict';
// Bob comes out of his bar on a real Windows: asked with an ordinary sentence he is in photographs of the real screen, all
// over it within ten seconds, takes neither the keyboard nor a click that is not on him, sits on Notepad to the pixel, is
// picked up and let fall with the real mouse, and goes home without a trace. No model is asked for any of it.
// Alone: BOB_TEST=test/windows-play.js with electron. Takes about a minute.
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
  return !!ok;
};
const until = async (what, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) {
    const got = await what();
    if (got) return got;
  }
  return null;
};
/** How many pixels round a place on the screen are other than they were in the first picture. */
function changed(before, now, { x, y }, scale) {
  const a = before.toBitmap(), b = now.toBitmap(), { width, height } = now.getSize();
  let n = 0;
  for (let py = Math.max(0, Math.round((y - 52) * scale)); py < Math.min(height, y * scale); py++) {
    for (let px = Math.max(0, Math.round((x - 26) * scale)); px < Math.min(width, (x + 26) * scale); px++) {
      const i = (py * width + px) * 4;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++;
    }
  }
  return n / scale ** 2;
}

/** How much of the screen is other than it was, from 0 to 1: his window must be clear as glass, not a sheet over everything. */
function covered(before, now) {
  const a = before.toBitmap(), b = now.toBitmap();
  let n = 0, all = 0;
  for (let i = 0; i + 2 < Math.min(a.length, b.length); i += 4 * 7) all++, n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60;
  return all ? n / all : 1;
}

module.exports = async ({ app, settings, input, eyes, wake, parts, talk, socket, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 150000), { raw } = input;
  let pad = null, asked = 0;
  socket.ready = async () => {};
  socket.create = async () => (asked++, { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  const captions = [];
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const photo = async (name) => {
    const png = await eyes.full();
    if (name) fs.writeFileSync(path.join(OUT, `play-${name}.png`), png);
    return nativeImage.createFromBuffer(png);
  };
  const his = () => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && /play\.html/.test(w.webContents.getURL()));
  /** Where his feet are, on his monitor, by what his page really shows */
  const seat = async () => {
    const at = await his()?.webContents.executeJavaScript("document.querySelector('#seat').hidden ? '' : document.querySelector('#seat').style.transform");
    const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec(at || '');
    return m && { x: Number(m[1]), y: Number(m[2]) };
  };
  /** He sits still there. */
  const rests = async (ms = 6000) => {
    let was = null, since = Date.now();
    return until(async () => {
      const now = await seat();
      if (!now || !was || now.x !== was.x || now.y !== was.y) (was = now), (since = Date.now());
      return Date.now() - since > 450 && was;
    }, ms);
  };
  try {
    settings.set({ look: 'dark', onboarded: true, seen: true }); // seen: or he would be missing in the pictures
    windows().home?.close();
    for (const w of input.listWindows()) input.showForeground('minimize', w.id);
    const file = path.join(OUT, 'play.txt');
    fs.writeFileSync(file, '');
    pad = spawn('notepad.exe', [file], { stdio: 'ignore' });
    const note = await until(() => input.listWindows().find((w) => /play/i.test(w.title) && /notepad/i.test(w.exe)), 15000);
    if (!check('Notepad is open', note, input.listWindows().map((w) => w.title).join(' | '))) throw new Error('cannot go on without it');
    const [m] = parts.desk.monitors.list(), scale = m.w / require('electron').screen.getPrimaryDisplay().bounds.width, { work } = m;
    raw.setFrame(note.id, { x: work.x + Math.round(work.w * 0.3), y: work.y + Math.round(work.h * 0.35), w: Math.round(work.w * 0.5), h: Math.round(work.h * 0.4) });
    await wake({ quiet: true });
    input.focusWindow(note.id);
    raw.moveTo(work.x + 30, work.y + work.h - 60);
    await sleep(1500);
    const before = await photo('0-before'), front = String(input.foreground());

    // --- out of his bar ---
    const asking = Date.now();
    talk.submit('Hey Bob, can you please come out of the taskbar and jump around on my screen?', { direct: 'typed' }); // written to him, as main.js hands it on
    const out = await until(() => parts.play.view().visible, 12000);
    check('he comes out, and only says so when he can be seen', out && captions.some((c) => /Here I/.test(c)), `${Date.now() - asking} ms, ${captions.at(-1)}`);
    if (!out) throw new Error(`He stayed in: ${JSON.stringify(parts.play.view())}`);
    const places = [], pictures = [];
    const watch = (async () => { for (const end = Date.now() + 9500; Date.now() < end; await sleep(60)) places.push(await seat()); })();
    for (let i = 1; i <= 8; i++) {
      const at = await seat(), image = await photo(String(i));
      pictures.push(Math.max(...[at, await seat()].map((p) => (p ? changed(before, image, p, scale) : 0))));
      await sleep(500);
    }
    await watch;
    const xs = places.filter(Boolean).map((p) => p.x), ys = places.filter(Boolean).map((p) => p.y), different = new Set(places.map((p) => p && `${p.x},${p.y}`)).size;
    check('all over the screen within ten seconds', Math.max(...xs) - Math.min(...xs) > work.w / scale * 0.4 && Math.max(...ys) - Math.min(...ys) > 150, `${different} places, across ${Math.round(Math.max(...xs) - Math.min(...xs))}, up and down ${Math.round(Math.max(...ys) - Math.min(...ys))}`);
    check('and he moves smoothly', different > 60, different);
    // He may have gone on between the picture and the question where he is, so not every picture counts.
    check('photographs of the real screen show him', pictures.filter((n) => n > 500).length >= 2, pictures.map(Math.round).join(', '));
    check('Notepad kept the keyboard', String(input.foreground()) === front, input.foregroundTitle());

    // --- on a window, and out of the way of the mouse ---
    talk.submit('Sit on Notepad', { direct: 'typed' });
    let at = await rests();
    const top = (input.frame(note.id).y - m.y) / scale;
    check('he sits on Notepad to the pixel', at && Math.abs(at.y - top) <= 1.5, `${at?.y} on ${top}`);
    const shown = await photo('9-notepad');
    check('and is in the picture there', at && changed(before, shown, at, scale) > 900, at && Math.round(changed(before, shown, at, scale)));
    check('and nothing else on the screen has changed much', covered(before, shown) < 0.12, covered(before, shown).toFixed(3));
    const screenAt = (p) => ({ x: Math.round(m.x + p.x * scale), y: Math.round(m.y + (p.y - 25) * scale) }), under = (p) => raw.windowAt(p.x, p.y);
    const on = at && screenAt(at);
    check('a click beside him goes to what is there', on && String(under({ x: on.x + 120, y: on.y + 60 })) === String(note.id));
    raw.moveTo(on.x, on.y);
    check('with the pointer on him he can be touched', await until(() => raw.ownWindow(under(on)), 2500));

    // --- in the hand ---
    raw.button('left', true);
    for (let i = 1; i <= 20; i++) raw.moveTo(on.x - i * 12, on.y - i * 4), await sleep(16);
    await photo('10-hand');
    raw.button('left', false);
    await sleep(300);
    const fell = await rests(9000);
    check('picked up and let go he falls, and lands on something', fell && fell.x < at.x - 60 && fell.y > at.y - 30, JSON.stringify(fell));
    check('Notepad still has the keyboard', String(input.foreground()) === front, input.foregroundTitle());

    // --- home ---
    talk.submit('Go home', { direct: 'typed' });
    check('he goes home without a trace', await until(() => !his() && !parts.play.view().active, 5000));
    await photo('11-home');
    check('no model was asked', asked === 0, asked);
  } catch (e) {
    check(`it went on to the end: ${e.message}`, false);
  } finally {
    try { raw.button('left', false); } catch {}
    pad?.kill();
    clearTimeout(watchdog);
    console.log(failed ? `${failed} failed` : 'All passed');
    app.exit(failed ? 1 : 0);
  }
};
