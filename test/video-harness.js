'use strict';
// Runs in Electron, started by video-pages.test.js: the real part in the page (src/main/video/in-page.js) in Bob's own
// browser and in the hidden window for files, on the pages of video-world.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { app, nativeImage } = require('electron');
const { start, CUES, CHAPTERS, LENGTH, CLIP, vtt } = require('./video-world');

const out = process.env.WEB_OUT, only = process.env.WEB_ONLY || '';
app.setPath('userData', path.join(out, 'user'));
app.commandLine.appendSwitch('host-resolver-rules', 'MAP www.youtube-nocookie.com 127.0.0.1, MAP www.vimeopro.com 127.0.0.1');
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const { Browser } = require('../src/main/web/browser');
  const { OwnPlayer, FilePlayer } = require('../src/main/video/player');
  const { listenThrough } = require('../src/main/video/listen');
  const { probesFor } = require('../src/main/video/moments');
  const EventEmitter = require('node:events');
  const web = await start(), { port } = web;
  const hosts = { youtube: `www.youtube-nocookie.com:${port}`, vimeo: `www.vimeopro.com:${port}`, plain: `127.0.0.1:${port}` };
  const browser = new Browser({ ask: async () => false, downloads: () => out, allow: Object.values(hosts), workArea: () => ({ x: 0, y: 0, width: 1920, height: 1080 }) });
  const ctx = { agent: { web: { engine: () => browser } } };
  const visit = (site, page) => OwnPlayer.visit(ctx, `http://${hosts[site]}${page}`);
  const checks = [], check = (name, fn) => checks.push({ name, fn });
  /** Colors of a still at some place, 0 to 255. */
  const at = (image, x, y) => { const i = nativeImage.createFromDataURL(image), { width, height } = i.getSize(), b = i.toBitmap(), k = (Math.round(y * height / 360) * width + Math.round(x * width / 640)) * 4; return [b[k + 2], b[k + 1], b[k]]; };

  check('youtube: opens the transcript as a viewer does, reads it with its times and closes it again', async () => {
    const p = await visit('youtube', '/watch?v=abc'), f = await p.load();
    assert.equal(f.site, 'youtube');
    assert.equal(f.title, 'Crop a photo in Pixelroom');
    assert.equal(f.by, 'Harbor Studio');
    assert.equal(Math.round(f.length), LENGTH);
    assert.deepEqual(f.cues.map((c) => c.text), CUES.map((c) => c[2].replace(/’/g, "'")));
    assert.ok(f.cues.every((c, i) => Math.abs(c.at - Math.floor(CUES[i][0])) < 0.01));
    assert.deepEqual(f.chapters.map((c) => c.title), CHAPTERS.map((c) => c[1]));
    assert.equal(await p.tab.wc.executeJavaScript('panel.hidden && window.shut'), true);
    p.close();
  });
  check('vimeo: takes the track in the right language, and leaves it switched off', async () => {
    const p = await visit('vimeo', '/vimeo'), f = await p.load();
    assert.equal(f.site, 'vimeo');
    assert.equal(f.cues[3].text, CUES[3][2]);
    assert.ok(Math.abs(f.cues[3].at - 9.2) < 0.01);
    assert.deepEqual(f.chapters, CHAPTERS.map(([a, title]) => ({ at: a, title })));
    assert.deepEqual(await p.tab.wc.executeJavaScript('[...document.querySelector("video").textTracks].map((t) => t.mode)'), ['disabled', 'disabled', 'disabled']);
    p.close();
  });
  check('a course page: the transcript beside the film, and chapters out of the text under it', async () => {
    const p = await visit('plain', '/course'), f = await p.load();
    assert.equal(f.title, 'Lesson 3: Crop a photo');
    assert.equal(f.cues.length, CUES.length);
    assert.equal(f.cues[6].at, 23.2);
    assert.deepEqual(f.chapters.map((c) => c.at), [0, 6, 30, 38]);
    p.close();
  });
  check('captions that come in pieces are read to the end, though the player has loaded only the first ones', async () => {
    const p = await visit('plain', '/pieces'), f = await p.load();
    assert.deepEqual(f.cues.map((c) => c.text), CUES.map((c) => c[2].replace(/’/g, "'")));
    assert.ok(f.cues.every((c, i) => Math.abs(c.at - CUES[i][0]) < 0.02), JSON.stringify(f.cues.map((c) => c.at)));
    assert.equal(f.lang, 'en');
    p.close();
  });
  check('youtube in German: finds the button for the transcript by its name there', async () => {
    const p = await visit('youtube', '/watch-de?v=abd'), f = await p.load();
    assert.equal(f.cues.length, CUES.length);
    p.close();
  });
  check('a player that loads its captions by itself: the same file once more', async () => {
    const p = await visit('plain', '/loaded'), f = await p.load();
    assert.equal(f.cues.length, CUES.length);
    p.close();
  });
  check('no captions, no video and a player in a box are said as what they are', async () => {
    const p = await visit('plain', '/bare'), f = await p.load();
    assert.equal(f.cues.length, 0);
    p.close();
    await assert.rejects(visit('plain', '/none'), /can’t find a video/);
    await assert.rejects(visit('plain', '/boxed'), /box of player\.other\.test/);
  });
  check('goes to a second and plays, and a still leaves everything as it was', async () => {
    const p = await visit('youtube', '/watch?v=abc');
    const r = await p.seek(18, false);
    assert.ok(Math.abs(r.at - 18) < 0.3);
    const s = await p.still(21, 640);
    assert.ok(Math.abs(s.at - 21) < 0.3);
    assert.ok(at(s.image, 320, 200).every((c) => c > 225), `the window is white there: ${at(s.image, 320, 200)}`);
    const now = await p.state();
    assert.ok(Math.abs(now.at - 18) < 0.3 && now.paused);
    const played = await p.told({ do: 'seek', at: 5, play: true });
    assert.ok(played.playing);
    await new Promise((r) => setTimeout(r, 700));
    assert.ok((await p.state()).at > 5.2);
    await p.pause();
    p.close();
  });
  check('sees where a menu and a window come up', async () => {
    const p = await visit('plain', '/course'), { boxes } = await p.changes(probesFor(LENGTH, []));
    for (const want of [10, 13]) assert.ok(boxes.some((b) => b >= want - 0.1 && b < want + 4.5), `${want} in ${boxes}`);
    assert.ok(boxes.length <= 6, boxes.join());
    p.close();
  });
  check('listens to the end, and the times are those of the film', async () => {
    const p = await visit('plain', '/bare'), sent = [];
    class Fake extends EventEmitter {
      async start() {}
      audio(pcm) { sent.push(pcm.byteLength / 48000); }
      commit() { const { mark } = this; setTimeout(() => this.emit('final', `Piece number ${mark}.`, { mark }), 20); }
      stop() { this.over = true; }
    }
    const far = [], rows = await listenThrough({ player: p, key: () => 'x', length: LENGTH, make: () => new Fake(), on: (n) => far.push(n), every: 500 });
    const sum = sent.reduce((a, b) => a + b, 0);
    assert.ok(sum > 28 && sum < 36, `${sum} s of sound for ${LENGTH} s of film at 1.5`);
    assert.ok(rows.length >= 2 && rows[0][0] < 1.5, JSON.stringify(rows));
    assert.ok(rows.at(-1)[1] > 40 && rows.at(-1)[1] <= LENGTH + 2, JSON.stringify(rows));
    assert.ok(far.at(-1) > 0.97);
    p.close();
  });
  check('a film on this PC: captions from beside it, and a still without the player moving', async () => {
    const dir = path.join(out, 'films');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(CLIP, path.join(dir, 'Crop lesson.webm'));
    fs.writeFileSync(path.join(dir, 'Crop lesson.en.vtt'), vtt(CUES));
    const deeds = [], session = { id: 'vlc', app: 'VLC', title: 'Crop lesson.webm', at: 4000, length: LENGTH * 1000, playing: true, current: true };
    const media = { now: async () => session, sessions: async () => [session], act: async (s, ...a) => (deeds.push(a), true) };
    const p = await FilePlayer.inFront({ player: media, files: { find: async () => [{ file: path.join(dir, 'Crop lesson.webm'), score: 3 }] } }, { title: 'Crop lesson.webm - VLC media player' });
    const f = await p.load();
    assert.equal(f.cues.length, CUES.length);
    const s = await p.still(21, 640);
    assert.ok(at(s.image, 320, 200).every((c) => c > 225));
    assert.deepEqual(deeds, []);
    await p.seek(9, true);
    assert.deepEqual(deeds, [['seek', 9000]]);
    p.close();
  });

  for (const { name, fn } of checks.filter((c) => c.name.includes(only))) {
    const began = Date.now();
    let problem = '', timer;
    const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error('took too long')), 60000)));
    try { await Promise.race([fn(), late]); } catch (e) { problem = String(e.stack || e).slice(0, 3000); }
    clearTimeout(timer);
    console.log(`CHECK ${JSON.stringify({ name, problem, ms: Date.now() - began })}`);
  }
  browser.close();
  web.close();
  app.exit(0);
});
