'use strict';
// Opens films and recordings where there is no ffmpeg: in a page that nobody sees, as Chromium plays nearly everything itself. The page
// has only the few lines below, reaches nothing but the one file, and is gone when it is done.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const W = require('../audio/wav');

const HZ = 48000, LONG = 75 * 60, MS = 180e3;
const PAGE = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; media-src file:; connect-src file:"><canvas id="c"></canvas><video id="v" muted preload="auto"></video><script>
let sound = null;
const v = document.getElementById('v'), c = document.getElementById('c'), x = c.getContext('2d', { willReadFrequently: true });
const once = (of, name, ms) => new Promise((ok, no) => { of.addEventListener(name, ok, { once: true }); of.addEventListener('error', () => no(new Error('unreadable')), { once: true }); setTimeout(() => no(new Error('late')), ms); });
async function open(url) { v.src = url; await once(v, 'loadeddata', 20000); return { seconds: v.duration, width: v.videoWidth, height: v.videoHeight }; }
async function rate() { const t = []; const see = (_, m) => { t.push(m.mediaTime); if (t.length < 40) v.requestVideoFrameCallback(see); }; v.requestVideoFrameCallback(see); v.currentTime = 0; await v.play(); await new Promise((r) => setTimeout(r, 1300)); v.pause(); const d = t.slice(1).map((a, i) => a - t[i]).filter((a) => a > 0.001).sort((a, b) => a - b); return d.length > 5 ? 1 / d[d.length >> 1] : 0; }
async function frame(t, w, h) { if (Math.abs(v.currentTime - t) > 0.001) { const s = once(v, 'seeked', 10000); v.currentTime = t; await s; } c.width = w; c.height = h; x.drawImage(v, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 3); for (let i = 0, k = 0; i < d.length; i += 4) { o[k++] = d[i]; o[k++] = d[i + 1]; o[k++] = d[i + 2]; } return o; }
async function decode(url) { const r = new XMLHttpRequest(); r.open('GET', url); r.responseType = 'arraybuffer'; const b = await new Promise((ok, no) => { r.onload = () => ok(r.response); r.onerror = () => no(new Error('unreadable')); r.send(); }); sound = await new OfflineAudioContext(2, 1, ${HZ}).decodeAudioData(b); return { frames: sound.length, channels: sound.numberOfChannels }; }
function part(c, from, n) { return sound.getChannelData(c).slice(from, from + n); }
</script>`;

const there = () => { try { return !!process.versions.electron && process.type === 'browser' && !!require('electron').BrowserWindow; } catch { return false; } };

/** @param f async (ask) => …, where ask(line) runs one line of ours in the page */
async function open(file, dir, { signal } = {}, f) {
  const { BrowserWindow } = require('electron'), html = path.join(dir, 'page.html'), url = pathToFileURL(file).href;
  fs.writeFileSync(html, PAGE);
  // The page is a file itself, and may only then see another one as it is; everything but this one file is refused below.
  const win = new BrowserWindow({ show: false, width: 640, height: 400, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: false, partition: `film-${process.hrtime.bigint()}`, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  const mine = new Set([url, pathToFileURL(html).href]), same = (a) => { try { return [...mine].some((b) => decodeURI(a) === decodeURI(b)); } catch { return false; } };
  win.webContents.session.webRequest.onBeforeRequest((d, ok) => ok({ cancel: !same(d.url) }));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  let stop, late;
  const ends = new Promise((_, no) => { stop = () => no(new Error('stopped')); late = setTimeout(() => no(new Error('That file could not be opened.')), MS * 5); });
  ends.catch(() => {});
  signal?.addEventListener('abort', stop, { once: true });
  const one = (line) => Promise.race([win.webContents.executeJavaScript(line, true), ends]);
  try {
    await Promise.race([win.loadFile(html), ends]);
    return await f(one, JSON.stringify(url));
  } finally {
    clearTimeout(late);
    signal?.removeEventListener('abort', stop);
    if (!win.isDestroyed()) win.destroy();
    fs.rmSync(html, { force: true });
  }
}

/** The sound of a file as a WAV. */
const sound = (file, into, how) => open(file, path.dirname(into), how, async (ask, url) => {
  const s = await ask(`decode(${url})`);
  if (!s?.frames) throw new Error('There is no sound in it.');
  if (s.frames > LONG * HZ) throw new Error('It is too long for this way.');
  const ch = [];
  for (let c = 0; c < Math.min(2, s.channels); c++) { const x = new Float32Array(s.frames); for (let i = 0; i < s.frames; i += HZ * 20) x.set(await ask(`part(${c}, ${i}, ${HZ * 20})`), i); ch.push(x); }
  return W.write(into, { hz: HZ, ch }, { bits: 24 });
});

/** What a film is and how it looks at some moments. @param at (seconds) => [seconds], wide: pixels @returns { seconds, width, height, fps, frames: [{ at, rgb }], w, h } */
const film = (file, dir, { at, wide = 160, ...how }) => open(file, dir, how, async (ask, url) => {
  const m = await ask(`open(${url})`);
  if (!m?.width) throw new Error('There is no picture in it.');
  const w = wide, h = Math.max(2, Math.min(wide * 4, Math.round((wide * m.height) / m.width / 2) * 2)), fps = await ask('rate()').catch(() => 0), frames = [];
  for (const t of at(m.seconds)) frames.push({ at: t, rgb: Buffer.from(await ask(`frame(${Number(t)}, ${w}, ${h})`)) });
  return { ...m, fps, frames, w, h };
});

module.exports = { there, sound, film };
