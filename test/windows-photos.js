'use strict';
// Photo search on a real Windows PC, with the real download and the real networks: it looks through a folder of drawn
// photos with invented dates and places, finds them by a sentence, makes an album, moves doubles into the real Recycle
// Bin after a yes, stops when somebody comes back, and leaves nothing behind when it is switched off.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { nativeImage } = require('electron');
const { withFacts } = require('./photos-facts');

const OUT = path.join(__dirname, '..', 'test-output');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`);
  return !!ok;
};
/** Drawn dot by dot, with the grain of a camera: @param dot (x, y from 0 to 1) => [r, g, b] */
function draw(file, dot, facts, [w, h] = [900, 600]) {
  const b = Buffer.alloc(w * h * 4), put = (i, v) => (b[i] = Math.max(0, Math.min(255, v)));
  let luck = 7;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const [r, g, bl] = dot(x / w, y / h);
    luck = (luck * 16807) % 2147483647;
    const grain = (luck % 19) - 9;
    put(i, bl + grain), put(i + 1, g + grain), put(i + 2, r + grain), put(i + 3, 255);
  }
  fs.writeFileSync(file, withFacts(nativeImage.createFromBitmap(b, { width: w, height: h }).toJPEG(92), facts));
}
const round = (x, y, cx, cy, r) => Math.hypot((x - cx) * 1.5, y - cy) < r;
const DRAWN = {
  'circle.jpg': [(x, y) => (round(x, y, 0.5, 0.5, 0.3) ? [220, 20, 30] : [250, 250, 250]), { when: '2019:07:14 10:00:00', lat: 43.7696, lon: 11.2558 }],
  'sunset.jpg': [(x, y) => (round(x, y, 0.5, 0.55, 0.12) ? [255, 240, 170] : y < 0.62 ? [255 - 60 * y, 90 + 120 * y, 60 + 40 * (1 - y)] : [30 + 60 * (1 - y), 40, 90]), { when: '2021:08:02 20:10:00', lat: 41.9028, lon: 12.4964 }],
  'field.jpg': [(x, y) => (y < 0.5 ? [90, 160 + 60 * y, 240] : [40, 150 - 60 * (y - 0.5), 40]), { when: '2022:05:20 12:00:00', lat: 48.8566, lon: 2.3522 }],
  'stripes.jpg': [(x) => (Math.floor(x * 12) % 2 ? [15, 15, 15] : [245, 245, 245]), { when: '2023:02:01 09:00:00' }],
  'chess.jpg': [(x, y) => ((Math.floor(x * 8) + Math.floor(y * 8)) % 2 ? [240, 220, 180] : [110, 60, 30]), { when: '2023:03:03 09:00:00' }],
  'night.jpg': [(x, y) => (round(x, y, 0.72, 0.28, 0.1) ? [250, 250, 225] : [6, 8, 30 + 20 * y]), { when: '2024:01:10 23:00:00', lat: 51.5072, lon: -0.1276 }],
};

module.exports = async ({ app, home, agent, talk, parts, settings }) => {
  fs.mkdirSync(OUT, { recursive: true });
  const watchdog = setTimeout(() => (console.log('FAIL  timed out'), app.exit(1)), 200000), errors = [], captions = [], asked = [];
  const until = async (what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const got = await what(); if (got) return got; } return null; };
  talk.on('caption', (c) => c.text && c.kind !== 'user' && captions.push(c.text));
  process.on('unhandledRejection', (e) => errors.push(e?.stack || String(e)));
  // In their own Pictures, since the Recycle Bin and albums are only for the user's own folders.
  const own = app.getPath('pictures'), pictures = path.join(own, `Bob test ${Date.now()}`), { photos, skill } = parts.photos;
  let away = 0;
  try {
    settings.set({ onboarded: true, check: 'off', learning: false, budget: 50, approval: 'risky', voice: 'off' });
    fs.mkdirSync(pictures, { recursive: true });
    app.setPath('pictures', pictures);
    photos.usual = () => [pictures];
    photos.idle = () => away;
    photos.plugged = () => true;
    photos.may = () => true;
    for (const [name, [dot, facts]] of Object.entries(DRAWN)) draw(path.join(pictures, name), dot, facts);
    draw(path.join(pictures, 'circle small.jpg'), DRAWN['circle.jpg'][0], DRAWN['circle.jpg'][1], [600, 400]);
    fs.writeFileSync(path.join(pictures, 'broken.jpg'), Buffer.alloc(20000, 7));
    const all = Object.keys(DRAWN).length + 2, say = async (text) => { const got = skill.match(text, {}); return got ? (await got.run())?.answer || '' : 'not understood'; };

    check('it is off until they switch it on', !parts.photos.status().on && !fs.existsSync(photos.file) && !photos.worker.child);
    if (!photos.has) check('a word says how large the download is, and starts none', /179 MB/.test(await say('turn on photo search')) && !photos.loading, captions.at(-1));
    let t = Date.now();
    settings.set({ photoSearch: true });
    await photos.fetchModels('photos');
    if (!check('the download is there and ready', photos.has, `${Date.now() - t} ms, ${photos.at.issue}`)) throw new Error('without the download there is nothing to test');

    await sleep(300);
    check('while they are at the PC it waits', !photos.going && !photos.at.numbers?.ready, JSON.stringify(photos.at));
    away = 999;
    photos.tick();
    await until(() => photos.at.numbers?.ready >= 1, 60000);
    const pid = photos.eyes.child?.pid;
    check('it looks in a process of its own, with the lowest priority', pid && pid !== process.pid && os.getPriority(pid) >= os.constants.priority.PRIORITY_LOW, pid && os.getPriority(pid));
    away = 0;
    t = Date.now();
    await photos.going;
    const had = photos.at.numbers.ready;
    check('they come back, and it stops', Date.now() - t < 2500 && !photos.eyes.child, `${Date.now() - t} ms, with ${had} done`);
    away = 999;
    photos.tick();
    await photos.going;
    const n = await photos.ask('numbers');
    check('all of them are seen, and the broken one is only left out', n.photos === all && n.ready === all - 1 && n.failed === 1, JSON.stringify(n));

    home.open('photos');
    await until(() => home.window()?.isVisible(), 8000);
    for (const [said, file] of [['find my pictures of a red circle', 'circle.jpg'], ['show me my photos of a sunset', 'sunset.jpg'], ['my photos of a chess board', 'chess.jpg'], ['my photos of the moon at night', 'night.jpg']]) {
      t = performance.now();
      const line = await say(said), first = parts.photos.wall()?.photos[0]?.name;
      check(`“${said}”`, first === file || (file === 'circle.jpg' && first === 'circle small.jpg'), `${first}, ${Math.round(performance.now() - t)} ms, ${line}`);
    }
    const took = [];
    for (const s of ['stripes', 'a green field', 'a white moon', 'a ball', 'the evening sky']) { t = performance.now(); await say(`show me my photos of ${s}`); took.push(performance.now() - t); }
    check('an answer takes less than half a second', took.sort((a, b) => a - b)[2] < 500, took.map(Math.round).join(', '));
    const names = () => parts.photos.wall().photos.map((p) => p.name).sort().join(', ');
    const italy = await say('show me my photos from Italy');
    check('by place', names() === 'circle.jpg, sunset.jpg', `${names()}: ${italy}`);
    await say('only from 2021');
    check('...and then by time', names() === 'sunset.jpg', names());
    await say('go back');
    check('...and back', names() === 'circle.jpg, sunset.jpg', names());
    await sleep(1500);
    fs.writeFileSync(path.join(OUT, 'photos.png'), (await home.window().webContents.capturePage()).toPNG());

    const made = await say('make an album of these called Two of Italy'), album = path.join(pictures, 'Albums from Bob', 'Two of Italy');
    check('the album is a folder with copies', fs.existsSync(album) && fs.readdirSync(album).filter((f) => /jpg$/.test(f)).length === 3 && fs.existsSync(path.join(pictures, 'sunset.jpg')), made);

    const same = await say('which of my photos are nearly the same?');
    check('the small copy is found', parts.photos.wall().groups?.length === 1, same);
    let yes = false;
    talk.on('approval', (a) => a && (asked.push(a.question), setTimeout(() => agent.answer(yes), 150)));
    const no = await say('put the doubles in the recycle bin');
    check('a no leaves them all', asked.length === 1 && fs.existsSync(path.join(pictures, 'circle small.jpg')), `${asked[0]} / ${no}`);
    yes = true;
    const gone = await say('put the doubles in the recycle bin');
    check('a yes moves the smaller one, and only that', !fs.existsSync(path.join(pictures, 'circle small.jpg')) && fs.existsSync(path.join(pictures, 'circle.jpg')), gone);

    check('the look at the screen leaves the photos out', process.platform !== 'win32' || home.window().isContentProtected?.() !== false);
    const off = await say('delete everything you know about my photos');
    check('one word and a yes delete all of it', !fs.existsSync(photos.file) && !fs.existsSync(photos.models.dir) && settings.get('photoSearch') === false, `${off} ${fs.readdirSync(photos.dir).join(', ')}`);
    check('...and none of the photos', Object.keys(DRAWN).every((f) => fs.existsSync(path.join(pictures, f))));
    check('no process is left', !photos.worker.child && !photos.eyes.child);
  } catch (e) {
    errors.push(e.stack);
  }
  check('no unexpected errors', !errors.length, errors.join('\n'));
  clearTimeout(watchdog);
  app.setPath('pictures', own);
  fs.rmSync(pictures, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(`${results.filter((x) => !x).length} of ${results.length} failed`);
  app.exit(results.every(Boolean) ? 0 : 1);
};
