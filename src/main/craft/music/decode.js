'use strict';
// Phones record M4A, and most songs are MP3: this turns such a file into a WAV that ./listen.js and ./engine.js can read. The
// decoder is the one in Bob's own browser engine, in a hidden window that may do nothing else: it sees this one file and no network.
const fs = require('fs');
const os = require('os');
const path = require('path');
const wav = require('./wav');

const KINDS = /\.(?:mp3|m4a|aac|ogg|flac|opus|webm|mp4)$/i, RATE = 44100, MOST = 80e6, MINUTES = 20, PATIENCE_MS = 90e3;
const cannot = (text) => Object.assign(new Error(text), { cannot: true });
// An address that nobody can have. Every request of this session ends in the handler below and never reaches a network.
const PAGE = 'https://sound.invalid/page', SOUND = 'https://sound.invalid/sound';
// 16 bits are what goes back, a piece at a time, as one long song would be too much for a single message.
const READ = `(async () => {
  const got = await (await fetch('${SOUND}')).arrayBuffer(), x = await new OfflineAudioContext(2, 1, ${RATE}).decodeAudioData(got);
  globalThis.sound = x; return { length: x.length, channels: Math.min(2, x.numberOfChannels) };
})()`;
const PIECE = (c, from, to) => `(() => { const x = sound.getChannelData(${c}), y = new Int16Array(${to - from}); for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, x[${from} + i] || 0)) * 32767; return y; })()`;

/** @returns the path of a WAV in the folder for passing things; whoever asked for it deletes it */
async function decode(file, { electron = require('electron'), signal } = {}) {
  const name = path.basename(file), { BrowserWindow, session } = electron || {};
  if (!KINDS.test(file) || !BrowserWindow || !session) throw cannot(`I can’t listen to “${name}”. Save it as WAV first, Audacity does that with File, Export.`);
  if (fs.statSync(file).size > MOST) throw cannot('That file is too big for me to listen to. Give me a part of it.');
  const own = session.fromPartition('music-decode');
  if (own.protocol.isProtocolHandled('https')) own.protocol.unhandle('https');
  own.protocol.handle('https', async (q) => (q.url === SOUND ? new Response(await fs.promises.readFile(file)) : new Response('<!doctype html><title>.</title>', { headers: { 'content-type': 'text/html' } })));
  own.webRequest.onBeforeRequest((d, go) => go({ cancel: ![PAGE, SOUND].includes(d.url) }));
  const win = new BrowserWindow({ show: false, width: 100, height: 100, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'music-decode', backgroundThrottling: false } });
  let over = () => {}, timer;
  const stopped = new Promise((_, reject) => { over = () => reject(new Error('stopped')); timer = setTimeout(() => reject(cannot(`“${name}” takes too long to open.`)), PATIENCE_MS); signal?.addEventListener('abort', over, { once: true }); });
  stopped.catch(() => {});
  const ask = (code) => Promise.race([win.webContents.executeJavaScript(code), stopped]);
  try {
    await Promise.race([win.loadURL(PAGE), stopped]);
    const { length, channels } = await ask(READ).catch((e) => { throw e.cannot || e.message === 'stopped' ? e : cannot(`I can’t open “${name}”; it is damaged or of a kind I don’t know.`); });
    if (length > MINUTES * 60 * RATE) throw cannot(`“${name}” is longer than ${MINUTES} minutes. Give me a part of it.`);
    const out = Array.from({ length: channels }, () => new Float32Array(length)), step = RATE * 20;
    for (let c = 0; c < channels; c++) for (let from = 0; from < length; from += step) { const y = await ask(PIECE(c, from, Math.min(length, from + step))); for (let i = 0; i < y.length; i++) out[c][from + i] = y[i] / 32767; }
    const target = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-sound-')), `${path.parse(name).name}.wav`);
    wav.write(target, out, { rate: RATE, bits: 16 });
    return target;
  } finally {
    clearTimeout(timer); signal?.removeEventListener('abort', over);
    if (!win.isDestroyed()) win.destroy();
  }
}
/** Deletes what decode() has made. */
const drop = (file) => { if (/^bob-sound-/.test(path.basename(path.dirname(file || '')))) fs.rmSync(path.dirname(file), { recursive: true, force: true }); };

module.exports = { decode, drop, KINDS };
