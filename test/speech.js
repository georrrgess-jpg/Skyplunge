'use strict';
// Somebody says something, as it reaches Bob: blocks of sound every 32 ms, words that
// trail behind the voice, and a microphone that calls the turn over after a quarter of a
// second of quiet, as in capture.js. All in real time, without a network.
const { Transcriber } = require('../src/main/openai');

const BLOCK_MS = 32, SYLLABLE_MS = 170;
const vowels = (w) => Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, '').replace(/([^aeiouy]l)e$/, '$1e').replace(/([^l])e$/, '$1').match(/[aeiouy]+/g) || []).length);
const LONG = { it: 1, forty: 2, fifty: 2 };
const sound = (on) => {
  const b = new Int16Array(768);
  if (on) for (let i = 0; i < b.length; i++) b[i] = Math.sin(i / 6) * 6000;
  return new Uint8Array(b.buffer);
};
const LOUD = sound(true), QUIET = sound(false);

/** Gives a session of the test bench its real ears back. */
function ears(talk, Kind = Transcriber) {
  const { stt } = talk;
  stt.send = () => {};
  stt.reset();
  for (const k of ['commit', 'discard']) stt[k] = Kind.prototype[k].bind(stt);
  return stt;
}

/**
 * The same with the thrifty way of listening, see listen.js: nothing is written down before a piece is sent off.
 * @param takes ms from then until its words are there
 */
function thrifty(talk, takes = 300) {
  const { stt } = talk, { pieces } = stt;
  stt.thrifty = () => true;
  for (const k of ['commit', 'discard']) delete stt[k];
  pieces.reset();
  pieces.sent = 0; // blocks
  let n = 0;
  pieces.ws = { readyState: 1, close() {}, terminate() {}, send(m) {
    const { type } = JSON.parse(m);
    if (type === 'input_audio_buffer.append') pieces.sent++;
    if (type !== 'input_audio_buffer.commit') return;
    const id = `p${++n}`, transcript = pieces.said?.() || '';
    setTimeout(() => pieces.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript }), takes);
  } };
  return stt;
}

/**
 * @param parts what is said; a number is a pause of so many ms: ['Turn it up', 200, 'to fifty.']
 * @param lag how far the words are behind the voice  @param rate how fast they talk, 1 is usual  @param official when the finished transcript comes, after the turn
 * @param how what the microphone page tells about the ending, see renderer/melody.js: { held, bends, sinks, loud, tone }. Without it he never waits for more,
 *   as on a PC that tells nothing; whoever measures what a user waits for gives it, or half of the wait is missing.
 * @returns { last, words, over } when the last sound was heard, all words were there and the turn was called over
 */
async function utter(talk, parts, { lag = 200, rate = 1, official = 450, how = null } = {}) {
  const { stt } = talk, spans = [], events = [];
  let at = 0;
  for (const part of [parts].flat()) {
    if (typeof part === 'number') at += part;
    else for (const w of part.split(' ')) {
      const ms = ((LONG[w.toLowerCase().replace(/[^a-z]/g, '')] || vowels(w)) * SYLLABLE_MS) / rate;
      spans.push([at, at + ms]);
      events.push({ at: at + ms + lag, word: w });
      at += ms;
    }
  }
  const slow = !!stt.pieces?.ws, left = [...events]; // the thrifty way: all that has been said by then
  const last = at, begin = Date.now() + 20, text = { now: '' };
  let turn = null, quiet = 0, blocks = 0, n = 0;
  const marks = { last: begin + last, words: begin + last + lag };
  const start = () => {
    turn = { id: `t${begin}-${++n}`, text: '' };
    quiet = blocks = 0;
    talk.speechStart();
    for (let i = 0; i < 3; i++) talk.audio(QUIET); // from before the voice
  };
  if (slow) stt.pieces.said = () => left.splice(0, left.filter((e) => begin + e.at - lag - BLOCK_MS < Date.now()).length).map((e) => e.word).join(' ');
  const words = () => {
    if (slow) return void (events.length = 0);
    while (turns.length && events.length && Date.now() >= begin + events[0].at) {
      const { at: when, word } = events.shift();
      const t = turns.findLast((x) => x.from <= when - lag) || turns[0];
      t.said = `${t.said || ''} ${word}`.trim();
      stt.onEvent({ type: 'conversation.item.input_audio_transcription.delta', item_id: t.id, delta: t.any ? ` ${word}` : word });
      t.any = true;
    }
  };
  const turns = [];
  for (let block = 0; ; block++) {
    const due = begin + (block + 1) * BLOCK_MS, from = block * BLOCK_MS;
    while (Date.now() < due) {
      await new Promise((r) => setTimeout(r, Math.min(4, Math.max(1, due - Date.now()))));
      words();
    }
    const loud = spans.some(([a, b]) => a < from + BLOCK_MS / 2 && b > from + BLOCK_MS / 2);
    if (loud && !turn) {
      start();
      turn.from = from - BLOCK_MS;
      turns.push(turn);
    }
    if (turn) {
      quiet = loud ? 0 : quiet + 1;
      if (slow) talk.voiced(quiet < 3); // the speech detector is a little behind as well
      talk.audio(loud ? LOUD : QUIET);
      blocks++;
      if (quiet >= (blocks < 50 ? 8 : 12)) {
        const over = turn;
        turn = null;
        marks.over = Date.now();
        if (how) talk.sounded({ quiet: quiet * BLOCK_MS, ...how });
        talk.speechEnd(true);
        if (!slow) setTimeout(() => stt.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: over.id, transcript: over.said }), Math.max(official, lag + 60)).unref?.();
      }
    }
    if (!turn && !events.length && from > last) break;
  }
  return marks;
}

/** He knows by now how fast they talk. */
const used = (talk, ms = SYLLABLE_MS) => talk.ahead && (talk.ahead.ear.paces = [ms, ms, ms]);

/** Somebody who ends a sentence as most do, neither held nor falling. */
const EVEN = { held: 0, bends: 0, sinks: 0, loud: 0, tone: 0 };

module.exports = { EVEN, ears, thrifty, utter, used, sound, BLOCK_MS };
