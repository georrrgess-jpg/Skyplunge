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
const { switchesOff } = require('./order');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/\s+/g, ' ');
const HEY = /^(?:(?:ah|oh|ooh|no|nah|nope|hey|ok(?:ay)?|well|so|and|but|please|bob|sorry|actually|hm+|u[hm]+|also|then|just|right|yeah|yes|thanks|alright|all right|in that case|on second thoughts?|i mean|(?:can|could|would|will) you(?: please)?|you (?:can|may|could)|go ahead and|let's|maybe)(?:\s*[,.!–—-]+\s*|\s+|$))+/i;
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
  ['enough', /^(?:stop|leave it|call it a day)(?: (?:there|at that|here))(?: (?:now|then|please))*$|^that(?:'s| is) enough$/i],
  ['pause', new RegExp(`^(?:hold(?: off)?(?: on| with)?|pause|wait with|put off|leave|suspend|freeze) ${NAME}(?: (?:(?:until|till)|for (?=a|the|an|later|now|today|half|\\d)|while)\\b.*|${AFTER})$`, 'i')], ['pause', /^put (.+?) on hold(?: .*)?$/i],
  ['resume', new RegExp(`^(?:resume|unpause|continue(?: with)?|go on with|carry on with|pick up|get back to|go back to|finish|keep(?: (?:going|on|at) (?:with|at)?)?) ${NAME}${AFTER}$`, 'i')],
  ['first', new RegExp(`^(?:do|make|finish|take|start(?: with)?|begin with) ${NAME} (?:first|next|right away|straight away|before (?:the|all|any|everything).*)$`, 'i')],
  ['first', /^(?:i|we)(?:'ll| will)? (?:need|must have|have to have) (.+?) (?:first|most|urgently|quickly|soon(?:est)?|now|(?:before|by|until|till|at|in|for) .+|today|tonight)$/i], ['first', /^(.+?) (?:is|are)(?: (?:more|most|very|really|the most))? (?:urgent|important)$/i], ['first', /^(.+?) first$/i],
];
/** "When X is ready, …", and what is to come of it. */
const ONCE = /^(?:when(?:ever)?|once|as soon as|after) (?:you(?:'re| are| have|'ve) (?:done with|finished(?: with)?|got) )?(.+?)(?:(?: (?:is|are|has|have)|'s|'ve)(?: (?:been|all|finally))?)? (?:ready|done|finished|there|over|in|complete|made|written)(?:,? (.+))?$/i, GOT = /^(?:when|once|as soon as) you(?:'ve| have)(?: got)? (.+?)(?: (?:ready|done|finished|there))?(?:, (.+))?$/i;
/** The same the other way round: "shut the computer down when the film is done", "read me the short version once the research is ready". */
const BACK = /^(.{3,160}?),? (?:when|once|as soon as|after) ((?:you(?:'re| are| have|'ve) (?:all )?(?:done|finished|ready)(?: with (.+))?)|(.+?)(?: (?:is|are|has|have)|'s|'re|'ve)(?: (?:been|all|finally))? (?:ready|done|finished|there|over|in|complete|made|written|through))$/i;
/** All that is under way. */
const WHOLE = /^(?:everything(?: else)?|all(?: of)?(?: (?:it|this|that|them|these|those))?|it all|(?:all )?(?:the|your|these|my) (?:jobs?|work|tasks?|rest)|they|both|(?:all|both) of them)$/i;
const TELLS = /^(?:tell|read|show|give|let|summari[sz]e|notify|ping|call|say|speak|inform|remind)\b(?!.*\b(?:to|for) (?!me\b|us\b)\p{Lu})/u;
/** Why it is so, or what they do themselves meanwhile. Nothing in it is for him to do. */
const REASON = /^(?:(?:because|since|as|'?cause|anyway|otherwise|so that|so)\s+)*(?:i(?:'m|'ll|'ve|'d)?|we(?:'re|'ll|'ve|'d)?|he(?:'s|'ll)?|she(?:'s|'ll)?|they(?:'re|'ll|'ve)?|you(?:'re|'ve)|my|our|his|her|their|it(?:'s|'ll)?|that(?:'s|'ll)?|this|there(?:'s| is| are)|nobody|someone|somebody|everybody|thanks?|thank you|sorry|never ?mind|please|no (?:hurry|rush|need|worries))\b/i;
const ASKS_HIM = /\b(?:you (?:to|should|must|could)|(?:i|we) (?:want|need|'d like|would like) (?!it\b|them\b|to\b|(?:the|my|this|all) [\w ]{2,24}? (?:to|for|back|now|free|myself|right)\b)|can you|could you|please)\b/i;
const STATE = /^(?:what(?: a|')re you (?:(?:still|currently) )?(?:busy with|working on|doing|at|up to)(?: (?:now|right now|at the moment))?|what(?: is|'s) (?:still )?(?:running|going on|left|under way|on)|how far are you|how(?: is|'s) it (?:going|coming along)|where are you(?: with (?:it|that|them))?)$/i;
const SO_FAR = /^(?:what (?:have|did) you (?:got|get|found|find|done|do)(?: (?:so far|by now|until now|up to now|already))?|what(?: is|'s| do you have| have you) (?:there |got )?so far|(?:is|are) what you(?:'ve| have) (?:got )?(?:so far |by now )?(?:any use|any good|usable|worth anything|enough)|is (?:it|that|there) (?:any use|any good|anything usable|usable)(?: (?:so far|yet|by now))?)$/i;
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

const SPLIT = /(\s*[;]\s*|(?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no))[.!?]+\s+|\s+\.\.\.\s*|\.\.\.\s*|\s+[–—-]\s+|\s*,\s*(?:(?:and|but|so|then|because|since|also)\s+)*|\s+(?:and|but|because|since|then)\s+)/i;

/** Those whose thing is called by its name in a sentence. */
const naming = (c, live) => { const words = (c.toLowerCase().match(/[\p{L}\d'-]+/gu) || []).map((w) => w.replace(/ies$/, 'y').replace(/(?<=s|x|sh|ch)es$|(?<!s|u|i)s$/, '')); return live.filter((j) => { const head = headWord(j), all = [head, ...(j.also || [])].filter((w) => w && w.length > 2); return words.some((w) => w === head) || (/\b(?:the|my) /i.test(c) && all.some((w) => new RegExp(`\\b(?:the|my) (?:[\\w-]+ )?${w.replace(/[^\p{L}\p{N}-]/gu, '.')}s?\\b`, 'iu').test(c))); }); };
/** The one that a few words mean: { one }, { many } when several would do, or null. */
function find(name, { live, at }) {
  const t = name.trim().replace(/[,.!?\s]+$/, '');
  if (IT.test(t)) return at ? { one: at } : live.length === 1 ? { one: live[0] } : { many: live };
  if (OTHER.test(t)) { const rest = at ? live.filter((j) => j !== at) : live; return rest.length === 1 ? { one: rest[0] } : rest.length ? { many: rest } : null; }
  const about = /^(?:the |that |my |our )?(?:one|job|thing) (?:to|for|about|with|of|on|from) (.+)$/i.exec(t)?.[1] || t.replace(/^(?:the |that |my |our )/i, '').replace(/ (?:thing|stuff|job|one|task|bit|part)$/i, '');
  const some = by(about, live);
  return some.length === 1 ? { one: some[0] } : some.length ? { many: some } : null;
}

/**
 * @param live [{ n, kind, text, title, job }] what is under way or waits, oldest first  @param at the one they spoke of last, or null
 * @param last { act, item } what has just been done to one of them, for "no, the other one"  @param busy whether he is at the mouse meanwhile
 * @returns { deeds: [{ act: 'drop' | 'enough' | 'pause' | 'resume' | 'first' | 'change' | 'once' | 'state' | 'sofar' | 'fact', items, text, then, until }],
 *   rest: [what is a wish of its own], halt: whether it began with "stop" } or null when it is not, or not wholly, about these
 */
function remarks(text, { live = [], done = [], programs = [], at = null, last = null, busy = false } = {}) {
  const t = straight(text);
  if (!live.length || t.length < 6 || t.length > 400) return null;
  const halting = HALT.exec(t), halt = !!halting && /\b(?:stop|wait|halt|whoa|hold)\b/i.test(halting[0]) && halting[0].length < t.length;
  const pieces = clauses(t.replace(/[.!?\s]+$/, ''), SPLIT), deeds = [], rest = [];
  let now = null, spoke = false, began = null, no = false; // no: what was said before is taken back
  const see = () => ({ live, at: now || at });
  const add = (act, found, more = {}) => { const d = { act, items: found.one ? [found.one] : found.many, text: more.text || '', ...more }; deeds.push(d); if (found.one) now = found.one; return d; };
  for (let i = 0; i < pieces.length; i += 2) {
    const joint = pieces[i - 1] || '', raw = pieces[i].trim(), turned = TURN.test(raw) || no, c = (bare(raw) === raw.replace(/[.!?\s]+$/, '') ? raw : raw).replace(HEY, '').trim(), glue = /^\s*,\s*$|\b(?:and|but)\s*$/i.test(joint);
    if (!c || /^(?:(?:stop|wait|halt|no|yes|whoa|hold on|not)\b ?)+$/i.test(c)) { if (/^(?:stop|wait|halt|whoa|hold on)/i.test(c) && i && !/^(?:wait|hold on)$/i.test(c)) return null; no = turned; continue; }
    no = false;
    if (began) { // "once X is ready, read me the short version": what follows is what is to be done then
      began.then = began.then ? `${began.then}${joint}${c}` : c;
      began = null;
      continue;
    }
    if (ALL.test(c)) { add(/^(?:drop|cancel|abort)/i.test(c) ? 'drop' : 'pause', { many: live }, { all: true }); continue; }
    // "How far are you?" alone is told by the clock of the jobs, which knows how many are over. See ../parts/times.js.
    if (STATE.test(c)) { if (/^how far\b/i.test(c) && /^\W*(?:(?:so|and|hey|ok|okay|bob)\W+)*how far are you\W*$/i.test(text)) return null; add('state', { many: live }); continue; }
    if (SO_FAR.test(c)) { const f = find('it', see()); add('sofar', f || { many: live }); continue; }
    const once = ONCE.exec(c) || GOT.exec(c), of = once && find(once[1], see());
    if (once && WHOLE.test(once[1]) && live.length > 1 && (once[2] || pieces[i + 2])) { const d = add('once', { many: live }, { then: once[2] || '', all: true }); if (!once[2]) began = d; continue; }
    if (once && of?.one && (once[2] || pieces[i + 2])) { const d = add('once', of, { then: once[2] || '' }); if (!once[2]) began = d; continue; }
    // "The song? No, sorry, the other one": the deed before it was meant for that one.
    const only = find(c, see());
    if (only?.one && (OTHER.test(c) || /^(?:the|that|my|our|this) /i.test(c))) {
      const prior = deeds.at(-1);
      if (turned && prior && ['drop', 'pause', 'resume', 'first', 'enough'].includes(prior.act) && prior.items[0] !== only.one) { prior.items = [only.one]; now = only.one; continue; }
      if (turned && !deeds.length && last && last.item !== only.one) { add(last.act, only, { instead: last.item }); continue; }
      now = only.one; spoke = true;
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
      if (f?.one || (f && all)) { add('once', f, { then: back[1], ...(f.many && { all: true }) }); continue; }
    }
    let hit = null;
    for (const [act, re, plain] of DEEDS) {
      const m = re.exec(c);
      if (!m) continue;
      const found = m[1] ? find(m[1], see()) : find('it', see());
      if (!found) continue;
      // "Stop the music" is about what plays, and "leave it" alone says nothing.
      if (act === 'drop' && /^(?:the |my )?(?:music|playlist|timer|alarm|recording|everything|all(?: of (?:it|them|that))?)$/i.test(m[1] || '')) return null;
      if (act === 'pause' && /^leave it$/i.test(c)) continue;
      hit = add(act, found, act === 'pause' ? { until: /\b(?:until|till) (.+)$/i.exec(c)?.[1] || '' } : act === 'resume' ? { name: m[1] } : plain ? { plain } : {});
      break;
    }
    if (hit) continue;
    const named = naming(c, live);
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
    if (REASON.test(c) && !ASKS_HIM.test(c) && (deeds.length || spoke || (i === 0 && pieces.length > 2))) continue;
    if (begins(c)) { rest.push(raw.replace(HEY, '')); continue; }
    if (rest.length && glue) { rest[rest.length - 1] += `${joint}${raw}`; continue; }
    return null;
  }
  // "Stop! Open Chrome": held, and not ended, as they have not said so.
  if (!deeds.length && rest.length && halt && /\b(?:stop|halt)\b/i.test(halting[0])) deeds.push({ act: 'pause', items: live, text: '', until: '' });
  if (!deeds.length || deeds.some((d) => !d.items?.length || (d.act === 'once' && !d.then))) return null;
  // At the mouse he may be meant himself, unless the job beside it is called by its name.
  if (busy && !deeds.every((d) => d.items.length === 1 && !['change', 'fact', 'state', 'sofar'].includes(d.act) && by(d.items[0].title || d.items[0].text, [d.items[0]]).length && !IT.test(t))) return null;
  return { deeds, rest, halt, pieces: (pieces.length + 1) / 2 };
}

module.exports = { remarks, alike, TELLS };
