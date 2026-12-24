'use strict';
// What has gone well through the model once and only goes somewhere is instant from the second time on.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { Routines, Trail } = require('../src/main/routines');

async function ready(t) {
  const b = rig(t);
  await b.talk.start();
  const titles = { 'calendar.google.com': 'Google Calendar - Week of 4 May', 'drive.google.com': 'My Drive - Google Drive' };
  const { push } = b.log;
  b.log.push = (...a) => {
    const site = Object.keys(titles).find((s) => String(a[0]).includes(s));
    if (site) setTimeout(() => (b.input.windows = [{ id: 1, title: `${titles[site]} - Google Chrome`, exe: 'chrome', front: true }]), 3);
    return push.apply(b.log, a);
  };
  b.ask = async (text) => {
    b.input.windows = [{ id: 1, title: 'New Tab - Google Chrome', exe: 'chrome', front: true }];
    await b.talk.submit(text);
    await sleep(5);
    await b.idle();
  };
  return b;
}

test('the second time the same page is asked for, no model is needed', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'open calendar.google.com\nexpect calendar\ndone Here it is.\n' });
  await b.ask('Could you bring up my calendar page for the week');
  assert.equal(b.requests.length, 1);
  await b.ask('Bring up my calendar page for the week, please.');
  assert.equal(b.requests.length, 1);
  assert.equal(b.log.filter((l) => /calendar\.google/.test(l)).length, 2);
});

test('“no, the other one” means it was wrong, and it is not done again', async (t) => {
  const b = await ready(t);
  b.script.push({ text: 'open calendar.google.com\nexpect calendar\ndone Here it is.\n' });
  await b.ask('Bring up my calendar page for the week');
  await b.ask('No, I meant the one from work.');
  const n = b.requests.length;
  await b.ask('Bring up my calendar page for the week');
  assert.equal(b.requests.length, n + 1);
});

test('only going somewhere is trusted after one time; pressing and typing still have to prove themselves', () => {
  const learn = (lines, text = 'open my drive and make a new folder') => {
    const r = new Routines(), trail = new Trail();
    for (const l of lines) trail.add({ op: l.split(' ')[0] }, l);
    r.learn({ text, trail, title: 'My Drive - Google Drive', from: 'App' });
    return r;
  };
  assert.ok(learn(['open drive.google.com'], 'bring up my drive page').ready('bring up my drive page', { title: 'App' }));
  assert.equal(learn(['open drive.google.com', 'press New folder']).ready('open my drive and make a new folder', { title: 'App' }), null);
  assert.equal(learn(['press New folder'], 'add a new folder in my drive').list.length, 0, 'one press tells too little');
  assert.equal(learn(['open secret-site.example.com/x91'], 'bring up my drive page').list.length, 0, 'an address nobody said is not kept');
  // What changes from day to day is never gone by itself.
  assert.equal(learn(['open drive.google.com'], 'open the latest file on my drive').ready('open the latest file on my drive', { title: 'App' }), null);
});

test('a way through menus and pages to a place is trusted after one time too, and what does something on the way is not', () => {
  const ask = 'go to the privacy page in my settings', learn = (lines, title = 'Privacy settings - Google Chrome') => {
    const r = new Routines(), trail = new Trail();
    for (const l of lines) trail.add({ op: l.split(' ')[0] }, l);
    r.learn({ text: ask, trail, title, from: 'App' });
    return r;
  };
  const way = ['open settings', 'press Privacy', 'expect Privacy'];
  assert.ok(learn(way).ready(ask, { title: 'App' }));
  for (const other of ['take me to the privacy page in my settings', 'Open the privacy page in my settings, please.', 'pull up the privacy page in my settings']) assert.ok(learn(way).ready(other, { title: 'App' }), other);
  for (const does of ['press Archive', 'press Turn off', 'press Next', 'press Report', 'key delete', 'key ctrl+w', 'tab close', 'type privacy']) assert.equal(learn(['open settings', does, 'press Privacy']).ready(ask, { title: 'App' }), null, does);
  assert.equal(learn(way, 'App').ready(ask, { title: 'App' }), null, 'nothing shows that it got there');
});
