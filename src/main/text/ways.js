'use strict';
// What a wish says about how a text is to read: its level and dialect, how its sentences are built, several versions to
// choose from, what has to stay, and what went missing. ./wishes.js finds out whether a sentence is about a text at all
// and has its own rules for most of them; here stands what goes beyond a word like "friendlier". The levels and dialects
// themselves are known by ../manner alone.
const manner = require('../manner');
const { SCOPE, scopeIn } = require('./demands');

const COUNT = '(?:two|three|four|five|six|2|3|4|5|6|a few|a couple(?: of)?|some|several|multiple|many|a handful of|different)';
const FEW = { two: 2, three: 3, four: 4, five: 5, six: 6, 'a couple': 2, 'a couple of': 2 };
const MOST = 4, USUAL = 3; // versions; more than that nobody reads
const many = (s) => Math.min(MOST, Math.max(2, FEW[s?.toLowerCase()] ?? (Number(s) || USUAL)));
const ONE_OF = '(?:versions?|options?|alternatives?|variants?|variations|takes|drafts|rewrites|rewordings|rephrasings|suggestions|possibilities|ways)';
const ASK_FOR = "(?:(?:(?:can|could) you )?(?:give|show|write|make|get|suggest|offer|find|come up with|create|do|draft|try|propose)(?: me| us)?|(?:i(?:'d)? (?:want|need|like)|can i (?:have|see|get)|let me (?:have|see))(?: to (?:see|have))?|what are)";
const THIS = '(?:[\\u0001-\\u0005]|this one|all (?:of )?(?:this|that|it)|this|these|that|those|it|them)';
const SAYING = '(?:to |of |how to )?(?:say|saying|put|putting|word|wording|phrase|phrasing|write|writing|express|expressing|reword|rephrase)';
const LIKE = '(?:(?:other|more|new|different|alternative|possible|clearly|very|really|quite|slightly|better|a bit|\\w+er|(?:more|less) \\w+|formal|informal|casual|friendly|polite|professional|simple|short|long|direct|academic|funny|creative)(?:,| and)? )*';
/** "Three versions of this", "a few ways to say it": [which count]. Without "this" only what cannot be about anything else. */
const SEVERAL = [
  new RegExp(`^${ASK_FOR} (?:the )?(${COUNT}) ${LIKE}${ONE_OF}(?: (?:(?:of |for )?${SAYING}|of|for|to|on|how))? ${THIS}(?=$|[ ,;])(.*)$`, 'i'),
  new RegExp(`^${ASK_FOR} (?:the )?(${COUNT}) ${LIKE}(?:versions|rewrites|rewordings|rephrasings)()$`, 'i'),
  new RegExp(`^(?:say|write|re-?write|re-?word|re-?phrase|paraphrase|put|phrase|word|express|do) ${THIS} (?:in )?(${COUNT}) ${LIKE}(?:ways|versions|styles|times)(?=$|[ ,;])(.*)$`, 'i'),
  new RegExp(`^(${COUNT}) ${LIKE}(?:versions|ways|options|alternatives)(?: (?:${SAYING}|of|for))? ${THIS}()$`, 'i'),
];
/** Right after a change, when it can only be about that. `more`: what stands there now stays one of them. */
const MORE_ONES = new RegExp(`^(?:${ASK_FOR} )?(?:(?:(another) )?(${COUNT}) )?((?:some |a few )?more |other |new |different )?${LIKE}${ONE_OF}(?: to choose from| of (?:it|that|this))?$`, 'i');
/** The long rules take a while to get ready, and most of what is said has none of these words. */
const MAY_BE = /\b(?:versions?|options?|alternatives?|variants?|variations|takes|drafts|rewrites|rewordings|rephrasings|suggestions|possibilities|ways|styles|times)\b/i;
function several(t) {
  if (!MAY_BE.test(t)) return null;
  for (const r of SEVERAL) {
    const m = r.exec(t);
    if (m) return { count: many(m[1]), rest: m[2] || '' };
  }
  return null;
}
function moreOnes(t) {
  if (!MAY_BE.test(t)) return null;
  const m = MORE_ONES.exec(t);
  if (!m || !/(?:s|versions)$/i.test(t.replace(/ (?:to choose from|of (?:it|that|this))$/i, '')) || (!/\b(?:more|other|another|new|different)\b/i.test(t) && !/\b(?:versions|rewordings|rephrasings|rewrites)\b/i.test(t))) return null;
  return { count: many(m[2] || (m[3] && 'two')), more: !!(m[1] || /more/i.test(m[3] || '')) };
}

