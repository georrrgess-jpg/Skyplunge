'use strict';
// "Tell me when this page changes": told once, from what this PC can see for itself, and without the model.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { desk, sleep } = require('./notice-world');
const { asks } = require('../src/main/notice/tell');

const FAST = { soon: 10, first: 30, slowest: 60, sure: 40, typing: 150 };
async function page(t, title, text, { exe = 'chrome', alertTimes = FAST } = {}) {
  const d = await desk(t, { notice: { alertTimes } });
  const texts = { 1: text };
  d.talk.active = true;
  d.world.open(1, title, {}, { exe });
  d.uia.text = async (id) => texts[id] ?? '';
  const ask = async (words) => {
    const s = d.talk.skills.map((x) => x.match(words, { direct: 'typed' })).find((m) => m?.care === 'soon');
    return s ? (await s.run()).answer : null;
  };
  return { ...d, texts, ask, set: (now, name) => ((texts[1] = now), name && d.world.page(1, name)) };
}
const says = (d, re) => d.until(() => d.captions.some((c) => re.test(c)), 2500);

test('a page that changes is told once, also from behind another window, and costs nothing', async (t) => {
  const d = await page(t, 'Orders - Google Chrome', 'Your order\nBeing packed');
  assert.equal(await d.ask('Tell me when this page changes'), 'I’ll tell you when “Orders” changes.');
  assert.equal(await d.ask('What are you watching?'), 'I’m watching “Orders”.');
  d.world.open(2, 'Notes', {}, { exe: 'notepad' });
  await sleep(250);
  assert.deepEqual(d.captions, []);
  d.set('Your order\nBeing packed 3 minutes ago');
  await sleep(250);
  assert.deepEqual(d.captions, [], 'how long ago something was is no news');
  d.set('Your order\nOn its way');
  assert.ok(await says(d, /“Orders” has changed\./), d.captions.join(' | '));
  await sleep(200);
  assert.equal(d.captions.length, 1);
  assert.equal(d.requests.length, 0);
  assert.equal(d.notice.hub.holds, 0, 'and nobody listens any more');
});

test('a page that is empty for a moment has not changed', async (t) => {
  const d = await page(t, 'Orders', 'Being packed');
  await d.ask('watch this page');
  d.set('');
  await sleep(35);
  d.set('Being packed');
  await sleep(300);
  assert.deepEqual(d.captions, []);
});

test('“when it’s finished”: a progress that is over, a program that has said so, an error, a command in the terminal', async (t) => {
  for (const [title, exe, before, after, line] of [
    ['Converting', 'handbrake', 'Encoding\n45 % done', 'Encoding\nQueue empty', /looks finished/],
    ['Backup', 'backup', 'Copying your files', 'Your backup was completed', /looks finished/],
    ['Backup', 'backup', 'Copying your files, 12 %', 'The backup could not be saved. Try again.', /something went wrong/],
    ['Windows PowerShell', 'powershell', 'PS C:\\work> npm run build\nbundling', 'PS C:\\work> npm run build\nbundling\nok\nPS C:\\work>', /has finished/],
  ]) {
    const d = await page(t, title, before, { exe });
    assert.match(await d.ask('let me know when it’s done'), /looks finished/, title);
    await sleep(120);
    assert.deepEqual(d.captions, [], title);
    d.set(after);
    assert.ok(await says(d, line), `${title}: ${d.captions.join(' | ')}`);
  }
});

test('an answer in a chat is told, their own words are not, and elsewhere the sentence is not for him', async (t) => {
  const d = await page(t, 'Dana | Microsoft Teams', 'Dana\nHello', { exe: 'ms-teams' });
  assert.match(await d.ask('tell me when Dana answers'), /something new comes in/);
  d.person.at(300, 300);
  d.set('Dana\nHello\nAre you there?');
  await sleep(130);
  assert.deepEqual(d.captions, [], 'that was their own');
  await sleep(200);
  d.set('Dana\nHello\nAre you there?\nDana is typing');
  await sleep(150);
  assert.deepEqual(d.captions, []);
  d.set('Dana\nHello\nAre you there?\nYes, I am');
  assert.ok(await says(d, /Dana may have answered/), d.captions.join(' | '));
  assert.ok(!d.captions.some((c) => /Yes, I am/.test(c)), 'what it says is not read out');
  const other = await page(t, 'Orders', 'x');
  assert.equal(await other.ask('tell me when Dana answers'), null);
});

test('words that come up, and a window that closes', async (t) => {
  const d = await page(t, 'Application', 'In review');
  assert.equal(await d.ask('tell me when it says In review'), 'It says “In review” already.');
  await d.ask('tell me when it says “Approved”');
  d.set('Approved');
  assert.ok(await says(d, /“Application” says “Approved” now/));
  await d.ask('tell me when this window closes');
  d.world.close(1);
  d.notice.hub.emit('moved', [{ what: 'gone', id: 1 }]);
  assert.ok(await says(d, /“Application” is closed/));
});

