'use strict';
// Puts the sentences of a text in order without the model: what most of the text is about, where a sentence stands, and
// the turns of phrase with which writers announce what matters. It is what Bob uses without a key, and it costs nothing.
const { FIGURE } = require('./choose');

const STOP = new Set('a an the and or but if of to in on at by for from with without as is are was were be been being it its this that these those there here he she they we you i his her their our your my me us them which who whom whose what when where why how not no nor so than then too very can could will would shall should may might must do does did done have has had having into over under about after before between through during above below up down out off again further once all any both each few more most other some such only own same also just because while however'.split(' '));
const stem = (w) => w.toLowerCase().replace(/[’']s$/, '').replace(/(?:ational|ization|ations?|ments?|ingly|edly|ities|ing|ies|ied|ed|es|ly|s)$/, (end, at, all) => (all.length - end.length > 3 ? '' : end));
const terms = (s) => (s.match(/[\p{L}][\p{L}\p{N}’'-]+/gu) || []).filter((w) => !STOP.has(w.toLowerCase())).map(stem);

const LEGAL = /\b(?:agreement|part(?:y|ies)|terminat\w+|liab\w+|herein|pursuant|warrant\w*|confidential\w*|obligations?|shall|provider|customer|tenant|landlord|licensee|licensor)\b/gi;
const PAPER = /\b(?:in this (?:paper|work|study|article)|we (?:present|propose|show|find|found|introduce|develop\w*|describe|argue|report)|statement of need|et al|abstract|package|library)\b/gi;

// How a writer says "now comes what matters".
const MAIN = [
  [/\b(?:in this (?:paper|work|study|article)|this (?:paper|study|article|work|report)\b.{0,40}\b(?:present|propos|show|describ|introduc|argu)|we (?:present|propose|introduce|develop(?:ed)?|show|find|found|conclude|argue|recommend|believe))\b/i, 3],
  [/\b(?:in (?:short|summary|conclusion|essence)|to sum up|overall|the (?:answer|result|upshot|point|problem|main (?:point|reason|goal|finding)|key|goal|aim|purpose)\b.{0,40}\b(?:is|was|are|has been)|as a result|therefore|this means|that means|ultimately|most importantly|first and foremost|it turns out|our (?:goal|aim|hypothesis|results?|findings?))\b/i, 2],
  [/^(?:instead|so we)\b/i, 1.8],
  [/\b(?:however|nevertheless|rather than|instead of|but)\b/i, 0.9],
  [/\b(?:launched|released|introduced|helps?|allows?|enables?|provides?|improves?|reduces?|saves?|fills this gap|addresses|aims?)\b/i, 0.8],
  [/\b(?:is|are) (?:an? )?(?:[\w-]+ ){0,4}(?:library|package|toolkit|toolbox|framework|platform|system|tool|solution|methodology|language)\b/i, 2],
];
const AGAINST = [
  [/\b(?:risks?|dangers?|drawbacks?|downsides?|limitations?|shortcomings?|disadvantages?|caveats?|unfortunately|fail(?:s|ed|ure|ures)?|cannot|can(?:’|')t|impossible|prohibitively|not (?:always )?(?:sustainable|available|suitable|possible)|significant challenge|barrier|crisis|outages?|gaps? in|only a|lack(?:s|ing)?)\b/i, 1.6],
  [/\b(?:non-refundable|not (?:be )?(?:liable|responsible)|sole(?:ly)?(?: and)? (?:exclusive|liab|responsib|remed)\w*|exclusive remed\w+|entire liability|as is|disclaims?|automatically renew|suspend|without notice|for any or no reason|irrevocabl\w+|remains? (?:responsible|liable)|deemed|expire|forfeit|penalt\w+|under no circumstances|in no event|not be more than|waive\w*|will not|shall not|may not|must)\b/i, 2],
];
// What binds, in a contract.
const MANY = '(?:(?:\\w+ )?\\(?\\d+\\)?|one|two|three|four|five|six|seven|ten|twelve|fourteen|thirty|sixty|ninety)', SPAN = '(?:business |working )?(?:days?|hours?|weeks?|months?|years?)';
const BINDING = [
  [new RegExp(`\\b(?:within|at least|no later than|not later than|more than|up to) ${MANY} ${SPAN}\\b|\\b${MANY} ${SPAN}[’']? (?:(?:\\w+ )?notice|before|in advance|prior)\\b`, 'i'), 3],
  [/\b(?:automatically renew|renews? (?:by itself|automatically))|non-refundable|suspend|not disclose|under no circumstances|cumulative liability|exclusive remed|either party may terminate|terminat\w+ .{0,30}(?:any or no|convenience|immediately)/i, 3],
  [/\b(?:refunds?|liab(?:le|ility)|assigns? all right|retains? all right|survive|only with .{0,30}(?:permission|consent)|prior (?:written )?(?:consent|permission|approval)|without (?:any )?restriction|third part(?:y|ies)|notify)\b/i, 1.5],
];
const WEAK = [
  [/^(?:for (?:example|instance)|such as|e\.g\.|specifically|additionally|furthermore|moreover|in addition|also|plus|further)\b/i, -1.4],
  [/\?["”’)]*$/, -2],
  [/^["“‘]/, -0.9],
  [/[:]$/, -2.5],
  [/\b(?:figure|fig\.|table|see (?:the|our)|click|below (?:is|we)|what follows|please|visit|editor[’']s note|guest post|blog post|series|github page|gallery|wiki|licensed under|install)\b/i, -1.5],
  [/\bmeans (?:the|these|when|any|a)\b|\bhave the meanings?\b|following sections will survive/i, -2.5],
  [/\bsaid\b/i, -0.7],
  [/^(?:some months ago|this past|in starting|for (?:users|students|data)|finally, for|life is|clearly|here at)\b/i, -0.8],
];
const sum = (rules, text) => rules.reduce((n, [is, worth]) => n + (is.test(text) ? worth : 0), 0);

function kindOfText(blocks, words) {
  const all = blocks.map((b) => (typeof b === 'string' ? b : b.text)).join('\n');
  if ((all.match(LEGAL) || []).length > words / 40) return 'contract';
  return (all.match(PAPER) || []).length > 3 ? 'paper' : 'article';
}

/**
 * @param text what sentences() gave: { list, words }  @param blocks the text itself
 * @param purpose what the reader wants to know, if anything
 * @returns [{ n, kind }] the most important first
 */
function ranked({ list, words }, blocks, purpose = '') {
  const type = kindOfText(blocks, words), body = list.filter((s) => !s.head), n = body.length;
  if (!n) return [];
  const bags = body.map((s) => terms(s.text)), often = new Map();
  for (const bag of bags) for (const t of new Set(bag)) often.set(t, (often.get(t) || 0) + 1);
  // A word in half of all sentences says nothing about one of them; a word that comes once is not the subject.
  const weight = (t) => { const c = often.get(t) || 0; return c < 2 ? 0 : Math.log(1 + c) * Math.log(1 + n / c); };
  // How close a sentence is to all the others: what most of them turn on is what the text is about.
  const sizes = bags.map((bag) => Math.sqrt([...new Set(bag)].reduce((t, w) => t + weight(w) ** 2, 0)) || 1), total = new Map();
  bags.forEach((bag, i) => { for (const w of new Set(bag)) total.set(w, (total.get(w) || 0) + weight(w) / sizes[i]); });
  const near = bags.map((bag, i) => [...new Set(bag)].reduce((t, w) => t + weight(w) * total.get(w), 0) / sizes[i] / n), nearest = Math.max(...near) || 1;
  const heads = new Set(list.filter((s) => s.head).flatMap((s) => terms(s.text)));
  const wanted = [...new Set(terms(purpose))].filter((w) => w.length > 2);
  const firstOf = new Set(), begun = new Set();
  for (const s of body) if (!begun.has(s.b)) begun.add(s.b), firstOf.add(s);
  const scored = body.map((s, i) => {
    const bag = bags[i], own = [...new Set(bag)];
    let score = near[i] / nearest * (type === 'contract' ? 1 : 2.5);
    score += Math.min(1, own.filter((w) => heads.has(w)).length * 0.35);
    const main = sum(MAIN, s.text), against = sum(AGAINST, s.text), binding = type === 'contract' ? sum(BINDING, s.text) : 0, weak = sum(WEAK, s.text);
    const figure = FIGURE.test(s.text) && /(?<![\p{L}\d.])\d[\d.,]*(?!\p{L})/u.test(s.text) && !/\((?:see )?section \d|section \d+(?:\.\d+)? \(/i.test(s.text);
    if (type === 'contract') score += binding + against * 0.8 + (figure ? 0.5 : 0) + weak;
    else score += main * (type === 'paper' ? 1.2 : 1) + against * 0.6 + (figure ? 0.7 : 0) + weak;
    if (type !== 'contract') {
      if (firstOf.has(s)) score += 0.9; // a paragraph mostly begins with its point
      if (i < n * 0.12) score += 0.8;
    }
    // Under eight words a sentence hangs on its neighbours, over forty-five it eats the whole budget.
    if (s.words < 8) score -= 3; else if (s.words > 45) score -= (s.words - 45) * 0.04;
    const hit = wanted.filter((w) => own.some((t) => t === w || t.length > 4 && w.length > 4 && (t.startsWith(w) || w.startsWith(t)))).length;
    if (hit) score += 6 * hit / wanted.length + 1;
    const kind = hit && hit >= Math.min(2, wanted.length) ? 'answer' : against >= 1.6 && against >= main ? 'against' : figure ? 'number' : 'main';
    return { n: s.n, kind, score, i };
  })
   .sort((a, b) => b.score - a.score);
  // The same said twice is marked once.
  const out = [], spare = [];
  for (const one of scored) {
    const mine = new Set(bags[one.i]);
    const same = out.some((o) => { const b = new Set(bags[o.i]), both = [...b].filter((t) => mine.has(t)).length; return both > 3 && both / (mine.size + b.size - both) > 0.5; });
    (same ? spare : out).push(one);
  }
  return [...out, ...spare].filter((s) => s.score > -1).map(({ n: at, kind }) => ({ n: at, kind }));
}

module.exports = { ranked, kindOfText };
