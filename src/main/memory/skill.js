'use strict';
// "Remember that Dana is my manager", "forget that", "what do you know about me?":
// understood and done on this PC, without the model. What is not plainly one of
// these goes on to it.
const { toYou, slotOf, cap, CANON, lower } = require('./facts');
const { terms } = require('./words');
const { apostrophes, noNoise, secondThought, takenBack } = require('../language');

const POLITE = /^(?:(?:hey|hi|ok|okay|alright|so|and|oh|please|bob|also|now|by the way|btw|can you|could you|would you|will you|i want you to|i(?:'d| would) like you to|i need you to|well|actually|yeah|yes)[ ,]+)+/i;
const TAIL = /[ ,]+(?:please|bob|thanks|thank you|okay|for me|for (?:the )?(?:future|next time|later)|from now on)$/i;

const REMEMBER = /^(?:(?:please )?(?:always )?(?:remember|keep in mind|bear in mind|make a mental note|do(?:n't| not) forget)|for future reference,?(?: remember)?)\b[ ,:]*(that\b[ ,:]*)?(.+)$/i;
// The same in other words, all of which end up as "remember that ...".
const MEMORY = "(?:(?:your|the|my|bob's|his) )?(?:(?:long[- ]term|own|permanent) )?memor(?:y|ies)\\b(?! (?:card|stick|usage|leak|foam|lane|of|test|game|slot)\\b)";
const KEEP = '(?:add|save|put|store|write|commit|keep|log|record|stick|enter|note|file|lock|have|update|include)';
const INTO = new RegExp(`^${KEEP}(?: (?:this|that|it|the following|down|a note|something|one thing|the fact))?(?: down)? (?:to|in|into|on|with) ${MEMORY}(?: (?:bank|page|list))?(?: the fact)?[ ,:;.?!-]*(?:(?:that|with|to say|saying|this)\\b[ ,:]*)?(.+)$`, 'i');
const TO_IT = new RegExp(`^${KEEP} (?:the fact )?(?:that )?(.+?),? (?:to|in|into) ${MEMORY}$`, 'i');
const UPDATE = new RegExp(`^(?:update|change|correct|fix) ${MEMORY}[ ,:;.-]*(?:(?:to say|so that|because|with|and|that|to)\\b[ ,:]*)?(?:that )?(.+)$`, 'i');
const MEMORISE = /^(?:(?:please )?(?:memori[sz]e|(?:learn|note|take note|make (?:a )?note|store|save|record|register|know)(?= that\b)|make sure (?:that )?(?:you |to )(?:always )?(?:remember|know|keep in mind)|(?:always )?remember for (?:the future|next time|later)|never forget|you (?:should|need to|must|have to|can) (?:remember|know|keep in mind)|try to remember|remember (?:this|the following)(?=\s*[:,])))[ ,:]*(?:(?:that|this)\b[ ,:]*)?(.+)$/i;
const POINTS = /^(?:this|that|it|these|those|them)(?: (?:too|as well|for me|now))?$/i;

/** What they plainly want kept, or ''. "To always use Chrome" is a rule: "always use Chrome". */
function toKeep(t) {
  const m = INTO.exec(t) || UPDATE.exec(t) || TO_IT.exec(t) || MEMORISE.exec(t);
  const fact = (m?.[1] || '').replace(/^(?:that|the fact that) /i, '').replace(/^to (?=(?:always|never|not)\b)/i, '').replace(/^not /i, 'never ').replace(/^to (?=(?:use|open|call|keep|put|write|speak|answer)\b)/i, 'always ').trim();
  return POINTS.test(fact) ? '' : fact;
}

const REMEMBER_LAST = /^(.{8,}?)[,.;]+ (?:please )?(?:remember|keep) (?:that|this)(?: in mind)?$/i;
// "Remember to buy milk" is a task, "remember this page" is about the screen, "remember when we..." is talk.
const OTHER = /^(?:to|when|how|what|where|who|which|why|whether|if|the (?:last|next|first)|me|it|this|these|those|here|there|he|she|they|you|your|(?:i|we) (?:said|told|asked|mentioned|was|were))\b/i;
const HAS_VERB = /\b(?:park|parked|study|teach|walk|run|play|watch|read|wear|own|cook|train|commute|is|are|was|am|has|have|likes?|loves?|hates?|prefers?|wants?|needs?|go(?:es)?|belongs?|lives?|works?|uses?|flies|fly|drives?|eats?|drinks?|speaks?|sits?|starts?|ends?|opens?|closes?|costs?|pays?|calls?|call|means?|gets?|takes?|puts?|saves?|keeps?|sends?|signs?|writes?|always|never|usually|don't|doesn't|can't|cannot|won't|should|must|only)\b|\b\w+'(?:s|m|re|ve)\b/i;
const ABOUT_THEM = /^(?:i|i'm|i've|i'd|we|we're|my|our|call me|always|never)\b/i;
// An order hidden in the sentence, or something that takes a clock and not a memory.
const ORDER = /(?:\band\b|\bthen\b|,|\bso\b)\s+(?:then |please |also |now )*(?:open|send|e-?mail|write|call (?!me\b)|make|create|put|add|book|find|search|remind|set|tell|show|start|close|play|draw|move|delete|print|message|reply|schedule|order|buy|check)\b/i;
// It is about what they have in front of them: "remember that the second paragraph is too long".
const IN_FRONT = /\bthe (?:[\w-]+ )?(?:paragraph|sentence|column|row|cell|slide|page|title|heading|headline|table|chart|graph|button|tab|window|font)\b/i;
const DUE = /\bi(?:'ve got|'ve| have| need| must| should|'ve to| have to| gotta)\b.*\b(?:at \d|today|tonight|tomorrow|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|in (?:an?|\d+) (?:hours?|minutes?|days?))/i;

const FORGET_LAST = /^(?:no[ ,]+|actually[ ,]+)*(?:forget (?:that|this|that one|what i just (?:said|told you))(?: again)?|do(?:n't| not) (?:remember|keep|save) (?:that|this|it)|un-?remember (?:that|this|it))$/i;
// In plain words this is about the memory only when that is the very last thing that they had him do.
const UNDO = /^(?:no[ ,]+|actually[ ,]+)*(?:(?:undo|reverse|take back)(?: (?:that|this|it|(?:everything|what) you(?:'ve)?(?: just)? d(?:id|one)))?|take (?:that|it) back)$/i;
const FORGET_ALL = /^(?:forget|delete|erase|clear|wipe)(?: (?:everything|all(?: of it)?|all the things|anything|what)(?: that)? (?:you(?:'ve| have)? )?(?:know|knew|remember(?:ed)?|learn(?:ed|t)|saved?|kept|stored|noted)(?: down)?(?: about (?:me|us))| (?:everything|all) about me| (?:your|the|my|all your) memor(?:y|ies)(?: (?:about|of) me)?)$/i;
const FORGET = /^(?:forget|stop remembering|you can forget|delete (?:the (?:fact|memory)|your memory))(?: (that|about|what you know about|everything about|all about|everything you know about))? (.+)$/i;
const BACK = /^(?:bring|put|get) (?:it|that|them|those|my memor(?:y|ies))(?: all)? back$|^remember (?:it|them|that|those) again$/i;

const ALL = /^(?:what|which things) (?:do|did|have|can) you (?:know|remember(?:ed)?|learn(?:ed|t)?|saved?|stored?|got|keep|kept)(?: down)? (?:about|on|from) (?:me|us)(?: so far| now)?$|^(?:tell me |do you know )?(?:what|anything|everything) you (?:know|remember|have learned)?(?: |$)?(?:about|on) me$|^do you (?:know|remember) anything about me$/i;
const SHOW = /^(?:show|open|bring up|let me see)(?: me)? (?:(?:your|the|my|bob's) memor(?:y|ies)|(?:everything|what|all)(?: that)? you (?:know|remember) about me)(?: page)?$/i;
const ABOUT = /^(?:show me |tell me )?(?:what|do) (?:do |did )?you (?:know|remember)(?: anything)? about (.+)$|^what did i (?:tell|say to) you about (.+)$/i;
const ASKS = [
  [/^(?:who|what)(?:'s| is| are) (?:my|our) ([\p{L} -]+?)(?:'?s name)?$/u, (m) => `my ${canon(m[1])}`],
  [/^(?:when|what)(?:'s| is) my (birthday|anniversary)$/, (m) => `my ${canon(m[1])}`],
  [/^(?:when|what|who)(?:'s| is) ([\p{L}][\p{L} -]*?)'s ([\p{L} -]+)$/u, (m) => `${m[1].replace(/^my /, '')}'s ${canon(m[2])}`],
  [/^where do i (live|work)$/, (m) => `i ${m[1]}`],
  [/^where do (?:the |my )?(.+?) (?:go|belong)$/, (m) => `place ${m[1]}`],
];
// "Where's the spare key?" An answer only when they have told him so, in one plain fact. See recall().
const QUESTION = /^(?:(?:do you (?:know|remember) |remind me |tell me )(?=who|where|when|how))?(who(?:'s| is)|where(?:'s| is| are| did i (?:say|tell you|put|leave|park))|when (?:does|do|is|did i say)|how do i (?:take|like|have)) (?:(?:the|my|our) )?(?!(?:it|this|that|he|she|they|you|here|there)\b)([\p{L}\d][\p{L}\d' -]{1,50}?)(?: (?:is|was|are|were|again|run out|runs out|end|expire|start|finish))*$/u;
const PLACED = /\b(?:in|on|at|under|behind|by|beside|next to|inside|with|above|below|near)\b/i;
const DATED = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day|20\d\d|\d{1,2}(?::\d\d)? ?[ap]m|at \d|the \d{1,2}(?:st|nd|rd|th))\b/i;
const canon = (w) => (CANON.get(w) || w).replace(/\b(favo|colo)r/g, '$1ur');

const list = (texts) => texts.map((t) => toYou(t)).join('. ').replace(/(^|\. )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());

/** What somebody wants of the memory: { act, text } or null. */
function understand(text) {
  let t = noNoise(apostrophes(text.trim().replace(/[‘’]/g, "'"))).replace(/[.!?\s]+$/, '').replace(POLITE, '');
  if (SHOW.test(t)) return { act: 'show' };
  if (ALL.test(t)) return { act: 'all' };
  if (FORGET_LAST.test(t)) return { act: 'undo' };
  if (BACK.test(t)) return { act: 'back' };
  if (FORGET_ALL.test(t)) return { act: 'clear' };
  let m = ABOUT.exec(t);
  if (m) return { act: 'about', text: m[1] || m[2] };
  t = t.replace(TAIL, '');
  m = FORGET.exec(t);
  if (m && !OTHER.test(m[2])) return { act: 'forget', text: m[2], some: /about/.test(m[1] || ''), plainly: !!m[1] };
  const low = lower(t);
  for (const [re, slot] of ASKS) if ((m = re.exec(low))) return { act: 'ask', slot: slot(m) };
  m = QUESTION.exec(low);
  if (m) return { act: 'recall', text: m[2], how: m[1].split(/[' ]/)[0] };
  const plain = toKeep(t);
  const last = !plain && REMEMBER_LAST.exec(t);
  m = plain ? [t, 'that', plain] : !last && REMEMBER.exec(t);
  const fact = (last ? last[1] : m?.[2] || '').replace(/^(?:that|the fact that) /i, '');
  if (!fact || OTHER.test(fact) || ORDER.test(fact) || DUE.test(fact) || !HAS_VERB.test(fact) || fact.split(/\s+/).length < (/^i'm /i.test(fact) ? 2 : 3)) return null;
  // "... is Karen, no, Carol": what is left of it after a second thought, the model can tell.
  if (secondThought(fact.replace(/\brather\b/gi, 'sooner')) || takenBack(fact) || IN_FRONT.test(fact)) return null;
  // "Remember that" makes it plain. Without it, it has to be about them, or the kind of thing one knows.
  if (!m?.[1] && !ABOUT_THEM.test(fact) && !slotOf(fact)) return null;
  return { act: 'add', text: fact };
}

/**
 * @param deps { memory, on(), own() false when Bob put the request in line himself, open() shows the page,
 *               routines the ways he has learned, request() the number of the request being handled }
 * @returns something for session.use()
 */
function memorySkill({ memory, on, own = () => true, open, routines, request = () => 0 }) {
  let mine = -10; // the request that last changed the memory; "forget that" is about it for as long as nothing else came in between
  const changed = () => void (mine = request());
  let told = -10; // the same, for what they asked for in so many words
  const does = (answer, care = 'soon') => ({ care, run: async () => (typeof answer === 'function' ? answer() : { answer }) });
  /** "The spare key is in the shed" in the middle of a sentence. */
  const within = (fact) => toYou(fact.text).replace(/^(?:The|An?|When|If|On|In|At|All|Every|Never|Always)\b/, (w) => w.toLowerCase());
  const wording = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
  const off = () => ({ answer: 'My memory is switched off. You can switch it on under Memory in my window.' });

  const add = (text) => {
    if (!on()) return off();
    try {
      const { fact, instead, known } = memory.add(text);
      changed();
      if (!known || instead.length) told = mine;
      if (known && !instead.length) return { answer: `I know. ${cap(toYou(fact.text))}.` };
      return { answer: `Got it. ${cap(toYou(fact.text))}.${instead.length ? ` That takes the place of “${toYou(instead[0])}”.` : ''}`, voice: `Got it. ${cap(toYou(fact.text))}.` };
    } catch (e) {
      return { answer: e.message };
    }
  };
  const drop = (facts) => {
    const gone = memory.remove(facts.map((f) => f.id));
    changed();
    told = mine;
    return { answer: gone.length === 1 ? `Forgotten: ${within(gone[0])}.` : `Forgotten, all ${gone.length} of them. Say “bring them back” if that was too much.` };
  };

  return {
    brief: true, // see Session.knows()
    order: 15, // before the jobs, which also know a "forget what you learned"
    changed,
    match(text, { wasAsked = false } = {}) {
      if (!wasAsked && memory.last && request() - told <= 1 && own() && UNDO.test(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(POLITE, ''))) {
        const { how } = memory.last;
        return does(() => ({ answer: !memory.undo() ? 'There is nothing to take back any more.' : how === 'removed' ? 'It’s all back.' : 'Forgotten.' }));
      }
      const want = understand(text);
      if (!want || !own()) return null;
      const { act } = want;
      if (act === 'show') return does(() => (open(), { answer: 'Here is what I know about you.', voice: '' }));
      if (act === 'add') return does(() => add(want.text));
      if (act === 'undo') {
        // Only straight after something was kept; else it is about whatever they were talking of.
        if (wasAsked || !memory.last || !['added', 'changed'].includes(memory.last.how) || request() - mine > 1) return null;
        return does(() => ({ answer: memory.undo() ? 'Forgotten.' : 'There is nothing left to forget.' }));
      }
      if (act === 'back') {
        if (memory.last?.how !== 'removed' || request() - mine > 2) return null;
        return does(() => ({ answer: memory.undo() ? 'It’s all back.' : 'That is too long ago, sorry.' }));
      }
      if (act === 'clear') {
        return does(() => {
          const n = memory.clear().length, ways = routines?.forget() || 0;
          changed();
          if (!n && !ways) return { answer: 'I had not kept anything about you.' };
          return { answer: `Done. I’ve forgotten ${[n && wording(n, 'the one thing I knew', 'things about you'), ways && wording(ways, 'one job I had learned', 'jobs I had learned')].filter(Boolean).join(' and ')}.${n ? ' Say “bring it back” if you didn’t mean that.' : ''}` };
        });
      }
      if (act === 'forget') {
        // "Forget the budget", without a "that" or "about", may just as well be said of the work in hand.
        if (!want.plainly && /^(?:the|a|an|his|her|their|its|our|\w+[’']s)\b/i.test(want.text)) return null;
        const facts = memory.meant(want.text);
        if (facts.length === 1 || (facts.length && want.some)) return wasAsked && !want.plainly ? null : does(() => drop(facts));
        if (facts.length) return does(`That fits ${facts.length} things: ${facts.slice(0, 3).map(within).join('; ')}. Which one should I forget?`);
        return null;
      }
      if (!on()) return act === 'all' ? does(off) : null;
      if (act === 'all') {
        const { items } = memory;
        if (!items.length) return routines?.list?.length ? null : does('Nothing yet. Tell me things like “remember that Dana is my manager”.');
        const some = items.slice(-5).reverse();
        return does(`${list(some.map((f) => f.text))}.${items.length > 5 ? ` And ${items.length - 5} more. Say “show me your memory” to see them all.` : ''}`);
      }
      if (act === 'recall') {
        const said = want.text.replace(/^(?:the |my )/, ''), all = terms(said).length ? memory.meant(said) : [];
        const fits = all.filter(({ text: f }) => (want.how === 'where' ? PLACED.test(f) : want.how === 'when' ? DATED.test(f) : want.how === 'who' ? lower(f).startsWith(`${said} is `) || lower(f).endsWith(` is ${said}`) : /^i\b/i.test(f)));
        return fits.length === 1 && fits.length === all.length ? does(`${cap(toYou(fits[0].text))}.`) : null;
      }
      if (act === 'about') {
        // Only what bears their name: what else there is to know about it, the model says.
        const wanted = terms(want.text);
        const facts = wanted.length ? memory.meant(want.text) : [];
        return facts.length ? does(`${list(facts.slice(-5).map((f) => f.text))}.`) : null;
      }
      const fact = memory.about(want.slot);
      return fact ? does(`${cap(toYou(fact.text))}.`) : null;
    },
  };
}

module.exports = { memorySkill, understand };
