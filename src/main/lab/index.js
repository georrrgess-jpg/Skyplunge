'use strict';
// The topics of Discover: pictures one can go into, with handles that drive a small true model of the matter. What is told
// about them stands here in ./topics, one file each; how they look and what they reckon is in renderer/lab/topics.
//
//   { id, title, subject, hue, words: other names, idea: one line,
//     vars: [{ id, name, unit, min, max, step, start, digits, say, more, less, zero, words } or with options: [words] or on: true for a switch],
//     out: { id: { name, unit, digits } }, time: { span, unit, name, rate: units in a second, marks: [[from, words]], loop },
//     places: [{ id, name, size: metres of its width, parts: [{ id, name, at, label, r, inside, lens, out, what, does }] }],
//     layers: [{ id, name, on, words }], charts: [{ name, of: 'time' | the id of a value | 'own', id, lines: [[out, hue]], x, y }],
//     tries: [{ do, hint, when: a formula over values and results, in: a place, so }], notice: [{ ask, answer }],
//     tour: [{ say, in, part, set, show, t }] (the lesson with its example and its question stands in ./teach), near: [[id or a topic, how they hang together]], simple: what is left out }
//
// The names in formulas are the ids of values and results, and `t`.
const fs = require('fs');
const path = require('path');
const { compile } = require('../drawing/formula');

const ORDER = ['engine', 'power', 'heart', 'leaf', 'cell', 'water', 'matter', 'orbits', 'solar', 'plates', 'ramp', 'lens', 'sound', 'chords', 'circuit', 'market', 'interest', 'chance', 'fractions', 'slope', 'neural'];
let all = null;

/** Puts the trees in place of the formulas, so that the page has nothing to read. */
function ready(topic) {
  const names = [...topic.vars.map((v) => v.id), ...Object.keys(topic.out || {}), 't'];
  return { ...topic, tries: (topic.tries || []).map((x) => (x.when ? { ...x, when: compile(x.when, names).tree } : x)) };
}
function topics() {
  all ||= ORDER.filter((id) => fs.existsSync(path.join(__dirname, 'topics', `${id}.js`))).map((id) => ({ id, own: true, ...require(`./topics/${id}`) }));
  return all;
}
const plain = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const LEAD = /^(?:(?:how|why|what|when|where)(?: (?:do|does|did|is|are|a|an|the))* |(?:the|an?|about|some|into|inside) )+/;
const TAIL = / (?:works?|happens?|is made|are made|moves?|functions?|runs?|beats?|flies|fly|forms?|means?|is|are|behaves?|grows?|learns?|does)$/;
/** The topic itself in "how a four-stroke engine works". */
const core = (s) => plain(s).replace(LEAD, '').replace(TAIL, '').trim();
const one = (w) => (w.length > 3 ? w.replace(/(?:ies)$/, 'y').replace(/(?<!s)s$/, '') : w);
const bare = (s) => core(s).split(' ').map(one).join(' ');

/** The topic that is meant, by its name or one of its others. @param more topics that were made @returns it or null */
function find(name, more = []) {
  const want = bare(name);
  if (!want) return null;
  const names = (x) => [x.title, x.id, ...String(x.words || '').split(',')].map(bare).filter(Boolean), list = [...more, ...topics()];
  return list.find((x) => names(x).includes(want)) || list.find((x) => x.own && names(x).some((n) => n.includes(' ') && ` ${want} `.includes(` ${n} `)))
    || list.find((x) => x.own && names(x).filter((n) => ` ${want} `.includes(` ${n} `)).length > 1) || null; // "friction on a slope" has two of its names
}

/** Only if it is called just that, or by one of its first two other names: "teach me photosynthesis", not "teach me light". */
const named = (name) => { const want = bare(name); return topics().find((x) => [x.title, x.id, ...String(x.words || '').split(',').slice(0, 2)].map(bare).includes(want)) || null; };

module.exports = { topics, ready, find, named, core, plain, bare, ORDER };