test('it ends with “stop watching”, with Bob, and after its time, and never looks into anything private', async (t) => {
  const d = await page(t, 'Orders', 'x');
  await d.ask('watch this page');
  d.talk.onFinal('Stop watching.');
  assert.ok(await says(d, /stopped watching “Orders”/), d.captions.join(' | '));
  d.set('y');
  await sleep(200);
  assert.equal(d.captions.length, 1);
  await d.ask('watch this page');
  d.talk.end();
  assert.equal(d.notice.alerts.all.length, 0);
  const late = await page(t, 'Orders', 'x', { alertTimes: { ...FAST, most: { change: 80 } } });
  await late.ask('watch this page');
  assert.ok(await says(late, /Nothing new in “Orders”/));
  const p = await page(t, 'Database - KeePass', 'secret', { exe: 'keepass' });
  p.uia.text = async () => assert.fail('it was read');
  assert.match(await p.ask('tell me when this changes'), /private/);
});

test('“hold on” leaves the watching alone, and a stop with nothing else going on ends it and says so', async (t) => {
  const d = await page(t, 'Orders', 'x');
  await d.ask('watch this page');
  const hears = (text) => ((d.talk.waitForSpeech = false), d.talk.onFinal(text)); // they have begun to speak anew
  for (const text of ['Hold on.', 'Wait.']) hears(text);
  assert.equal(await d.talk.submit('hold on'), undefined);
  await sleep(100);
  assert.equal(d.notice.alerts.all.length, 1);
  assert.ok(!d.captions.some((c) => /watching/.test(c)), d.captions.join(' | '));
  hears('Stop.');
  assert.ok(await says(d, /stopped watching “Orders”/), d.captions.join(' | '));
  assert.equal(d.notice.alerts.all.length, 0);
  await d.ask('watch this page');
  d.talk.stopEverything(); // Escape twice, or the button
  assert.equal(d.captions.filter((c) => /stopped watching/.test(c)).length, 2);
});

test('a download is told by its folder, whatever is in front', async (t) => {
  const d = await page(t, 'Orders', 'x'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-down-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  d.agent.downloads = () => dir;
  fs.writeFileSync(path.join(dir, 'plan.pdf.crdownload'), 'x');
  assert.equal(await d.ask('tell me when the download is finished'), 'I’ll tell you when the download is ready.');
  await sleep(120);
  assert.deepEqual(d.captions, []);
  fs.renameSync(path.join(dir, 'plan.pdf.crdownload'), path.join(dir, 'plan.pdf'));
  assert.ok(await says(d, /“plan\.pdf” is ready/), d.captions.join(' | '));
});

test('sentences about time, prices, mail and one button are left to those who know them', () => {
  for (const s of ['tell me when it is 5 o’clock', 'tell me when the price drops', 'tell me when the mail from Dana arrives', 'tell me when the meeting starts', 'tell me when the Export button is ready', 'tell me when you are done', 'watch me', 'watch this', 'tell me if it rains', 'let me know when it’s time to go']) assert.equal(asks(s), null, s);
  for (const [s, kind] of [['Let me know when it’s finished.', 'done'], ['bob, tell me when this page changes', 'change'], ['tell me when the upload is done', 'done'], ['ping me when somebody replies', 'answer'], ['tell me when the page has loaded', 'loaded']]) assert.equal(asks(s)?.kind, kind, s);
});

test('“when it’s done” with a job of his going on beside is about that job, and a scheduled task is no alert', async (t) => {
  const d = await page(t, 'Converting', 'Encoding\n45 % done');
  d.talk.jobs.asides.push({ id: 'x', state: 'background', title: 'Research' });
  assert.equal(d.notice.alerts.match('tell me when it’s done'), null);
  d.talk.jobs.asides.length = 0;
  assert.ok(d.notice.alerts.match('tell me when it’s done'));
  d.talk.by = 'task-1';
  assert.equal(await d.ask('watch this page and tell me if it changes'), null);
});

test('asked while he waits for a step of theirs, he keeps an eye on the window as well, and his work is not asked about it', async (t) => {
  const d = await page(t, 'Sign in - Example', 'Password');
  d.script.push({ text: 'say Please sign in, then I’ll go on.\nwatch\n' }, { text: 'done Then I’ll leave it at that.\n' });
  d.agent.send('read my mail');
  assert.ok(await d.until(() => d.agent.watching, 3000));
  const calls = d.requests.length;
  await d.talk.submit('tell me when this window closes');
  assert.ok(await says(d, /^I’ll tell you when “Sign in - Example” closes\.$/), d.captions.join(' | '));
  assert.deepEqual([d.requests.length, d.agent.watching], [calls, true]);
  d.world.close(1);
  assert.ok(await says(d, /“Sign in - Example” is closed\./), d.captions.join(' | '));
  await d.idle();
});
