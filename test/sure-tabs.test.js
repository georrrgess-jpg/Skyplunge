'use strict';
// The right tab: closed, brought back and opened by what the strip of the browser tells, and never by where a tab was
// or by a key that goes to whichever is in front.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { browser } = require('./browser-rig');
const { sleep } = require('./rig');
const { closing, takesBack } = require('../src/main/desk/tab-words');
const { SureTabs, called } = require('../src/main/desk/sure-tabs');

const titles = (b) => b.strip.map((o) => o.title);
const MAIL = { title: 'Inbox', url: 'https://mail.example.com/' }, INVOICE = { title: 'Invoice 12 - Shop', url: 'https://shop.example.com/12' }, LOFI = { title: 'Lofi beats - YouTube', url: 'https://www.youtube.com/watch?v=1' }, CATS = { title: 'Cat video - YouTube', url: 'https://www.youtube.com/watch?v=2' }, NEWS = { title: 'News', url: 'https://news.example.com/' };

test('what is said about certain tabs, and what is not', () => {
  for (const [said, name, all] of [
    ['close the tab with the invoice', 'invoice', false], ['Bob, could you close the tab about flights to Rome?', 'flights to Rome', false], ['close that tab called "Tom and Jerry"', 'Tom and Jerry', false],
    ['close all YouTube tabs', 'YouTube', true], ['close all of my open youtube tabs please', 'youtube', true], ['close every tab on reddit', 'reddit', true], ['get rid of all my shopping tabs', 'shopping', true],
  ]) assert.deepEqual(closing(said), { name, all }, said);
  for (const said of ['close the other tabs', 'close all other tabs', 'close all tabs', 'close the tab on the right', 'close all the tabs to the right', 'close the last two tabs', 'close the duplicate tabs', 'close the first tab', 'close the tab with the invoice and open youtube', 'close all chrome tabs', 'close the tabs', 'how do I close all YouTube tabs?']) assert.equal(closing(said), null, said);
  for (const said of ['undo that', 'oops, bring that back', 'no, the wrong one', 'you closed the wrong tab']) assert.ok(takesBack(said), said);
  assert.ok(!takesBack('undo the last paragraph'));
});

test('a name goes to the site that a page belongs to before pages that only mention it', () => {
  const tabs = ['How YouTube began - Wikipedia', 'Lofi - YouTube', 'Invoices for May', 'New Tab'].map((name) => ({ name }));
  assert.deepEqual(called(tabs, 'youtube').map((t) => t.name), ['Lofi - YouTube']);
  assert.deepEqual(called(tabs, 'the invoice').map((t) => t.name), ['Invoices for May']);
  assert.deepEqual(called(tabs, 'tube'), []);
});

test('“close this tab” closes the tab in front by its own button, looks whether it is gone and says which it was', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.show(1);
  assert.match(await b.says('close this tab'), /Closed “Invoice 12 - Shop”/);
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  assert.ok(!b.log.includes('key ctrl+w'), 'a key goes to whichever tab is in front by then');
});

test('“this tab” is the one that was in front when they had said it', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.show(1);
  b.talk.speaking = true;
  b.talk.speechEnd(false);
  b.show(2); // while it is being understood another one comes up
  b.log.length = 0;
  await b.talk.submit('close this tab', { spoken: true });
  await b.idle();
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  // A page that only changed its own name is the same one.
  const mail = await browser(t, [{ ...MAIL, title: '(3) Inbox' }, NEWS]);
  mail.talk.speaking = true;
  mail.talk.speechEnd(false);
  mail.tab().title = '(4) Inbox';
  mail.draw();
  await mail.talk.submit('close this tab', { spoken: true });
  await mail.idle();
  assert.deepEqual(titles(mail), ['News']);
});

test('a tab that is named is closed wherever it stands, also when the strip has moved meanwhile', async (t) => {
  const b = await browser(t, [MAIL, NEWS, INVOICE]);
  const { closeTab } = b.uia;
  b.uia.closeTab = (...args) => (b.strip.unshift(b.strip.pop()), b.draw(), closeTab.apply(b.uia, args)); // it moves to the front just before
  assert.match(await b.says('close the invoice tab'), /Closed “Invoice 12/);
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  assert.equal(b.requests.length, 0);
  const c = await browser(t, [MAIL, NEWS, INVOICE]);
  await c.says('close the tab with the invoice');
  assert.deepEqual([titles(c), c.requests.length], [['Inbox', 'News'], 0], 'also said like this, without the model');
});

