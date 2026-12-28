'use strict';
// The page "Your photos" in Chromium, with the real part and its real processes behind it: the wall, the words that
// change it, one large photo, albums, doubles, the switch and the way out. Pictures of it: BOB_PHOTOS_SHOTS=folder.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { open, until, tool } = require('./photos-home');
const { faint, look, nameless, settle } = require('./access-checks');

const skip = tool ? false : 'Playwright is not here';
const SHOTS = process.env.BOB_PHOTOS_SHOTS;
/** What holds for every state and size: names, sizes, nothing cut off or wider than its place, writing that can be read. */
async function clean(r, name) {
  const { p } = r;
  await r.still();
  await settle(p);
  assert.deepEqual(r.errors, [], name);
  assert.deepEqual((await nameless(p)).bad, [], `${name}: without a name`);
  assert.doesNotMatch(await p.locator('#page').innerText(), /\b(?:undefined|null|NaN|\[object)\b/, name);
  const seen = await p.evaluate(look);
  assert.ok(seen.wide <= 1, `${name}: ${seen.wide} px wider than the window`);
  assert.deepEqual([seen.cut.filter((s) => !/^Pictures \/ IMG_/.test(s)), seen.small], [[], []], `${name}: cut off, or too small to press`);
  r.reader ||= await p.context().browser().newPage();
  // Words on a photo have a dark ground of their own; the shade of the invented photo below them is not what is measured here.
  const over = await p.evaluate(() => [...document.querySelectorAll('.ph-tile, .ph-one, .ph-art')].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.right, b.bottom]; }));
  const read = seen.words.filter((w) => !over.some(([x, y, r, b]) => w.x >= x - 1 && w.x + w.w <= r + 1 && w.y >= y - 1 && w.y + w.h <= b + 1));
  assert.deepEqual(await faint(p, r.reader, read, 4.5), [], `${name}: hard to read`);
  if (SHOTS) await r.shot(path.join(SHOTS, `${name.replace(/\W+/g, '-')}.png`));
}
const title = (r) => r.p.locator('.ph-name').textContent();

test('before it is set up the page says what it is and how large the download is, and starts nothing by itself', { skip }, async (t) => {
  const asked = [], r = await open(t, { on: false, has: false, seen: false, photos: { fetch: async (url) => { asked.push(url); throw new Error('no net'); } } }), { p } = r;
  await clean(r, 'before');
  assert.match(await p.locator('.ph-intro').innerText(), /179 MB/);
  assert.deepEqual([asked, r.set.photoSearch, r.photos.worker.child], [[], false, null]);
  assert.equal(await r.say('show me my photos from Italy'), null, 'switched off, it takes no sentence');
  await p.getByRole('button', { name: 'Download, 179 MB' }).click();
  assert.ok(await until(() => asked.length));
  await p.getByText('Check your connection').waitFor();
  assert.equal(r.set.photoSearch, true);
  await clean(r, 'download failed');
});

test('the wall: twelve with the best in front, and one sentence after the other changes it', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await clean(r, 'newest');
  assert.equal(await title(r), 'Your newest photos');
  assert.equal(await p.locator('.ph-tile').count(), 12);
  const sizes = await p.locator('.ph-tile').evaluateAll((l) => l.map((x) => x.offsetWidth * x.offsetHeight));
  assert.equal(Math.max(...sizes), sizes[0], 'the best one is the largest');
  await p.getByRole('button', { name: 'Show twelve more' }).click();
  await until(async () => (await p.locator('.ph-tile').count()) > 12);
  assert.match(await r.say('show me my photos from Italy'), /photos from Italy, the finest in front/);
  assert.equal(await title(r), 'Italy');
  assert.match(await r.say('without people'), /from Italy, without people|no photos from Italy/i);
  await r.say('go back');
  assert.equal(await title(r), 'Italy');
  await p.getByRole('textbox', { name: 'Change what is shown' }).fill('only from 2022');
  await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Take out: 2022' }).waitFor();
  assert.ok((await p.locator('.ph-tile').count()) >= 1);
  await p.getByRole('button', { name: 'Take out: 2022' }).click();
  await until(async () => !(await p.getByRole('button', { name: 'Take out: 2022' }).count()));
  assert.match(await r.say('only from Japan'), /None of your photos says it was taken in Japan/);
  await clean(r, 'nothing from there');
  await p.getByRole('searchbox', { name: 'What are you looking for?' }).fill('a violet hill');
  await p.keyboard.press('Enter');
  await until(async () => (await title(r)) === 'A violet hill');
  await p.getByRole('button', { name: 'Back to what was here before' }).click();
  await until(async () => (await title(r)) === 'Japan');
  assert.deepEqual(r.state.hidden, true, 'his own look at the screen leaves the photos out');
  // The page once more: the new one comes before the old one goes, which must not uncover it.
  const { photos } = r.pages, old = await photos.enter(), now = await photos.enter();
  await photos.leave(old);
  assert.equal(r.state.hidden, true);
  await photos.leave(now);
  assert.equal(r.state.hidden, false);
});

