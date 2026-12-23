'use strict';
// Holograms on a real desktop: they come up from one sentence without the model, take the mouse
// only where they are, turn under the user's hand, come apart, open, and are saved as a picture.
// One that Bob does not know is built from what the model writes, part by part.
const fs = require('fs');
const path = require('path');
const { nativeImage, screen } = require('electron');
const windows = process.platform === 'win32', backend = windows ? require('../src/main/input/win32') : null;

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const DUCK = `hologram Rubber duck
| about: It helps programmers find mistakes, just by listening.
| Body: blob 0 0 0 1.3, 0 0.1 -1 0.8, 0 0.5 -1.6 0.4 yellow shiny - Hollow, so that it floats
| Head: ball 0.8 at 0 1.6 0.7 yellow shiny - Turned to whoever has a problem
| Beak: slab -0.4 0, 0 0.45, 0.4 0 at 0 1.5 1.5 turned 90 0 0 orange - Says nothing, on purpose
| Eye: ball 0.12 at 0.32 1.85 1.35 black shiny x2 along -0.64 0 0
| nonsense
| Water: disc 3 0.1 at 0 -0.8 0 water - Its home
end
done`;

module.exports = async ({ app, socket, talk, wake, parts, input, windows: wins }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 200000);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    for (const line of DUCK.split('\n')) onDelta('tool', `${line}\n`), await sleep(60);
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] };
  };
  const until = async (what, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await what()) return true;
    return false;
  };
  const { BrowserWindow } = require('electron');
  const win = () => BrowserWindow.getAllWindows().find((w) => /holo\.html/.test(w.webContents.getURL()));
  const page = (code) => win().webContents.executeJavaScript(code);
  const look = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win().webContents.capturePage()).toPNG());
  const say = async (text) => {
    const from = performance.now();
    await talk.submit(text);
    return Math.round(performance.now() - from);
  };
  const signs = () => page(`[...document.querySelectorAll('#signs button:not(.off) span')].map((e) => e.textContent)`);
  try {
    wins().home?.minimize();
    await wake();
    await sleep(1500);
    const before = input.foreground(), holo = parts.holo;
    const first = await say('Show me a hologram of the Earth');
    check('a hologram comes from one sentence', holo.current()?.title === 'Inside the Earth' && asked === 0, `${first} ms`);
    check('its window is up', await until(() => win()?.isVisible()));
    check('the page draws it', await until(() => page(`document.getElementById('holo').classList.contains('on')`)));
    await until(async () => (await signs()).length > 0, 12000);
    check('it takes the keyboard from nobody', input.foreground() === before);
    await look('holo-1-earth');
    await say('Cut it open');
    check('cut open, the layers have their names', await until(async () => (await signs()).length >= 3, 15000), (await signs()).join(', '));
    await look('holo-2-open');
    await say("What's the mantle?");
    check('a part tells what it is', holo.state().picked === 'Mantle' && (await until(async () => /creeps/.test(await page(`document.querySelector('#signs button.on')?.textContent || ''`)), 12000)));
    await look('holo-3-part');
    await say('Take it apart');
    check('taking it apart closes the cut', holo.state().apart === 1 && holo.state().open === 0);
    await sleep(4000);
    await look('holo-4-apart');
    await say('Make it a blueprint');
    await sleep(2500);
    await look('holo-5-blueprint');
    await say('Make it real');
    if (backend) {
      const b = win().getBounds(), go = async (x, y) => {
        const p = screen.dipToScreenPoint({ x: Math.round(b.x + x), y: Math.round(b.y + y) });
        backend.moveTo(p.x, p.y);
        await sleep(300);
      };
      const box = await page(`(() => { const r = document.getElementById('space').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await go(box.x, box.y);
      check('on the hologram the mouse is for it', holo.attention().fresh);
      await go(8, b.height - 20);
      await sleep(200);
    }
    const file = await holo.save();
    const size = nativeImage.createFromPath(file).getSize();
    check('it is saved as a picture', size.width >= 1600 && size.height === 1600, `${size.width} x ${size.height}`);
    fs.copyFileSync(file, path.join(OUT, 'holo-6-saved.png'));
    await say('Close the hologram');
    check('it goes away', await until(() => !win()?.isVisible()));

    await say('Show me a hologram of a rubber duck');
    check('another is built by the model', await until(() => holo.current()?.title === 'Rubber duck' && !holo.writing(), 15000) && asked >= 1, asked);
    check('...with all of its parts but the bad line', holo.current()?.parts.length === 5, holo.current()?.parts.map((p) => p.name).join(', '));
    await until(async () => (await signs()).length >= 3, 12000);
    await look('holo-7-duck');
    check('...and its names are on it', (await signs()).includes('Head'), (await signs()).join(', '));
    await say('Close it');
  } catch (e) {
    check('no error', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
