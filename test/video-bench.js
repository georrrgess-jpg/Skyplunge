'use strict';
// How well Bob finds the place in real videos: 20 of 5 minutes to over 3 hours with 100 questions, 15 of them without an answer.
//   git clone --filter=blob:none --sparse https://github.com/huggingface/course hf && git -C hf sparse-checkout set subtitles
//   git clone --filter=blob:none https://github.com/Atcold/NYU-DLSP20 nyu      (both beside each other in a folder outside of this one)
//   node test/video-bench.js <that folder> [tune|held]
// The captions are other people's (Apache-2.0 and CC BY-NC-SA), so they stay out of this repository. There is no model here:
// what is measured is what the PC does before it and after it, with one that reads right and with several that lie.
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { rowsOf, cuesOf, passagesOf } = require('../src/main/video/captions');
const { Film } = require('../src/main/video/answer');
const { FILMS } = require('./video-questions');

const NEAR = 30; // so many seconds beside the place still count: he starts five seconds before it, and a passage is about that long
const read = (dir, id) => {
  const all = [];
  let from = 0;
  for (const part of id.split('+')) { // two recordings of one week in a row are the video of three hours
    const file = path.join(dir, /^hf\//.test(id) ? `hf/subtitles/en/${part.slice(3)}.srt` : `nyu/docs/en/${part.replace(/^nyu\//, '')}.sbv`), rows = rowsOf(fs.readFileSync(file, 'utf8'));
    all.push(...rows.map(([a, b, t]) => [a + from, b + from, t]));
    from = Math.ceil(rows.at(-1)[1]) + 5 + from * (id.split('+').indexOf(part) > 0);
  }
  return all;
};

function look(dir, which = '') {
  const sum = { films: 0, minutes: [], asked: 0, first: 0, top3: 0, sent: 0, right: 0, passagesOnly: 0, none: 0, noneSaid: 0, lies: { quote: [0, 0], number: [0, 0], prose: [0, 0] }, chars: [], whole: [], ms: [], missed: [] };
  FILMS.forEach((f, n) => {
    if (which && (n % 2 ? 'held' : 'tune') !== which) return;
    const cues = cuesOf(read(dir, f.id)), length = cues.at(-1).to, film = new Film({ title: '', by: '', length, cues, chapters: [], passages: passagesOf(cues, []) });
    sum.films++;
    sum.minutes.push(length / 60);
    for (const [at, q] of f.ask) {
      const t0 = performance.now(), it = film.question(q), { hits } = it.found;
      sum.ms.push(performance.now() - t0);
      Object.assign(film, { kept: false, asked: 0 }); // each as if it were the first
      const size = it.all ? it.ask.kept.length : JSON.stringify(it.ask.payload).length;
      sum[it.all ? 'whole' : 'chars'].push(size);
      const text = 'zebra marmalade helicopter seventeen umbrella pancake volcano', middle = film.passages[film.passages.length >> 1];
      const lie = (kind, data) => { sum.lies[kind][1]++; if (film.checked(data, q)?.found) sum.lies[kind][0]++; };
      lie('quote', { found: true, answer: 'He says so.', at: middle.id, quote: text });
      lie('number', { found: true, answer: 'It is 73914.', at: middle.id, quote: middle.text.split(' ').slice(0, 10).join(' '), value: '73914', kind: 'number' });
      lie('prose', null);
      if (at === null) { sum.none++; if (film.checked({ found: false, near: '' }, q).found === false && !it.all) sum.noneSaid++; continue; }
      sum.asked++;
      const gap = (s) => (s === undefined ? Infinity : Math.abs(s - at)), covers = (p) => at >= p.at - NEAR && at <= p.to + NEAR;
      const spots = hits.slice(0, 3).map((h) => film.exact(h.p, q));
      if (gap(spots[0]) <= NEAR || (hits[0] && at >= hits[0].p.at - 5 && at <= hits[0].p.to + 5)) sum.first++;
      if (hits.slice(0, 3).some((h) => covers(h.p))) sum.top3++;
      // The one who reads right: it answers if the place is among what it was given, and says the words that stand there.
      const cue = cues.findIndex((c, i) => c.to > at || i === cues.length - 1), here = film.passages.find((p) => cue >= p.cues[0] && cue < p.cues[1]);
      const given = it.all || JSON.stringify(it.ask.payload).includes(`[${here.id}] `);
      if (given) sum.sent++; else sum.missed.push(`${f.id.split('/').pop().slice(0, 22)} ${q} (${hits.slice(0, 3).map((h) => Math.round(h.p.at)).join(', ')} instead of ${at})`);
      if (!it.all && given) sum.passagesOnly++;
      const quote = cues.slice(cue, cue + 3).map((c) => c.text).join(' ').split(' ').slice(0, 14).join(' '), r = film.checked({ found: true, answer: 'So it is.', at: here.id, quote }, q);
      if (r?.found && gap(r.at) <= 10) sum.right++; else sum.missed.push(`second: ${q} ${r?.at} instead of ${at}`);
    }
  });
  return sum;
}

function report(dir, which) {
  const s = look(dir, which), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] || 0, pct = (n, of) => `${n} of ${of} (${Math.round((n / of) * 100)}%)`;
  console.log(`\n${which || 'all'}: ${s.films} videos, ${Math.round(Math.min(...s.minutes))} to ${Math.round(Math.max(...s.minutes))} minutes, ${s.asked} questions with an answer, ${s.none} without`);
  console.log(`first place by words alone          ${pct(s.first, s.asked)}`);
  console.log(`among the first three               ${pct(s.top3, s.asked)}`);
  console.log(`place is in what the model gets     ${pct(s.sent, s.asked)}, ${s.passagesOnly} times with passages alone`);
  console.log(`right second if it reads right      ${pct(s.right, s.asked)}`);
  console.log(`lies believed: made-up words ${s.lies.quote.join(' of ')}, made-up number ${s.lies.number.join(' of ')}, no answer at all ${s.lies.prose.join(' of ')}`);
  console.log(`letters sent: ${mid(s.chars)} (middle one of ${s.chars.length} with passages), ${mid(s.whole)} (of ${s.whole.length} with all of it); ${mid(s.ms).toFixed(1)} ms, at most ${Math.max(...s.ms).toFixed(0)} ms on the PC`);
  if (process.env.BOB_MISSED) console.log(s.missed.join('\n'));
}
if (require.main === module) {
  if (!process.argv[2]) { console.error('node test/video-bench.js <folder with hf and nyu> [tune|held]'); process.exit(1); }
  for (const w of process.argv[3] ? [process.argv[3]] : ['tune', 'held', '']) report(process.argv[2], w);
}
module.exports = { look };