test('with the keyboard: arrows, Enter, Space, and one large photo with its facts and its acts', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await r.still();
  await p.locator('.ph-open').first().focus();
  await p.keyboard.press('ArrowRight');
  assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /^Photo 2: /);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Home');
  await p.keyboard.press('Space');
  assert.match(await p.locator('.ph-tray').innerText(), /1 photo chosen/);
  await clean(r, 'chosen');
  await p.keyboard.press('Enter');
  const light = p.locator('.ph-light');
  await light.waitFor();
  assert.match(await light.innerText(), /Florence, Italy[\s\S]*1 of 12/);
  await p.keyboard.press('ArrowRight');
  assert.match(await light.innerText(), /2 of 12/);
  await p.waitForTimeout(900);
  assert.deepEqual((await nameless(p)).bad, []);
  if (SHOTS) await r.shot(path.join(SHOTS, 'large.png'));
  await light.getByRole('button', { name: 'Show in folder' }).click();
  assert.ok(await until(() => r.state.opened.some((x) => /^in .*\.jpg$/.test(x))));
  await light.getByRole('button', { name: 'More like this one' }).click();
  await until(async () => (await title(r)) === 'More like this one');
  assert.equal(await light.count(), 0);
  await r.say('open the second one');
  await light.waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await light.count(), 0);
});

test('nearly the same: he shows which stay, one of each group always does, and only a yes moves the others', { skip }, async (t) => {
  const r = await open(t), { p } = r, files = () => fs.readdirSync(r.pictures).filter((f) => /jpg$/.test(f)).length, had = files();
  assert.match(await r.say('which of my photos are nearly the same?'), /nearly the same as another one/);
  await clean(r, 'nearly the same');
  await p.locator('.ph-one.keep').first().click();
  await p.getByText('One of each group stays').waitFor();
  const wall = () => r.part.wall(), going = () => wall().groups.reduce((n, g) => n + g.ids.length - g.keep.length, 0);
  await p.locator('.ph-one:not(.keep)').first().click();
  await until(() => wall().groups.some((g) => g.keep.length === 2));
  const n = going();
  await p.getByRole('button', { name: `Put ${n} in the Recycle Bin` }).click();
  await p.locator('dialog.dialog').waitFor();
  if (SHOTS) await p.waitForTimeout(500), await r.shot(path.join(SHOTS, 'bin.png'));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  assert.equal(files(), had, 'no yes, nothing moved');
  r.state.yes = false;
  assert.match(await r.say('put the doubles in the recycle bin'), /left them all/);
  assert.deepEqual([files(), r.state.asked.length], [had, 1]);
  assert.match(r.state.asked[0], /Recycle Bin\?/);
  r.state.yes = true;
  assert.match(await r.say('put the doubles in the recycle bin'), /in the Recycle Bin/);
  assert.equal(files(), had - n);
  assert.equal(fs.readdirSync(r.bins).length, n);
});

test('an album holds all that the line on the wall promises, and what is left out is said', { skip }, async (t) => {
  const r = await open(t), { part, say } = r, inside = (name) => fs.readdirSync(path.join(r.pictures, 'Albums from Bob', name)).length;
  assert.match(await say('show me my photos from Italy'), /^9 photos from Italy/);
  assert.ok(part.wall().photos.length < 9, 'some of them are nearly the same and share a place');
  assert.match(await say('make an album of these'), /with 9 photos/);
  assert.equal(inside('Italy'), 9);
  // “With people” wants people, and only after “without people” does it mean that they are fine again.
  await say('with people');
  assert.equal(part.wall().q.people, 'some');
  await say('without people');
  await say('with people');
  assert.equal(part.wall().q.people, '');
  assert.match(await say('when was the second one taken'), /^On \w+day, \w+ \d+, 20\d\d, in /);
  assert.match(await say('show me my photos from before my trip to Italy'), /I don’t know when “before my trip to Italy” is/);
  await say('make an album of my photos of mountains');
  const { photos, ids, left } = part.wall(), n = ids.length - photos.length;
  assert.equal(left?.ids.length || 0, n);
  if (n) { await say('add them too'); assert.equal(inside('Mountains'), ids.length); }
});

