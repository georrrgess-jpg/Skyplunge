'use strict';
// What is said in a recording, word by word with its times: for captions, for cutting the ums, and for finding the best bits. The sound
// goes to OpenAI with the user's own key, which is why the tools ask first; it is sent small, in pieces that end in a pause.
const fs = require('fs');
const path = require('path');
const W = require('./wav');
const D = require('./dsp');

const URL = 'https://api.openai.com/v1/audio/transcriptions', PIECE = 540, PER_MINUTE = 0.006;
const QUESTION = 'To know what is said, I send the sound to OpenAI with your key, for about half a cent a minute. Is that all right, now and later?';
// Ums are left out unless the example before it has some.
const EXAMPLE = 'Um, so, uh, like, I was, er, thinking... hmm, okay. Uh, right.';

/** Cuts the recording into pieces that one request can take. @returns [{ from, to }] */
function pieces(s, long = PIECE) {
  const total = D.seconds(s), lv = D.levels(s), out = [];
  for (let from = 0; from < total - 0.1; ) {
    let to = Math.min(total, from + long);
    if (to < total) { let best = to, low = Infinity; for (let i = Math.floor((to - 40) / D.FRAME); i < to / D.FRAME && i + 10 < lv.length; i++) { let v = 0; for (let k = 0; k < 10; k++) v += lv[i + k]; if (v < low) { low = v; best = (i + 5) * D.FRAME; } } to = best; }
    out.push({ from, to });
    from = to;
  }
  return out;
}

/** @param o { key: () => the key, fetch, onCost(usd), dir: for the small copies }  @returns async (wav, { signal, step }) => { words: [{ word, start, end }], lines: [{ text, start, end }], text } */
const hearing = ({ key, fetch: ask, onCost = () => {}, dir }) => async (wav, { signal, step = () => {}, ums = true } = {}) => {
  const s = D.resample(D.channels(W.read(wav), 1), 16000), all = pieces(s), words = [], lines = [];
  D.toLoudness(s, { lufs: -20 });
  for (const [i, p] of all.entries()) {
    if (signal?.aborted) throw new Error('stopped');
    step(all.length > 1 ? `Listening to what is said, ${i + 1} of ${all.length}` : 'Listening to what is said');
    const file = path.join(dir, `hear-${i}.wav`);
    W.write(file, s, { from: Math.round(p.from * 16000), to: Math.round(p.to * 16000) });
    const body = new FormData();
    body.append('file', new Blob([fs.readFileSync(file)], { type: 'audio/wav' }), 'sound.wav');
    body.append('model', 'whisper-1');
    body.append('response_format', 'verbose_json');
    body.append('timestamp_granularities[]', 'word');
    body.append('timestamp_granularities[]', 'segment');
    if (ums) body.append('prompt', EXAMPLE);
    const r = await ask(URL, { method: 'POST', headers: { authorization: `Bearer ${key()}` }, body, signal });
    fs.rmSync(file, { force: true });
    if (!r.ok) throw Object.assign(new Error(r.status === 401 ? 'OpenAI doesn’t accept the key, so I can’t hear what is said.' : r.status === 429 ? 'OpenAI has had enough for now, or there is no credit left.' : 'OpenAI could not write down what is said.'), { said: true });
    const j = await r.json();
    onCost(((p.to - p.from) / 60) * PER_MINUTE);
    for (const w of j.words || []) if (Number.isFinite(w.start) && w.end >= w.start) words.push({ word: String(w.word).trim().slice(0, 60), start: D.round(w.start + p.from, 2), end: D.round(w.end + p.from, 2) });
    for (const l of j.segments || []) lines.push({ text: String(l.text).trim(), start: D.round(l.start + p.from, 2), end: D.round(l.end + p.from, 2) });
  }
  return { words: punctuated(words, lines), lines, text: lines.map((l) => l.text).join(' ') };
};

/** The words come without commas and full stops, the sentences with them: together they make good captions. */
function punctuated(words, lines) {
  const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), full = lines.flatMap((l) => l.text.split(/\s+/)).filter((w) => bare(w));
  let k = 0;
  return words.map((w) => { for (let j = k; j < Math.min(full.length, k + 6); j++) if (bare(full[j]) === bare(w.word)) { k = j + 1; return { ...w, word: full[j] }; } return w; });
}

/** Words as short lines for a model to read: "12.4 So what is the first thing". A new one after a pause or a sentence. */
function script(words, { most = 14000 } = {}) {
  const out = [];
  let line = null;
  for (const w of words) {
    if (!line || w.start - line.end > 0.7 || line.text.length > 90 || (/[.!?]$/.test(line.text) && line.text.length > 25)) out.push((line = { start: w.start, end: w.end, text: w.word }));
    else { line.text += ` ${w.word}`; line.end = w.end; }
  }
  const all = out.map((l) => `${l.start.toFixed(1)}-${l.end.toFixed(1)} ${l.text}`).join('\n');
  return all.length > most ? `${all.slice(0, most)}\n[there is more; this is only the beginning]` : all;
}

/** Words as captions that can be read: no more than two short lines, on long enough, off when nobody speaks. */
function captions(words, { wide = 38, lines = 2, most = 5.5, ums = false } = {}) {
  const { FILLER } = require('./orders'), use = words.filter((w) => ums || !FILLER.test(w.word.replace(/[^\p{L}]/gu, ''))), out = [];
  let c = null;
  for (const w of use) {
    const next = c && `${c.text} ${w.word}`;
    if (!c || next.length > wide * lines * 0.95 || w.start - c.to > 0.8 || w.end - c.from > most || (/[.!?]$/.test(c.text) && c.text.length > wide * 0.45)) out.push((c = { from: w.start, to: w.end, text: w.word, words: [{ from: w.start, to: w.end }] }));
    else { c.text = next; c.to = w.end; c.words.push({ from: w.start, to: w.end }); }
  }
  out.forEach((x, i) => { // one second at least, and time enough to read, as far as the next one allows
    const need = Math.max(1, x.text.length / 17), end = out[i + 1] ? out[i + 1].from - 0.04 : Infinity;
    x.to = D.round(Math.min(Math.max(x.to + 0.15, x.from + need), Math.max(end, x.to)), 2);
    x.text = wrap(x.text, wide);
  });
  return out;
}
/** Two lines of about the same length, the lower one not shorter by much, cut where a new thought begins. */
function wrap(text, wide = 38) {
  if (text.length <= wide) return text;
  const at = [...text.matchAll(/ /g)].map((m) => m.index).filter((i) => i <= wide && text.length - i - 1 <= wide + 4);
  if (!at.length) return text;
  const worth = (i) => Math.abs(text.length / 2 - i) - (/[,;:.!?]$/.test(text.slice(0, i)) ? 9 : 0) - (/^ (?:and|but|or|that|which|who|because|when|if|to|for|with|in|on|at)\b/i.test(text.slice(i)) ? 5 : 0) + (/\b(?:the|a|an|of|to|my|your|is)$/i.test(text.slice(0, i)) ? 6 : 0);
  const i = at.sort((a, b) => worth(a) - worth(b))[0];
  return `${text.slice(0, i)}\n${text.slice(i + 1)}`;
}

module.exports = { hearing, pieces, script, captions, wrap, punctuated, QUESTION, PER_MINUTE };