// --- one of those on the card --------------------------------------------------------------------------
const NTH = { first: 1, one: 1, 1: 1, second: 2, two: 2, 2: 2, third: 3, three: 3, 3: 3, fourth: 4, four: 4, 4: 4, last: -1 };
const TAKE = "(?:(?:i(?:'ll| will| would|'d)? (?:take|like|want|prefer|choose|go with|use|have|liked|preferred)|use|take|go (?:with|for)|choose|pick|put in|insert|give me|make it|let's (?:use|take|go with)|keep|try|put) )?";
const PICK = new RegExp(`^${TAKE}(?:the |your |number |version |option |no\\.? )*(first|second|third|fourth|one|two|three|four|[1-4]|last)(?: (?:one|version|option|of them))?(?: (?:in(?: there)?|please|instead|better|best|most|is (?:the )?(?:best|good|better|fine|nice|nicer|nicest|perfect|great|it)|sounds (?:best|good|better|nice)))*$`, 'i');
const SUPER = { shortest: 'short', briefest: 'short', longest: 'long', simplest: 'easy', easiest: 'easy', plainest: 'easy', hardest: 'hard' };
const PICK_BY = new RegExp(`^${TAKE}the (${Object.keys(SUPER).join('|')})(?: (?:one|version|option|of them))?(?: (?:in|please))*$`, 'i');
const WHICH = new RegExp(`^which (?:one|version|option|of them|of these)?(?: of (?:them|these))? ?(?:is|sounds|reads|looks) (?:the )?(${Object.keys(SUPER).join('|')})(?: (?:one|version|to (?:read|understand)))?$`, 'i');
/** What is said about the versions on the card. @returns { which: 1…4 or -1 } | { by: 'easy', only asked: tell } */
function picks(t) {
  let m = PICK.exec(t);
  if (m) return { which: NTH[m[1].toLowerCase()] };
  if ((m = PICK_BY.exec(t))) return { by: SUPER[m[1].toLowerCase()] };
  if ((m = WHICH.exec(t))) return { by: SUPER[m[1].toLowerCase()], tell: true };
  return null;
}

