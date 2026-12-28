'use strict';
// Which way of showing suits a matter: what happens is explained in moving scenes, numbers want a chart, a building wants
// photos, a molecule a model in space. Decided from the question and the answer that are there already, so asking it costs
// nothing. The chip "Show me" under an answer uses the same rules and appears only where one of them is sure.
const { clean, subject } = require('./words');
const { idea, hidden, ours, HOW, DOES } = require('./things');
const { turned } = require('./wish');
const { telling } = require('../explain/wishes');

const AUX = '(?:do|does|did|is|are|was|were|can|could|will|would|has|have)';
const noun = (s) => (DOES.exec(s)?.[1] || s).replace(/ (?:it|they|that|this)$/i, '').trim();
const THE_OF = /^the (?:name|capital|largest|biggest|highest|tallest|longest|oldest|smallest|fastest|deepest|first|last|second|most \w+|best|closest|nearest|hottest|coldest|national \w+|founder|inventor)\b/i;
/** Whom one does not look up pictures of only because they were spoken of. */
const PERSON = /^(?:who|whose|whom)\b/i;

/** The name in an answer that was not in the question: "Mount Everest is the highest mountain". */
function named(answer, asked) {
  const seen = asked.toLowerCase(), all = String(answer).match(/(?:\b[A-Z][\p{L}'’-]+(?: (?:of|the|de|la|del|and) (?=[A-Z]))?(?: (?=[A-Z]))?)+/gu) || [];
  return all.map((s) => s.trim()).find((s) => s.length > 2 && !seen.includes(s.toLowerCase()) && !/^(?:The|It|In|On|At|A|An|This|That|There|They|He|She|Its|You|Your|If|As|For|From|Most|About|Yes|No|I|When|While|But|And|Today|Because)$/.test(s)) || '';
}

/**
 * What an exchange was about.
 * @returns { what, thing, how }: `what` is the whole matter, "how a heat pump works", `thing` what of it one can look at,
 *   "a heat pump", '' when there is nothing; `how` the kind of question
 */
function matter(asked, answer = '') {
  const t = clean(asked).text.replace(/^(?:(?:do|did) you know|tell me|explain(?: to me)?|i wonder|any idea|i want to know|i'd like to know|remind me) (?=(?:how|what|why|when|where|who|which)\b)/i, '');
  let m;
  // Something to do, and not something to understand: it is told, step by step
  if ((m = /^how (?:do|can|should|would|could) (?:i|we|you|one) (.+)$/i.exec(t)) || (m = /^how to (.+)$/i.exec(t))) return { what: `how to ${m[1]}`, thing: '', how: 'howto' };
  if ((m = new RegExp(`^(how|why) (${AUX}) (.+)$`, 'i').exec(t))) return { what: turned(m[1], m[2], m[3]), thing: tame(noun(m[3])), how: 'process' };
  if ((m = /^(how|why) (?!(?:tall|old|big|far|much|many|long|high|heavy|deep|fast|large|wide|hot|cold|often|come|about)\b)(.+)$/i.exec(t))) return { what: t, thing: tame(noun(m[2])), how: 'process' };
  if ((m = /^what happens? (?:when|if|to|in|inside|during|after) (.+)$/i.exec(t))) return { what: t, thing: tame(noun(m[1])), how: 'process' };
  if ((m = /^(?:what(?:'s| is| are) )?(?:the )?(?:differences? between|compare) (.+)$/i.exec(t)) || (m = /^(?:which (?:is|one is) \w+,? )?(.+? (?:vs\.?|versus|compared (?:to|with)) .+)$/i.exec(t))) return { what: `the difference between ${m[1]}`, thing: '', how: 'compare' };
  if (PERSON.test(t)) {
    m = /^who (?:built|painted|invented|designed|discovered|founded|made|created|wrote|composed|owns|sculpted) (.+)$/i.exec(t);
    return { what: m ? subject(m[1]) : t, thing: m ? tame(m[1]) : '', how: 'who' };
  }
  if ((m = new RegExp(`^(?:when|where|by whom|(?:in )?(?:what|which) (?:year|century|country|city|place|time)|since when) ${AUX} (.+)$`, 'i').exec(t))) return { what: tame(noun(m[1])) || t, thing: tame(noun(m[1])), how: /^(?:when|in|since|what (?:year|century))/i.test(t) ? 'when' : 'where' };
  if ((m = new RegExp(`^how (?:tall|old|big|far|long|high|heavy|deep|fast|large|wide|hot|cold|much|many)(?: \\w+)? (?:away )?${AUX} (.+)$`, 'i').exec(t))) return { what: t, thing: tame(noun(m[1])), how: 'amount' };
  if ((m = /^(?:what|which)(?:'s| is| are| was| were) (.+)$/i.exec(t)) || (m = /^what (?:does|do|did) (?!i\b|we\b|you\b)(.+?) (?:mean|do|eat|stand for|look like).*$/i.exec(t)) || (m = /^(?:tell me (?:something |more |all )?about|explain|describe|teach me(?: about)?|what do you know about|define) (?:to me )?(.+)$/i.exec(t))) {
    const it = m[1].replace(/ (?:called|used for|made (?:of|from)|good for|like|famous for|known for|in simple words|again|exactly)\b.*$/i, '');
    if (HOW.test(it)) return { what: it, thing: tame(noun(it.replace(/^(?:how|why|what happens (?:when|if)) /i, ''))), how: 'process' };
    const name = THE_OF.test(it) && named(answer, t);
    return { what: name || tame(it) || it, thing: name || tame(it), how: 'what' };
  }
  return { what: t, thing: '', how: '' };
}
/** A thing that can be shown, or ''. */
function tame(s) {
  const t = subject(String(s).replace(/[?!.]+$/, ''));
  return !t || t.split(' ').length > 7 || /^(?:i|we|you|he|she|it|they|that|this|there|one|people|me|my \w+|your \w+)$/i.test(t) || ours(t) ? '' : t;
}

const NUMBERS = /(?:[$€£¥]\s?)?\d[\d.,]*(?:\s?(?:%|percent|per cent|million|billion|trillion|thousand|dollars?|euros?|pounds|km|kilomet\w+|miles?|m|met(?:er|re)s?|kg|kilos?|tons?|years?|hours?|minutes?|degrees?|calories|people|times))?/gi;
const YEAR = /\b(?:1[0-9]|20)\d\d\b/g;
/** Values one could put beside each other, not the year of something. */
const figures = (s) => (String(s).match(NUMBERS) || []).filter((n) => !/^\d{4}[,.]?$/.test(n.trim()) || /[$€£%]/.test(n)).length;
const ORDERED = /\b(?:first|firstly)\b.*\b(?:then|next|second(?:ly)?|after (?:that|this)|finally)\b|\bstep (?:1|one)\b|(?:^|\n)\s*(?:1[.)]|[-•]).*\n\s*(?:2[.)]|[-•])/is;
const MONEY = /\b(?:sav(?:e|ing)|interest|loan|mortgage|invest\w*|grow\w*|budget|spend\w*|cost|population|percent|share|rate|average|compare\w*|statistics|come to)\b/i;
const SIZE = /\bhow (?:tall|old|big|high|large|long|wide|deep)\b/i;
// Advice, words and opinions have no look.
const WORDS_ONLY = /\b(?:should i|recommend|which is better|do you think|opinion|joke|story|poem|translate|spell|synonym|meaning of (?:the )?(?:word|phrase|name)|pronounce|quote|song|lyrics|movie|film|book|recipe|password|(?:the|today's|tomorrow's) weather|score|who won|stock price|time (?:is it|zone)|date|holiday)\b/i;

/**
 * The form that suits an exchange best.
 * @returns { form, sure, what, thing }: `sure` from 0 to 1; from 0.7 on it is worth offering without being asked
 */
function fits({ asked = '', answer = '' }) {
  const m = matter(asked, answer), of = (form, sure) => ({ form, sure, what: m.what, thing: m.thing });
  if (m.how === 'compare') return { ...of('diagram', 0.8), kind: 'comparison' };
  if (WORDS_ONLY.test(asked)) return of('explain', 0.2);
  if (figures(answer) >= 3 && (MONEY.test(asked) || figures(answer) >= 5)) return { ...of('diagram', 0.85), kind: 'chart' };
  if ((String(answer).match(YEAR) || []).length >= 4) return { ...of('diagram', 0.8), kind: 'timeline' };
  if (m.thing && m.how !== 'process' && hidden(m.thing)) return of('holo', 0.85);
  if (m.how === 'process') return of('explain', String(answer).length >= 60 ? 0.9 : 0.6);
  if (m.how === 'howto') return of('explain', ORDERED.test(answer) ? 0.75 : 0.5);
  if (ORDERED.test(answer)) return of('explain', 0.75);
  if (m.thing && idea(m.thing)) return of('explain', 0.8);
  if (m.thing) return of('refs', m.how === 'amount' && !SIZE.test(asked) ? 0.5 : 0.75); // the price of a thing is no reason to look at it
  return of('explain', 0.3);
}

/** For a matter that they name themselves, with no answer there yet. */
function formFor(what) {
  return idea(what) ? 'explain' : hidden(what) ? 'holo' : /^(?:an?|some|two|three|my|our)\b/i.test(what) ? 'picture' : 'refs';
}

const SIGN = { explain: 'eye', diagram: 'chart', holo: 'globe', refs: 'camera' };
const SAYS = { explain: 'Show me', holo: 'Show in 3D', refs: 'Show pictures' }, KINDS = { chart: 'Show a chart', timeline: 'Show a timeline', comparison: 'Side by side' };
const NO_ANSWER = /^(?:Done|Okay|OK|Opened|Stopped|Sorry|Saved|Here(?:’|')?s? (?:you go|it is)|I (?:couldn|can|don|won)['’]t)\b/;
/** These are heard or read as they are: there is nothing under them. */
const AS_IT_IS = /\b(?:joke|story|poem|song|lyrics|riddle|haiku|translate|translation|in (?:spanish|french|german|italian|english)|quote|spell|rhyme|(?:the|today's|tomorrow's|this week's) (?:weather|forecast)|weather (?:today|tomorrow|now|like|in|this|for|on)|score|time is it)\b/i;
const SHORT = 60;
/**
 * The small buttons under an answer. The same for every place an answer stands: the bar, a card, a column of the deck.
 * @param about.chat it came from the one who only talks, so it is an answer and no report of something done
 * @returns [{ act: 'show' | 'deeper' | 'simpler', form?, label, icon? }], none for what is no answer, such as "Done"
 */
function chipsFor(asked, answer, { chat = false } = {}) {
  const a = String(answer || '');
  if (!a.trim() || NO_ANSWER.test(a) || a.length > 6000 || AS_IT_IS.test(asked) || /\?\s*$/.test(a)) return []; // what ends in a question waits for them
  if (!telling(asked, a) && !(chat && a.length >= SHORT)) return chat && a.length >= 12 && matter(asked, a).how ? [{ act: 'deeper', label: 'More detail' }] : [];
  const f = fits({ asked, answer: a }), show = f.sure >= 0.7 && !(f.form === 'refs' && !f.thing);
  return [...(show ? [{ act: 'show', form: f.form, label: KINDS[f.kind] || SAYS[f.form], icon: SIGN[f.form] }] : []), { act: 'deeper', label: 'More detail' }, { act: 'simpler', label: 'Simpler' }];
}

module.exports = { matter, fits, formFor, chipsFor, figures };
