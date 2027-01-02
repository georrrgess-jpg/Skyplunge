'use strict';
// "How long do I boil an egg?" "About six minutes." "Right, they're in." Now they want the six minutes to run, and nobody has to
// say "set a timer for six minutes" for it. Here is told which answers name such a length, and which short words say it has begun.
const { remembered, understood } = require('../later');

const { spanIn, spanText, toNumber, NUMBER, MINUTE, HOUR } = require('../tasks/when');

const DOES = 'boil|bake|cook|roast|fry|steam|steep|brew|simmer|grill|poach|blanch|rest|rise|prove|proof|soak|microwave|chill|freeze|defrost|thaw|marinate|marinade|toast|sear|braise|whip|knead|set|dry|cure|infuse|stand|cool|hold|plank|stretch|wait|leave|keep|need|take|go|stay|be';
/** It is about something that they do by the clock, and not about a journey, a film or a job. */
const HANDS = /\b(?:boil|bak|cook|roast|fry|fri|steam|steep|brew|simmer|grill|poach|blanch|rise|prove|proof|soak|microwav|chill|freez|defrost|thaw|marinat|toast|sear|brais|whip|knead|cure|infus|plank|stretch)\w*\b|\b(?:eggs?|pasta|spaghetti|rice|tea|coffee|dough|bread|pizza|cake|oven|pan|pot|fridge|freezer|potatoes|chicken|steak|salmon|fish|vegetables|broccoli|noodles|glue|paint|varnish|plaster|hair dye|face mask|mask|ice pack)\b/i;
const ASKS = new RegExp(`\\b(?:how (?:long|many (?:minutes|hours))|what(?:'s| is) the (?:cooking|baking|boiling|brewing|steeping|resting) time|when (?:is|are) .{2,40} done)\\b(?=[^]*\\b(?:${DOES}|\\w+ing)\\b|[^]*\\bdone\\b)`, 'i');
const FAR = /\b(?:drive|flight|fly|walk|train|bus|film|movie|meeting|battery|deliver\w*|keep(?:s)? (?:in|fresh)|last|lasts|learn|get (?:to|there)|expire|store|stored|leftovers?|calories)\b/i;

const THEY = "(?:they|it|she|he|that|this|everything|the \\p{L}+(?: \\p{L}+)?|my \\p{L}+(?: \\p{L}+)?)";
const LEAD = '(?:(?:right|okay|ok|so|good|great|thanks|thank you|alright|all right|perfect|now|well|bob|and|yes|yeah)[ ,.!]+)*';
const PLACE = '(?:in|on|going|boiling|cooking|baking|simmering|steeping|brewing|roasting|frying|soaking|resting|rising|under way|in (?:the |my )?(?:oven|water|pot|pan|cup|bowl|fridge|freezer|microwave|air ?fryer)|on (?:the )?(?:heat|hob|stove|grill|face))';
const AGO = `(?:,? (?:for |since )?(?:about )?(${NUMBER}|a|half a) minutes?(?: ago| (?:now|already))?)?`;
const BEGUN = [
  new RegExp(`^${LEAD}${THEY}(?:'s|'re| is| are| went| just went| have gone| has gone)(?: all| just| both)?(?: now)? ${PLACE}(?: now)?${AGO}$`, 'iu'),
  new RegExp(`^${LEAD}(?:i've|i have|i|we've|we) (?:just |now )?(?:put|dropped|popped|placed|got|started|poured|turned) ${THEY.replace('they', 'them')}(?: (?:in|on|over))?(?: (?:the |my )?(?:oven|water|pot|pan|cup|bowl|fridge|freezer|microwave|air ?fryer))?(?: now)?${AGO}$`, 'iu'),
  new RegExp(`^${LEAD}(?:just |then |you can )?(?:go(?: ahead(?: and start)?)?|start|begin|now|starting now|time it|time (?:it|that|them) for me|start (?:it|the clock|counting|timing|the time|the timer)|(?:set|start|put on) (?:the|a|that|me a) timer(?: for (?:it|that|them|me))?|count it down|tell me when(?: (?:it's|they're|it is|they are|the time's|time's) (?:done|ready|up))?|let me know when (?:it's|they're|time's) (?:done|ready|up))$`, 'iu'),
  new RegExp(`^${LEAD}(?:eggs?|pasta|rice|dough|pizza|bread|cake|tea) (?:is |are )?in(?: now)?$`, 'iu'),
];
/** "Okay, they're in now" is a wish only straight after the answer; these stand by themselves for longer. */
const PLAIN = /\b(?:timer|time (?:it|that|them)|tell me when|let me know)\b/i;

