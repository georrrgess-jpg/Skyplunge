'use strict';
// How often the model has to be asked for the same work, screen by screen as
// before, and with whole routes and repetitions. Both ways have to end with the
// same result on the pretend computer. The screen by screen way is written as
// tightly as its rule allowed: everything in view goes into one call.
// Run with --test-reporter=spec to see the table.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { world } = require('./world');

const FILES = Array.from({ length: 12 }, (_, i) => `scan ${String(i + 1).padStart(2, '0')}`);
const MAILS = 8;
const CITIES = ['Lisbon', 'Porto', 'Faro', 'Braga'];

const JOBS = {
  'search a site, past a cookie banner': {
    ask: 'search the video site for lofi and play the first one',
    screens: {
      desk: { title: 'Desktop', exe: 'explorer' },
      banner: { title: 'lofi - Tube - Google Chrome', url: 'tube.com', words: 'Before you continue', buttons: { 'Reject all': 'results' } },
      results: { title: 'lofi - Tube - Google Chrome', words: 'Results', buttons: { 'lofi hip hop radio': 'video' } },
      video: { title: 'lofi hip hop radio - Tube - Google Chrome', words: 'Subscribe' },
    },
    before: ['open tube.com/results?q=lofi', 'press Reject all', 'press lofi hip hop radio', 'done Enjoy the music.'],
    now: ['open tube.com/results?q=lofi\nif Reject all: press Reject all\nexpect Results\npress lofi hip hop radio\nexpect Subscribe\ndone Enjoy the music.'],
    result: (w) => w.at,
    want: 'video',
  },
  'fill in a form of three pages': {
    ask: 'fill in the visitor form, stop before sending it',
    screens: {
      desk: { title: 'Desktop', exe: 'explorer' },
      one: { title: 'Visitor form - Google Chrome', url: 'forms.com/visit', words: 'Page 1 of 3', buttons: { Continue: 'two' } },
      two: { title: 'Visitor form - Google Chrome', words: 'Page 2 of 3', buttons: { Continue: 'three' } },
      three: { title: 'Visitor form - Google Chrome', words: 'Page 3 of 3', buttons: { Submit: 'sent' } },
      sent: { title: 'Thank you' },
    },
    before: ['open forms.com/visit', 'key tab\ntype Ana Lopes\npress Continue', 'key tab\ntype Tuesday 10:00\npress Continue', 'key tab\ntype Parking please', 'done It is filled in, ready for you to send.'],
    now: ['open forms.com/visit\nexpect Page 1\nkey tab\ntype Ana Lopes\npress Continue\nexpect Page 2\nkey tab\ntype Tuesday 10:00\npress Continue\nexpect Page 3\nkey tab\ntype Parking please', 'done It is filled in, ready for you to send.'],
    result: (w) => [w.at, ...w.typed].join(' / '),
    want: 'three / Ana Lopes / Tuesday 10:00 / Parking please',
  },
  'rename 12 files': {
    ask: 'rename these scans to invoice 01, 02 and so on',
    screens: () => {
      const s = { dialog: { title: 'Files - Google Chrome', words: 'Rename to', buttons: { OK: (w) => { w.screens.list.buttons = Object.fromEntries(Object.entries(w.screens.list.buttons).map(([n, go]) => [n === w.file ? w.typed.at(-1) : n, go])); w.go('list'); } } } };
      const pick = (n) => (w) => { w.file = n; w.screens.list.keys = { f2: 'dialog' }; };
      s.list = { title: 'Files - Google Chrome', words: 'My files', buttons: Object.fromEntries(FILES.map((n) => [n, pick(n)])) };
      return s;
    },
    start: 'list',
    before: [...FILES.map((f, i) => `${i ? `type ${FILES[i - 1].replace('scan', 'invoice')}\npress OK\n` : ''}press ${f}\nkey f2`), `type ${FILES.at(-1).replace('scan', 'invoice')}\npress OK`, 'done All twelve are renamed.'],
    now: [`each ${FILES.map((f) => `${f} ; ${f.replace('scan', 'invoice')}`).join(' | ')}\npress {1}\nkey f2\nexpect Rename to\ntype {2}\npress OK\nexpect My files\nend`, 'done All twelve are renamed.'],
    result: (w) => Object.keys(w.screens.list.buttons).join(', '),
    want: FILES.map((f) => f.replace('scan', 'invoice')).join(', '),
  },
  'archive 8 mails through a menu': {
    ask: 'archive the eight newsletters',
    screens: {
      list: { title: 'Newsletters - Mail - Google Chrome', words: '8 left', buttons: { 'More options': 'menu' } },
      menu: { title: 'Newsletters - Mail - Google Chrome', words: 'Mark as read', buttons: { Archive: (w) => { w.left = (w.left ?? MAILS) - 1; w.screens.list.words = `${w.left} left`; w.go('list'); } } },
    },
    start: 'list',
    before: [...Array.from({ length: MAILS }, () => ['press More options', 'press Archive']).flat(), 'done The newsletters are archived.'],
    now: [`repeat ${MAILS}\npress More options\nexpect Archive\npress Archive\nexpect left\nend`, 'done The newsletters are archived.'],
    result: (w) => w.left,
    want: 0,
  },
  'four look-ups into a sheet': {
    ask: 'put the weather of four cities into my sheet',
    screens: {
      desk: { title: 'Desktop', exe: 'explorer' },
      ...Object.fromEntries(CITIES.map((c, i) => [c, { title: `${c} weather - Google Chrome`, url: `weather.com/${c}`, words: `${c} now ${20 + i} degrees` }])),
      sheet: { title: 'Trip - Google Sheets - Google Chrome', url: 'sheets.google.com', words: 'Trip', buttons: { Trip: () => {} } },
    },
    aside: [CITIES.map((c, i) => `${c}: ${20 + i}`).join(', ')],
    before: [...CITIES.map((c) => `open weather.com/${c}\n`), `note Lisbon 20, Porto 21, Faro 22, Braga 23\nopen sheets.google.com`, 'key ctrl+home\ntype Lisbon 20, Porto 21, Faro 22, Braga 23', 'done It is all in your sheet.'],
    now: [`aside Weather: the weather now in ${CITIES.join(', ')}\nopen sheets.google.com\nexpect Trip\nkey ctrl+home\ngather`, 'type Lisbon 20, Porto 21, Faro 22, Braga 23', 'done It is all in your sheet.'],
    result: (w) => `${w.at} ${w.typed.at(-1)}`,
    want: 'sheet Lisbon 20, Porto 21, Faro 22, Braga 23',
  },
};

