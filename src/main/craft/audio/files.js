'use strict';
// Gets the sound out of any file and into any other, with what the PC has: Bob himself for WAV, ffmpeg for the rest, and a page
// that nobody sees where there is no ffmpeg, as Chromium can play nearly everything too.
const fs = require('fs');
const path = require('path');
const W = require('./wav');
const ff = require('../film/ffmpeg');

/** @returns a WAV that can be read; the file itself when it is one */
async function toWav(file, into, { run, signal, ask, step = () => {}, page } = {}) {
  if (/\.wav$/i.test(file)) try { W.head(file); return file; } catch {}
  let program = await ff.find();
  if (!program && page) try { step('Opening it'); return await page.sound(file, into, { signal }); } catch (e) { if (signal?.aborted) throw e; }
  program ||= await ff.get({ ask, run, signal, step });
  if (!program) throw Object.assign(new Error(`I can’t open “${path.basename(file)}” without ffmpeg. As a WAV file I could work on it.`), { said: true });
  step('Opening it');
  await ff.go(program, ['-t', String(ff.LONGEST), ...ff.open(file), '-map', '0:a:0', '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s24le', '-rf64', 'auto', into], run, { signal }).catch((e) => {
    throw /matches no streams|does not contain any stream/i.test(e.err || '') ? Object.assign(new Error(`There is no sound in “${path.basename(file)}”.`), { said: true }) : e;
  });
  return into;
}

const plain = (s) => String(s).replace(/([=;#\\\n])/g, '\\$1');
/** Tags and chapters in the way ffmpeg reads them. */
function meta(tags, chapters, seconds) {
  const names = { title: 'title', artist: 'artist', album: 'album', year: 'date', genre: 'genre', comment: 'comment', track: 'track' };
  return `;FFMETADATA1\n${Object.entries(tags || {}).filter(([, v]) => v).map(([k, v]) => `${names[k]}=${plain(v)}\n`).join('')}${chapters.length > 1 ? chapters.map((c, i) => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${Math.round(c.at * 1000)}\nEND=${Math.round((chapters[i + 1]?.at ?? seconds) * 1000)}\ntitle=${plain(c.title)}\n`).join('') : ''}`;
}

const CODEC = { mp3: (k) => ['-c:a', 'libmp3lame', '-b:a', `${k}k`, '-id3v2_version', '3'], m4a: (k) => ['-c:a', 'aac', '-b:a', `${k}k`, '-movflags', '+faststart'], flac: () => ['-c:a', 'flac'] };
/** @returns the finished file */
async function encode(program, wav, format, { tags, chapters = [], seconds, kbps, run, signal }) {
  const out = wav.replace(/\.wav$/i, `.${format}`), info = `${wav}.txt`;
  fs.writeFileSync(info, meta(tags, chapters, seconds));
  try { await ff.go(program, ['-i', wav, '-f', 'ffmetadata', '-i', info, '-map', '0:a', '-map_metadata', '1', '-map_chapters', '1', ...CODEC[format](kbps), out], run, { signal }); } finally { fs.rmSync(info, { force: true }); }
  return out;
}

module.exports = { toWav, encode, meta };
