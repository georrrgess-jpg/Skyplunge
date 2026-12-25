'use strict';
// What only a real Windows can prove about the board and "show me how": the user's own
// click is noticed on the thing that is lit, Bob does not see the light, a handle can be
// pulled with a real mouse, and what is saved is there. Part of windows-smoke.js; about
// twenty seconds, needs no key and no model.
const fs = require('fs');
const { screen } = require('electron');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async ({ check, parts, agent, input, eyes, backend, windows }) => {
  const { canvas, explain, shelf } = parts;
  const until = async (what, ms = 4000) => {
    for (const end = Date.now() + ms; Date.now() < end && !(await what()); ) await sleep(25);
    return !!(await what());
  };
  const page = (code) => board().webContents.executeJavaScript(code);
  const board = () => require('electron').BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('/canvas.html'));
  const dots = (p) => (process.platform === 'win32' ? screen.dipToScreenPoint(p) : p);
  const moveTo = async (p) => {
    const at = dots({ x: Math.round(p.x), y: Math.round(p.y) });
    backend.moveTo(Math.round(at.x), Math.round(at.y));
    await sleep(200);
  };

  // --- show me how: the light waits for a real click ---
  const { bounds } = eyes.current(), spot = { x: Math.round(bounds.x + bounds.width * 0.5), y: Math.round(bounds.y + bounds.height * 0.9) }, at = dots(spot);
  input.startWatching();
  await sleep(200);
  explain.spot({ x: at.x, y: at.y, w: 160, h: 40, name: 'Here' }, 'Click here');
  const overlay = windows().overlay;
  check('the screen goes dim but for one thing', await until(() => overlay.webContents.executeJavaScript(`!!document.querySelector('#spot.on') && document.querySelector('#note span').textContent === 'Click here'`)));
  let how = null;
  explain.clicked({ x: at.x, y: at.y, w: 160, h: 40, name: 'Here' }, new AbortController().signal).then((x) => (how = x));
  await moveTo({ x: spot.x - 300, y: spot.y - 200 });
  await moveTo(spot);
  await sleep(300);
  check('...and pointing at it is not yet clicking', how === null, String(how));
  backend.button('left', true);
  await sleep(90);
  backend.button('left', false);
  check('...but a real click on it is noticed', await until(() => how === 'there', 1500), String(how));
  const lit = (q) => overlay.webContents.executeJavaScript(`!!document.querySelector(${JSON.stringify(q)})`);
  check('...and the light says so', await until(() => lit('#note.done')));
  // A shortcut: the card stands alone, and waits for the keys to be down together.
  explain.spot(null, 'Try this', { n: 2, act: 'press', keys: ['ctrl', 'f9'] });
  how = null;
  explain.clicked(null, new AbortController().signal, { act: 'press', keys: ['ctrl', 'f9'] }).then((x) => (how = x));
  check('keys to press are shown as keys', await until(() => lit('#note[data-side="alone"] kbd + .plus + kbd')) && !(await lit('#spot.on')));
  backend.keyEvent('f9', true);
  await sleep(120);
  backend.keyEvent('f9', false);
  check('...one of them is not enough', how === null, String(how));
  for (const k of ['ctrl', 'f9']) backend.keyEvent(k, true);
  await sleep(90);
  for (const k of ['f9', 'ctrl']) backend.keyEvent(k, false);
  check('...both together are', await until(() => how === 'there', 1500), String(how));
  agent.ended = { op: 'done' };
  agent.emit('finished');
  check('the guide has an end', await until(() => lit('#note.end')));
  explain.dark(false);
  agent.emit('clear');

  // --- a board with handles, pulled with a real mouse ---
  const { sketch } = agent;
  sketch.begin('calc What a loan costs');
  for (const l of ['Loan: $200,000, 50,000 - 500,000', 'Rate: 5%, 1% - 9%', '= Yearly: $Loan * Rate']) sketch.add(l);
  sketch.finish();
  await until(() => board()?.isVisible() && page(`document.querySelectorAll('[data-knob]').length === 2`));
  await sleep(900);
  const b = board().getBounds(), k = await page(`(() => { const r = document.querySelectorAll('[data-knob]')[1].getBoundingClientRect(); return { x: r.x, y: r.y + r.height / 2, w: r.width }; })()`);
  const on = (part) => ({ x: b.x + k.x + k.w * part, y: b.y + k.y });
  await moveTo(on(0.4));
  await moveTo(on(0.5));
  backend.button('left', true);
  await sleep(80);
  for (const p of [0.6, 0.7, 0.8]) await moveTo(on(p));
  backend.button('left', false);
  await sleep(300);
  check('a handle on the board can be pulled, and the numbers follow', sketch.values.rate > 6.5 && sketch.values.rate < 8.5, JSON.stringify(sketch.values));

  // --- keeping it ---
  for (const as of ['png', 'svg', 'pdf', 'html']) {
    const from = Date.now(), file = await canvas.save(null, as).catch((e) => ({ e }));
    check(`the board is saved as ${as}`, typeof file === 'string' && fs.statSync(file).size > 1000, typeof file === 'string' ? `${Date.now() - from} ms` : file.e.message);
    if (typeof file === 'string') fs.unlinkSync(file); // made by this test a moment ago
  }
  check('boards are kept for later', (await shelf.list()).some((x) => x.title === 'What a loan costs'));
  canvas.close();

  // --- an explanation in the voice of Windows, or silent ---
  explain.begin('Tea');
  for (const l of ['# Boil', 'Water -> Kettle', 'say Boil the water.', '# Pour', 'Kettle -> Cup', 'say Pour it over the leaves.']) explain.add(l);
  explain.finish();
  check('an explanation goes on to its next scene by itself', await until(() => explain.now().i === 1, 14000), JSON.stringify({ i: explain.now().i, ms: explain.now().ms }));
  explain.act('pause');
  canvas.close();
  await sleep(500);
};
