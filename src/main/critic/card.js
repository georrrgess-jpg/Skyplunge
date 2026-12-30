'use strict';
// What the user sees and hears of a verdict: the number, the points as bars, what to better first, and the versions side by
// side. A score is an opinion, and it says so.
const { pointsOf, kindOf } = require('./rubrics');

const NAMES = {
  wish: 'As asked', shape: 'Shape', detail: 'Detail', surface: 'Surface', light: 'Light', frame: 'Framing', natural: 'Natural', layout: 'Layout', type: 'Lettering', color: 'Color', craft: 'Finish', message: 'Message', words: 'Words', look: 'Look', proof: 'Evidence', groove: 'Groove', harmony: 'Harmony', hook: 'Hook', form: 'Form', mix: 'Mix',
  story: 'Story', cut: 'Cuts', sound: 'Sound', picture: 'Picture', clarity: 'Clarity', level: 'Loudness', pace: 'Pace', tone: 'Tone', works: 'Works', wiring: 'Wiring', code: 'Code', clear: 'Clarity', fit: 'Fit', print: 'Printable', strength: 'Strength', use: 'Use', method: 'Method', figures: 'Figures', again: 'Repeatable',
  content: 'Content', set: 'Typesetting', math: 'Formulas', sources: 'Sources', thread: 'Structure', substance: 'Substance', style: 'Style', voice: 'Voice', right: 'Correct', order: 'Order', read: 'Readable', safe: 'Robust', one: 'One fact each', ask: 'Questions', purpose: 'Purpose', finish: 'Finish', whole: 'Complete', quality: 'Quality', care: 'Care',
};
const WORDS = { structure: 'thread', flow: 'thread', organization: 'thread', content: 'substance', facts: 'substance', evidence: 'proof', letters: 'type', font: 'type', fonts: 'type', typography: 'type', colors: 'color', colour: 'color', colours: 'color', rhythm: 'groove', drums: 'groove', melody: 'hook', chords: 'harmony', arrangement: 'form', design: 'look', proportions: 'shape', cropping: 'frame', crop: 'frame', framing: 'frame', editing: 'natural', retouching: 'natural', texture: 'surface', textures: 'surface', materials: 'surface', language: 'style', wording: 'style', length: 'wish', topic: 'wish' };
const nameOf = (key) => NAMES[key] || `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
const n1 = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const end = (s) => s.replace(/[.\s]+$/, '');
const cut = (s, n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);

/** The point that somebody means by “structure”, or the weakest one. */
function pointBy(v, word) {
  const w = (word || '').toLowerCase(), key = WORDS[w] || w, about = pointsOf(kindOf(v.kind));
  return (w && (v.points.find((p) => p.name === key || nameOf(p.name).toLowerCase() === w) || v.points.find((p) => about.find((a) => a.key === p.name)?.is.includes(w)))) || (w ? null : [...v.points].sort((a, b) => a.score - b.score)[0] || null);
}

/** One sentence to be spoken. */
function line(v) {
  const first = v.findings[0], thing = v.where === 'made' ? 'my own work' : 'it';
  return `I’d give ${thing} ${n1(v.score)} out of 10.${first ? ` ${end(cut(first.place ? `The weakest place is ${/^(?:the|a|an|its?|my|your|every|all|each|both|no|“)\b|^“|\d/i.test(first.place) ? '' : 'the '}${first.place}: ${first.what}` : `What holds it back most: ${first.what}`, 130))}.` : v.strongest ? ` Best about it: ${end(v.strongest)}.` : ''}`;
}
const tally = (list) => (list.length === 1 ? 'it' : list.length === 2 ? 'the first two' : `the first ${['', '', 'two', 'three'][Math.min(3, list.length)]}`);

/** The whole of it, for the page of the job and for the clipboard. */
function text(v) {
  const rows = v.points.map((p) => `- **${nameOf(p.name)}** ${n1(p.score)}${p.why ? `: ${p.why}` : ''}`), top = v.findings.slice(0, 3), rest = v.findings.slice(3);
  const one = (f, i) => `${i + 1}. ${f.place ? `**${cap(f.place)}**: ` : ''}${end(f.what)}.${f.fix ? ` ${cap(end(f.fix))}.` : ''}`;
  return [`## ${n1(v.score)} out of 10`, rows.join('\n'), top.length ? `## Better first\n${top.map(one).join('\n')}` : '', rest.length ? `## After that\n${rest.map((f, i) => one(f, i + 3)).join('\n')}` : '', v.strongest ? `## Keep\n${cap(end(v.strongest))}.` : '',
    `${v.unheard ? 'I can see the project but not hear it, so nothing here is about its sound. ' : ''}${v.part ? 'I read what the window shows, which may not be all of it. ' : ''}This is an opinion, not a measurement.`].filter(Boolean).join('\n\n');
}

/** What happened in the rounds, as one sentence, for a thing that Bob made. */
function course(v) {
  const seen = (v.rounds || []).filter((r) => r.score !== null), first = seen[0], pick = seen.find((r) => r.n === v.pick) || seen.at(-1);
  if (v.score === null || v.score === undefined) return '';
  const went = seen.length > 1 && pick !== first && pick.score > first.score ? `I went over it ${seen.length - 1 === 1 ? 'once more' : `${seen.length - 1} more times`}, from ${n1(first.score)} to ${n1(pick.score)} out of 10` : `I looked at it as a critic and give it ${n1(v.score)} out of 10`;
  const back = (v.rounds || []).length > 1 && v.pick && v.pick < v.rounds.length ? '. My last change made it no better, so I kept the one before' : '';
  return `${went}${back}. That is my own opinion.`;
}

/** @param show (file) => something the bar can draw, or ''  @param acts what can be done with it */
function card(v, { show = () => '', acts = [] } = {}) {
  const seen = (v.rounds || []).filter((r) => r.picture), first = seen[0], pick = seen.find((r) => r.n === v.pick) || seen.at(-1);
  const pictures = (seen.length > 1 && first !== pick ? [{ label: 'First version', r: first }, { label: 'Now', r: pick }] : seen.length ? [{ label: '', r: pick }] : []).map(({ label, r }) => ({ label, score: r.score === null ? '' : n1(r.score), url: show(r.picture) })).filter((p) => p.url);
  return {
    type: 'critic', title: v.title, score: v.score === null || v.score === undefined ? '' : n1(v.score), note: 'My opinion',
    points: v.points.slice(0, 6).map((p) => ({ name: nameOf(p.name), score: p.score, words: n1(p.score), why: p.why || '' })),
    findings: v.findings.slice(0, 3).map((f) => ({ place: cap(f.place || ''), what: end(f.what), fix: cap(end(f.fix || '')) })), pictures, acts,
  };
}

module.exports = { card, line, text, course, pointBy, nameOf, tally, n1, cap, end };