// --- what has to stay, and what went missing ------------------------------------------------------------
const KINDS = [
  ['number', /^(?:numbers?|figures?|amounts?|prices?|sums?|percentages?|measurements?|units?|values?)$/], ['date', /^(?:dates?|times?|days?|deadlines?)$/], ['name', /^(?:names?|people|places)$/],
  ['quote', /^(?:quotes?|quotations?)$/], ['code', /^(?:code|commands?|file ?names?)$/], ['link', /^(?:links?|urls?|addresses)$/], ['citation', /^(?:citations?|references?|sources?|footnotes?)$/], ['all', /^(?:facts?|details?|data|information|everything important)$/],
];
const THINGS = 'numbers?|figures?|amounts?|prices?|sums?|percentages?|measurements?|units?|values?|dates?|times|days|deadlines?|names?|people|places|quotes?|quotations?|code|commands?|file ?names?|links?|urls?|addresses|citations?|references|sources|footnotes?|facts?|details|data|information';
const STAYS = new RegExp(`\\b(?:keep(?:ing)?|leave|leaving|(?:don't|do not|without|never|not) (?:chang\\w+|touch\\w*|los\\w+|drop\\w*|alter\\w*|remov\\w+|mess\\w* with)|stop (?:changing|touching|dropping)|preserv\\w+|retain\\w*) (?:(?:all|any|of|the|my|these|those|its|exact|original|important|key|every) )*((?:${THINGS})(?:(?:,|,? and|,? or) (?:the |my |all )?(?:${THINGS}))*)\\b`, 'i');
const ONLY_STAYS = new RegExp(`^(?:(?:but|and|please|just|also) )*${STAYS.source.slice(2)}(?: (?:in|there|please|as (?:they|it) (?:are|is|were|was)|unchanged|the same|untouched|alone|exact(?:ly)?|back in|the way they are))*$`, 'i');
const kindsIn = (words) => [...new Set(words.toLowerCase().split(/,| and | or /).map((w) => w.replace(/^(?:the|my|all) /g, '').trim()).filter(Boolean).map((w) => KINDS.find(([, r]) => r.test(w.replace(/^(?:the|my|all) /, '')))?.[0]).filter(Boolean))];
/** "… but keep the numbers": the kinds of facts that must not go, whatever else was said. */
function stays(t) {
  const m = STAYS.exec(t);
  return m ? kindsIn(m[1]) : [];
}
const LOST = [
  /^(?:(?:no|but|hey|wait|hm+|sorry|and|bob)[, ]+)*(?:you|it|that|this|your version|the new (?:one|version))(?:'ve| have| has|'s)? (?:just |also |now )?(?:lost|left out|forgot(?:ten)?(?: about)?|dropped|removed|missed|skipped|cut(?: out)?|deleted|took out|omitted|is missing|are missing)(?: to (?:mention|say|include)| out)? (.{2,80})$/i,
  /^(?:(?:no|but|hey|wait|hm+|sorry|and|bob)[, ]+)*(?:there(?:'s| is| are) )?(.{2,80}?) (?:is|are|was|went|got) (?:now )?(?:missing|gone|lost|left out)(?: now)?$/i,
  /^(?:(?:no|but|hey|wait|hm+|sorry|and|bob)[, ]+)*(?:what happened to|where did) (.{2,60}?)(?: go)?$/i,
];
/** @returns what they say is no longer in it, or '' */
function lost(t) {
  for (const r of LOST) {
    const m = r.exec(t);
    if (m && !/^(?:to|that|how|why|what|it|this|something|anything|a lot)\b/i.test(m[1])) return m[1].replace(/^(?:the (?:part|bit|thing|sentence|line) (?:about|with|on|where) )/i, '').trim();
  }
  return '';
}
const MEANING = /^(?:(?:no|but|hey|wait|hm+|sorry|and|bob)[, ]+)*(?:(?:you|it|that|this)(?:'ve| have| has)? (?:just |completely |totally )?(?:chang(?:ed?|es|ing)|altered|alters|twisted|twists|lost|loses) (?:the|my|its) (?:meaning|sense|message)|(?:that|this|it)(?:'s| is| does| means)? ?(?:not what (?:the text|the original|my text|it|i) (?:said|says|wrote)|(?:n't|not) mean the same(?: thing)?|something (?:else|different)|means something (?:else|different))|the (?:meaning|sense|message) (?:is|has|got)(?: been)? (?:different|wrong|changed|lost|off|another|gone)(?: now)?|(?:that|it) doesn't (?:say|mean) the same(?: thing)?(?: (?:any ?more|now))?)$/i;

// --- a part once more ------------------------------------------------------------------------------------
const BUT_AGAIN = '(?:again|once more|one more time|differently|another way|anew|over|in other words|another (?:try|go))';
const PART_AGAIN = new RegExp(`^(?:(?:no|but|and|now|please|only|just|ok(?:ay)?)[, ]+)*(?:(?:(?:try|do|redo|re-?write|write|say|give me|re-?phrase|re-?word|change|put) )?(?:${SCOPE}) ${BUT_AGAIN}|redo (?:${SCOPE})|(?:give me |write )?another (?:version of (?:${SCOPE})|(?:first|second|third|last) (?:sentence|paragraph|line)))(?: please)?$`, 'i');
function partAgain(t) {
  if (!PART_AGAIN.test(t)) return null;
  return (scopeIn(t) || scopeIn(t.replace(/\banother\b/i, 'the')))?.part || null;
}

// --- live ------------------------------------------------------------------------------------------------
const LIVE = /(?:,? (?:and )?)?\b(?:live|(?:while|so (?:that )?) ?i (?:can )?watch|as i watch|before my eyes|in front of me|letter by letter)\b/i;
/** "Rewrite this paragraph live in plainer words" is the same without "live", and is typed where it stands. */
function live(t) {
  if (!LIVE.test(t) || !/^(?:please |can you |could you )*(?:re-?write|re-?word|re-?phrase|paraphrase|make|put|say|change|turn|simplify|shorten|improve|polish|translate|fix|correct|convert|do|type)\b/i.test(t) || /\b(?:live (?:typing|stream|score|music|on|at|version|video|show)|we live|i live|they live|to live|more live)\b/i.test(t)) return null;
  return t.replace(LIVE, '').replace(/\btype (it|this|that|these|the selected \w+|the selection) (?:over|anew|again)\b/i, 'rewrite $1').replace(/\s+/g, ' ').trim();
}

// --- how it is said -----------------------------------------------------------------------------------------
const BUILT = {
  short: ['Shortening the sentences', 'The sentences are shorter now'], split: ['Splitting the long sentences', 'Split the long sentences'], join: ['Joining the sentences', 'Joined them'], vary: ['Varying the sentences', 'The sentences begin and run differently now'],
  point: ['Putting the point first', 'The point comes first now'], links: ['Linking the sentences', 'Linked the sentences'], runons: ['Fixing the run-on sentences', 'Fixed the run-on sentences'], order: ['Putting it in a better order', 'Put it in a better order'], flow: ['Rebuilding the sentences', 'Rebuilt the sentences'],
};
/** What is said while a wish from ../manner is done, and when it is. */
function saying({ choice = {}, step = 0, sentences }) {
  if (sentences?.length) return { doing: BUILT[sentences[0]][0], done: `${BUILT[sentences[0]][1]}.` };
  if (choice.dialect) return { doing: `Changing it to ${manner.say(choice.dialect)}`, done: `Changed it to ${manner.say(choice.dialect)}.` };
  if (choice.level) {
    const name = manner.say(choice.level);
    return /^grade/.test(name) ? { doing: `Rewriting it for ${name}`, done: `Rewrote it for ${name}.` } : { doing: `Making it ${name}`, done: `Made it ${name}.` };
  }
  if (step) return { doing: step < 0 ? 'Making it simpler' : 'Raising the level', done: step < 0 ? 'Made it simpler.' : 'Made it more demanding.' };
  if (choice.tone || choice.length) return { doing: `Making it ${manner.say(choice.tone || choice.length)}`, done: `Made it ${manner.say(choice.tone || choice.length)}.` };
  return { doing: 'Rewriting it', done: 'Rewrote it.' };
}
/** In other words means clearly other words, if nothing else was said about it. */
const OTHERS = /\b(?:in (?:other|different|my own|your own|new) words|paraphras\w*|re-?word\w*|re-?phras\w*|differently|another way|a different way)\b/i;
/**
 * What a sentence says about the manner, for a wish that is about a text already.
 * @returns { choice, step, sentences }, each only when there is something in it, and `left`, what else there is in the sentence
 */
function mannerOf(t) {
  const r = manner.read(t), out = { left: r?.left ?? '' };
  if (r && !r.hold && !r.off && !r.asks) {
    const choice = Object.fromEntries(Object.entries(r.choice || {}).filter(([, v]) => v));
    if (Object.keys(choice).length) out.choice = choice;
    if (r.step) out.step = r.step;
    if (r.sentences?.length) out.sentences = r.sentences;
  }
  if (!out.choice?.change && OTHERS.test(t) && !out.step && !out.sentences) out.choice = { ...out.choice, change: 'clearly' };
  return out;
}

module.exports = { several, many, moreOnes, picks, stays, onlyStays: (t) => (ONLY_STAYS.test(t) ? stays(t) : []), lost, meaning: (t) => MEANING.test(t), partAgain, live, saying, mannerOf, MOST };
