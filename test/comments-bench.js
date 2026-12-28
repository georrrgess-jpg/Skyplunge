'use strict';
// How well comments are read, put together and answered, on the ten documents of ./comments-make.js.
//   node test/comments-bench.js [FOLDER for the documents and the finished copies] [--show]
// The model is not in this: what it would propose is stood in for by rewrites of every kind, so that the copies are put to
// the test and not the wording.
const fs = require('node:fs');
const path = require('node:path');
const { document, COUNTS } = require('./comments-make');
const { read } = require('../src/main/comments/docx');
const { Session } = require('../src/main/comments/session');

const REWRITES = [(s) => s.replace(/ (\w+)/, ' really $1'), (s) => 'In short: ' + s, (s) => s + ' This matters to everybody.', (s) => s.split(' ').slice(0, -3).join(' ') + ' and so on.', () => '', (s) => s.toUpperCase(), (s) => s.split(' ').reverse().join(' ')];
const flat = (s) => s.replace(/\s+/g, ' ').trim();
function measure(n, { folder, show } = {}) {
  const { name, bytes, truth } = document(n), t0 = performance.now(), doc = read(bytes), session = new Session(doc, { bytes }), ms = performance.now() - t0, miss = [];
  const c = { comments: truth.length, place: 0, sentence: 0, replies: 0, exact: 0, exactOf: 0, false: 0, clash: 0, clashOf: 0, falseClash: 0, together: 0, togetherOf: 0, kind: 0, kindOf: 0 }, note = (what, t, got) => miss.push(`${name} ${t.id} ${what}: ${t.text || ''} | ${got}`);
  const threads = new Map(doc.threads.map((t) => [t.id, t])), by = (id) => session.list.find((d) => d.threads.some((t) => t.id === id));
  for (const t of truth) {
    const th = threads.get(t.id);
    if (!th) { note('missing', t, ''); continue; }
    if (flat(th.words) === flat(t.words) && (!t.gone || flat(th.gone) === flat(t.gone))) c.place++; else note('place', t, th.words);
    if (t.gone || th.spans.map((s) => doc.rows[s.p].text.slice(s.from, s.to)).join(' ') === t.sentence) c.sentence++; else note('sentence', t, th.spans.map((s) => doc.rows[s.p].text.slice(s.from, s.to)).join(' '));
    if (th.replies.length === t.replies) c.replies++; else note('replies', t, th.replies.length);
    if (t.settled) { if (by(t.id)) note('settled but open', t, ''); continue; }
    const d = by(t.id);
    if (t.after !== undefined) { c.exactOf++; if (d.after?.[0] === t.after && d.kind === 'small') c.exact++; else note('exact', t, `${d.kind} ${d.after}`); } else if (d.after && d.kind === 'small') { c.false++; note('wrongly small', t, d.after); }
    if (t.with) { c.togetherOf++; if (d === by(t.with)) c.together++; else note('apart', t, ''); }
    if (t.kind === 'clash') { c.clashOf++; if (d.clash) c.clash++; else note('no clash', t, ''); } else if (d.clash) { c.falseClash++; note('false clash', t, d.clash); }
    const kind = { ask: 'question', talk: null, praise: 'praise', done: 'done', gone: 'done' }[t.kind];
    if (kind) { c.kindOf++; if (d.kind === kind) c.kind++; else note('kind', t, d.kind); }
  }
  // Every decision gets a version of some kind, and all of them go into one copy, which is read again.
  session.list.forEach((d, i) => session.decide(d.id, { after: d.after || (d.before.length && i % 3 ? d.before.map((s) => REWRITES[(i + n) % REWRITES.length](s) || '') : undefined), replies: Object.fromEntries(d.threads.map((t) => [t.id, `Answer ${i} & <all> done.`])), resolve: i % 2 === 0, state: 'yes' }));
  let saved = null;
  try { saved = session.save({ author: 'Bob' }); } catch (e) { miss.push(`${name} copy: ${e.message}`); }
  if (folder && saved) { fs.writeFileSync(path.join(folder, `notes-${n}.docx`), bytes); fs.writeFileSync(path.join(folder, `notes-${n}-done.docx`), saved.bytes); }
  if (show) miss.forEach((m) => console.log(m));
  return { ...c, ms, saved, miss, name };
}
if (require.main === module) {
  const show = process.argv.includes('--show'), folder = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (folder) fs.mkdirSync(folder, { recursive: true });
  const all = COUNTS.map((_, i) => measure(i + 1, { folder, show })), sum = (list, k) => list.reduce((s, m) => s + m[k], 0);
  for (const [label, list] of [['1 to 5', all.slice(0, 5)], ['6 to 10', all.slice(5)]]) {
    const s = (k) => sum(list, k);
    console.log(`${label}: ${s('comments')} conversations; on the right words ${s('place')}, in the right sentence ${s('sentence')}, right replies ${s('replies')}; exact corrections ${s('exact')} of ${s('exactOf')}, wrongly small ${s('false')}; same sentence together ${s('together')} of ${s('togetherOf')}; contradictions ${s('clash')} of ${s('clashOf')}, wrongly seen ${s('falseClash')}; question, praise, done ${s('kind')} of ${s('kindOf')}`);
  }
  console.log(`copies ${all.filter((m) => m.saved).length} of 10, with ${all.reduce((s, m) => s + (m.saved?.changes || 0), 0)} changes, ${all.reduce((s, m) => s + (m.saved?.replies || 0), 0)} replies, ${all.reduce((s, m) => s + (m.saved?.resolved || 0), 0)} resolved; longest read ${Math.round(Math.max(...all.map((m) => m.ms)))} ms`);
}
module.exports = { measure };