test('two that fit: he asks which one, and understands the answer', async (t) => {
  for (const [answer, left] of [['the lofi one', ['News', 'Cat video - YouTube']], ['the second', ['News', 'Lofi beats - YouTube']], ['both', ['News']], ['never mind', ['News', 'Lofi beats - YouTube', 'Cat video - YouTube']], ['the cat video', ['News', 'Lofi beats - YouTube']]]) {
    const b = await browser(t, [NEWS, LOFI, CATS]);
    assert.match(await b.says('close the youtube tab'), /Two tabs fit “youtube”: “Lofi beats” and “Cat video”\. Which one\?/);
    assert.equal(b.strip.length, 3);
    await b.says(answer);
    assert.deepEqual(titles(b), left, answer);
    assert.equal(b.requests.length, 0, answer);
  }
});

test('pinned tabs, unsaved text, sound and calls are asked about first; a no leaves them open', async (t) => {
  for (const [tab, why] of [
    [{ ...INVOICE, pinned: true }, /is pinned/], [{ ...INVOICE, say: ' - Audio playing' }, /is playing sound/], [{ ...INVOICE, title: '*Invoice draft' }, /changes that are not saved/],
    [{ ...INVOICE, say: ' - Microphone recording' }, /in a call/], [{ ...INVOICE, title: 'Meet - Invoice talk' }, /in a call/],
    [{ ...INVOICE, boxes: [{ name: 'Message', x: 300, y: 300, value: 'Dear Dana, here is the invoice that' }] }, /has something written in “Message”/],
  ]) {
    for (const yes of [false, true]) {
      const b = await browser(t, [MAIL, NEWS, tab]);
      b.show(2, tab.boxes && b.strip[2].boxes[0]);
      await b.says('close this tab');
      assert.match(b.agent.approval?.question || '', why);
      assert.equal(b.strip.length, 3);
      b.agent.answer(yes);
      await sleep(300);
      await b.idle();
      assert.equal(b.strip.length, yes ? 2 : 3, `${why} ${yes}`);
    }
  }
  // They know that it plays, and a search box with a word in it is nothing to lose.
  const b = await browser(t, [MAIL, { ...LOFI, say: ' - Audio playing', boxes: [{ name: 'Search', value: 'lofi beats for studying', x: 300, y: 160 }] }]);
  b.show(1, b.strip[1].boxes[0]);
  await b.says('close the tab that is playing');
  assert.ok(!b.agent.approval);
});

test('where the tabs cannot be told apart, what is written in the page is asked about all the same', async (t) => {
  for (const yes of [false, true]) {
    const b = await browser(t, [MAIL, { ...INVOICE, boxes: [{ name: 'Message', x: 300, y: 300, value: 'Dear Dana, here is the invoice that' }] }]);
    b.show(1, b.strip[1].boxes[0]);
    b.uia.tabs = async () => null;
    await b.says('close this tab');
    assert.match(b.agent.approval?.question || '', /has something written in “Message”/);
    assert.equal(b.strip.length, 2);
    b.agent.answer(yes);
    await sleep(300);
    await b.idle();
    assert.equal(b.strip.length, yes ? 1 : 2);
  }
});

test('a page that wants to know something first stays open, and he says so', async (t) => {
  const b = await browser(t, [MAIL, { ...INVOICE, unsaved: true }]);
  b.show(1);
  assert.match(await b.says('close this tab'), /still open, because the page wants to know something/);
  assert.equal(b.strip.length, 2);
  assert.ok(!b.log.includes('key ctrl+w'), 'no second try into the question');
});

test('when another tab goes than the one that was meant, it comes back at once', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.show(1);
  b.wrongTab = 2;
  assert.match(await b.says('close this tab'), /closed “News” instead of “Invoice 12 - Shop”\. I brought it back/);
  assert.deepEqual(titles(b), ['Inbox', 'Invoice 12 - Shop', 'News']);
});