test('an album is a folder of copies, and is not looked through itself', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await r.say('show me my photos from Italy');
  const n = r.part.wall().all;
  await p.getByRole('button', { name: 'Make an album' }).click();
  assert.match(await p.locator('dialog.dialog').innerText(), new RegExp(`these ${n} photos`));
  assert.equal(await p.locator('dialog.dialog input').inputValue(), 'Italy');
  await p.locator('dialog.dialog input').fill('Our: Italy/days');
  if (SHOTS) await p.waitForTimeout(500), await r.shot(path.join(SHOTS, 'album.png'));
  await p.keyboard.press('Enter');
  await p.getByText('is ready, with').waitFor();
  const at = path.join(r.pictures, 'Albums from Bob', 'Our Italy days');
  assert.equal(fs.readdirSync(at).length, n);
  await p.getByText('Albums I made').waitFor();
  await r.photos.look({ quick: true });
  assert.equal(r.photos.at.numbers.photos, 24, 'the copies are not counted');
  assert.match(await r.say('make an album of these called Best of all'), /“Best of all” is ready/);
});

test('one press deletes all of it, and the photos stay', { skip }, async (t) => {
  const r = await open(t), { p } = r;
  await p.getByText('Folders and what I keep').click();
  await clean(r, 'folders');
  const kept = r.photos.file;
  assert.ok(fs.existsSync(kept));
  await p.getByRole('button', { name: 'Switch off' }).first().click();
  await p.getByRole('button', { name: 'Keep it' }).waitFor();
  await p.getByRole('button', { name: 'Switch off' }).first().click();
  await p.getByRole('button', { name: 'Switch it on' }).waitFor();
  await until(() => !fs.existsSync(kept));
  assert.ok(fs.existsSync(r.photos.models.dir), 'the download stays');
  await p.getByRole('button', { name: 'Delete all of it' }).click();
  await p.getByRole('button', { name: 'Delete', exact: true }).click();
  await p.getByText('All of it is deleted').waitFor();
  assert.deepEqual([r.set.photoSearch, r.set.photoFaces, fs.existsSync(r.photos.file)], [false, false, false]);
  assert.deepEqual(fs.readdirSync(r.photos.dir), ['photos.json']);
  assert.equal(fs.readdirSync(r.pictures).filter((f) => /jpg$/.test(f)).length, 24);
});

for (const [name, o] of [['light', { theme: 'light' }], ['460 px', { width: 460, height: 820 }], ['460 px light, large words', { width: 460, height: 820, theme: 'light', ease: { textSize: 150 } }], ['wide', { width: 1720, height: 1000 }], ['high contrast, no motion', { ease: { contrast: 'high', motion: 'less' } }]]) {
  test(`every state in ${name}`, { skip }, async (t) => {
    const r = await open(t, o);
    await clean(r, `${name}: wall`);
    await r.say('which of my photos are nearly the same?');
    await clean(r, `${name}: nearly the same`);
    const e = await open(t, { ...o, on: false, has: false, seen: false });
    await clean(e, `${name}: before`);
    e.set.photoSearch = true, e.photos.note({ doing: 'loading', part: 0.43 });
    await e.p.waitForTimeout(400);
    await clean(e, `${name}: download`);
  });
}

test('while he works the page counts along, and nothing is there yet', { skip }, async (t) => {
  const r = await open(t, { seen: false }), { p } = r;
  await clean(r, 'nothing yet');
  await r.photos.look({ quick: true });
  await p.getByText('There are 24 photos in your folders').waitFor();
  const numbers = { ...r.photos.at.numbers, photos: 4000, ready: 1200, waiting: 2800, cloud: 12, format: 3, failed: 1 };
  r.photos.ask = async () => numbers;
  r.photos.hurried = true, r.photos.note({ doing: 'seeing', done: 10, total: 2810, numbers });
  await p.getByText('Going through your photos, 1,200 of 4,000').waitFor();
  await p.waitForTimeout(500);
  if (SHOTS) await r.shot(path.join(SHOTS, 'working.png'));
});
