'use strict';
// The timer family on a real Windows, by voice and by mouse: what is asked for comes up, runs, is
// changed by the next sentence, and gives way when it was the wrong thing. No model is asked.
const fs = require('fs');
const path = require('path');
const { screen } = require('electron');

const OUT = path.join(__dirname, '..', 'test-output');
const REAL = process.platform === 'win32';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};

module.exports = async ({ app, socket, talk, wake, parts, input, settings, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => {
    console.log('FAIL  timed out');
    app.exit(1);
  }, 120000);
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta }) => {
    asked++;
    onDelta('tool', 'done ok\n');
    return { id: 'r', usage: { input_tokens: 1, output_tokens: 1 }, output: [] };
  };
  const { store, wins } = parts.widgets.inside, { list } = parts.tasks.inside;
  const until = async (what, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) if (await what()) return true;
    return false;
  };
  try {
    settings.set({ look: 'dark' });
    windows().home?.minimize();
    await wake();
    await sleep(1500);
    const slow = [], timers = () => list.items.filter((t) => t.when?.type === 'timer'), up = () => store.shown().map((w) => w.kind).join(' ');
    const say = async (text) => {
      const from = performance.now(), captions = [];
      const hear = (c) => c.kind === 'done' && captions.push(c.text);
      talk.on('caption', hear);
      await talk.submit(text);
      await until(() => captions.length, 3000);
      talk.off('caption', hear);
      const ms = Math.round(performance.now() - from);
      if (ms > 400) slow.push(`${text} ${ms} ms`);
      return captions[0] || '';
    };
    const o = () => [...wins.values()].find((x) => x.up), page = (code) => o().win.webContents.executeJavaScript(code);
    const before = REAL && input.foreground();

    check('without a length he asks for it', (await say('Make me a timer')) === 'How long?');
    check('...with lengths to press', await until(() => o() && page(`document.querySelectorAll('.w[data-kind=timer] button').length > 5`)));
    if (REAL) {
      // The mouse presses "5".
      const backend = require('../src/main/input/win32');
      await sleep(700);
      const [x, y] = await page(`(() => { const b = [...document.querySelectorAll('.w[data-kind=timer] button')].find((e) => /^5/.test(e.textContent.trim())), r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      const at = o().win.getBounds(), p = screen.dipToScreenPoint({ x: Math.round(at.x + x), y: Math.round(at.y + y) });
      backend.moveTo(p.x, p.y);
      await sleep(300);
      backend.button('left', true);
      await sleep(40);
      backend.button('left', false);
      check('a press on 5 starts five minutes', await until(() => timers()[0]?.when.ms === 300e3), JSON.stringify(timers()[0]?.when));
      check('...and takes the keyboard from nobody', input.foreground() === before, input.foregroundTitle());
    } else await say('five');
    await say('Make it 15 minutes');
    check('the next sentence changes it', timers().length === 1 && timers()[0].when.ms === 900e3, JSON.stringify(timers().map((t) => t.when.ms)));
    await say('Pause it');
    check('...and pauses it', !timers()[0].on);
    await say('Continue');
    check('...and goes on', timers()[0].on);
    await say('No, I meant a stopwatch');
    check('the wrong thing gives way to the right one', up() === 'stopwatch' && !timers().length, up());
    await say('Pomodoro, 50 minutes work and 10 minutes break');
    const focus = store.items.find((w) => w.kind === 'focus');
    check('a pomodoro has the lengths they said', focus?.data.work === 50 && focus.data.rest === 10, JSON.stringify(focus?.data));
    await say('Set a big timer for 12 minutes for the pizza');
    await say('Make an interval timer 30 seconds on 10 seconds off');
    await say('Make a weekly schedule');
    await say('Math on Monday at 9');
    check('a weekly timetable is filled by voice', store.items.some((w) => w.data.week && w.data.rows[0][1] === 'Math'));
    await sleep(900);
    const room = screen.getPrimaryDisplay().workArea;
    if (room.width < 1300) console.log('SKIP  five cards do not fit beside each other on this small screen');
    else check('the cards stand beside each other', o().rects.every((a, i) => o().rects.every((b, j) => i >= j || a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)), JSON.stringify(o().rects));
    fs.writeFileSync(path.join(OUT, 'sense.png'), (await o().win.webContents.capturePage()).toPNG());
    settings.set({ look: 'light' });
    o().win.webContents.send('widgets:settings', settings.view());
    await sleep(700);
    fs.writeFileSync(path.join(OUT, 'sense-light.png'), (await o().win.webContents.capturePage()).toPNG());
    await say('Set a timer for 2 seconds');
    check('a timer rings', await until(() => page(`!!document.querySelector('.w.ringing')`), 6000));
    check('each of these is done in a blink', !slow.length, slow.join(', '));
    check('...and none of them asked the model', asked === 0, asked);
  } catch (e) {
    check('no exceptions', false, e.stack);
  }
  clearTimeout(watchdog);
  const failed = results.filter((ok) => !ok).length;
  console.log(`${results.length - failed}/${results.length} passed`);
  app.exit(failed ? 1 : 0);
};