test('without a button of its own a tab is shown first, and the keys go only when it is really the one in front', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.noButtons = true;
  b.draw();
  await b.says('close the invoice tab');
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  assert.equal(b.log.filter((l) => l === 'key ctrl+w').length, 1);

  const stuck = await browser(t, [MAIL, INVOICE, NEWS]);
  stuck.noButtons = true;
  stuck.draw();
  stuck.missed = 9; // the click on the tab does nothing
  assert.match(await stuck.says('close the invoice tab'), /can’t get to the tab/);
  assert.equal(stuck.strip.length, 3);
  assert.ok(!stuck.log.includes('key ctrl+w'));
});

test('“undo that” brings back exactly the tab that was closed', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.show(1);
  await b.says('close this tab');
  assert.match(await b.says('undo that'), /Invoice 12.* is back|Reopened “Invoice 12/);
  assert.deepEqual(titles(b), ['Inbox', 'Invoice 12 - Shop', 'News']);

  // They closed another one themselves in between: that one comes first, so he opens his by its address.
  const c = await browser(t, [MAIL, INVOICE, NEWS]);
  c.onEnter = (has) => has === c.bar && Object.assign(c.tab(), { title: 'Invoice 12 - Shop', url: c.bar.value }) && c.draw();
  c.show(1);
  await c.says('close this tab');
  c.close(c.strip.findIndex((o) => o.title === 'News'));
  assert.match(await c.says('bring it back'), /brought back “News”, so I opened “Invoice 12 - Shop” again as well/);
  assert.ok(c.went.some((w) => w.text === INVOICE.url), JSON.stringify(c.went));

  // "The tab I just closed" is theirs.
  const d = await browser(t, [MAIL, INVOICE, NEWS]);
  d.show(1);
  await d.says('close this tab');
  d.close(1);
  assert.match(await d.says('bring back the tab I just closed'), /News/);
  assert.deepEqual(titles(d), ['Inbox', 'News']);
});

test('all tabs of a site: a few at once, more than that only after the list', async (t) => {
  const b = await browser(t, [NEWS, LOFI, CATS]);
  assert.match(await b.says('close all youtube tabs'), /Closed 2 tabs/);
  assert.deepEqual(titles(b), ['News']);
  assert.match(await b.says('undo that'), /2 tabs are back/);
  assert.equal(b.strip.length, 3);

  const many = Array.from({ length: 7 }, (_, i) => ({ title: `Video ${i} - YouTube` }));
  const c = await browser(t, [NEWS, ...many]);
  let rows;
  c.talk.review = { hold: () => false, match: () => null, current: () => null, files: async (items) => ((rows = items), assert.equal(c.strip.length, 8), new Set([0, 1])) };
  await c.says('close all youtube tabs');
  assert.equal(rows.length, 7);
  assert.deepEqual(titles(c), ['News', ...many.slice(2).map((o) => o.title)]);
  assert.match(await c.says('close all reddit tabs'), /No tab here is called reddit/);
});

test('a new tab counts once it is there', async (t) => {
  const b = await browser(t, [NEWS]);
  b.late = 60;
  await b.says('open a new tab');
  assert.equal(b.strip.length, 2);
  const deaf = await browser(t, [NEWS]);
  deaf.deaf.add('ctrl+t');
  assert.match(await deaf.says('open a new tab'), /did not open a new tab/);
  assert.equal(deaf.log.filter((l) => l === 'key ctrl+t').length, 1);
});

test('in a job the same holds: the keys close only what was named, and several are asked about', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  assert.match(await b.wish('close the tab with the invoice, then tell me what the news are', 'key ctrl+w'), /the tab in front is “Inbox” and not the one they named, so nothing was closed; `tab close Invoice 12 - Shop`/);
  assert.equal(b.strip.length, 3);
  await b.wish('finish the invoice and tidy up', 'tab close Invoice 12 - Shop');
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  const c = await browser(t, [NEWS, LOFI, CATS]);
  assert.match(await c.wish('finish the video and tidy up', 'tab close youtube'), /2 tabs match .youtube.: “Lofi beats - YouTube” and “Cat video - YouTube”; ask which one/);
  assert.equal(c.strip.length, 3);
});

