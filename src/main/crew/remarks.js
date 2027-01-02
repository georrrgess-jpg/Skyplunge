'use strict';
// What is said about running jobs, when there is more to it than one plain command: with the reason behind it ("drop the heat
// pump research, I know enough"), with two deeds in one breath ("the one to the teacher, say Friday, and the other one, drop
// it"), with "the other one" and "that", with a deed for later ("once the research is ready, read me the short version"), and
// with a halt in front of a correction ("stop, not by year, by place!").
//
// One plain command is read by ./about.js, ./whose.js and ./aware.js. Here the sentence is cut into what each piece says of a
// job. Every piece has to be understood, or be a wish of its own (`rest`): half a sentence that is obeyed is worse than a question.
const { clauses } = require('./clauses');
const { by, bare, headWord } = require('./whose');
const { who } = require('./aware');
const { begins } = require('./wishes');
const { switchesOff } = require('./last');
const { plainOrder } = require('./order');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/\s+/g, ' ');
// "No pictures" and "no more work on it" are what they want: only a no that stands by itself is left out.
const HEY = /^(?:(?:ah|oh|ooh|no(?=\s*[,.;:!…–—-]|\s+(?:stop|cancel|drop|skip|forget|make|keep|use|pause|hold|leave|write|put|change|wait|please|actually|not|no|i|it|the|my)\b|$)|nah|nope|hey|ok(?:ay)?|well|so|and|but|please|bob|sorry|actually|hm+|u[hm]+|also|then|just|right|yeah|yes|thanks|alright|all right|in that case|on second thoughts?|i mean|(?:can|could|would|will) you(?: please)?|you (?:can|may|could)|go ahead and|let's|maybe)(?:\s*[,.!–—-]+\s*|\s+|$))+/i;
/** Another one is meant than the one that was said just before. */
const TURN = /^\W*(?:(?:ah|oh|hey|bob|well)[\s,.!]+)*(?:no|nope|sorry|wait|rather|i mean|i meant|actually)\b/i;
const HALT = /^(?:(?:no|hey|bob|oh|ah)[\s,.!]+)*(?:(?:stop|wait|halt|whoa|hold (?:on|it))(?:\s*[,.;:!–—-]+\s*|\s+(?=(?:stop|wait|halt|whoa|no|not|don't)\b)))+/i;
const IT = /^(?:it|that|this|them|that one|this one|those|these)$/i, OTHER = /^(?:the |that )?other(?: one| job| thing)?$/i;
const AFTER = "(?: (?:any ?more|any longer|for (?:now|me|today)|altogether|please|now|after all|instead|again|then|though))*";
const NAME = '(?:working on |with |doing |about )?(.+?)';
/** "Stop everything you're working on": all of them, with a reason or an end to it. The bare "stop everything" is known already. */
const ALL = /^(?:stop|pause|hold|halt|suspend|freeze|drop|cancel|abort) (?:doing )?(?:(?:everything|anything|whatever|all(?: of)?(?: (?:it|them|that|those|these|the jobs|your (?:work|jobs)))?|(?:both|all) (?:jobs|of them))(?: (?:that |which )?(?:you(?:'re| are)(?: (?:currently|still))? (?:doing|working on|at|busy with|making|running)|(?:is|are|'s) (?:running|going on|under way)|in the background))?)(?: (?:for (?:now|a (?:moment|minute|while|bit))|right now|at once|please|now))*$/i;
const DEEDS = [
  ['drop', new RegExp(`^(?:(?:we|i) can )?(?:stop|cancel|drop|skip|forget(?: about)?|scrap|abort|kill|leave out|lose|ditch|scratch|never ?mind|no need for|(?:i|we) (?:don't|no longer) (?:need|want)) ${NAME}${AFTER}$`, 'i')],
  ['drop', /^(.+?) (?:is|are|'s|'re) (?:no longer|not) (?:needed|necessary|wanted|required|called for)(?: any ?(?:more|longer))?$/i, true], ['drop', /^(.+?) (?:isn't|aren't) (?:needed|necessary|wanted|required)(?: any ?(?:more|longer))?$/i, true],
  ['drop', new RegExp(`^no (?:more|further) (?:work(?:ing)?|effort|time|energy|money) (?:on|for|in|into) ${NAME}${AFTER}$`, 'i'), true],
  ['enough', /^(?:stop|leave it|call it a day)(?: (?:there|at that|here))(?: (?:now|then|please))*$|^that(?:'s| is) enough$/i],
  ['pause', new RegExp(`^(?:hold(?: off)?(?: on| with)?|pause|wait with|put off|leave|suspend|freeze) ${NAME}(?: (?:(?:until|till)|for (?=a|the|an|later|now|today|half|\\d)|while)\\b.*|${AFTER})$`, 'i')], ['pause', /^put (.+?) on hold(?: .*)?$/i], ['pause', /^(.+?) (?:can|could|may|might|must|has to|have to|will have to|'ll have to) (?:wait|rest|pause) (?:for (?!now)|(?:until|till) ).+$/i],
  ['later', /^(.+?) (?:can|could|may|might|must|has to|have to|will have to|'ll have to) (?:wait|come last)(?: (?:for now|then|now|please|a (?:bit|while)))?$/i],
  ['resume', new RegExp(`^(?:resume|unpause|continue(?: with)?|go on with|carry on with|pick up|get back to|go back to|finish|keep(?: (?:going|on|at) (?:with|at)?)?) ${NAME}${AFTER}$`, 'i')],
  ['first', new RegExp(`^(?:do|make|finish|take|start(?: with)?|begin with) ${NAME} (?:first|next|right away|straight away|before (?:the|all|any|everything).*)$`, 'i')], ['first', /^(?:start|begin|go on) with (.+?)$/i],
  ['first', /^(?:i|we)(?:'ll| will)? (?:need|must have|have to have) (.+?) (?:first|most|urgently|quickly|soon(?:est)?|now|(?:before|by|until|till|at|in|for) .+|today|tonight)$/i], ['first', /^(.+?) (?:is|are)(?: (?:more|most|very|really|the most))? (?:urgent|important)$/i], ['first', /^(.+?) first$/i],
];
/** "The essay is due at two, do that first": said of one of them, so that "that" is it. */
const DUE = /^(.+?) (?:(?:is|are|has|have|must|needs?)(?: to)?(?: be)? (?:due|ready|done|finished|handed in|in|over|needed)\b.*|(?:is|are) for (?:today|tonight|tomorrow|this|the|my)\b.*)$/i;
/** "The beat can be faster, and the fox green": the second is short for "make the fox green". */
// "Only do the table for now": that one goes on and the others wait. It is no change of the table. "Just do the table" alone may be meant so or not.
const DOES = '(?:do|make|finish|work on|write|go on with|carry on with|keep (?:doing|making|working on|going with|on with)|concentrate on|focus on)', FOR_NOW = '(?: for (?:now|the moment|the time being)| at the moment| right now)';
const ONLY = [new RegExp(`^only (?:${DOES} )?(?!${DOES} )(.+?)${FOR_NOW}$`, 'i'), new RegExp(`^(?:only ${DOES}|${DOES} (?:only|nothing but)) (.+?)$`, 'i'), new RegExp(`^(?:just (?:${DOES} )?|(?:do|make|finish|work on|keep (?:doing|working on)) (?:just )?|(?:concentrate|focus) (?:only )?on )(?!${DOES} )(.+?)${FOR_NOW}$`, 'i')];
const ALL_BUT = /^(?:please )?(?:drop|cancel|stop|forget|scrap|skip|abort|end|pause) (?:everything|all(?: of)?(?: (?:it|them|that|the (?:jobs|rest|others)))?|the (?:rest|others)|all jobs)(?: else)? (?:except|but|apart from|other than|besides)(?: for)? ((?:the|my|our|that) [^,;]{2,50}?)(?:,? please)?$/i;
const SHORT = /^((?:the|my|our|that) .+?)((?: (?!(?:to|on|onto|in|into|at|for|of|with|from|by|is|are|was|has|can|will|should|one|and)\b)[\w'-]+){1,4})$/i;
/** "When X is ready, …", and what is to come of it. */
const ONCE = /^(?:when(?:ever)?|once|as soon as|after) (?:you(?:'re| are| have|'ve) (?:done with|finished(?: with)?|got) )?(.+?)(?:(?: (?:is|are|has|have)|'s|'re|'ve)(?: (?:been|all|finally))?)? (?:ready|done|finished|there|over|in|complete|made|written)(?:,? (.+))?$/i, GOT = /^(?:when|once|as soon as) you(?:'ve| have)(?: got)? (.+?)(?: (?:ready|done|finished|there))?(?:, (.+))?$/i;
/** The same the other way round: "shut the computer down when the film is done", "read me the short version once the research is ready". */
const BACK = /^(.{3,160}?),? (?:when|once|as soon as|after) ((?:you(?:'re| are| have|'ve) (?:all )?(?:done|finished|ready)(?: with (.+))?)|(.+?)(?: (?:is|are|has|have)|'s|'re|'ve)(?: (?:been|all|finally))? (?:ready|done|finished|there|over|in|complete|made|written|through))$/i;
/** All that is under way. */
const WHOLE = /^(?:everything(?: else)?|all(?: of)?(?: (?:it|this|that|them|these|those))?|it all|(?:all )?(?:the|your|these|my) (?:jobs?|work|tasks?|rest)|they|both|(?:all|both) of them)$/i;
const TELLS = /^(?:tell|read|show|give|let|summari[sz]e|notify|ping|call|say|speak|inform|remind)\b(?!.*\b(?:to|for) (?!me\b|us\b)\p{Lu})/u;
const ONLY_TOLD = /^(?:please )?(?:(?:tell|remind|notify|ping|call|inform|alert) me|(?:let me know|give me a (?:shout|call|sign)|say (?:something|so)|speak up))(?: please)?$/i;
/** Why it is so, or what they do themselves meanwhile. Nothing in it is for him to do. */
const REASON = /^(?:(?:because|since|as|'?cause|anyway|otherwise|so that|so)\s+)*(?:i(?:'m|'ll|'ve|'d)?|we(?:'re|'ll|'ve|'d)?|he(?:'s|'ll)?|she(?:'s|'ll)?|they(?:'re|'ll|'ve)?|you(?:'re|'ve)|my|our|his|her|their|it(?:'s|'ll)?|that(?:'s|'ll)?|this|there(?:'s| is| are)|nobody|someone|somebody|everybody|thanks?|thank you|sorry|never ?mind|please|no (?:hurry|rush|need|worries))\b/i;
const ASKS_HIM = /\b(?:you (?:to|should|must|could)|(?:i|we) (?:want|need|'d like|would like) (?!it\b|them\b|to\b|(?:the|my|this|all) [\w ]{2,24}? (?:to|for|back|now|free|myself|right)\b)|can you|could you|please)\b/i;
const STATE = /^(?:what(?: a|')re you (?:(?:still|currently) )?(?:busy with|working on|doing|at|up to)(?: (?:now|right now|at the moment))?|what(?: is|'s) (?:still )?(?:running|going on|left|under way|on)|how far are you|how(?: is|'s) it (?:going|coming along)|where are you(?: with (?:it|that|them))?|(?:how many|which|what) (?:jobs|tasks|things) (?:are|do you have|have you got)(?: (?:there|still|now|currently))* (?:running|going(?: on)?|left|on|under way|in the works)(?: (?:now|right now|at the moment|still))?)$/i;
const SO_FAR = /^(?:what (?:have|did) you (?:got|get|found|find|done|do)(?: (?:so far|by now|until now|up to now|already))?|what(?: is|'s| do you have| have you) (?:there |got )?so far|(?:is|are) what you(?:'ve| have) (?:got )?(?:so far |by now )?(?:any use|any good|usable|worth anything|enough)|is (?:it|that|there) (?:any use|any good|anything usable|usable)(?: (?:so far|yet|by now))?)$/i;
const SO_FAR_ON = /^(?:what (?:have|did|do) you (?:got|get|found|find|done|do|have)(?: (?:so far|by now|until now|up to now|already))? (?:on|for|about|of|from|in) (.+?)(?: (?:so far|by now|until now|up to now|already))?|(?:show|read|tell|give) me what you(?:'ve| have) (?:got )?(?:so far )?(?:on|for|about|of) (.+?)(?: so far)?)$/i;
const JOINS = /^(?:put|add|use|include|insert|place|lay|print) (.+?) (?:in|into|to|on|onto|under|at|with) (?:the [\w -]{2,24} of )?(.+?)(?:,? (?:when|once|as soon as|after) .*)?$/i;
/** What a job is told about its thing, once it is known which one. */
const CHANGE = /^(?:leave .+ (?:out|off|as (?:it|they) (?:is|are)|blank|empty)$|say|make|use|write|keep|put|add|give|let|change|set|leave out|take out|turn|have|mention|include|only|just|not|no|without|with|more|less|fewer|at most|at least|shorter|longer|instead|(?:\w+ ){1,4}(?:is|are) enough|(?:\w+ ){1,4}instead)\b/i;
const TRAIT = '(?:(?:colou?rs?|colou?r scheme|palette|fonts?|typeface|style|look|design|layout|tone|format|structure|pictures?|photos?|logo|header|footer|music|background|size|text|wording)(?: and (?:the )?[\\w-]+)?)';
/** "Use the same colours for the yoga one as for the flowers", "make the yoga page look like the flower page": [the one that changes, the one that it is taken from]. */
const ALIKE = [
  [new RegExp(`^(?:use|take|give|make|keep|put|have|do)(?: it)? (?:with |in )?(?:the same|matching) ${TRAIT} (?:for|on|in|to) (.+?) (?:as|like) (?:for |on |in |with |from |you (?:have |used )?(?:for |on |in ))?(.+)$`, 'i'), 1, 2],
  [new RegExp(`^(?:use|take|give|make|keep|put|have|do)(?: it)? (?:with |in )?the same ${TRAIT} as (?:for |on |in |with |from )?(.+?) (?:for|on|in) (.+)$`, 'i'), 2, 1],
  [new RegExp(`^(?:give|make) (.+?) (?:with |have |in )?the same ${TRAIT} (?:as|like) (?:for |on |in |with )?(.+)$`, 'i'), 1, 2],
  [/^(?:make|let|have) (.+?) (?:look (?:just |exactly )?(?:like|the same as)|match(?: with)?|fit(?: with)?|go with|like) (.+)$/i, 1, 2],
  [new RegExp(`^make (.+?) in the ${TRAIT} of (.+)$`, 'i'), 1, 2],
  [/^match (.+?) (?:to|with) (.+)$/i, 1, 2],
  [new RegExp(`^(.+?) (?:should|must|has to|needs to|can) (?:look (?:just |exactly )?like|match|go with|fit|have the same ${TRAIT} as|be in the (?:same )?${TRAIT} (?:of|as)) (.+)$`, 'i'), 1, 2],
  [new RegExp(`^(?:use|take|copy|put|add|get) the (?:same )?${TRAIT} (?:of|from|off) (.+?) (?:for|in|into|on|onto|to) (.+)$`, 'i'), 2, 1],
];

/** @param done those that are over  @param programs as ./aware.js has them: "the model" is what Blender makes  @returns { into, from } when one is to look like another, or null */
function alike(c, { live, at = null, programs = [] }, done = []) {
  const one = (name, list, near = null) => {
    if (IT.test(name.trim())) return near;
    const some = find(name, { live: list, at: null }), kind = some ? [] : who(`the ${name.trim().replace(/^(?:the|my|our|that|this) /i, '').toLowerCase()}`, list, programs);
    return some?.one || (kind.length === 1 ? kind[0] : null);
  };
  for (const [re, to, from] of ALIKE) {
    const m = re.exec(c), into = m && one(m[to], live, at), like = into && (one(m[from], live) || one(m[from], done));
    if (like && like !== into) return { into, from: like };
  }
  return null;
}

/** "It's on the twentieth of March, ten to three": when, where or how much, of something that is being made. */
const FACT = /^(?:it|that|this|they|the (?!one\b)[\w' -]{2,30}?)(?:'s| is| are|'re| will be| starts?| begins?| takes? place| happens| costs?| should be) (?:now )?(?:(?:on|at|in|from|next|this|for|between) )?(.{2,120})$/i;
const WHEN_WHERE = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}(?::\d\d| ?[ap]m|(?:st|nd|rd|th))|o'clock|noon|midnight|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|\w+teenth|twentieth|thirtieth)|euros?|dollars?|pounds?|street|road|avenue|hall|church|school|garden|park|town)\b|[$€£]\s?\d/i;
const MAKES = (j) => /^craft(?::|$)/.test(j.kind || '') || (j.kind === 'think' && /^(?:write|draft|compose|make|prepare)\b/i.test(j.text || '') && !/\b(?:list|research|comparison)\b/i.test(j.text));

/** A list, a calendar or a note of their own. */
const INTO_THEIRS = /^(?:also |please )*(?:add|put|write|note|stick|enter|jot|copy|save|take|remove|delete|cross|tick) .+ (?:to|on|onto|in|into|from|off) (?:my|the|our) (?:[\w'-]+ ){0,3}(?:lists?|calendar|diary|notes?|basket|cart|to-?dos?|reminders?)\b/i;
/** A piece with what still belongs to it, up to the next order. */
const whole = (pieces, i) => { let t = pieces[i].trim(); for (let k = i + 2; k < pieces.length && !begins(pieces[k].trim()); k += 2) t += `${pieces[k - 1]}${pieces[k]}`; return t; };

const SPLIT = /(\s*[;]\s*|(?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no))[.!?]+\s+|\s+\.\.\.\s*|\.\.\.\s*|\s+[–—-]\s+|\s*,\s*(?:(?:and|but|so|then|because|since|also)\s+)*|\s+(?:and|but|because|since|then)\s+)/i;

/** Those whose thing is called by its name in a sentence. */
const naming = (c, live) => { const words = (c.toLowerCase().match(/[\p{L}\d'-]+/gu) || []).map((w) => w.replace(/ies$/, 'y').replace(/(?<=s|x|sh|ch)es$|(?<!s|u|i)s$/, '')); return live.filter((j) => { const head = headWord(j), all = [head, ...(j.also || [])].filter((w) => w && w.length > 2); return words.some((w) => w === head) || (/\b(?:the|my) /i.test(c) && all.some((w) => new RegExp(`\\b(?:the|my) (?:[\\w-]+ )?${w.replace(/[^\p{L}\p{N}-]/gu, '.')}s?\\b`, 'iu').test(c))); }); };
const calledSo = (name, j) => { const own = new Set(`${j.title} ${String(j.text).split('\n')[0]}`.toLowerCase().match(/[\p{L}\d]+/gu) || []); return (name.toLowerCase().match(/[\p{L}\d]+/gu) || []).slice(1).every((w) => own.has(w)); };
/** "Make the dinosaur green", "could the dinosaur have a hat?", of the picture of a dinosaur: the one whose thing it is called by its own words. */
function whomOf(c, live) {
  const some = naming(c, live), words = some.length ? [] : (/^(?:make|give|turn|keep|let|put|leave|paint|colou?r|can|could|would|will|may|should) ((?:the|my|our|that) .+)$/i.exec(c)?.[1] || '').split(' ');
  for (let n = Math.min(4, words.length - 1); n > 1; n--) { const name = words.slice(0, n).join(' '), one = find(name, { live, at: null })?.one; if (one && calledSo(name, one)) return [one]; }
  return some;
}
/** The one that a few words mean: { one }, { many } when several would do, or null. */
function find(name, { live, at }) {
  const t = name.trim().replace(/[,.!?\s]+$/, '');
  if (IT.test(t)) return at ? { one: at } : live.length === 1 ? { one: live[0] } : { many: live };
  if (OTHER.test(t)) { const rest = at ? live.filter((j) => j !== at) : live; return rest.length === 1 ? { one: rest[0] } : rest.length ? { many: rest } : null; }
  const about = /^(?:the |that |my |our )?(?:one|job|thing) (?:to|for|about|with|of|on|from) (.+)$/i.exec(t)?.[1] || t.replace(/^(?:the |that |my |our )/i, '').replace(/ (?:thing|stuff|job|one|task|bit|part)$/i, '');
  let some = by(about, live);
  // "Pause the research": what every one of its sort is called, and there is only one.
  if (!some.length && /^(?:research|search|lookup|hunt|work|job)$/i.test(about)) some = live.filter((j) => !/^craft/.test(j.kind || '') && (/^(?:work|job)$/i.test(about) || /\b(?:research|search|look|find|compare|hunt)/i.test(`${j.title} ${j.text}`)));
  return some.length === 1 ? { one: some[0] } : some.length ? { many: some } : null;
}

/**
 * @param live [{ n, kind, text, title, job }] what is under way or waits, oldest first  @param at the one they spoke of last, or null
 * @param last { act, item } what has just been done to one of them, for "no, the other one"  @param busy whether he is at the mouse meanwhile
 * @returns { deeds: [{ act: 'drop' | 'enough' | 'pause' | 'resume' | 'first' | 'later' | 'change' | 'once' | 'state' | 'sofar' | 'fact', items, text, then, until }],
 *   rest: [what is a wish of its own], halt: whether it began with "stop" } or null when it is not, or not wholly, about these
 */
function remarks(text, { live = [], done = [], programs = [], at = null, last = null, busy = false } = {}) {
  const t = straight(text);
  if (!live.length || t.length < 6 || t.length > 400) return null;
  // "Drop everything except the slides": cut at its "but" it would be two halves that say the opposite.
  const spared = ALL_BUT.exec(t.replace(HEY, '').replace(/[.!?\s]+$/, '')), stays = spared && live.length > 1 && find(spared[1], { live, at });
  if (stays?.one) return { deeds: /^(?:please )?(?:stop|pause)/i.test(spared[0]) ? [{ act: 'only', items: [stays.one], text: '', spare: true }] : live.filter((j) => j !== stays.one).map((j) => ({ act: 'drop', items: [j], text: '', spare: true })), rest: [], halt: false, pieces: 2 };
  const halting = HALT.exec(t), halt = !!halting && /\b(?:stop|wait|halt|whoa|hold)\b/i.test(halting[0]) && halting[0].length < t.length;
  const pieces = clauses(t.replace(/[.!?\s]+$/, ''), SPLIT), deeds = [], rest = [];
  let now = null, spoke = false, began = null, row = [], no = false, elsewhere = false; // no: what was said before is taken back
  const see = () => ({ live, at: now || at });
  const add = (act, found, more = {}) => { const d = { act, items: found.one ? [found.one] : found.many, text: more.text || '', ...more }; deeds.push(d); if (found.one) now = found.one; return d; };
  for (let i = 0; i < pieces.length; i += 2) {
    const joint = pieces[i - 1] || '', raw = pieces[i].trim(), turned = TURN.test(raw) || no, own = raw.replace(HEY, '').trim(), c = (/^(?:can|could|would|will|may|should)\b/i.test(own) && whomOf(own, live).length && plainOrder(own)) || own, glue = /^\s*,\s*$|\b(?:and|but)\s*$/i.test(joint);
    if (!c || /^(?:(?:stop|wait|halt|no|yes|whoa|hold on|not)\b ?)+$/i.test(c)) { if (/^(?:stop|wait|halt|whoa|hold on)/i.test(c) && i && !/^(?:wait|hold on)$/i.test(c)) return null; no = turned; continue; }
    no = false;
    if (began) { // "once X is ready, read me the short version": what follows is what is to be done then
      began.then = began.then ? `${began.then}${joint}${c}` : c;
      began = null;
      continue;
    }
    // "When it's done, open it and start the slideshow": the second waits for it as well, unless it is about another one of them.
    const then = deeds.at(-1);
    if (then?.act === 'once' && then.then && !rest.length && /\b(?:and|then)\s*$/i.test(joint) && !/^also\b/i.test(c) && begins(c) && naming(c, live).every((j) => then.items.includes(j))) { if (TELLS.test(then.then)) deeds.push({ ...then, then: raw }); else then.then += `${joint}${raw}`; continue; }
    if (ALL.test(c)) { add(/^(?:drop|cancel|abort)/i.test(c) ? 'drop' : 'pause', { many: live }, { all: true }); continue; }
    // "How far are you?" alone is told by the clock of the jobs, which knows how many are over. See ../parts/times.js.
    if (STATE.test(c)) { if (/^how far\b/i.test(c) && /^\W*(?:(?:so|and|hey|ok|okay|bob)\W+)*how far are you\W*$/i.test(text)) return null; add('state', { many: live }, /\b(?:jobs|tasks)\b/i.test(c) ? { counted: true } : {}); continue; }
    if (SO_FAR.test(c)) { const f = find('it', see()); add('sofar', f || { many: live }); continue; }
    const gotOn = SO_FAR_ON.exec(c), ofOne = gotOn && find(gotOn[1] || gotOn[2], see());
    if (ofOne) { add('sofar', ofOne, { named: true }); continue; }
    const sole = ONLY.map((x) => x.exec(c)?.[1]).find(Boolean), aloneIs = sole && find(sole, see());
    if (aloneIs?.one && (IT.test(sole) || calledSo(sole, aloneIs.one))) { add('only', aloneIs); continue; }
    const once = ONCE.exec(c) || GOT.exec(c), of = once && find(once[1], see());
    if (once && WHOLE.test(once[1]) && live.length > 1 && (once[2] || pieces[i + 2])) { const d = add('once', { many: live }, { then: once[2] || '', all: true, led: true }); if (!once[2]) began = d; continue; }
    if (once && of?.one && (once[2] || pieces[i + 2])) { const d = add('once', of, { then: once[2] || '', led: true }); if (!once[2]) began = d; continue; }
    // "The song? No, sorry, the other one": the deed before it was meant for that one.
    const only = find(c, see());
    if (only?.one && (OTHER.test(c) || /^(?:the|that|my|our|this) /i.test(c))) {
      const prior = deeds.at(-1);
      // "Stop the fox and the essay": the same for both. With a comma and an "it" behind, that one begins something of its own.
      if (!turned && !spoke && prior && /^\s*(?:,|,?\s*(?:and|or))\s*$/i.test(joint) && ['drop', 'pause', 'resume', 'later'].includes(prior.act) && !(pieces[i + 2] && /\b(?:it|that|this)\b/i.test(pieces[i + 2]))) { add(prior.act, only); continue; }
      if (turned && prior && ['drop', 'pause', 'resume', 'first', 'enough'].includes(prior.act) && prior.items[0] !== only.one) { prior.items = [only.one]; now = only.one; continue; }
      if (turned && !deeds.length && last && last.item !== only.one) { add(last.act, only, { instead: last.item }); continue; }
      now = only.one; spoke = true;
      if (/^\s*(?:,\s*)?(?:and\s*)?$/i.test(pieces[i + 1] || 'x')) row.push(only.one); // "the fox and the beat can wait"
      continue;
    }
    if (turned && OTHER.test(c) && (deeds.length || last)) { const were = deeds.pop() || last, was = were.items?.[0] || were.item, others = live.filter((j) => j !== was); add(were.act, others.length === 1 ? { one: others[0] } : { many: others }, were === last ? { instead: was } : {}); continue; }
    // What looks like another one needs that one, be it still in the making or done a while ago.
    const like = alike(c, { ...see(), programs }, done);
    if (like) { add('join', { one: like.into }, { piece: like.from, text: c }); continue; }
    // "Put the prices on the back of the poster when you've got them": that is between two of them.
    const join = JOINS.exec(c), piece = join && find(join[1], { live, at: null }), into = join && find(join[2], see());
    if (piece?.one && into?.one && piece.one !== into.one) { add('join', into, { piece: piece.one, text: c }); continue; }
    // What is to be done comes first there, so the whole of it has to be something to do, or to be told.
    const back = BACK.exec(c), name = back && (back[3] || back[4]);
    if (back && (begins(back[1]) || TELLS.test(back[1]) || switchesOff(back[1]))) {
      const all = name ? WHOLE.test(name) : true, f = all ? (live.length > 1 ? { many: live } : { one: live[0] }) : find(name, see());
      // "Put it into the essay when it's ready": "it" is something else than the essay, and which one nobody knows here.
      if (name && IT.test(name) && f?.one && naming(back[1], live).includes(f.one)) return null;
      // "Remind me when it's done", with several under way: of each of them, when it is there.
      if (f?.many && name && IT.test(name) && ONLY_TOLD.test(back[1])) { add('once', f, { then: back[1], all: true }); continue; }
      if (f?.one || (f && all)) { add('once', f, { then: back[1], ...(f.many && { all: true }) }); continue; }
    }
    // "… and add sponge and soap to my shopping list": goes somewhere else, and into none of them.
    if (begins(c) && INTO_THEIRS.test(whole(pieces, i))) { rest.push(raw.replace(HEY, '')); elsewhere = true; continue; }
    if (elsewhere && glue && !begins(c)) { rest[rest.length - 1] += `${joint}${raw}`; continue; }
    elsewhere = false;
    const due = DUE.exec(c), what = due && find(due[1], see()), short = !!deeds.at(-1) && deeds.at(-1).act === 'change' && glue && SHORT.exec(c), other = short && find(short[1], { live, at: null });
    if (what?.one && pieces[i + 2]) { now = what.one; spoke = true; continue; }
    // By a word of its own: "the text bigger" is about the poster before it, whatever else is being written.
    if (other?.one && other.one !== now && calledSo(short[1], other.one)) { add('change', other, { text: `make ${c}` }); continue; }
    let hit = null;
    for (const [act, re, plain] of DEEDS) {
      const m = re.exec(c);
      if (!m) continue;
      const found = m[1] ? find(m[1], see()) : find('it', see());
      if (!found) continue;
      // "Stop the music" is about what plays, and "leave it" alone says nothing.
      if (act === 'drop' && /^(?:the |my )?(?:music|playlist|timer|alarm|recording|everything|all(?: of (?:it|them|that))?)$/i.test(m[1] || '')) return null;
      if (act === 'pause' && /^leave it$/i.test(c)) continue;
      hit = add(act, found, act === 'pause' ? { until: /\b(?:until|till) (.+)$/i.exec(c)?.[1] || '', ...(/^hold (?:it|that|this)$/i.test(c) && { plain: true }) } : act === 'resume' ? { name: m[1] } : plain ? { plain } : {});
      break;
    }
    if (hit && hit.items.length === 1 && row.length && ['drop', 'pause', 'resume', 'later'].includes(hit.act) && /^(?:the|my|our|that|this) /i.test(c)) for (const x of row) if (x !== hit.items[0]) deeds.push({ ...hit, items: [x] });
    if (hit) row = [];
    if (hit) continue;
    const named = whomOf(c, live);
    // "The cheapest will do", after "what have you found so far?": that much of it.
    if (deeds.at(-1)?.act === 'sofar' && /^(?:just |only )?(?:give|tell|show|read) (?:me|us) /i.test(c)) { deeds.at(-1).text = c; continue; }
    // "Put the prices on the back of the poster": that is between two of them, and whoever joins things knows how.
    if (CHANGE.test(c) && named.length && !(named.length === 1 && (!now || named[0] === now))) { if (named.length > 1 || !now) { named.length > 1 ? rest.push(raw.replace(HEY, '')) : add('change', { one: named[0] }, { text: c }); continue; } now = named[0]; }
    if (CHANGE.test(c) && (now || (halt && !deeds.length) || (at && !begins(c)))) { add('change', now ? { one: now } : find('it', see()) || { many: live }, { text: c }); continue; }
    if (CHANGE.test(c) && named.length === 1) { add('change', { one: named[0] }, { text: c }); continue; }
    if (halt && (/\b(?:them|it|those|instead|not)\b/i.test(c) || (deeds.at(-1)?.act === 'change' && glue) || /^(?:by|in|to|into|with) /i.test(c))) {
      const d = deeds.at(-1);
      if (d?.act === 'change') d.text += `, ${c}`; else add('change', now ? { one: now } : find('it', see()) || { many: live }, { text: c });
      continue;
    }
    if (deeds.at(-1)?.act === 'change' && glue && !begins(c) && !REASON.test(c)) { deeds.at(-1).text += `${joint}${raw}`; continue; }
    if (!deeds.length && !spoke && FACT.test(c) && WHEN_WHERE.test(c)) { const d = add('fact', { many: live.filter(MAKES) }, { text: c }); d.open = true; continue; }
    if (deeds.at(-1)?.act === 'fact' && !begins(c)) { deeds.at(-1).text += `, ${raw}`; continue; }
    if (deeds.length && /^(?:i|we) (?:need|want|prefer|like) .+ (?:more|better)$/i.test(c)) continue; // why it is the other one that goes
    if (REASON.test(c) && !ASKS_HIM.test(c) && (deeds.length || spoke || (i === 0 && pieces.length > 2))) continue;
    if (begins(c)) { rest.push(raw.replace(HEY, '')); continue; }
    if (rest.length && glue) { rest[rest.length - 1] += `${joint}${raw}`; continue; }
    return null;
  }
  // "Stop! Open Chrome": held, and not ended, as they have not said so.
  if (!deeds.length && rest.length && halt && /\b(?:stop|halt)\b/i.test(halting[0])) deeds.push({ act: 'pause', items: live, text: '', until: '' });
  if (!deeds.length || deeds.some((d) => !d.items?.length || (d.act === 'once' && !d.then))) return null;
  // At the mouse he may be meant himself, unless the job beside it is called by its name, or they ask after all of them.
  if (busy && !deeds.every((d) => d.counted || d.items.length === 1 && !['change', 'fact', 'state', 'sofar'].includes(d.act) && by(d.items[0].title || d.items[0].text, [d.items[0]]).length && !IT.test(t))) return null;
  return { deeds, rest, halt, pieces: (pieces.length + 1) / 2 };
}

module.exports = { remarks, alike, naming, TELLS };
