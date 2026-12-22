'use strict';
// What a web job costs in the background browser, against the same job done with
// the mouse and pictures of the screen. The first runs for real on the pages of
// web-world.js; the second is written out as the fewest steps that could do it
// at 1920x1080. Both are priced by the stand-in server of cost-bench.js.
//
//   xvfb-run -a node_modules/electron/dist/electron --no-sandbox test/web-bench.js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');
const { Server, ALL, load, bob } = require('./cost-bench');
const { start, scripted, LAMPS } = require('./web-world');

const PAGE = [[0, 0.1, 1, 0.9]];
const rows = (from, to) => LAMPS.slice(from, to).map((l) => `type ${l.name}\nkey tab\ntype $${l.price.toFixed(2)}\nkey tab\ntype ${l.stars.toFixed(1)}\nkey enter`).join('\n');
const JOBS = [
  {
    name: 'all 36 lamps of three pages in a table', ask: 'make a list of all lamps of this shop with their price and stars',
    text: (at) => [`go ${at('/shop')}`, ({ n }) => `extract Nova Desk lamp | ${n('Next')} x6`, 'table a=Lamp, b=Price, c=Stars\ndone Here are all 36 lamps.\nThe cheapest is the Nova Desk lamp at $19.99.'],
    screen: [
      ['say Going through the shop.\nkey ctrl+t\ntype lumen.com/shop\nkey enter', ALL], ['scroll 960 700 down 8', PAGE], ['click 960 1000 | Next', PAGE], ['scroll 960 700 down 8', PAGE], ['click 960 1000 | Next', PAGE], ['scroll 960 700 down 8', PAGE],
      ['app excel\nkey ctrl+n', ALL], [rows(0, 36), PAGE], ['done Here are all 36 lamps.'],
    ],
  },
  {
    name: 'a booking form over three steps', ask: 'book a table for 4 on 14 March 2027 at 8 PM for Sam Reed, 613 555 0100, no offers, but do not send it',
    text: (at) => [`go ${at('/book')}`, ({ n }) => `fill ${n('Date')} 2027-03-14\nchoose ${n('Time')} 8:00 PM\nfill ${n('Guests')} 4\nclick ${n('Next')}`, ({ n }) => `fill ${n('Full name')} Sam Reed\nfill ${n('Phone')} 613 555 0100\nchoose ${n('Send me offers')} off\nclick ${n('Next')}`, 'ready The table for four on 14 March at 8 is filled in.'],
    screen: [
      ['say Filling in the booking.\nkey ctrl+t\ntype sole.com/book\nkey enter', ALL], ['click 700 420 | Date\ntype 03142027\nclick 700 500 | Time', [[0.2, 0.3, 0.3, 0.4]]], ['click 700 580 | 8:00 PM\nclick 700 590 | Guests\ntype 4\nclick 700 650 | Next', PAGE],
      ['click 700 420 | Full name\ntype Sam Reed\nkey tab\ntype 613 555 0100\nclick 640 560 | Send me offers\nclick 700 720 | Next', PAGE], ['done The table for four on 14 March at 8 is filled in.'],
    ],
  },
  {
    name: 'three products side by side', ask: 'which is the lightest of these three lamps',
    text: (at) => [`go ${at('/lamp/1')} | ${at('/lamp/2')} | ${at('/lamp/3')}`, 'done The Nova is the lightest at 100 grams.\nAtlas weighs 200 and Pico 300.'],
    screen: [['say Comparing them.\nkey ctrl+t\ntype lumen.com/lamp/1\nkey enter', ALL], ['key ctrl+t\ntype lumen.com/lamp/2\nkey enter', PAGE], ['key ctrl+t\ntype lumen.com/lamp/3\nkey enter', PAGE], ['done The Nova is the lightest at 100 grams.']],
  },
];

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-webbench-'));
  const { Browser } = require('../src/main/web/browser');
  const { Helper } = require('../src/main/web/helper');
  const web = await start(), now = load(path.join(__dirname, '..'), 'now');
  const browser = new Browser({ ask: async () => false, downloads: () => dir, allow: web.allow, workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }), onSaved() {} });
  const sum = (bills, k) => bills.reduce((n, b) => n + b[k], 0);
  const row = (name, bills) => console.log(`  ${name.padEnd(22)} ${String(bills.length).padStart(2)} requests   ${String(sum(bills, 'total') - sum(bills, 'cached')).padStart(6)} new tokens   ${String(sum(bills, 'cached')).padStart(6)} from the cache   ${String(sum(bills, 'out')).padStart(5)} written   ${(sum(bills, 'usd') * 100).toFixed(2)} cents`);
  for (const job of JOBS) {
    console.log(`\n${job.name}`);
    const server = new Server(), say = scripted(job.text((p) => web.origin + p));
    const helper = new Helper({ browser, ask: async (body) => {
      const text = await say(body);
      server.answer({ model: 'gpt-6.1-terra', service_tier: 'default', ...body }, text);
      return text;
    } });
    const began = Date.now();
    await helper.run(job.ask);
    helper.close();
    row('background browser', server.bills);
    console.log(`  (${((Date.now() - began) / 1000).toFixed(1)} s on the pages, without the model)`);
    for (const [name, pace] of [['with the mouse', { effort: 'none', tier: 'default' }], ['with the mouse, fast', { effort: 'none', tier: 'fast', later: 'default' }]]) {
      const b = await bob(now, { pace });
      row(name, (await b.ask({ ask: job.ask, steps: job.screen })).bills.filter((x) => !x.prewarm));
      b.end();
    }
  }
  browser.close();
  web.close();
  app.exit(0);
}).catch((e) => (console.error(e), app.exit(1)));