test('several windows: all of them are looked through before one is closed', async () => {
  const strips = { 1: [{ name: 'Invoice May', runtime: 'a', selected: true, x: 1, y: 1 }], 2: [{ name: 'Invoice June', runtime: 'b', selected: true, x: 1, y: 1 }, { name: 'News', runtime: 'c', selected: false, x: 2, y: 1 }] };
  const windows = [{ id: 1, title: 'Invoice May - Google Chrome', exe: 'chrome', front: true }, { id: 2, title: 'Invoice June - Google Chrome', exe: 'chrome' }];
  const gone = [], bob = { input: { listWindows: () => windows, windowInfo: () => ({}) }, uia: { tabs: async (id) => strips[id], closeTab: async (id, _, x) => (gone.push(x.runtime), (strips[id] = strips[id].filter((o) => o.runtime !== x.runtime)), true) }, settings: { get: () => 'never' } };
  const tabs = new SureTabs(bob);
  await assert.rejects(tabs.close({ name: 'invoice' }), { many: true });
  assert.deepEqual((await tabs.close({ name: 'June' })).closed, ['Invoice June']);
  assert.deepEqual(gone, ['b']);
});

test('“close the other tabs” shows a list from the sixth on, and one “undo that” brings all of them back', async (t) => {
  const many = Array.from({ length: 7 }, (_, i) => ({ title: `Page ${i}`, url: `https://example.com/${i}` }));
  const b = await browser(t, many), lists = [];
  b.review = { files: async (rows) => (lists.push(rows.map((r) => r.title)), new Set([0, 1, 2])) };
  assert.equal(await b.desk.others(), 3);
  assert.deepEqual([lists.length, lists[0]?.length], [1, 6]);
  assert.deepEqual(titles(b), ['Page 0', 'Page 4', 'Page 5', 'Page 6']);
  assert.match(await b.says('undo that'), /Those 3 tabs are back/);
  assert.deepEqual(titles(b).sort(), many.map((o) => o.title));
  assert.equal(b.requests.length, 0);
  const few = await browser(t, many.slice(0, 6));
  few.review = { files: async () => assert.fail('five need no list') };
  assert.equal(await few.desk.others(), 5);
});

test('“go to the tab…” with several that fit asks, and the answer goes to that one', async (t) => {
  const b = await browser(t, [NEWS, LOFI, CATS]);
  await assert.rejects(b.desk.go('youtube'), /Which one\?/);
  assert.equal(b.at, 0);
  assert.match(await b.says('the cat video'), /Here is “Cat video - YouTube”/);
  assert.equal(b.tab().title, CATS.title);
  assert.deepEqual([b.strip.length, b.requests.length], [3, 0]);
});

test('a tab is clicked where it is by then, and not where it was before its window came up', async (t) => {
  const b = await browser(t, [NEWS, LOFI, CATS]);
  const { bring } = b.agent;
  b.input.windows = [{ ...b.input.windows[0], front: false }]; // it lies behind when it is read
  b.agent.bring = async (...args) => {
    b.input.windows = [{ ...b.input.windows[0], front: true }];
    b.strip.push(b.strip.shift());
    b.at = 2;
    b.draw();
    return bring.apply(b.agent, args);
  };
  await b.desk.go('lofi beats');
  assert.equal(b.tab().title, LOFI.title);
  assert.deepEqual(b.log.filter((l) => l.startsWith('left ')), [`left ${LOFI.title}`], 'and nothing else is clicked first');
});

test('the tabs of Edge at the side are read as well, and those of a page never count', async (t) => {
  const inPage = { type: 50019, name: 'Invoice details', x: 500, y: 300, w: 120, h: 30, selected: true };
  const b = await browser(t, [{ ...MAIL, boxes: [inPage] }, INVOICE, NEWS], { exe: 'msedge', side: true });
  assert.deepEqual((await b.uia.tabs(1, b.input.windowInfo(1), { identity: true })).map((x) => x.name), ['Inbox', 'Invoice 12 - Shop', 'News']);
  assert.match(await b.says('close the invoice tab'), /Closed “Invoice 12/);
  assert.deepEqual([titles(b), b.at], [['Inbox', 'News'], 0], 'and the page in front stays in front');
  // A site alone has "tabs", but no strip that could be read: nothing is closed by its name.
  const c = await browser(t, [{ ...MAIL, boxes: [inPage] }]);
  c.things = c.things.filter((e) => e.type !== 50019 || e.in);
  assert.deepEqual(await c.uia.tabs(1, c.input.windowInfo(1), { identity: true }), []);
});

