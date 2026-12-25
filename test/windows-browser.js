'use strict';
// The background browser in the real app: the mouse and the window in front
// stay as they are, a finished form comes up without taking the keyboard, and
// the page in Bob's window. The model is scripted, the pages are on this PC.
// Written for Windows; also runs on Linux. Ends within a minute or two.
const fs = require('fs');
const path = require('path');
const { screen, BrowserWindow } = require('electron');
const { start, scripted } = require('./web-world');

const OUT = process.env.BOB_OUT || path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
};
const until = async (ok, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await ok()) return true;
  return false;
};

module.exports = async ({ app, agent, talk, home, wake, input, socket, windows }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 200000);
  const web = await start(), at = (p) => web.origin + p;
  process.env.BOB_WEB_ALLOW = web.allow.join(',');
  let say = null;
  socket.ready = async () => {};
  socket.create = async (body, { onDelta, signal }) => {
    await sleep(350);
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    const text = await say(body);
    onDelta?.('text', text);
    return { id: `r${Math.random()}`, usage: { input_tokens: 1500, output_tokens: 40 }, output: [{ type: 'message', content: [{ text }] }] };
  };
  const captions = [];
  talk.on('caption', (c) => c.text && captions.push(c.text));
  const shot = async (name) => fs.writeFileSync(path.join(OUT, name), (await windows().home.webContents.capturePage()).toPNG());
  const page = (code) => windows().home.webContents.executeJavaScript(code);
  try {
    await wake({ quiet: true });
    // Somebody's own window in front, with the mouse in it.
    const mine = new BrowserWindow({ width: 700, height: 500, title: 'My work' });
    await mine.loadURL('data:text/html,<title>My work</title><textarea autofocus style="width:90%;height:300px">');
    mine.focus();
    await sleep(600);
    const mouse = screen.getCursorScreenPoint(), front = input.foreground?.();
    let moved = 0;
    const watch = setInterval(() => {
      const p = screen.getCursorScreenPoint();
      if (p.x !== mouse.x || p.y !== mouse.y || (input.foreground?.() !== front)) moved++;
    }, 25);

    say = scripted([`go ${at('/shop')}`, ({ n }) => `extract Nova Desk lamp | ${n('Next')} x6`, 'table a=Lamp, b=Price, c=Stars, d=Stock | only Stock has In | sort Price | top 12\ndone The Atlas Floor lamp is the cheapest one in stock.\nAll of these can be had today. **Free delivery** starts at 50 dollars.']);
    talk.typed ? talk.typed('In the background, find the cheapest desk lamps that are in stock') : agent.web.start('Find the cheapest desk lamps that are in stock');
    check('a list from three pages', await until(() => agent.web.results().length), captions.join(' / '));
    clearInterval(watch);
    check('mouse and the window in front stay as they are', !moved, moved);
    check('the rows are right', agent.web.results()[0]?.table?.rows.length === 12, agent.web.results()[0]?.table?.rows[0]?.cells.join(' | '));

    say = scripted([`go ${at('/book')}`, ({ n }) => `fill ${n('Date')} 2027-03-14\nchoose ${n('Time')} 8:00 PM\nfill ${n('Guests')} 4\nclick ${n('Next')}`, ({ n }) => `fill ${n('Full name')} Sam Reed\nfill ${n('Phone')} 613 555 0100\nclick ${n('Next')}`, 'ready The table for four is filled in.']);
    agent.web.start('Book a table for four on 14 March at eight', { title: 'Table at Trattoria Sole' });
    check('a form is filled in and comes up', await until(() => BrowserWindow.getAllWindows().some((w) => /Bob’s browser/.test(w.getTitle()) && w.isVisible())));
    await sleep(400);
    const its = BrowserWindow.getAllWindows().find((w) => /Bob’s browser/.test(w.getTitle()));
    check('without taking the keyboard', !its?.isFocused());
    if (its) fs.writeFileSync(path.join(OUT, 'web-ready.png'), (await its.webContents.capturePage()).toPNG());
    check('nothing was sent off', !web.sent.length, web.sent.join(' '));

    // A third one is still going on while they look at the page.
    say = scripted([`go ${at('/account')}`, 'user Sign in to Acme', 'done Two orders.']);
    agent.web.start('How many orders do I have at Acme', { title: 'Orders at Acme' });
    await until(() => agent.web.view().live[0]?.waiting);
    await home.open('web');
    check('the page shows it live, with a picture', await until(() => page(`!!document.querySelector('img[src^="data:image/jpeg"]') && document.body.innerText.includes('Your turn')`)));
    await sleep(400);
    await shot('web-live.png');
    // They sign in, in that window, and he goes on by himself.
    const acme = BrowserWindow.getAllWindows().find((w) => /signin/.test(w.webContents.getURL()));
    await acme.webContents.executeJavaScript(`document.querySelector('[name=password]').value = 'x'; document.querySelector('form[action="/session"]').submit()`);
    await until(() => agent.web.results().length === 3);
    await sleep(500);
    await shot('web-results.png');
    check('the filled-in form is still theirs', agent.web.view().results.find((r) => /Sole/.test(r.title))?.ready);
    check('the results are there with their table', await page(`document.querySelectorAll('table tr').length`) >= 9);
    await page(`(()=>{const s=[...document.querySelectorAll('*')].filter((e)=>e.scrollHeight>e.clientHeight+40&&getComputedStyle(e).overflowY!=='visible').sort((a,b)=>b.scrollHeight-a.scrollHeight)[0]||document.scrollingElement;s.scrollTop=1e6})()`);
    await sleep(300);
    await shot('web-below.png');
    await page(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Clear').click()`);
    await sleep(200);
    await page(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Clear everything').click()`); // it asks first
    check('clear leaves nothing', await until(() => !agent.web.results().length && !agent.web.view().accounts.length));
    await sleep(400);
    await shot('web-empty.png');
  } catch (e) {
    check('no trouble', false, e.stack);
  }
  clearTimeout(watchdog);
  web.close();
  console.log(`${results.filter(Boolean).length} of ${results.length} passed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
