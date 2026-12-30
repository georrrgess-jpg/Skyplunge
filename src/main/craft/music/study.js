'use strict';
// Looks into the user's own music: a recording for its tempo, key, chords and melody, a MIDI file for what is in it.
// It all happens on this PC, and in a worker, as listening to a song takes some seconds.
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const SOUND = /\.(?:wav|wave)$/i, NOTES = /\.midi?$/i;
const MOST = 700e6;
const { decode, drop, KINDS } = require('./decode');
const NAME = /["“']([^"”']{1,120}\.(?:wav|wave|midi?|mp3|m4a|aac|ogg|flac|aiff?|wma|opus))["”']|([a-z]:\\[^"<>|?*\n]{1,240}\.(?:wav|wave|midi?|mp3|m4a|aac|ogg|flac|aiff?|wma|opus))\b|([\p{L}\p{N}][\p{L}\p{N}()&'_ -]{0,60}?\.(?:wav|wave|midi?|mp3|m4a|aac|ogg|flac|aiff?|wma|opus))\b/iu;
// Words before the name that are not part of it: "a beat that fits vocals.wav"
const BEFORE = /^.*\b(?:fits?|is|with|from|to|for|in|of|into|my|the|this|file|called|named|under|over|around|on|and|turn|explain|analy[sz]e|read|check|using|use|does|has)\s+(?=\S)/i;
/** The file that a sentence names, or ''. */
function fileIn(text) {
  const m = NAME.exec(String(text || ''));
  if (!m) return '';
  if (m[1] || m[2]) return m[1] || m[2];
  let s = m[3].trim();
  for (let was = ''; was !== s;) { was = s; s = s.replace(BEFORE, '').trim(); }
  return s;
}

function look(file) {
  if (NOTES.test(file)) {
    const midi = require('./midi'), read = midi.read(fs.readFileSync(file));
    // The notes themselves go along, or "make a beat from this MIDI" would be a guess.
    const { nameOf } = require('./piece'), lines = read.tracks.filter((t) => t.notes.length && t.channel !== 9).slice(0, 6).map((t) => `${t.name || 'Track'}: ${t.notes.slice(0, 48).map((x) => `${nameOf(x.pitch)}@${+x.beat.toFixed(2)}:${+x.length.toFixed(2)}`).join(' ')}`);
    return { kind: 'midi', text: [].concat(midi.explain(read)).join('\n'), notes: lines.length ? `First notes, as note@beat:length in quarter notes:\n${lines.join('\n')}` : '' };
  }
  const { channels, rate } = require('./wav').read(file), heard = require('./listen').listen({ channels, rate }), { nameOf } = require('./piece');
  const melody = (heard.melody || []).slice(0, 64).map((x) => `${nameOf(x.pitch, heard.key?.flats)}@${+x.beat.toFixed(2)}:${+x.length.toFixed(2)}`).join(' ');
  return { kind: heard.kind, tempo: heard.tempo?.bpm || 0, first: heard.firstBeat || 0, key: heard.key?.name || '', text: heard.words.join('\n'), notes: melody ? `Its notes, as note@beat:length in quarter notes:\n${melody}` : '' };
}

/** @returns { kind, tempo, key, first: seconds to its first bar, text: for the model, words: for the user } */
async function study(file, { signal } = {}) {
  if (KINDS.test(file)) { const as = await module.exports.decode(file, { signal }); try { return await study(as, { signal }); } finally { drop(as); } }
  if (!SOUND.test(file) && !NOTES.test(file)) throw Object.assign(new Error(`I can’t listen to “${path.basename(file)}”. Save it as WAV first, Audacity does that with File, Export.`), { cannot: true });
  if (fs.statSync(file).size > MOST) throw Object.assign(new Error('That file is too big for me to listen to. Give me a part of it.'), { cannot: true });
  return new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { bobStudy: file } });
    const over = (f, x) => { signal?.removeEventListener('abort', stop); w.removeAllListeners(); w.on('error', () => {}); w.terminate(); f(x); }, stop = () => over(reject, new Error('stopped'));
    signal?.addEventListener('abort', stop, { once: true });
    w.on('error', (e) => over(reject, e));
    w.on('exit', () => over(reject, new Error('Listening stopped halfway.')));
    w.on('message', (m) => (m.error ? over(reject, Object.assign(new Error(m.error), { cannot: true })) : over(resolve, { ...m, words: m.text, text: [m.text, m.notes].filter(Boolean).join('\n') })));
  });
}

if (!isMainThread && workerData?.bobStudy) { try { parentPort.postMessage(look(workerData.bobStudy)); } catch (e) { parentPort.postMessage({ error: e.message }); } }
module.exports = { study, fileIn, decode, drop, KINDS };