test('a tab behind that says more than its title, as when it plays, is still closed by its own button', async (t) => {
  const b = await browser(t, [NEWS, { ...LOFI, say: ' - Audio playing' }, MAIL]);
  await b.says('close the lofi tab');
  b.agent.answer(true); // it plays, so he asks
  for (let i = 0; i < 100 && b.strip.length > 2; i++) await sleep(5);
  await b.idle();
  assert.deepEqual([titles(b), b.tab().title], [['News', 'Inbox'], 'News']);
  assert.ok(!b.log.includes('key ctrl+w'));
});

test('the keys that bring a tab back do so in a job as well, and tell which one came', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  b.show(1);
  await b.says('close this tab');
  assert.match(await b.wish('I need the shop page once more, get it and read it to me', 'key ctrl+shift+t'), /Brought back “Invoice 12 - Shop”/);
  assert.deepEqual([titles(b), b.tab().title], [['Inbox', 'Invoice 12 - Shop', 'News'], INVOICE.title]);
});

test('“switch to the … tab” with several that fit asks as well, and the model is not needed for it', async (t) => {
  const b = await browser(t, [NEWS, { ...LOFI, title: 'Lofi video - YouTube' }, { ...CATS, title: 'Cat video - YouTube' }]);
  assert.match(await b.says('switch to the video tab'), /Two tabs fit “video”: “Lofi video” and “Cat video”\. Which one\?/);
  await b.says('the cat one');
  assert.deepEqual([b.tab().title, b.strip.length, b.requests.length], ['Cat video - YouTube', 3, 0]);
  // With more to do after it the rest must not get lost.
  const more = await browser(t, [NEWS, { ...LOFI, title: 'Lofi video - YouTube' }, { ...CATS, title: 'Cat video - YouTube' }]);
  more.script.push({ text: 'ask Which of the two?\n' });
  await more.says('switch to the video tab and press k');
  assert.deepEqual([more.requests.length, more.at, more.log.includes('key k')], [1, 0, false]);
});

test('“the wrong one”, said right after a tab was closed, brings it back without a question', async (t) => {
  const b = await browser(t, [MAIL, INVOICE, NEWS]);
  await b.says('close the tab with the invoice');
  assert.match(await b.says('no, the wrong one'), /“Invoice 12 - Shop” is back/);
  assert.deepEqual([titles(b).sort(), b.requests.length], [['Inbox', 'Invoice 12 - Shop', 'News'], 0]);
});

test('with everything else he does in the same order, “undo that” still brings back exactly the tab that was closed', async (t) => {
  const all = async (tabs) => {
    const b = await browser(t, tabs);
    b.parts.hand = { latest: () => null, ask: ({ question }) => ({ answer: question }) };
    b.parts.last = require('../src/main/parts/last')({ talk: b.talk, agent: b.agent, input: b.input, parts: b.parts });
    return b;
  };
  const b = await all([MAIL, INVOICE, NEWS]);
  await b.says('close the invoice tab');
  assert.deepEqual(titles(b), ['Inbox', 'News']);
  assert.match(await b.says('undo that'), /Invoice 12.* is back/);
  assert.deepEqual(titles(b), ['Inbox', 'Invoice 12 - Shop', 'News']);

  // Two of one name: he asks, closes the one that is meant, and that one comes back.
  const c = await all([MAIL, { ...NEWS, url: 'https://news.example.com/1' }, { ...NEWS, url: 'https://news.example.com/2' }]);
  assert.match(await c.says('close the news tab'), /Two tabs are called/);
  await c.says('the second');
  assert.deepEqual(c.strip.map((o) => o.url).slice(1), ['https://news.example.com/1']);
  assert.match(await c.says('undo that'), /is back/);
  assert.deepEqual(c.strip.map((o) => o.url).slice(1), ['https://news.example.com/1', 'https://news.example.com/2']);

  // One after the other, the newest first.
  const d = await all([MAIL, INVOICE, NEWS]);
  await d.says('close the invoice tab');
  await d.says('close the news tab');
  assert.match(await d.says('undo that'), /News.* is back/);
  assert.match(await d.says('undo that'), /Invoice 12.* is back/);
  assert.equal(d.strip.length, 3);
});
