'use strict';
// A video without captions: Bob listens to it once in his own browser, a little faster and without a sound in the room,
// and writes down what is said with the time. What it costs and how long it takes comes first, and it takes a yes. The
// sound goes to OpenAI in pieces of a few sentences and is kept nowhere.
const { Transcriber } = require('../openai');
const { THRIFTY_PER_MINUTE } = require('../listen');

const RATE = 1.5, PIECE = 14, QUIET = 0.012, RATE_HZ = 24000, WAIT_MS = 30e3;

class Writer extends Transcriber {
  constructor(key) { super(key); this.patience = () => null; }
  model() { return { model: 'gpt-transcribe' }; }
}

/** @returns { minutes: how long it takes, usd } for so many seconds of film */
const estimate = (length) => ({ minutes: Math.max(1, Math.ceil(length / RATE / 60)), usd: Math.max(0.01, (length / RATE / 60) * THRIFTY_PER_MINUTE) });

/** Cuts the sound at the quietest place near its end, so that no word is cut in two. @returns samples */
function cutAt(pcm, from = Math.max(0, pcm.length - RATE_HZ * 3)) {
  const block = 480;
  let best = pcm.length, low = Infinity;
  for (let i = from; i + block * 4 <= pcm.length; i += block) {
    let sum = 0;
    for (let k = i; k < i + block * 4; k++) sum += Math.abs(pcm[k]);
    if (sum < low) { low = sum; best = i + block * 2; }
  }
  return best;
}
/** One piece of talk as lines of some words each, with times shared out by their letters. */
function rowsIn(text, from, to) {
  const words = text.split(/\s+/).filter(Boolean), rows = [];
  let now = '', done = 0;
  const all = text.length || 1, put = () => { if (now) { const a = from + ((to - from) * done) / all; done += now.length + 1; rows.push([a, Math.min(to, from + ((to - from) * done) / all), now]); now = ''; } };
  for (const w of words) { now += `${now ? ' ' : ''}${w}`; if (now.length > 60 || (/[.!?]$/.test(w) && now.length > 25)) put(); }
  put();
  return rows;
}

/**
 * @param player an OwnPlayer  @param on(part, cues) is told how far he is, 0 to 1  @param make for tests
 * @returns rows [from, to, text] in seconds of the film
 */
async function listenThrough({ player, key, length, signal, on = () => {}, spent = () => {}, make = (k) => new Writer(k), every = 1500 }) {
  const writer = make(key), rows = [], open = new Map();
  let id = 0, failed = null, seconds = 0;
  writer.on('final', (text, u) => { const p = open.get(u?.mark); if (!p) return; open.delete(u.mark); if (text) rows.push(...rowsIn(text, p.from, p.to)); });
  writer.on('error', (e) => (failed = e));
  writer.on('lost', () => (failed ||= new Error('The connection to OpenAI dropped.')));
  writer.on('seconds', (s) => (seconds += s));
  try {
    await writer.start();
    let pcm = new Int16Array(0), from = 0, first = true;
    /** Sends off so many samples as one piece, unless nobody speaks in it. */
    const send = (n, to) => {
      const piece = pcm.slice(0, n), at = from;
      let loud = 0;
      for (const s of piece) if (Math.abs(s) > loud) loud = Math.abs(s);
      pcm = pcm.slice(n);
      from = to;
      if (loud / 32768 < QUIET || n < RATE_HZ / 4) return;
      writer.mark = ++id;
      open.set(id, { from: at, to });
      writer.audio(new Uint8Array(piece.buffer, piece.byteOffset, piece.byteLength));
      writer.commit((n / RATE_HZ) * 1000);
    };
    for (let still = 0, last = -1; ; ) {
      const r = await player.told({ do: 'listen', ...(first ? { at: 0 } : {}), rate: RATE }, signal);
      if (first) from = r.from;
      first = false;
      const bytes = Buffer.from(r.sound, 'base64'), more = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length - (bytes.length % 2)));
      if (more.length) { const all = new Int16Array(pcm.length + more.length); all.set(pcm); all.set(more, pcm.length); pcm = all; }
      if (failed) throw failed;
      while (pcm.length > RATE_HZ * PIECE) { const cut = cutAt(pcm.subarray(0, RATE_HZ * PIECE)); send(cut, r.at - ((pcm.length - cut) / RATE_HZ) * RATE); }
      on(length ? Math.min(1, r.at / length) : 0, rows.length);
      if (r.over) break;
      still = Math.abs(r.at - last) < 0.05 ? still + 1 : 0;
      last = r.at;
      if (still > 12) throw new Error('The video stopped playing, so I couldn’t listen to the end.');
      await new Promise((go) => setTimeout(go, every));
      signal?.throwIfAborted();
    }
    if (pcm.length) send(pcm.length, from + (pcm.length / RATE_HZ) * RATE);
    for (const end = Date.now() + WAIT_MS; open.size && Date.now() < end && !failed; ) { await new Promise((go) => setTimeout(go, 100)); signal?.throwIfAborted(); }
    if (failed && open.size) throw failed;
    return rows.sort((a, b) => a[0] - b[0]);
  } finally {
    writer.stop();
    spent((seconds / 60) * THRIFTY_PER_MINUTE);
    await player.ask({ do: 'hush' }).catch(() => {});
  }
}

module.exports = { listenThrough, estimate, rowsIn, cutAt, RATE };
