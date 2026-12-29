'use strict';
// Puts the sentences of a text in order without the model: what most of the text is about, where a sentence stands, and
// the turns of phrase with which writers announce what matters. It is what Bob uses without a key, and it costs nothing.
const { FIGURE } = require('./choose');

const STOP = new Set('a an the and or but if of to in on at by for from with without as is are was were be been being it its this that these those there here he she they we you i his her their our your my me us them which who whom whose what when where why how not no nor so than then too very can could will would shall should may might must do does did done have has had having into over under about after before between through during above below up down out off again further once all any both each few more most other some such only own same also just because while however'.split(' '));
const stem = (w) => w.toLowerCase().replace(/[’']s$/, '').replace(/(?:ational|ization|ations?|ments?|ingly|edly|ities|ing|ies|ied|ed|es|ly|s)$/, (end, at, all) => (all.length - end.length > 3 ? '' : end));
const terms = (s) => (s.match(/[\p{L}][\p{L}\p{N}’'-]+/gu) || []).filter((w) => !STOP.has(w.toLowerCase())).map(stem);

const LEGAL = /\b(?:agreement|part(?:y|ies)|terminat\w+|liab\w+|herein|pursuant|warrant\w*|confidential\w*|obligations?|shall|provider|customer|tenant|landlord|licensee|licensor)\b/gi;
const PAPER = /\b(?:in this (?:paper|work|study|article)|we (?:present|propose|show|find|found|introduce|develop\w*|describe|argue|report)|statement of need|et al|abstract|package|library)\b/gi;
const SUMMARY = /^(?:summary|abstract|statement of need|introduction|conclusions?)$/i;
const DEFINITION = /\b(?:is|are) (?:an? |the )(?:(?!(?:of|with|for|to|by) )[\w-]+ ){0,6}(?:library|package|toolkit|toolbox|framework|platform|system|tool|solution|methodology|language|interface|application|service)\b/i;
const INTRODUCES = /\b(?:we (?:present|introduce|propose|developed)|this (?:paper|study|work) .{0,20}(?:propos|introduc|present|describ)\w*|(?:implements?|provides?) .{0,55}(?:framework|interface|toolkit|platform|workflow))\b/i;
const EXPLAINS = /^(?:it|its|this (?:tool|package|method|approach|system)|the (?:tool|package|method|system)) (?:\w+ )?(?:aims?|goals?|purpose|uses?|works?|allows?|enables?|provides?|manages?|handles?|relies|offers?|implements?|performs?|supports?|combines?|builds?|generates?|creates?|computes?)\b/i;

// How a writer says "now comes what matters".
const MAIN = [
  [/\b(?:in this (?:paper|work|study|article)|this (?:paper|study|article|work|report)\b.{0,40}\b(?:present|propos|show|describ|introduc|argu)|we (?:present|propose|introduce|develop(?:ed)?|show|find|found|conclude|argue|recommend|believe))\b/i, 3],
  [/\b(?:in (?:short|summary|conclusion|essence)|to sum up|overall|the (?:answer|result|upshot|point|problem|main (?:point|reason|goal|finding)|key|goal|aim|purpose)\b.{0,40}\b(?:is|was|are|has been)|as a result|therefore|this means|that means|ultimately|most importantly|first and foremost|it turns out|our (?:goal|aim|hypothesis|results?|findings?))\b/i, 2],
  [/^(?:instead|so we)\b/i, 1.8],
  [/\b(?:however|nevertheless|rather than|instead of|but)\b/i, 0.9],
  [/\b(?:launched|released|introduced|helps?|allows?|enables?|provides?|improves?|reduces?|saves?|fills this gap|addresses|aims?)\b/i, 0.8],
  [DEFINITION, 2],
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
  [/\b(?:automatically renew|renew\w* automatically|unless .{0,60}notice|(?:sole|exclusive) (?:rights?|ownership)|(?:hereby )?assigns? (?:to \w+ )?(?:all|its)|may (?:immediately )?suspend|(?:obligations?|restrictions?) .{0,60}survive)\b/i, 3],
  [/\b(?:only with|require[sd]?|without|subject to)\b.{0,40}\b(?:prior|written|explicit|express)\b.{0,20}\b(?:consent|permission|approval)\b|\b(?:unrestricted|without (?:any )?(?:restriction|limitation|compensation)|perpetual|royalty.free)\b/i, 3],
  [/\b(?:deemed|presumed|considered) (?:to (?:have |be )?)?(?:accepted|approved|waived|consented|agreed)|\b(?:after|upon|following|when|once)\b.{0,55}\b(?:expir\w+|terminat\w+|end\w*)\b.{0,90}\b(?:delete|destroy|pay|return|retain|stop|cease)\b/i, 4],
  [/\b(?:without undue delay|no later than|not later than|as soon as practicable|immediately (?:report|notify)|within (?:the |a )?\w+ (?:notice|rejection|cure|acceptance) period)\b/i, 3],
  [/\b(?:aggregate|cumulative|maximum|total|limited to|not exceed|no more than|cap on)\b.{0,60}\b(?:liability|fees|damages|paid|payable|amount)\b|\bliability\b.{0,60}\b(?:limited to|not exceed|capped at)\b/i, 3],
  [/\b(?:fails? to|failure to|unless|otherwise|or else)\b.{0,100}\b(?:within|terminate|forfeit|waive|pay|suspend|refund|credit|accepted)\w*\b/i, 1.5],
  [/\b(?:must|shall|will|agrees? to)\b.{0,50}\b(?:pay|reimburse|delete|destroy|return|transfer|indemnify|defend|obtain|deliver|disclose|report|inform)\b/i, 1.3],
  [/\b(?:subject to|upon|after|before|without|within|during) .{0,35}\b(?:notice|days?|hours?|months?|consent|permission|approval|termination|expiration)\b/i, 0.7],
  [/^(?:\([a-z0-9ivx]+\) )?(?:if|unless|when|upon|provided that|except)\b[^,]*[;,]$|^\([a-z0-9ivx]+\) (?!.*\b(?:within|must|shall|will|may|not|notify|liable|responsible)\b)/i, -2],
  [/\b(?:remain\w* (?:liable|responsible)|responsible for .{0,60}(?:acts|omissions)|(?:data|security) (?:incident|breach).{0,60}notif\w+|governed by (?:a|an|its|another)|loss of (?:data|profit))\b/i, 2.5],
];
// A claim about the subject earns more than a passing mention of it. Dates, version
// numbers and examples are common in introductions and aren't results on their own.
const CLAIM = [
  [/\b(?:by|to|over|nearly|almost|about|roughly|approximately) (?:an? )?\d+(?:\.\d+)?\s*(?:%|percent\b|times\b)|\bfrom \d[\d,.]* (?:\w+ )?to \d/i, 2],
  [/\b(?:launched|released|introduc(?:e|ed)|propos(?:e|ed)|implements|announc(?:e|ed)|unveiled|made available|roll(?:ed|ing) out|we(?:’re|'re| are| have)? (?:creat|develop|build|design)\w*)\b/i, 1.3],
  [/\b(?:allow\w*|enabl\w*|empower\w*|makes? it (?:easier|possible)|aims?|designed|intended|ability|purpose|objective|mission)\b.{0,50}\bto \w+/i, 1.5],
  [/\b(?:increas\w+|decreas\w+|cut|reduc\w+|sav\w+|grew|fell|dropped|improv\w+|reach\w*|achiev\w*|down|up)\b.{0,40}(?:\d[\d,.]*\s*(?:%|percent|times|days?|hours?|weeks?|years?|minutes?|million|billion)|[$€£]\d)|\b(?:doubled|tripled|halved|outperformed|resulted in|led to|as a consequence|compared (?:to|with))\b/i, 2.5],
  [/\b(?:instead of|rather than|unlike|in contrast|for the first time|until now|no longer|first release|alternative to|replaces?|rebuild|redesign|reimplementation|in response to|addresses? (?:this|these|the)|(?:fills?|bridges?) (?:this|the) gap)\b/i, 1.7],
  [/\b(?:we (?:learned|found|realized|discovered|decided|set out|wanted|needed)|we should|you should|we (?:strongly )?recommend|the (?:lesson|takeaway)|the most (?:effective|important)|our (?:approach|solution|strategy|recommendation)|key (?:finding|takeaway|lesson|challenge))\b/i, 2],
  [/\b(?:only|just|less than|fewer than|more than|over|nearly) (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|several) (?:\w+ ){0,4}(?:in|over|since|per|out of|hundred|thousand|million)|\b(?:saving|reducing|cutting|lowering|raising|increasing|improving) (?:\w+ ){0,2}(?:costs?|expenses?|delays?|time|quality|efficiency|performance|productivity|access|risk)|\bcosts? .{0,30}\b(?:more|less|higher|lower)\b/i, 2.5],
  [/\b(?:success (?:depends?|depended|hinges?|hinged)|critical to|central to|it[’']s clear that|it is clear that|(?:right|best|better|wrong) (?:choice|option|fit|solution)|(?:often|too|increasingly|incredibly|more|less|highly) (?:\w+ )?(?:complex|difficult|expensive|slow|costly|risky))\b/i, 2.5],
  [/\b(?:but|while|however|although)\b.{0,220}\b(?:can[’']t|cannot|unable|don[’']t|doesn[’']t|only|not|never|limited|lack\w*|better|worse|complexity)\b/i, 2],
  [/\b(?:the example|for example|examples? (?:of|above|below)|home ?page|screen ?shot|named (?:after|for)|director of|member of|previously in|thanks to|publications?|tutorial|repository|documentation|available (?:on|at)|https?:|github\.com)\b|[,;]{2,}/i, -2],
];
const RESEARCH = [
  [/\b(?:we (?:present|propose|introduce|develop\w*|report|demonstrate)|this (?:study|paper|work|article) .{0,20}(?:propos|introduc|present|describ)\w*|(?:package|library|framework|software|toolkit|tool) (?:provides?|implements?|offers?|enables?|allows?|aims?))\b/i, 3],
  [/\b(?:goal|objective|purpose|aim) is to|(?:enables?|allows?) (?:the )?(?:users?|developers?|researchers?|scientists?|authors?|practitioners?) to|(?:provides?|implements?|offers?) .{0,60}(?:framework|interface|toolkit|platform|workflow)\b/i, 2.5],
  [/\b(?:predecessor|previous version|initially released|introduced by|proposed by|described by|first released|et al)\b|\(\d{4}\)/i, -1.5],
  [/\b(?:to (?:solve|address|overcome|meet)|fills? (?:a|this|the) (?:need|gap)|addresses? (?:these|this)|lack of|unfeasible|infeasible|intractable|not (?:always )?available|no (?:existing|other)|few (?:existing|available)|unnecessarily|previous (?:work|approaches)|existing (?:tools|methods|packages))\b/i, 2],
  [/\b(?:is (?:an? )?(?:response|extension|interface|wrapper|implementation)|is based on|is built on|[a-z]+ (?:package|library|framework|tool) (?:is|has|can))\b/i, 1.4],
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
  const paper = (all.match(PAPER) || []).length;
  const summary = blocks.some((b) => b.kind === 'h' && SUMMARY.test(b.text));
  const technical = paper > 0 || /\b(?:software|research|analysis|model|algorithm|method)\b/i.test(all);
  return paper > 3 || (summary && technical) ? 'paper' : 'article';
}

// Common terms alone don't make two clauses interchangeable. Keep changes to
// conditions, negation, quantities and dates visible, even in otherwise identical text.
const conditions = (text) => (text.toLowerCase().match(/\b(?:not|never|no|cannot|only|except|unless|without|before|after|must|may|shall|will|can|mustn['’]t|won['’]t|can['’]t)\b|\d[\d,.]*\d|\d/g) || []).join(' ');
function distinct(scored, bags, body) {
  const out = [], spare = [], seen = new Set(), groups = new Map();
  for (const one of scored) {
    const sentence = body[one.i].text, key = sentence.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    const group = conditions(sentence);
    if (!groups.has(group)) groups.set(group, new Map());
    const index = groups.get(group);
    const mine = bags[one.i], overlap = new Map();
    // Compare only sentences sharing terms. An all-pairs scan stalls on long documents.
    for (const word of mine) for (const i of index.get(word) || []) overlap.set(i, (overlap.get(i) || 0) + 1);
    const same = [...overlap].some(([i, count]) => count > 3 && count / (mine.length + bags[i].length - count) > 0.5);
    if (same) { spare.push(one); continue; }
    out.push(one);
    for (const word of mine) {
      if (!index.has(word)) index.set(word, []);
      index.get(word).push(one.i);
    }
  }
  return [...out, ...spare].map(({ n, kind }) => ({ n, kind }));
}

/**
 * @param text what sentences() gave: { list, words }  @param blocks the text itself
 * @param purpose what the reader wants to know, if anything
 * @returns [{ n, kind }] the most important first
 */
function ranked({ list, words }, blocks, purpose = '') {
  const type = kindOfText(blocks, words), body = list.filter((s) => !s.head), n = body.length;
  if (!n) return [];
  const bags = body.map((s) => [...new Set(terms(s.text))]), often = new Map();
  const concise = body.filter((s) => s.words < 13).length > n / 2;
  for (const bag of bags) for (const t of bag) often.set(t, (often.get(t) || 0) + 1);
  // A word in half of all sentences says nothing about one of them; a word that comes once is not the subject.
  const weight = (t) => { const c = often.get(t) || 0; return c < 2 ? 0 : Math.log(1 + c) * Math.log(1 + n / c); };
  // How close a sentence is to all the others: what most of them turn on is what the text is about.
  const sizes = bags.map((bag) => Math.sqrt(bag.reduce((t, w) => t + weight(w) ** 2, 0)) || 1), total = new Map();
  bags.forEach((bag, i) => { for (const w of bag) total.set(w, (total.get(w) || 0) + weight(w) / sizes[i]); });
  const near = bags.map((bag, i) => bag.reduce((t, w) => t + weight(w) * total.get(w), 0) / sizes[i] / n), nearest = Math.max(...near) || 1;
  const heads = new Set(list.filter((s) => s.head).flatMap((s) => terms(s.text)));
  const wanted = [...new Set(terms(purpose))].filter((w) => w.length > 2);
  const firstOf = new Set(), begun = new Set();
  for (const s of body) if (!begun.has(s.b)) begun.add(s.b), firstOf.add(s);
  const scored = body.map((s, i) => {
    const own = bags[i];
    let score = near[i] / nearest * (type === 'contract' ? 1 : 2);
    score += Math.min(1, own.filter((w) => heads.has(w)).length * 0.35);
    const main = sum(MAIN, s.text), against = sum(AGAINST, s.text), binding = type === 'contract' ? sum(BINDING, s.text) : 0, weak = sum(WEAK, s.text);
    const figure = FIGURE.test(s.text) && /(?<![\p{L}\d.])\d[\d.,]*(?!\p{L})/u.test(s.text) && !/\((?:see )?section \d|section \d+(?:\.\d+)? \(/i.test(s.text);
    if (type === 'contract') score += binding + against * 0.8 + (figure ? 0.5 : 0) + weak;
    else {
      const research = type === 'paper';
      score += main + against * 0.5 + sum(CLAIM, s.text) + weak;
      if (research) {
        score += sum(RESEARCH, s.text);
        // The first definition and how it works belong together. Related work
        // often describes several other tools in much the same language later.
        const previous = body[i - 1];
        if (i < n * 0.35 && (DEFINITION.test(s.text) || INTRODUCES.test(s.text))) score += 1;
        if (previous?.n === s.n - 1 && (DEFINITION.test(previous.text) || INTRODUCES.test(previous.text)) && EXPLAINS.test(s.text)) {
          score += 3;
          if (s.text.endsWith(':')) score += 2.5; // a statement of purpose can also introduce a list
        }
        if (i === 0 && (DEFINITION.test(s.text) || INTRODUCES.test(s.text))) score += 2;
      }
      if (firstOf.has(s)) score += 0.55;
      if (i < n * 0.25) score += research ? 1.25 : 1;
      if (i < n * 0.12) score += 0.5;
      if (research && i >= n * 0.6) score -= 1;
      if (/^(?:this|that|it|they|he|she|these|those|which|another|also|additionally)\b/i.test(s.text)) score -= 0.55;
      if (s.words > 10 && !/[.!?]["”’)]*$/.test(s.text)) score -= 1;
    }
    // Discount fragments and long sentences without discarding concise deadlines.
    if (s.words < 8) score -= 4; else if (s.words > 32) score -= (s.words - 32) * 0.075;
    const hit = wanted.filter((w) => own.some((t) => t === w || t.length > 4 && w.length > 4 && (t.startsWith(w) || w.startsWith(t)))).length;
    if (hit) {
      // A rare word in the question ("quarterly reports") is more discriminating
      // than a word shared by every clause. Keep strong matches ahead of side issues.
      const specific = own.filter((w) => wanted.includes(w) && often.get(w) === 1).length;
      score += 9 * hit / wanted.length + 1 + Math.min(2, specific);
    } else if (!concise && s.words < 13 && !figure && !binding && !main && !against && score < 2.5) score -= 4;
    const kind = hit && hit >= Math.min(2, wanted.length) ? 'answer' : against >= 1.6 && against >= main ? 'against' : figure ? 'number' : 'main';
    return { n: s.n, kind, score, i };
  })
   .sort((a, b) => Number(b.kind === 'answer') - Number(a.kind === 'answer') || b.score - a.score);
  return distinct(scored.filter((s) => s.score > -1), bags, body);
}

module.exports = { ranked, kindOfText };
