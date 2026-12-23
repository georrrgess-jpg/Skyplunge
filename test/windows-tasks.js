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

  panel.create(); // without a task there is none yet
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

  // Bob's own picture, without the panel and with it. Dark, as a light panel over a white page looks like nothing.
  require('electron').nativeTheme.themeSource = 'dark';
  await sleep(500);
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

  // The switch, the bin and the order, by hand, while somebody else has the keyboard.
  const spotOf = (sel) => page(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const goTo = async (sel) => {
    const [px, py] = await spotOf(sel);
    await go(px - panel.rect.x - 14, py - panel.rect.y); // a hand arrives in more than one step, and what only shows under the mouse needs that
    await go(px - panel.rect.x, py - panel.rect.y);
  };
  const card = (title) => `.card[data-id="${list.items.find((t) => t.title === title).id}"]`;
  const mine = (title) => list.items.find((t) => t.title === title);
  parts.tasks.add({ title: 'Open the weather', prompt: 'open bbc.com/weather', when: 'every day at 9 am' });
  await sleep(700);
  await goTo(`${card('Open the weather')} .switch`);
  check('the panel feels the user’s mouse', panel.over);
  await click();
  check('a click on its switch turns the task off', await until(() => !mine('Open the weather').on), `on: ${mine('Open the weather').on}`);
  check('...and still takes the keyboard from nobody', input.foreground() === before, input.foregroundTitle());
  parts.tasks.add({ title: 'Buy stamps' });
  parts.tasks.add({ title: 'Water the plants' });
  await sleep(700);
  const order = () => list.open().filter((t) => !theirs.has(t.id)).map((t) => t.title).join(', '), was = order();
  const [low, high] = ['Buy stamps', 'Water the plants']; // the newest stands on top; both are in the group without a time, and a card stays in its group
  await goTo(`${card(low)} .words`); // the grip shows when the mouse is on the card
  const [gx, gy] = await page(`(() => { const r = document.querySelector(${JSON.stringify(card(low))}).querySelector('.extras').lastElementChild.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const [, ty] = await spotOf(card(high));
  await go(gx - panel.rect.x, gy - panel.rect.y);
  backend.button('left', true);
  for (let i = 1; i <= 8; i++) await go(gx - panel.rect.x, gy - panel.rect.y + ((ty - 26 - gy) * i) / 8);
  backend.button('left', false);
  check('a card is moved by dragging it', await until(() => order() !== was), `${was} > ${order()}`);
  await sleep(500);

  // Only a click into a field asks for the keyboard.
  await goTo('#text');
  await click();
  check('a click into its field gives it the keyboard', panel.typing && panel.win.isFocused(), `${input.foregroundTitle()}; typing ${panel.typing}`);
  backend.typeChunk('buy milk tomorrow at noon');
  await sleep(300);
  await press('enter');
  check('typing adds a task', await until(() => list.items.some((t) => /^buy milk$/i.test(t.title) && t.when)), list.items.map((t) => t.title).join(' | '));
  panel.close();
  await sleep(500);
  check('then the keyboard goes back to where it was', input.foreground() === before, input.foregroundTitle());
  list.remove(...list.items.map((t) => t.id).filter((id) => !theirs.has(id)));
};
