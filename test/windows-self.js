'use strict';
// Bob handles himself, in the real app: what is said is set, stands on his bar with the way back, is shown in his window,
// and what loosens his care waits for a yes. It needs no program of the PC, so it also runs under a virtual display:
//   BOB_TEST=test/windows-self.js npx electron .
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await ok()) return true;
  return false;
};

module.exports = async ({ app, agent, settings, talk, home, socket, windows, parts }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 100000);
  const captions = [], errors = [];
  for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, (x) => errors.push(x?.stack || String(x)));
  let asked = 0;
  socket.ready = async () => {};
  socket.create = async () => { asked++; throw new Error('no model in this test'); };
  talk.on('caption', (c) => captions.push(c));
  const { island } = windows(), within = (w, js) => w.webContents.executeJavaScript(js), picture = async (w, name) => fs.writeFileSync(path.join(OUT, `self-${name}.png`), (await w.webContents.capturePage()).toPNG());
  const say = async (text) => {
    const n = captions.length;
    talk.submit(text, { spoken: false, direct: 'typed' });
    await until(() => captions.slice(n).some((c) => c.kind === 'done') || agent.approval, 6000);
    return captions.slice(n).findLast((c) => c.kind === 'done')?.text || '';
  };
  const press = (label) => within(island, `(() => { const b = [...document.querySelectorAll('#acts button')].find((x) => x.textContent === ${JSON.stringify(label)}); b?.click(); return !!b; })()`);
  const lit = (id) => until(() => within(home.window(), `!!document.getElementById('${id}')?.closest('.found')`).catch(() => false), 9000);
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, motion: 'less' });
    await sleep(1000);
    const said = await say('make your text bigger, go dark and use a green colour');
    check('three wishes in one sentence are set', settings.get('textSize') > 100 && settings.get('look') === 'dark' && settings.get('accent') === '#5FD9A0', said);
    check('they stand on his bar, from what to what', await until(() => within(island, 'document.querySelectorAll(".changed .row .now").length === 3')));
    await picture(island, 'changed');
    check('the button takes them back', (await press('Undo')) && (await until(() => settings.get('look') === 'auto' && settings.get('accent') === '#FFB020' && !settings.get('textSize'))));

    await say('something for the evening');
    check('a look is only shown', settings.view().look === 'dark' && settings.values.look === 'auto', settings.view().accent);
    check('and gone again', (await press('Back')) && (await until(() => settings.view().look === 'auto')));

    await say('where do I change your voice?');
    check('his window opens at the place, lit up', (await until(() => home.window()?.isVisible())) && (await lit('voice')));
    await say('stop telling me what you do');
    check('the page has a line for it', (await until(() => within(home.window(), '/Say what I.m doing/.test(document.getElementById("told")?.innerText || "")').catch(() => false))) && !settings.get('narrate'));
    await picture(home.window(), 'settings');

    await say('stop asking before you send things');
    check('what loosens his care waits for a yes', !!agent.approval && settings.get('approval') === 'risky', agent.approval?.question);
    agent.answer(false);
    await sleep(400);
    check('and is not done after a no', settings.get('approval') === 'risky');

    const all = parts.bar.seat && require('electron').screen.getAllDisplays();
    if (all?.length > 1) {
      const text = await say('move your bar to the other monitor'), at = parts.bar.seat().bounds, b = island.getBounds();
      check('his bar stands on the other monitor', b.x >= at.x && b.x < at.x + at.width, text);
      await say('come here');
    } else console.log('note  one monitor only: going to another one was not tried');
    await say('close your window');
    check('his window closes', await until(() => !home.window()?.isVisible()));
    check('none of it asked the model', asked === 0, asked);
  } catch (e) {
    errors.push(e.stack);
  }
  check('no unexpected errors', !errors.length, errors.join('\n'));
  clearTimeout(watchdog);
  console.log(`${results.filter((x) => !x).length} of ${results.length} failed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