// Tokens as in the notes on prices: 3,100 of prompt, 1,104 for a picture, 150 of text a turn.
// Terra in the fast tier: in 2, cached 0.10, written 2.50, out 10 dollars a million.
const cost = (replies) => {
  let before = 0, usd = 0;
  replies.forEach((text, i) => {
    const fresh = (i ? 0 : 3100) + 1104 + 150, out = 40 + text.length / 3.6;
    usd += (before * 0.1 + fresh * 2.5 + out * 10) / 1e6;
    before += fresh + out;
  });
  return usd;
};

const play = async (t, job, replies) => {
  const r = rig(t, { budget: 5 });
  await r.talk.start();
  const screens = typeof job.screens === 'function' ? job.screens() : structuredCloneish(job.screens);
  const w = world(r, screens, { start: job.start || 'desk', ms: 15 });
  r.screen.settle = () => sleep(30); // until the new screen is there, as on the real one
  if (job.aside) r.chats.push(...job.aside);
  r.script.push(...replies.map((text) => ({ text: `${text}\n` })));
  const t0 = Date.now();
  r.talk.submit(job.ask);
  for (let i = 0; i < 2000 && (r.agent.running || !i); i++) await sleep(5);
  assert.ok(!r.agent.running, 'finished');
  await sleep(30);
  assert.deepEqual(job.result(w), job.want, `after ${r.requests.length} turns: ${r.lastText().slice(0, 900)}`);
  assert.equal(r.script.length, 0, 'every reply was asked for');
  return { turns: r.requests.length, ms: Date.now() - t0 };
};
// Screens hold functions, so only their own layer is copied.
const structuredCloneish = (screens) => Object.fromEntries(Object.entries(screens).map(([k, s]) => [k, { ...s }]));

test('the same work with fewer turns', async (t) => {
  let a = 0, b = 0, usdA = 0, usdB = 0;
  for (const [name, job] of Object.entries(JOBS)) {
    const { turns: before, ms: m1 } = await play(t, job, job.before), { turns: now, ms: m2 } = await play(t, job, job.now);
    const [x, y] = [cost(job.before), cost(job.now) + (job.aside ? 0.012 : 0)]; // a search is a cent
    a += before; b += now; usdA += x; usdB += y;
    t.diagnostic(`${name}: ${before} turns, now ${now} (${m1} and ${m2} ms on this machine); about $${x.toFixed(3)}, now $${y.toFixed(3)}`);
    assert.ok(now <= 3 && now < before, name);
  }
  t.diagnostic(`all: ${a} turns, now ${b}; about $${usdA.toFixed(3)}, now $${usdB.toFixed(3)}`);
  assert.ok(b <= a / 3, `${a} to ${b}`);
});
