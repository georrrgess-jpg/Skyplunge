'use strict';
// Four real works on sleep and memory, as a catalogue would give them, for jobs that need sources without a connection.
// Their abstracts are left out on purpose: they belong to others, and Bob has to cope with works that have none.
const { toBib, keysOf } = require('../../../src/main/scholar/bib');
const { givenOf } = require('../../../src/main/scholar');
const a = (s) => s.split('; ').map((n) => ({ family: n.split(', ')[0], given: n.split(', ')[1] }));
const works = [
  { type: 'article-journal', title: 'The memory function of sleep', author: a('Diekelmann, Susanne; Born, Jan'), 'container-title': 'Nature Reviews Neuroscience', issued: { 'date-parts': [[2010]] }, volume: '11', issue: '2', page: '114-126', DOI: '10.1038/nrn2762' },
  { type: 'article-journal', title: 'About sleep’s role in memory', author: a('Rasch, Björn; Born, Jan'), 'container-title': 'Physiological Reviews', issued: { 'date-parts': [[2013]] }, volume: '93', issue: '2', page: '681-766', DOI: '10.1152/physrev.00032.2012' },
  { type: 'article-journal', title: 'Sleep-dependent memory consolidation', author: a('Stickgold, Robert'), 'container-title': 'Nature', issued: { 'date-parts': [[2005]] }, volume: '437', issue: '7063', page: '1272-1278', DOI: '10.1038/nature04286' },
  { type: 'article-journal', title: 'Obliviscence during sleep and waking', author: a('Jenkins, John G.; Dallenbach, Karl M.'), 'container-title': 'The American Journal of Psychology', issued: { 'date-parts': [[1924]] }, volume: '35', issue: '4', page: '605-612', DOI: '10.2307/1414040' },
];
const keys = keysOf(works);
for (const w of works) w.id = keys.get(w);
module.exports = { works, bib: toBib(works, keys), given: givenOf(works, keys) };
