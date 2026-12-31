'use strict';
// Whether somebody wants a document, or means the one that was just made. Which things are documents stands in the one table
// of all makers, ../parts.js; here are only the changes to one, and what a wish says about its form.
const { madeBy } = require('../parts');

const OTHER = /\b(?:latex|overleaf|beamer|typst|jupyter|notebook|r ?markdown|powerpoint|canva|google docs?|gimp)\b/i; // named: then it is for that one
/** Said without naming a tool: the table knows the names. */
const wants = (text) => !OTHER.test(text) && madeBy(text, (key) => key === 'document')?.sure === true;

const PIECE = /\b(?:headings?|headlines?|title|sub ?title|paragraphs?|sections?|chapters?|sentences?|greeting|closing|signature|sign(?:ature)? lines?|clauses?|tables?|rows?|columns?|charts?|figures?|totals?|sums?|tax|vat|discount|items?|positions?|due date|dates?|number|address|sender|recipient|profile|experience|education|skills|side ?bar|margins?|fonts?|letters|colou?rs?|theme|design|layout|look|style|cover|pages?|footer|contents|steps?|boxes|check ?boxes|lines|photo|picture|drawing|logo|quote|tip|sources?|summary|introduction|intro|conclusion|tone|wording|text|recipes?|ingredients)\b/i;
const NOT = /\b(?:volume|screen|song|music|brightness|browser|tab|desktop|wall ?paper|alarm|timer|reminder|web ?(?:page|site)|slides?|video|(?:in|on) (?:the |my )?(?:open |other )?(?:word|excel|outlook))\b/i;
const HOW = /\b(?:short(?:er|en)|long(?:er)?|formal|friendl(?:y|ier)|polite(?:r)?|firm(?:er)?|simpler|plainer|one page|two pages|landscape|a[45]|letter size|in (?:english|german|french|spanish|italian|dutch|polish|portuguese))\b/i;
const follows = (text) => !NOT.test(text) && (PIECE.test(text) || HOW.test(text));

const NUMBER = { one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10 }, COUNT = '\\d{1,2}|one|single|two|three|four|five|six|eight|ten';
/** @returns { pages: the most that were asked for, least, size } 0 and '' for what is not said */
function details(text) {
  const t = String(text), many = new RegExp(`\\b(${COUNT})(?: ?(?:to|-|–|or) ?(${COUNT}))?[- ](?:a[45] )?(?:pages?|pagers?|sides?)\\b(?! \\d)`, 'i').exec(t), n = (w) => NUMBER[w?.toLowerCase()] || Number(w) || 0, one = /\bon (?:just |only )?(?:one|a single) (?:page|sheet)\b|\ba page long\b/i.test(t) ? 1 : /\ba page or two\b/i.test(t) ? 2 : 0;
  return { least: n(many?.[1]), pages: one || n(many?.[2]) || n(many?.[1]), size: /\ba5\b/i.test(t) ? 'a5' : /\ba3\b/i.test(t) ? 'a3' : /\b(?:us |american )letter\b|\bletter[- ]size/i.test(t) ? 'letter' : /\ba4\b/i.test(t) ? 'a4' : '' };
}

/** A change that the small model can write by itself. */
const small = (t) => /^(?:change|set|put|make) (?:the )?(?:date|due date|number|name|title|closing|greeting|quantity|price|tax|discount) (?:to|as|at)\b.{1,60}$/i.test(t) || /^(?:add|remove|delete|take out) (?:the |a )?(?:footer|kicker|subtitle|lead|cover|page numbers?|tip|quote)$/i.test(t);

module.exports = { wants, follows, details, small };
