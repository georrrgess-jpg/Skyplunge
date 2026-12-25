'use strict';
// The widgets on a real Windows: they come up without taking the keyboard, let clicks through
// beside them, are felt by the user's mouse, take what is typed, and are not on Bob's pictures.
// No model is asked for any of it.
const fs = require('fs');
const path = require('path');
const { nativeImage, screen, clipboard } = require('electron');
const backend = require('../src/main/input/win32');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app, socket, talk, wake, parts, input, eyes, settings, home, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 150000);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    onDelta('tool', 'done ok\n');
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] };
  };
  const { store, wins } = parts.widgets.inside;
  const until = async (what, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (await what()) return true;
    return false;
  };
  try {
    settings.set({ look: 'dark' });
    windows().home?.minimize();
    await wake();
    await sleep(1500);
    const before = input.foreground();
    const say = async (text) => {
      const from = performance.now(), captions = [];
      const hear = (c) => c.kind === 'done' && captions.push(c.text);
      talk.on('caption', hear);
      await talk.submit(text);
      await until(() => captions.length, 3000);
      talk.off('caption', hear);
      return { text: captions[0] || '', ms: Math.round(performance.now() - from) };
    };
    const first = await say('Make a shopping list with milk, eggs and bread');
    const list = store.items.findLast((w) => w.kind === 'list');
    check('a list comes from one sentence', list?.data.items.length === 3, `${first.text} ${first.ms} ms`);
    const o = () => [...wins.values()].find((x) => x.up);
    check('it is on the screen', await until(() => o()?.win.isVisible() && o().rects.length === 1), JSON.stringify(o()?.rects));
    await sleep(500);
    check('...and takes the keyboard from nobody', input.foreground() === before, input.foregroundTitle());
    const quick = [];
    for (const text of ['Tick off eggs', 'Start a stopwatch', 'Lap', 'Make a sticky note that says call Ana, in yellow', 'Make the shopping list blue', 'Change the font of the shopping list to handwriting', 'Flip a coin']) quick.push([text, (await say(text)).ms]);
    check('each of these is done in a blink', quick.every(([, ms]) => ms < 400), quick.map(([t, ms]) => `${t} ${ms} ms`).join(', '));
    check('...and none of them asked the model', asked === 0, asked);
    check('the look is what was said', list.look.colour && list.look.font === 'hand', JSON.stringify(list.look));

    const { win } = o(), page = (code) => win.webContents.executeJavaScript(code);
    const middle = (sel) => page(`(() => { const c = [...document.querySelectorAll('.w')].find((e) => e.getAttribute('aria-label') === 'Shopping list'), r = c.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const go = async (x, y) => {
      const at = win.getBounds(), p = screen.dipToScreenPoint({ x: Math.round(at.x + x), y: Math.round(at.y + y) });
      backend.moveTo(p.x, p.y);
      await sleep(260);
    };
    const click = async () => {
      backend.button('left', true);
      await sleep(40);
      backend.button('left', false);
      await sleep(300);
    };
    await go(300, 500);
    check('beside them the window lets the mouse through', !o().over);
    // On this small screen his answer reaches over the edge of the card. What is in front takes the click, so the answer has to be gone first.
    const front = () => ((c) => backend.titleOf(backend.windowAt(c.x, c.y)))(backend.cursor());
    for (let i = 0; i < 3; i++) {
      await go(...(await middle('.w-item:first-child .w-tick')));
      if (front() !== 'Bob') break;
      console.log('INFO  his bar is in front', JSON.stringify({ hwnd: String(backend.windowAt(backend.cursor().x, backend.cursor().y)), style: backend.styles?.(backend.windowAt(backend.cursor().x, backend.cursor().y)), over: o().over, all: require('electron').BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => [w.getNativeWindowHandle().readUInt32LE(), w.getTitle(), Object.values(w.getBounds()).join()]), hover: await windows().island.webContents.executeJavaScript('[...document.querySelectorAll("[class]")].slice(0, 4).map((e) => e.className + e.id).join()'), at: await middle('.w-item:first-child .w-tick'), isle: windows().island.getBounds(), shows: await windows().island.webContents.executeJavaScript(`['caption', 'jobs', 'chips', 'palette', 'approval', 'controls'].map((id) => document.getElementById(id)).filter((e) => e && !e.hidden && e.getBoundingClientRect().height).map((e) => [e.id, e.textContent.slice(0, 40), Math.round(e.getBoundingClientRect().right), Math.round(e.getBoundingClientRect().bottom)].join())`) }));
      await go(300, 600);
      await sleep(1000);
    }
    check('on one of them it feels the mouse', o().over);
    await click();
    check('a click ticks it off', await until(() => list.data.items[0].done), list.data.items[0].text);
    check('...with the keyboard where it was', input.foreground() === before, input.foregroundTitle());
    await go(...(await middle('.w-add input')));
    await click();
    check('a click into its line gives it the keyboard', o().typing && win.isFocused(), input.foregroundTitle());
    backend.typeChunk('olive oil');
    await sleep(250);
    backend.keyEvent('enter', true);
    backend.keyEvent('enter', false);
    check('what is typed is on the list', await until(() => list.data.items.at(-1).text === 'olive oil' || list.data.items.at(-1).text === 'Olive oil'), list.data.items.map((i) => i.text).join(', '));
    backend.keyEvent('escape', true);
    backend.keyEvent('escape', false);
    check('Escape gives the keyboard back', await until(() => !o().typing && input.foreground() === before), input.foregroundTitle());

    const [tx, ty] = await middle('.w-title'), was = JSON.stringify(list.place);
    await go(tx, ty);
    backend.button('left', true);
    for (let i = 1; i <= 8; i++) await go(tx - i * 60, ty + i * 12);
    backend.button('left', false);
    check('it is moved by its head', await until(() => JSON.stringify(list.place) !== was), JSON.stringify(list.place));
    await go(300, 500);

    // Bob's own picture, with it and without its protection.
    const b = eyes.current().bounds, card = await page(`(() => { const r = [...document.querySelectorAll('.w')].find((e) => e.getAttribute('aria-label') === 'Shopping list').getBoundingClientRect(); return [r.x + 80, r.y + r.height - 20]; })()`), at = win.getBounds();
    const spot = async () => {
      const img = nativeImage.createFromDataURL((await eyes.grab()).dataUrl), { width } = img.getSize(), d = img.toBitmap(), scale = width / b.width;
      const i = (Math.round((at.y + card[1] - b.y) * scale) * width + Math.round((at.x + card[0] - b.x) * scale)) * 4;
      return [d[i + 2], d[i + 1], d[i]];
    };
    const hidden = await spot();
    win.setContentProtection(false);
    await sleep(700);
    const seen = await spot();
    win.setContentProtection(true);
    check('Bob does not see them on his pictures', hidden.reduce((s, v, i) => s + Math.abs(v - seen[i]), 0) > 30, `${hidden} vs ${seen}`);

    // By voice, however it is described: to a place, in another size, and by where it stands now.
    const lies = () => page(`(() => { const r = [...document.querySelectorAll('.w')].find((e) => e.getAttribute('aria-label') === 'Shopping list').getBoundingClientRect(); return [(r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight, r.width]; })()`);
    const near = async (x, y) => ((at) => Math.abs(at[0] - x) < 0.2 && Math.abs(at[1] - y) < 0.24)(await lies()), wide = (await lies())[2];
    await say('Move the shopping list to the bottom left');
    check('it goes to the corner it is told', await until(() => near(0.12, 0.8)), JSON.stringify(await lies()));
    await sleep(400);
    await say('Move the list that is in the bottom left of monitor 1 to the middle of the screen and make it bigger');
    check('...from where it stands to the middle, and larger', await until(async () => (await near(0.5, 0.5)) && (await lies())[2] > wide * 1.15), JSON.stringify(await lies()));
    await sleep(400);
    const once = (await lies())[2];
    await say('Make the shopping list even bigger');
    check('...where it grows round its middle', await until(async () => (await near(0.5, 0.5)) && Math.abs((await lies())[0] - 0.5) < 0.03 && (await lies())[2] > once * 1.1), JSON.stringify(await lies()));
    await sleep(400);
    await say('Move it to the top left and make it a lot smaller');
    check('..."it" is the same one', await until(async () => (await near(0.12, 0.2)) && (await lies())[2] < wide * 1.1), JSON.stringify(await lies()));
    check('...all without the model', asked === 0, asked);
    await say('Open your study guide feature');
    check('his own features open by their names', await until(() => windows().home?.isVisible() && !windows().home.isMinimized()) && asked === 0, asked);
    windows().home?.minimize();
    await sleep(400);

    // The jobs on his bar: he knows which one the mouse is on, its cross takes it off, and what is over leaves by itself.
    const isle = windows().island, onBar = (code) => isle.webContents.executeJavaScript(code), rowsOf = () => onBar(`[...document.querySelectorAll('#jobList li .title')].map((x) => x.textContent)`);
    const goBar = async (sel) => {
      const [x, y] = await onBar(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`), w = isle.getBounds();
      const p = screen.dipToScreenPoint({ x: Math.round(w.x + x), y: Math.round(w.y + y) });
      backend.moveTo(p.x, p.y);
      await sleep(500);
    };
    talk.emit('jobs', { items: [{ id: 'pretend-1', title: 'Worksheet', state: 'done', kind: 'hands' }, { id: 'pretend-2', title: 'Laptops', state: 'background', kind: 'web' }] });
    await goBar('#bar');
    await goBar('#jobList li:last-child .title');
    check('he knows which job the mouse is on', await until(() => /Worksheet/.test(parts.own.pointed())), parts.own.pointed());
    await goBar('#jobList li:last-child .icon-btn');
    await goBar('#jobList li:last-child .icon-btn'); // aimed once more, for the list may have grown meanwhile
    const c = backend.cursor(), above = backend.titleOf(backend.windowAt(c.x, c.y));
    check('no card of his lies over his bar', above === 'Bob', above);
    await click();
    check('its cross takes a finished job off the bar', await until(async () => !(await rowsOf()).includes('Worksheet')), (await rowsOf()).join());
    talk.emit('jobs', { items: [{ id: 'pretend-3', title: 'Laptops', state: 'background', kind: 'web' }] });
    await sleep(300);
    check('...one that goes on stands there', (await rowsOf()).join() === 'Laptops', (await rowsOf()).join());
    talk.emit('jobs', { items: [] });
    check('...and the last one leaves when it is over', await until(async () => !(await rowsOf()).length), (await rowsOf()).join());
    await go(300, 500);

    // A timer has its own widget, and the task list stays where it is.
    parts.tasks.close?.();
    await say('Set a timer for 2 seconds');
    check('a timer is a widget', await until(() => store.of('timer').length === 1) && !parts.tasks.inside.panel.isOpen());
    check('...that rings', await until(() => page(`!!document.querySelector('.w.ringing')`), 6000));
    await say('Stop.');
    check('...and is gone when it is silenced', await until(() => !store.of('timer').length));

    // The meeting, from beginning to end.
    await say('Start a meeting for 20 minutes about hiring');
    await say('Add budget and salaries to the agenda');
    await say('Add write the job ad to the action items');
    await say('Wrap up the meeting');
    check('a meeting ends as a summary on the clipboard', await until(async () => /Budget[^]*Write the job ad/.test(await clipboard.readText())), String(await clipboard.readText()).replace(/\s+/g, ' ').slice(0, 160));
    check('...and its action item on the task list', parts.tasks.inside.list.items.some((t) => /write the job ad/i.test(t.title)));

    // Nothing on top of anything else, the grid, a size by hand, and what lives from this PC.
    await clipboard.writeText('Copied on Windows');
    await say('Open my clipboard shelf');
    const onShelf = (...all) => page(`[...document.querySelectorAll('.w')].some((w) => ${JSON.stringify(all)}.every((x) => w.textContent.includes(x)))`);
    check('...with what was there', await until(() => onShelf('Copied on Windows'), 4000));
    await clipboard.writeText('And once more');
    check('the clipboard shelf keeps what is copied', await until(() => onShelf('Copied on Windows', 'And once more'), 4000));
    await say('Put my PC status on my screen');
    check('the PC card shows real numbers', await until(() => page(`/\\d+ ?%/.test(document.querySelector('.w[data-kind="pc"]')?.textContent || '')`), 5000), await page(`document.querySelector('.w[data-kind="pc"]')?.textContent || 'none'`));
    await say('Line up my widgets');
    await sleep(700);
    const over = await page(`(() => { const r = [...document.querySelectorAll('.w')].map((e) => e.getBoundingClientRect()); return r.flatMap((a, i) => r.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length; })()`);
    check('no card lies on another', over === 0, `${over}, ` + (await page(`innerWidth + ' by ' + innerHeight + ' ' + JSON.stringify([...document.querySelectorAll('.w')].map((e) => [e.dataset.kind, ...Object.values(e.getBoundingClientRect().toJSON()).slice(0, 4).map(Math.round)]))`)));

    fs.writeFileSync(path.join(OUT, 'widgets.png'), (await win.webContents.capturePage()).toPNG());
    await say('Hide my widgets');
    check('all of them go at a word', await until(() => !win.isVisible()));
    await say('Show my widgets');
    check('...and come back', await until(() => win.isVisible() && o()?.rects.length > 1));
    home.open('widgets');
    await sleep(1800);
    fs.writeFileSync(path.join(OUT, 'widgets-page.png'), (await windows().home.webContents.capturePage()).toPNG());
    const cards = await windows().home.webContents.executeJavaScript(`[document.querySelectorAll('.tile.start').length, document.querySelectorAll('.show .w').length]`);
    check('their page shows the five and the gallery', cards[0] === 5 && cards[1] >= 10, cards.join(', '));
    store.flush();
    check('they are kept on this PC', JSON.parse(fs.readFileSync(store.file, 'utf8')).items.some((w) => w.title === 'Shopping list'));
  } catch (e) {
    check('no surprise', false, e.stack);
  }
  clearTimeout(watchdog);
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
