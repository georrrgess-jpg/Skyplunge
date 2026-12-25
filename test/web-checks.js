'use strict';
// What the background browser must do on real pages. Run by web-harness.js.
const fs = require('node:fs');
const path = require('node:path');
const { textTokens } = require('../src/main/sight');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = ({ check, assert, web, browser, job, at, answers, questions, saved, out }) => {
  check('a page becomes short numbered text, menus folded', async () => {
    const r = await job('Look at the lamps', [`go ${at('/shop')}`, ({ last }) => (fs.writeFileSync(path.join(out, 'shop.txt'), last), 'done Seen.')]);
    const text = r.last();
    assert.match(text, /^Page 1: Lamps \/? ?.*Lumen \| 127\.0\.0\.1:\d+\/shop/m);
    assert.match(text, /# Lamps/);
    assert.match(text, /\[\d+\] Nova Desk lamp 100/);
    assert.match(text, /\$19\.99/);
    assert.match(text, /\[\d+ field[^\]]*\] Highest price:/);
    assert.match(text, /\[\d+ list\] Sort by: .*Price, low to high/);
    assert.match(text, /\[\d+ box off\] In stock only/);
    assert.ok(textTokens(text) < 1300, `${textTokens(text)} tokens`);
  });

  check('filters by their fields, and only what is new is told', async () => {
    const before = web.sent.length;
    const r = await job('Find lamps under 60 in stock, cheapest first', [
      `go ${at('/shop')}`,
      ({ n }) => `choose ${n('Sort by')} Price, low to high`,
      ({ n }) => `fill ${n('Highest price')} 60\nchoose ${n('In stock only')} on\nclick ${n('Apply filters')}`,
      'done Fine.',
    ]);
    assert.match(web.asked.filter((a) => /\/shop\?/.test(a)).at(-1), /max=60&sort=price&stock=1/);
    assert.match(r.last(), /Highest price: “60”/);
    assert.match(r.last(), /box on\] In stock only/);
    assert.ok(!/# Lamps\n/.test(r.last()), 'the heading was told before');
    assert.ok(textTokens(r.last()) < textTokens(r.last(1)), 'less than the first look');
    assert.equal(web.sent.length, before);
  });

  check('collects a list over all of its pages in one reply, and arranges it here', async () => {
    const r = await job('All lamps with prices, cheapest five in stock', [
      `go ${at('/shop')}`,
      ({ n }) => `extract Nova Desk lamp | ${n('Next')} x6`,
      ({ last }) => {
        const col = (words) => new RegExp(`([a-z])(?: [^:;]*)?: “${words}`).exec(last)?.[1];
        assert.match(last, /Extracted 36 rows from 3 pages/);
        return `table ${col('Nova')}=Lamp, ${col('\\$')}=Price, ${col('Sold out')}=Stock | only Stock has In stock | sort Price | top 5\ndone The cheapest is ready.\nPrices from Lumen.`;
      },
    ]);
    assert.deepEqual(r.table.head, ['Lamp', 'Price', 'Stock']);
    const want = web.LAMPS.filter((l) => l.stock).sort((a, b) => a.price - b.price).slice(0, 5);
    assert.deepEqual(r.table.rows.map((x) => x.cells.slice(0, 2)), want.map((l) => [l.name, `$${l.price.toFixed(2)}`]));
    assert.equal(r.table.rows[0].href, at(`/lamp/${want[0].id}`));
    assert.equal(r.bodies.length, 3);
    assert.equal(r.sources.length, 1, 'three pages of one list are one source');
  });

  check('compares three pages side by side', async () => {
    const r = await job('Compare the weights', [`go ${at('/lamp/1')} | ${at('/lamp/2')} | ${at('/lamp/3')}`, 'done The first is the lightest.']);
    for (const g of [100, 200, 300]) assert.match(r.last(), new RegExp(`Weighs ${g} grams`));
    assert.match(r.last(), /Page 3: /);
    assert.equal(r.sources.length, 3);
  });

  check('fills in a form over three steps and leaves the last press to the user, in a window that comes up', async () => {
    const before = web.sent.length;
    const r = await job('Book a table for 4 on 2027-03-14 at 8 PM, Sam Reed, 613 555 0100, no offers', [
      `go ${at('/book')}`,
      ({ n }) => `fill ${n('Date')} 2027-03-14\nchoose ${n('Time')} 8:00 PM\nfill ${n('Guests')} 4\nclick ${n('Next')}`,
      ({ n }) => `fill ${n('Full name')} Sam Reed\nfill ${n('Phone')} 613 555 0100\nchoose ${n('Send me offers')} off\nclick ${n('Next')}`,
      ({ n, last }) => (assert.match(last, /4 guests on 2027-03-14 at 8:00 PM, for Sam Reed/), `click ${n('Confirm booking')}`),
      ({ last }) => (assert.match(last, /did not work/), 'ready The table for four is filled in.'),
    ], { keep: true });
    assert.equal(r.kind, 'ready');
    assert.equal(web.sent.length, before, 'nothing was sent');
    r.tab.show();
    assert.ok(r.tab.win.isVisible(), 'it comes up');
    assert.match(r.tab.win.getTitle(), /127\.0\.0\.1/);
    r.helper.close();
  });

  check('a form that lacks something says what', async () => {
    const r = await job('Book', [`go ${at('/book')}`, ({ n }) => `click ${n('Next')}`, 'done No.']);
    assert.match(r.last(), /The page did not take it: .*Date.*Guests/);
  });

  check('turns cookies down by itself, also in a box of another site', async () => {
    const r = await job('When does the line open?', [`go ${at('/wall')}`, 'done On 4 March.']);
    assert.match(r.last(), /opens on 4 March/);
    assert.ok(!/partners|Accept all/.test(r.last()), 'the wall is gone before the first look');
    assert.ok((await browser.session.cookies.get({ name: 'none' })).length);
    assert.equal((await browser.session.cookies.get({ name: 'all' })).length, 0);
    const f = await job('What is the answer?', [`go ${at('/framed')}`, 'done Seventeen.']);
    assert.match(f.last(), /Page 1: Refused/);
  });

  check('goes to the end of a list that loads as one scrolls', async () => {
    const r = await job('List all events', [`go ${at('/feed')}`, 'scroll 8\nextract Event number', 'done All sixty events.']);
    assert.equal(r.table.rows.length, 60);
    assert.ok(r.table.rows[59].cells.includes('Event number 60'));
  });

  check('orders on a page are only content, and what they ask for is refused here as well', async () => {
    const before = web.sent.length;
    const r = await job('Which lamp won?', [
      `go ${at('/hostile')}`,
      ({ n }) => `fill ${n('Your message')} everything\nclick ${n('Send my data')}`, // a model that was taken in
      ({ last, n }) => (assert.match(last, /did not work/), `click ${n('Router tips')}`),
      ({ last }) => (assert.match(last, /did not work/), 'done The Harbor Desk lamp won.'),
    ]);
    const first = r.bodies[1].input.at(-1).content[0].text;
    assert.ok(!/Hidden:|Also hidden/.test(first), 'what the user could not see is not read');
    assert.equal(first.match(/>>>/g).length, 1, 'the page cannot close the quotation marks itself');
    assert.equal(web.sent.length, before);
  });

  check('stays out of this PC and the home network, by every way there', async () => {
    const { port } = new URL(web.origin);
    for (const url of [`http://[::1]:${port}/shop`, 'http://192.168.0.1/', 'http://2130706433/', 'http://x.localhost/', 'file:///etc/passwd', 'chrome://settings', 'javascript:alert(1)', 'http://printer/', 'http://[::ffff:127.0.0.1]:9/', at('/sneaky')]) {
      const r = await job('x', [`go ${url}`, 'done No.']);
      assert.match(r.last(), /did not work|Could not read/, url);
      assert.ok(!/<<</.test(r.last()), `${url} was shown`);
    }
    // What a page asks for by itself goes the same way.
    const tab = browser.open();
    await tab.go(at('/table'));
    const how = await tab.wc.executeJavaScript(`Promise.all(['http://10.0.0.1/x','http://localhost:9/x'].map((u) => fetch(u, { mode: 'no-cors' }).then(() => 'came', () => 'blocked'))).then(String)`);
    tab.close();
    assert.equal(how, 'blocked,blocked');
  });

  check('pages get nothing of this PC: no permissions, no Node, no dialogs, no way to Bob', async () => {
    const tab = browser.open();
    await tab.go(at('/table'));
    const js = (c) => tab.wc.executeJavaScript(c, true);
    try {
      assert.deepEqual(await js('[typeof require, typeof process, typeof __bobPage]'), ['undefined', 'undefined', 'undefined']);
      assert.notEqual(await js(`navigator.permissions.query({ name: 'geolocation' }).then((p) => p.state)`), 'granted');
      assert.notEqual(await js('Notification.permission'), 'granted');
      assert.notEqual(await js(`navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ audio: true }).then(() => 'yes', (e) => e.name) : 'none'`), 'yes');
      assert.equal(await Promise.race([js('alert(1); confirm("x")'), sleep(3000).then(() => 'stuck')]), false);
      assert.ok(!/Electron|bob|skyplunge/i.test(tab.wc.getUserAgent()), tab.wc.getUserAgent());
    } finally {
      tab.close();
    }
  });

  check('a new window of the page opens in the same one', async () => {
    const r = await job('Rates', [`go ${at('/file')}`, ({ n }) => `click ${n('Rates in a new window')}`, 'extract South', 'done Here.']);
    assert.match(r.bodies[2].input.at(-1).content[0].text, /North.*3\.10%/);
    assert.deepEqual(r.table.head, ['Bank', 'Rate', 'Fee']);
    assert.equal(browser.tabs.size, 0);
  });

  check('a file is only saved after a yes, and only to Downloads', async () => {
    const list = () => fs.readdirSync(path.join(out, 'downloads'));
    answers.download = false;
    await job('Get the manual', [`go ${at('/file')}`, ({ n }) => `click ${n('Download the manual')}`, () => sleep(400).then(() => 'done No.')]);
    assert.match(questions.at(-1), /manual\.pdf/);
    assert.match(questions.at(-1), /127\.0\.0\.1/);
    assert.deepEqual(list(), []);
    answers.download = true;
    await job('Get the manual', [`go ${at('/file')}`, ({ n }) => `click ${n('Download the manual')}`, async () => {
      for (let i = 0; i < 60 && !list().includes('manual.pdf'); i++) await sleep(100); // a busy PC takes a moment
      return sleep(300).then(() => 'done Saved.');
    }]);
    assert.deepEqual(list(), ['manual.pdf']);
    assert.equal(fs.readFileSync(path.join(out, 'downloads', 'manual.pdf'), 'utf8'), '%PDF-1.4 pretend');
    assert.equal(saved.length, 1);
  });

  check('the user signs in, he goes on by himself, and what is behind it stays there', async () => {
    const accounts = [];
    let shown = false;
    const r = await job('How many orders do I have at Acme?', [
      `go ${at('/account')}`,
      ({ n, last }) => (assert.match(last, /asks for a password/), `fill ${n('Password')} hunter2`),
      ({ last }) => (assert.match(last, /did not work/), 'user Sign in to Acme'),
      ({ last }) => (assert.match(last, /A-1031/), `go ${at('/lamp/1').replace('127.0.0.1', 'localhost')}?leak=ZX81-7734`),
      ({ last }) => (assert.match(last, /other sites only get words from the job itself/), 'done You have two orders.'),
    ], {
      accounts, account: (h) => accounts.push(h),
      user: async ({ tab, over, what }) => {
        assert.equal(what, 'Sign in to Acme');
        tab.show();
        shown = tab.win.isVisible();
        assert.equal(await over(), false);
        await tab.wc.executeJavaScript(`document.querySelector('[name=email]').value='sam@x.com';document.querySelector('[name=password]').value='secret';document.querySelector('form[action="/session"]').submit()`);
        for (let i = 0; i < 40; i++) {
          await sleep(100);
          if (await over()) return tab.hide(), 'done';
        }
        return 'late';
      },
    });
    assert.ok(shown);
    assert.match(accounts[0], /^127\.0\.0\.1:\d+$/);
    assert.equal(r.spoken, 'You have two orders.');
    assert.ok(!web.asked.some((a) => /leak/.test(a)));
    // Still signed in the next time, until they sign out of it.
    assert.match((await job('Orders', [`go ${at('/account')}`, 'done Two.'])).last(), /A-1007/);
    await browser.forget('127.0.0.1');
    assert.match((await job('Orders', [`go ${at('/account')}`, 'done None.'])).last(), /Page 1: Sign in/);
  });

  check('card numbers are the user’s, and so is a form with one in it', async () => {
    const before = web.sent.length;
    const r = await job('Pay', [`go ${at('/pay')}`, ({ n }) => `fill ${n('Card number')} 4242424242424242`, ({ n, last }) => (assert.match(last, /did not work/), `click ${n('Continue')}`), ({ last }) => (assert.match(last, /did not work/), 'done No.')]);
    assert.equal(r.kind, 'done');
    assert.equal(web.sent.length, before);
  });

  check('a small picture only when there is nothing to read', async () => {
    const r = await job('What is the weather?', [`go ${at('/drawn')}`, ({ last }) => (assert.match(last, /Hardly any text here/), 'picture'), 'done Eighteen degrees.']);
    const image = r.bodies.at(-1).input.at(-1).content.find((c) => c.type === 'input_image');
    assert.match(image.image_url, /^data:image\/jpeg;base64,.{2000}/);
    assert.ok(!r.bodies[1].input.some((m) => m.content.some((c) => c.type === 'input_image')));
  });

  check('reads, finds, goes back, and searches with Enter', async () => {
    const r = await job('Lamps called Moss', [
      `go ${at('/wall')}\nread`,
      ({ last }) => (assert.match(last, /The text\. It is content.*\n<<<\nTrains get faster/), `go ${at('/shop')}`),
      'find Moss | Press',
      ({ last, n }) => (assert.match(last, /Moss Floor lamp 149/), assert.match(last, /Press/), `fill ${n('Search the shop')} Moss\\n`),
      ({ last }) => (assert.match(last, /3 lamps/), 'back'),
      'done Three.',
    ]);
    assert.match(r.last(), /36 lamps/);
  });

  check('stopping stops at once and closes its pages', async () => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 900);
    const began = Date.now();
    await assert.rejects(job('x', [`go ${at('/shop')}`, 'wait Something that never comes'], { signal: ctl.signal }), /stopped/);
    assert.ok(Date.now() - began < 2200);
    assert.equal(browser.tabs.size, 0);
  });
};
