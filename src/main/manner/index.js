'use strict';
// How a text reads: its level, its dialect, how its sentences are built, and whether its facts are still those of the
// text before. The model writes, the PC measures, and this is where it does. Nothing here asks a model or knows of Bob's
// other parts: the rewriter, the live typing, the card and the page all ask this one. See docs/100/DESIGN-wording.md, 4.1.
const lists = require('./lists');
const { check, sentences, countOf } = require('../text/demands');

// A first, simple inside, so that the others can build on the shapes. What is behind them comes next.
const read = () => null;
const deceives = () => false;
const spans = () => [];
const level = () => null;
const dialect = () => null;
const swap = (text) => ({ text, changes: [], open: [], how: 'table' });
const faults = (text) => sentences(text).filter(([a, b]) => countOf(text.slice(a, b), 'word') > 40).map(([from, to]) => ({ kind: 'long', from, to, words: countOf(text.slice(from, to), 'word') }));
const facts = (was, is, { less = false } = {}) => check(is, was, { loses: less }).map((b) => ({ kind: b.what, was: '', is: '', at: null }));
const restore = (was, is) => ({ text: is, did: [] });
const judge = (was, is, { less = false, free = false } = {}) => check(is, was, { loses: less, free }).map((b) => ({ what: b.what, say: b.say, from: 0, to: is.length, grave: true }));
const brief = () => '';
const tells = () => ({ said: '', met: null });

module.exports = { ...lists, read, deceives, spans, level, dialect, swap, faults, facts, restore, judge, brief, tells };