const clean = remembered((s) => String(s || '').trim().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.!?,\s]+$/, '').replace(/,? please$/i, ''));
const COUNTED = new RegExp(`(?:^|\\s)(${NUMBER})(?: ?(?:to|-|–|or|and) ?)(${NUMBER}) ?(minutes?|mins?|hours?)\\b`, 'i');

/**
 * The one length that an answer names for what was asked.
 * @returns { ms, upTo } or null; upTo where he named two, "ten to twelve minutes"
 */
function lengthIn(question, answer) {
  const q = clean(question), a = clean(answer).replace(/\b(?:about|around|roughly|some|another|exactly)\b /gi, '');
  if (!ASKS.test(q) || !HANDS.test(q) || FAR.test(q)) return null;
  const range = COUNTED.exec(a);
  let found = null, rest = '';
  if (range) {
    const unit = /^h/i.test(range[3]) ? HOUR : MINUTE, [x, y] = [toNumber(range[1]), toNumber(range[2])];
    if (!(x > 0) || !(y > x)) return null;
    found = { ms: x * unit, upTo: y * unit };
    if ((spanIn(a.slice(0, range.index))?.ms || 0) > 0) return null;
    rest = a.slice(range.index + range[0].length);
  } else {
    const one = spanIn(a);
    if (!one) return null;
    found = { ms: one.ms };
    rest = a.slice(one.at + one.said.length);
  }
  // A second length is a second step, or another way of having it. Only the first kind leaves no doubt about where to begin.
  const more = spanIn(rest);
  if (more && !/\b(?:then|rest|after(?:wards| that)?|before (?:serving|cutting|eating)|let (?:it|them) (?:stand|sit|cool|rest)|turn|flip|stir|cold water|cool)\b/i.test(rest)) return null;
  return found.ms >= 20e3 && found.ms <= 24 * HOUR ? found : null;
}

/** Whether this says that it has begun. @returns { ago: ms, plain } or null */
const begun = understood((text) => {
  const t = clean(text);
  if (!t || t.length > 90) return null;
  for (const re of BEGUN) {
    const m = re.exec(t);
    if (!m) continue;
    const said = m[1]?.toLowerCase(), n = !said ? 0 : said === 'a' ? 1 : /half/.test(said) ? 0.5 : toNumber(said);
    return n >= 0 ? { ago: n * MINUTE, plain: PLAIN.test(t) } : null;
  }
  return null;
});

const FOOD = '(eggs?|pasta|spaghetti|rice|tea|coffee|dough|bread|pizza|cake|cookies|potatoes|chicken|steak|salmon|fish|vegetables|broccoli|noodles|glue|paint|varnish|plaster|mask|plank)';
const BARE = [new RegExp(`^(.{3,40}?),? (?:for|on) (?:the |my |a )?${FOOD}$`, 'i'), new RegExp(`^(?:the |my )?${FOOD}[:,]? (?:for )?(.{3,40})$`, 'i')];
/** "Quick, three minutes for the eggs!" is a timer, whoever leaves out the word. @returns { ms, what } or null */
function bare(text) {
  const t = clean(text).replace(/^(?:(?:quick(?:ly)?|hurry|now|okay|ok|hey|bob|please|just|and)[ ,!]+)+/i, '').replace(/,? (?:please|now|quick(?:ly)?)$/i, '');
  for (const [i, re] of BARE.entries()) {
    const m = re.exec(t), said = m && m[i ? 2 : 1].trim(), one = said && spanIn(said);
    if (one && one.said.length === said.replace(/^(?:for |exactly )/i, '').length && one.ms <= 24 * HOUR) return { ms: one.ms, what: m[i ? 1 : 2].toLowerCase() };
  }
  return null;
}

/** What it is for, from their own question: "the eggs", or ''. */
function forWhat(question) {
  const m = new RegExp(`\\b${FOOD}\\b`, 'i').exec(question);
  return m ? m[1].toLowerCase() : '';
}

module.exports = { lengthIn, begun, bare, forWhat, spanText };
