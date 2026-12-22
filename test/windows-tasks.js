'use strict';
// What only a real Windows can prove about the task panel: it takes the keyboard
// from nobody, gives it back, and is not on Bob's pictures. Part of windows-smoke.js.
const { nativeImage, screen } = require('electron');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async ({ check, parts, talk, input, eyes, backend }) => {
  const { panel, list } = parts.tasks.inside;
  const until = async (what, ms = 2500) => {
    for (const end = Date.now() + ms; Date.now() < end && !what();) await sleep(10);
    return !!what();
  };
  /** A point of the panel as the mouse knows it. The user's own hand moves there. */
  const go = async (x, y) => {
    const at = { x: panel.at.x + x, y: panel.at.y + y };
    const p = process.platform === 'win32' ? screen.dipToScreenPoint(at) : at;
    backend.moveTo(Math.round(p.x), Math.round(p.y));
    await sleep(250);
  };
  const click = async () => {
    backend.button('left', true);
    await sleep(40);
    backend.button('left', false);
    await sleep(350);
  };
  const press = async (key) => {
    backend.keyEvent(key, true);
    await sleep(40);
    backend.keyEvent(key, false);
    await sleep(300);
  };

  await until(() => panel.ready, 5000);
  await sleep(600);
  const theirs = new Set(list.items.map((t) => t.id)); // whoever runs this may have tasks of their own
  const before = input.foreground();
  const page = (code) => panel.win.webContents.executeJavaScript(code);
  await page(`bobApi.on('tasks:show', () => { let last = 0; window.gaps = []; requestAnimationFrame(function f(now) { if (last) gaps.push(now - last); last = now; if (gaps.length < 60) requestAnimationFrame(f); }); }); 0`);
  const start = Date.now();
  talk.submit('remind me to call Sam next friday at 3 pm');
  await until(() => panel.isOpen());
  const ms = Date.now() - start;
  await sleep(600);
  check('a new task shows up beside the bar', panel.win.isVisible() && list.items.some((t) => t.title === 'Call Sam'), `${ms} ms`);
  check('...and takes the keyboard from nobody', input.foreground() === before, input.foregroundTitle());
  await sleep(900);
  const gaps = (await page('gaps')).sort((a, b) => a - b);
  console.log(`note  the panel comes in with ${Math.round(gaps[Math.floor(gaps.length * 0.95)])} ms between frames (p95), at most ${Math.round(gaps.at(-1))} ms`);

  // Bob's own picture, without the panel and with it.
  const { bounds } = panel.ctx.eyes.current();
  const spot = async () => {
    const img = nativeImage.createFromDataURL((await eyes.grab()).dataUrl);
    const { width } = img.getSize(), d = img.toBitmap(), scale = width / bounds.width;
    const i = (Math.round((panel.at.y + 12 - bounds.y) * scale) * width + Math.round((panel.at.x + 60 - bounds.x) * scale)) * 4;
    return [d[i + 2], d[i + 1], d[i]];
  };
  const hidden = await spot();
  panel.win.setContentProtection(false);
  await sleep(700);
  const seen = await spot();
  panel.win.setContentProtection(true);
  check('Bob does not see his task panel', hidden.reduce((s, v, i) => s + Math.abs(v - seen[i]), 0) > 40, `${hidden} vs ${seen}`);

  // Only a click into a field asks for the keyboard.
  const ask = (code) => panel.win.webContents.executeJavaScript(`(() => { const r = document.getElementById('text').getBoundingClientRect(), at = [r.x + r.width / 2, r.y + r.height / 2]; return ${code}; })()`);
  const [x, y] = await ask('at'), seenBy = [], { type } = panel;
  for (const e of ['focus', 'blur']) panel.win.on(e, () => seenBy.push(e));
  panel.type = function (on, o) { seenBy.push(`type ${on}`); return type.call(this, on, o); };
  await go(x - panel.rect.x, y - panel.rect.y);
  check('the panel feels the user’s mouse', panel.over);
  const events = [], hear = (_e, i) => /mouse(?:Down|Up)/i.test(i.type) && events.push(`${i.type} ${i.x},${i.y}`);
  panel.win.webContents.on('input-event', hear);
  /** Which window takes the click, and whether another way of getting ready for it helps. */
  const why = async () => {
    const koffi = require('koffi'), user32 = koffi.load('user32.dll');
    const POINT = koffi.struct('BobTestPoint', { x: 'long', y: 'long' });
    const from = user32.func('intptr __stdcall WindowFromPoint(BobTestPoint p)'), top = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 flags)');
    const style = user32.func('int32 __stdcall GetWindowLongW(intptr hwnd, int index)'), cls = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *s, int n)'), text = user32.func('int __stdcall GetWindowTextW(intptr hwnd, _Out_ uint16 *s, int n)');
    void POINT;
    const read = (fn, h) => { const b = new Uint16Array(120); return String.fromCharCode(...b.subarray(0, fn(h, b, 120))); };
    const tell = (h) => `${h} "${read(text, h)}" ${read(cls, h)} style ${(style(h, -20) >>> 0).toString(16)}`;
    const own = Number(panel.win.getNativeWindowHandle().readBigUInt64LE());
    const state = () => { const at = backend.cursor(), h = Number(from(at)); return `at ${at.x},${at.y} is ${tell(h)}, in ${tell(Number(top(h, 2)))}; the panel is ${tell(own)}, over ${panel.over}, bounds ${JSON.stringify(panel.win.getBounds())}; heard ${events.splice(0).join(' ') || 'nothing'}`; };
    console.log(`note  1 as it was: ${state()}`);
    await sleep(1200);
    await click();
    console.log(`note  2 after a while: ${state()}, typing ${panel.typing}`);
    panel.win.setIgnoreMouseEvents(true);
    await sleep(60);
    panel.win.setIgnoreMouseEvents(false);
    await sleep(60);
    await click();
    console.log(`note  3 let through once more: ${state()}, typing ${panel.typing}`);
    panel.win.setFocusable(true);
    await sleep(60);
    await click();
    console.log(`note  4 focusable: ${state()}, typing ${panel.typing}`);
    for (const d of [-40, -80, -120]) {
      backend.moveTo(backend.cursor().x, backend.cursor().y + d / 2);
      await sleep(120);
      await click();
      console.log(`note  5 higher up: ${state()}, typing ${panel.typing}`);
    }
  };
  await click();
  check('a click into its field gives it the keyboard', panel.typing && panel.win.isFocused(), `${input.foregroundTitle()}; ${seenBy.join(', ')}; ${await ask("(document.elementFromPoint(...at)?.id || '?') + ', ' + (document.activeElement?.id || '?')")}; ${JSON.stringify([x, y, panel.at, panel.rect])}`);
  if (!panel.typing && process.platform === 'win32') await why();
  delete panel.type;
  backend.typeChunk('buy milk tomorrow at noon');
  await sleep(300);
  await press('enter');
  check('typing adds a task', await until(() => list.items.some((t) => /^buy milk$/i.test(t.title) && t.when)), list.items.map((t) => t.title).join(' | '));
  panel.close();
  await sleep(500);
  check('then the keyboard goes back to where it was', input.foreground() === before, input.foregroundTitle());
  list.remove(...list.items.map((t) => t.id).filter((id) => !theirs.has(id)));
};
