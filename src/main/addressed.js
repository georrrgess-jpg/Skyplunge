'use strict';
// Was that said to Bob? The one place where it is decided. He hears the whole room, and no single sign tells: "Can you
// open the window?" is for him or for somebody beside them. So everything that speaks for it and against it is weighed
// together: the words, what he is doing, what was said just before and by whom, what the PC plays, whether there is a
// call, how loud and how high the voice was compared with the last requests, and what this user has told him before.
// It runs on this PC, in about a millisecond, and asks nobody. What it gives is a chance, and one of three things to do:
//   'do'     it is for him
//   'show'   it may be, and it would matter: he shows quietly that he has heard it, and one word or a click is enough
//   'leave'  it is not
// How much each sign counts was worked out by test/addressed-train.js, from sentences written for that. It is in
// addressed-weights.json: nothing in there comes from a user.
const { afterName } = require('./wake-words');
const { classifyAnswer } = require('./risk');
const { statusOf, amid } = require('./talk/amid');
const { VERBS } = require('./asked');
const { COSTLY } = require('./over');
const { linear } = require('./linear');
const { hums } = require('./breath');
const { isUnfinished } = require('./local');

const straight = (t) => String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const list = (t) => t.match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) || [];

// --- the words ---------------------------------------------------------------------------------
const FIRSTS = new Set('so well okay ok yes yeah yep no nope then also actually now wait right please sorry oh um uh hey hi hello alright anyway look listen thanks great cool nice perfect good hmm first second finally instead maybe today tomorrow tonight monday tuesday wednesday thursday friday saturday sunday sure fine true exactly honestly basically literally and but or if when meanwhile again next still just once hold hang come go what why how bob god jesus christ damn wow ugh hmm nah'.split(' '));
const KIN = '(?:mum|mom|mummy|mommy|dad|daddy|papa|mama|granny|grandma|grandpa|nan|honey|hon|darling|sweetheart|sweetie|babe|baby|love|dear|dude|bro|mate|man|guys|kids|everyone|everybody|folks|team|ladies|sir|madam|ma\'am|boys|girls|buddy|son)';
// "Mail it to the whole team", "remind me to call mum": whoever something is for, or done to, is not the one who is spoken to.
const NOT_CALLED = "to|for|with|from|by|about|of|at|on|in|like|than|as|and|or|a|an|the|my|our|your|his|her|their|this|that|these|those|all|whole|entire|every|each|some|no|dear|old|new|good|best|call|calling|ring|phone|text|mail|e-?mail|message|write|tell|ask|invite|remind|visit|see|meet|thank|love|miss|help|pay|wake|is|are|was|were|be|become|another|one|which|what|whose|sales|design|marketing|football|home|away|[\\p{L}]+'s|\\d+|two|three|four|five|six";
const CALLS_KIN = new RegExp(`^(?:(?:hey|hi|hello|yeah|yes|no|oh|okay|ok|well|thanks|thank you|sorry|come on|good (?:morning|night))[\\s,]+)*${KIN}\\s*[,!?]|,\\s*${KIN}\\s*[.!?]*$|^(?:\\S+\\s+){1,8}(?<!(?<![\\p{L}'])(?:${NOT_CALLED})\\s+)${KIN}\\s*[.!?]*$`, 'iu');
const NAME_FIRST = /^(?:(?:hey|hi|hello|yeah|yes|no|oh|okay|ok|well|thanks|sorry|come on)[\s,]+)*(\p{Lu}\p{Ll}{1,11})\s*[,!]\s*\S/u, NAME_LAST = /[,!?.]\s*(\p{Lu}\p{Ll}{1,11})\s*[.!?]*$/u, NAME_HELLO = /^(?:hey|hi|hello|thanks|thank you|bye|good (?:morning|night)),? (\p{Lu}\p{Ll}{1,11})\b/iu;
/** A name of somebody else who is spoken to, or ''. @param known whether a word is the name of something on this PC */
const NEARLY = /^(?:(?:hey|hi|hello|okay|ok|oh|so)[\s,]+)?(?:bobby|bop|bub|bobs|baub|bab|pob|bawb|bobb)\s*[,.!]\s*\S/i; // "Bob", as it is sometimes heard or said
function calledOther(t, known = () => false) {
  if (NEARLY.test(t)) return '';
  if (CALLS_KIN.test(t)) return 'kin';
  for (const re of [NAME_FIRST, NAME_LAST, NAME_HELLO]) {
    const name = re.exec(t)?.[1];
    if (name && /^\p{Lu}/u.test(name) && !FIRSTS.has(name.toLowerCase()) && !known(name)) return name;
  }
  return '';
}

const BOB = /\b(?:bob|bobby)\b(?!')/i, OF_BOB = /\bbob's\b(?! (?:up|good)\b)/i;
const LAST = /[\s,]+bob[\s.!?]*$/i;
const WITH_HIM = /\b(?:to|with|and|for|from|about|of|by|at|like|than|see|saw|seen|met|meet|know|knows|knew|tell|told|ask|asked|call|called|calling|named|text|texted|is|was|be|love|miss|uncle|grandpa|mr|my|your|our|his|her|this|that|the|a|invite|visit|help|helped|heard)\s+bob[\s.!?]*$/i;
/** @returns 'to' him by his name, 'about' somebody of that name, or '' */
const CALLS_HIM = /(?:^|[.!?]\s+)(?:(?:good )?(?:morning|afternoon|evening|night|hey|hi|hello|okay|ok|yo|so|and|now|right|no|yes|please|thanks|sorry)[\s,]+){0,3}bob\s*[,.!?]\s*\S/i; // also as the second sentence, after something to somebody else
function byName(t) {
  if (TALE.test(t)) return 'about';
  if (CALLS_HIM.test(t)) return 'to';
  if (NEARLY.test(t)) return 'to';
  if (!BOB.test(t)) return OF_BOB.test(t) ? 'about' : '';
  if (afterName(t, { bare: !/^\W*(?:hey|hi|hello|ok|okay|yo)\b/i.test(t) }) !== null || /^\W*(?:\w+\W+){0,2}bob\s*[,!?.]*\s*$/i.test(t)) return WITH_HIM.test(t) ? 'about' : 'to';
  if (/^(?:(?:\w+)[\s,.!]+){0,3}bob\s*,/i.test(t) || /,\s*bob\s*[,.!?]/i.test(t)) return 'to';
  return LAST.test(t) && !WITH_HIM.test(t) ? 'to' : 'about';
}

// "So Bob came round, and Bob says he wants ...", with no pause after the name: a story about a man of that name.
const TALE = /^(?:(?:so|and|well|then|oh|yeah|no|but|anyway|yesterday|today|apparently|okay|ok)[\s,]+)*bob (?:(?:just|also|then|really|always|never|still|already|even|actually|probably|finally) )*(?:came|went|comes|goes|says|said|told|tells|wants|wanted|thinks|thought|knows|knew|likes|liked|loves|loved|hates|got|gets|gave|gives|took|takes|made|makes|left|bought|brought|sent|sold|found|felt|broke|lost|won|paid|lives|works|worked|needs|needed|asked|called|moved|married|used to|(?:is|was|has|had|got) an?|(?:is|was|has|had|isn't|wasn't|hasn't|didn't|doesn't|won't|can't|could|couldn't|would|wouldn't|might|must|will) (?!(?:it|he|she|they|there|that|this|these|those|the|my|our|your|a|an|any|anyone|anybody|you|i|we|everything|everyone|all|one|some|somebody|someone)\b)\S+)\b/i;
// "I told him, close the folder and leave it alone": what was said to somebody else is told again.
const RETOLD = /^(?:(?:so|and|well|then|oh|yeah|no|but|anyway|okay|ok)[\s,]+)*(?:i|we|he|she|they|(?:my|our|his|her|their) \w+) (?:(?:just|then|also|even|already|keep|kept|have|had|'ve) )*(?:(?:told|tells?|telling|asked|asks?|asking|begged|warned|reminded) (?:him|her|them|my \w+|our \w+|the \w+|(?!you\b|bob\b)[a-z]+)|(?:said|says|shouted|yelled|texted|replied|went|goes) ?(?:to (?:him|her|them|my \w+|our \w+))?)(?:,|:| [\"“'])/i;
// Somebody is greeted who is not he: the telephone, or the door. What follows is theirs as well.
const GREETS = /^(?:(?:oh|ah|yeah|yes)[\s,]+)*(?:hey|hi|hello|hiya|good (?:morning|afternoon|evening)|bye(?: bye)?|goodbye|see you(?: later| soon)?)[\s,]+(?:there[\s,]+)?[\p{L}]+\s*(?:[,.!?]|$)/iu;

const YOU = /\byou(?:'re|'ve|'ll|'d)?\b|\byours?\b|\byourself\b/i;
const CAN_YOU = /\b(?:can|could|would|will) you\b/i;
const OF_YOU = /\b(?:did|do|are|were|have|had) you\b|\byou(?:'re| are| were| should| never| always| said| told| look| know| guys| two| lot)\b|\byour (?:mum|mom|dad|day|room|shoes|coat|bag|homework|sister|brother|hands?|turn|phone|dinner|lunch|breakfast|weekend|flight|kids|wife|husband)\b/i;
const THEY = /\b(?:he|she|they)(?:'s|'d|'re|'ve|'ll)?\b/i;
const PAST = /\b(?:was|were|had|went|came|said|told|got|gave|took|left|saw|knew|thought|did|didn't|wasn't|used to|\w{3,}ed)\b/i;
const ME = /^(?:(?:so|well|yeah|no|oh|but|and|okay|um|uh)[\s,]+)*(?:i|we)(?:'m|'ve|'ll|'d|'re)?\b/i;
const WISH = /\b(?:i|we)(?:'d| would)? (?:want|need|like)\b|\bi'd (?:like|rather|prefer)\b|\bi can't (?:read|see|hear|find)\b/i;
const ORDER = new RegExp(`^(?:(?:please|okay|ok|now|then|and|also|just|so|no|wait|actually|right|alright|um+|uh+)[\\s,]+)*(?:(?:can|could|would|will) you (?:please |just )?)?(?:${VERBS}|play|pause|remind|resume|skip|mute|unmute|scroll|zoom|draw|schedule|make|fix|try|undo|redo|explain|describe|translate|summari[sz]e|look up|turn|put|keep|use|swap|crop|rotate|align|cut|paste|bold|highlight)\\b`, 'i');
const ASK = /^(?:(?:so|and|okay|ok|hey|wait|but|um+|uh+|well)[\s,]+)*(?:what|who|where|when|why|how|which|whose|is|are|was|were|does|do|did|has|have|can|could|should|will|would|am)\b|\?\s*$/i;
const FACT = /^(?:(?:so|and|okay|ok|hey|wait|but|um+|uh+)[\s,]+)*(?:what|who|where|when|how|which|why)(?:'s| is| are| was| were| do| does| did| many| much| far| long| old| tall| big)\b/i;
// What there is on a screen and in what one makes there. It says no more than that a sentence may be about this PC.
const THINGS = /\b(?:screen|window|tab|page|browser|file|folder|document|doc|desktop|download|screenshot|app|program|menu|button|cursor|mouse|link|website|site|url|email|mail|inbox|attachment|pdf|spreadsheet|sheet|cell|row|column|table|chart|graph|formula|slide|slides|presentation|title|heading|paragraph|sentence|font|text|bullet|footnote|citation|reference|section|layer|mask|filter|brush|background|foreground|colou?r|opacity|contrast|brightness|saturation|shadow|mesh|model|vertex|cube|sphere|render|camera angle|keyframe|clip|timeline|transition|subtitle|audio|track|beat|bpm|tempo|kick|snare|hi-?hats?|bass|melody|chord|reverb|mixer|volume|song|playlist|music|function|variable|code|script|terminal|branch|commit|bug|error|line \d+|test|loop|class|resistor|led|circuit|wire|pin|board|timer|alarm|reminder|calendar|wi-?fi|bluetooth|printer|password|settings?|version|draft|equation|plot|notebook|preset|template|pixels?|percent|centimet(?:er|re)s?|millimet(?:er|re)s?)s?\b/gi;
const BACK = linear(/^(?:(?:h+u+h+|h+m+-?h+m+|uh-huh-huh|(?:ha)+h?|a+w+|phew|oops|yay|yeah|yes|yep|yup|no|nope|nah|ok|okay|right|sure|cool|nice|great|good|fine|true|exactly|totally|absolutely|mm+|mhm+|m-?hm+|uh-?huh|ah|oh|hm+|wow|really|seriously|same|i know|i see|got it|alright|thanks|thank you|haha|ha|lol|god|jesus|damn|shit|ugh|oops|whoops|well|so|anyway|bye|cheers|perfect|lovely|brilliant|awesome)[\s,.!?…-]*)+$/i);
const LEANS = /^(?:(?:and|or|but|no|not|yeah|okay|ok|so|then|now|also|actually|wait|sorry|um+|uh+)[\s,]+)*(?:(?:a (?:bit|little|lot|tiny bit)|much|way|even|still|slightly|too) )?(?:more|less|fewer|again|bigger|smaller|larger|longer|shorter|louder|quieter|softer|darker|lighter|brighter|faster|slower|higher|lower|warmer|cooler|wider|thicker|thinner|rounder|simpler|closer|further|left|right|up|down|the (?:first|second|third|last|next|other|left|right|top|bottom|big|small|red|blue|green|old|new|same)(?: one)?|that one|this one|both|neither|all of (?:them|it)|another one|one more|instead)\b/i;
const NAY = /\b(?:not what i (?:meant|wanted|asked|said)|that's (?:wrong|not (?:right|it))|wrong (?:one|word|file|tab|window|colou?r|way)|too (?:big|small|dark|bright|loud|quiet|fast|slow|long|short|much|high|low|wide|thick|thin|close|far)|i (?:meant|said|mean)|doesn't (?:look|sound|work|fit)|looks (?:wrong|weird|off|better|good|great)|sounds (?:wrong|weird|off|better|good|great)|undo|put it back|try again)\b/i;
const YESNO = /^(?:(?:um+|uh+|oh|well|okay|ok)[\s,]+)*(?:yes|yeah|yep|yup|sure|go ahead|do it|please do|no|nope|nah|don't|not (?:yet|now)|okay|ok|fine|wait|hold on|cancel)\b/i;

// What is about the sound itself, when there is one: "pause it", "turn it off", "next song please", "louder".
const PLAYS = /\b(?:pause|unpause|resume|mute|unmute|skip|rewind|louder|quieter|volume|playlist|next (?:song|track|one|episode)|(?:stop|turn|switch) (?:it|that|this|the \p{L}+)(?: \p{L}+)? ?(?:off|down|up)?|(?:music|sound|radio|film|movie|video|song|audio) (?:off|down|up|louder|quieter)|go back (?:\p{L}+ ){1,2}(?:seconds?|minutes?)|play\b)/iu;
const HUSH = /^(?:(?:no|oi|hey|okay|ok|bob|please|sh+|wait)[\s,.!]*){0,3}(?:stop|quiet|hush|sh+|shut up|be quiet|enough|that's enough|wait|hold on|hang on|cancel|pause|don't|never ?mind)\b/i;
const OWN_ASK = /^(?:(?:so|now|and|okay|oh|hm+|right|god)[\s,]+)*(?:where|why|what|how|when|who|should|do|did|am|was|can)(?:'s| is| are| did| do| have| was| am)? ?(?:the hell |on earth )?(?:i|we|my|our)\b/i;
const MINE = /\b(?:mine|my (?:mum|mom|dad|sister|brother|wife|husband|keys|glasses|phone|coat|shoes|bag|hands?|head|feet|back|tea|coffee|dinner|lunch)|ourselves|myself)\b/i;

const PLAIN = new Set("a an the and or but so if of in on at to for from with by as is are was were be been am do does did has have had i you he she it we they me him her us them my your his its our their this that these those there here what who when where why how which not no yes yeah okay ok just like really very can could would will should may might about up down out off over then than now some any all one two more get got go going make made let please thanks want need know think see look say said tell thing things it's i'm don't that's what's can't".split(' '));
const stem = (w) => w.replace(/'s$/, '').replace(/(?:ing|ed|es|s)$/, '');
const bearing = (text) => new Set(list(straight(text).toLowerCase()).filter((w) => w.length > 2 && !PLAIN.has(w)).map(stem));
/** How much of it he has just said himself, in the same order: his own voice, back out of the speakers. 0 to 1. */
function echoes(t, his) {
  const mine = list(t.toLowerCase()), was = ` ${list(straight(his || '').toLowerCase()).join(' ')} `;
  if (mine.length < 2 || was.length < 6) return 0;
  let best = 0;
  for (let i = 0; i < mine.length; i++) for (let k = mine.length; k > i + best; k--) if (was.includes(` ${mine.slice(i, k).join(' ')} `)) best = k - i;
  return best < 2 ? 0 : best / mine.length;
}

/** It begins as what they have just asked him: "what do you think of the sea", "what do you think of mountains then". */
function begins(text, before) {
  const [a, b] = [text, before || ''].map((t) => list(straight(t).toLowerCase()).slice(0, 3));
  return a.length === 3 && a.join(' ') === b.join(' ');
}

/** How many of the words that mean something are in the other text as well, 0 to 1. */
function shared(mine, text) {
  if (!text || !mine.size) return 0;
  const other = bearing(text);
  let n = 0;
  for (const w of mine) if (other.has(w)) n++;
  return Math.min(1, n / Math.min(3, mine.size));
}

// --- how people talk to him, and how to each other -----------------------------------------------
/** What the word weights are for: single words, pairs, and how it begins and ends. */
function traits(text) {
  const t = straight(text), raw = list(t), all = raw.map((w, i) => (/^\p{N}+$/u.test(w) ? '#' : i && /^\p{Lu}\p{Ll}/u.test(w) && !/[.!?]\s*$/.test(t.slice(0, t.indexOf(w))) ? '<Name>' : w.toLowerCase()));
  const out = new Set();
  all.forEach((w, i) => (out.add(w), i && out.add(`${all[i - 1]} ${w}`)));
  if (all.length) {
    out.add(`^${all[0]}`).add(`^${all.slice(0, 2).join(' ')}`).add(`^${all.slice(0, 3).join(' ')}`).add(`${all.at(-1)}$`);
    out.add(all.length < 3 ? '=1-2' : all.length < 6 ? '=3-5' : all.length < 11 ? '=6-10' : all.length < 18 ? '=11-17' : '=18+');
  }
  if (/\?\s*$/.test(t)) out.add('?');
  if (/!/.test(t)) out.add('!');
  if (/[.!?]\s+\S/.test(t)) out.add('two');
  return out;
}
function wording(text, words) {
  let sum = words['*'] || 0;
  const all = traits(text);
  for (const f of all) sum += Object.hasOwn(words, f) ? words[f] : 0;
  return clamp(sum, -5, 5);
}

/**
 * All that speaks for it or against it, as numbers. Each is 0 when nothing is known of it.
 * @param scene { bob: 'awake' | 'works' | 'asked' | 'yes' | 'talks', question, job, grasp: { plan, skill, small, known }, what could be done about it on this PC, see talk/for-him.js,
 *   quiet: ms since they last had to do with each other, room: ms since something was said that was not for him, roomSure: how sure that is, 0-1,
 *   theirs, his, others: what was said last, by them to him, by him, and by somebody to somebody else,
 *   front: { exe, title }, named: whether a word is a name on this PC, sound: '' | 'music' | 'video' | 'game', call,
 *   voice: { level: dB, tone: semitones, over: 0-1 } compared with the last requests, each null when unknown }
 */
function signs(text, scene, words) {
  const t = straight(text), n = list(t).length, s = scene, { bob = 'awake', voice = {}, grasp: g = {} } = s;
  const name = byName(t), other = calledOther(t, s.named), mine = bearing(t), asks = ASK.test(t), order = ORDER.test(t);
  const about = bob === 'works' || bob === 'yes' ? amid(t, { job: s.job || '' })?.kind || '' : '';
  const quiet = s.quiet ?? Infinity, room = s.room ?? Infinity, talking = quiet < 12e3 ? 1 : quiet < 30e3 ? 0.75 : quiet < 60e3 ? 0.5 : quiet < 180e3 ? 0.25 : 0;
  const sure = s.roomSure ?? 1, strangers = sure * (room < quiet ? (room < 15e3 ? 1 : room < 45e3 ? 0.6 : room < 120e3 ? 0.3 : 0) : 0), near = talking * (1 - strangers);
  const says = wording(t, words), back = BACK.test(t), leans = LEANS.test(t) && n <= 9, puts = NAY.test(t), things = Math.min(2, (t.match(THINGS) || []).length) / 2;
  const far = Number.isFinite(voice.level) ? clamp((-voice.level - 4) / 8) : 0, off = Number.isFinite(voice.tone) ? clamp((Math.abs(voice.tone) - 3) / 5) : 0;
  const same = Number.isFinite(voice.level) && Number.isFinite(voice.tone) ? (1 - far) * (1 - off) : 0, over = voice.over || 0;
  const on = (x) => (x ? 1 : 0), short = on(n <= 4), asked = on(bob === 'asked'), yes = on(bob === 'yes'), works = on(bob === 'works' || bob === 'yes'), talks = on(bob === 'talks');
  const echo = quiet < 6e3 || bob === 'talks' ? echoes(t, s.his) : 0, open = asked || yes || works || talks;
  const states = !asks && !order && !WISH.test(t) && !YOU.test(t) && n > 5, playing = !!s.sound && PLAYS.test(t), late = on(quiet > 180e3);
  const kind = on(s.sound === 'video' || s.sound === 'game');
  return {
    words: says / 2, wordsFor: Math.max(0, says - 2) / 2, short, long: on(n > 16), known: on(g.known), plan: on(g.plan), skill: on(g.skill), small: on(g.small), order: on(order), things,
    named: on(name === 'to'), about: on(name === 'about'), namedCall: on(name === 'to' && s.call), other: on(other),
    fact: on(FACT.test(t) && !YOU.test(t) && !THEY.test(t)), asks: on(asks), canYou: on(CAN_YOU.test(t)), ofYou: on(OF_YOU.test(t) && !works), they: on(THEY.test(t)), told: on(THEY.test(t) && PAST.test(t) && !asks),
    me: on(ME.test(t) && !WISH.test(t)), wish: on(WISH.test(t)), back: on(back), backNear: back ? near : 0, idle: on(back && !open), echo, echoFar: echo * Math.max(far, off), cut: on(isUnfinished(t)), states: on(states), playing: on(playing), hush: on(HUSH.test(t)), hushes: on(HUSH.test(t)) * on(works || talks), ownAsk: on(OWN_ASK.test(t)), mine: on(MINE.test(t)), loud: on(/!\s*$/.test(t)),
    lateOrder: late * on(order), lateAsk: late * on(asks), replies: strangers * on(/\?\s*$/.test(s.others || '') && !asks), wide: Math.min(3, n / 8), often: Math.min(4, Math.log10(1 + quiet / 1000)), roomAt: room < quiet ? sure / (1 + room / 15e3) : 0, thinks: on(hums(t)),
    near, talking, strangers, never: on(quiet > 600e3), nearOrder: near * on(order), nearLean: near * on(leans || puts), lean: on(leans || puts), nearShort: near * short, nearAsk: near * on(asks),
    works, worksYou: works * on(asks && YOU.test(t) && !CAN_YOU.test(t)), worksJob: works * on(['status', 'add', 'fix', 'swap', 'pause', 'on', 'faster', 'slower', 'object', 'signal'].includes(about) && !back), worksNothing: works * on(about === 'nothing' || back), worksShares: works * shared(mine, s.job),
    asked, askedShort: asked * on(n <= 6), askedBack: asked * on(back), askedShares: asked * shared(mine, s.question), askedAsks: asked * on(asks),
    yes, yesAnswers: yes * on(YESNO.test(t) && n <= 7), yesNo: yes * on(classifyAnswer(t) === 'no' && n <= 7), talks, talksShort: talks * short,
    withHim: Math.max(shared(mine, s.theirs), shared(mine, s.his)) * talking, withRoom: shared(mine, s.others) * strangers, screen: shared(mine, s.front?.title), dictates: on(n > 7) * shared(mine, s.front?.title),
    call: on(s.call), callOrder: on(s.call && order), callKnown: on(s.call && g.known), callShort: on(s.call && short), callNear: on(s.call) * near,
    video: kind, music: on(s.sound === 'music'), videoOver: kind * over, videoOrder: kind * on(order), videoFar: kind * Math.max(far, off),
    far, farOrder: far * on(order), off, offNear: off * near, same, sameNear: same * near,
  };
}

// --- one judgement ----------------------------------------------------------------------------------
const DO = 0.6, KNOWN = 0.55, NAMED = 0.3, GOES_ON = 0.35, ITS_JOB = 0.28, AGAIN = 0.2, HUSHES = 0.3, ASKS_ON = 0.25; // the chances from which he does it
const SHOW = 0.07, SHOW_ALONE = 0.03, SHOW_TALK = 0.2; // and from which he shows that he heard: what could be a request, the same when nobody else is there to have been meant, and mere talk
const REFUSES = 0.3; // a no costs nothing
const COSTLY_DO = 0.62; // what is hard to take back, and what a mistake would spoil: a call, a yes
const TOLD = ['near', 'strangers', 'never', 'works', 'call', 'video', 'music', 'far', 'off', 'order', 'asks', 'canYou', 'me', 'back']; // what he learns about one user, see learn()
const STEP = 0.35, MOST = 1.6, FADES = 0.985;

/** One tree: [sign, limit, below, from there on], or a number at its end. Together they see what a sum can't: that "Yeah." is for him after a question, and for nobody otherwise. */
const climb = (tree, found) => {
  while (Array.isArray(tree)) tree = (found[tree[0]] || 0) < tree[1] ? tree[2] : tree[3];
  return tree;
};

let kept = null;
const weights = () => (kept ||= require('./addressed-weights.json'));

/**
 * @param habits { sign: number }, see Habits  @param all other weights, while they are being worked out
 * @param bold what has to be likelier before he shows it: they have let the last ones pass
 * Silence is the worst answer to somebody who means him: they stand there and nothing happens. So he is silent only when it is next to
 * impossible, and never when his name was said, he has asked, is at work, speaks, or they have just talked.
 * @param whole there is no further sentence in it to look at
 * @returns { act: 'do' | 'show' | 'leave', chance: 0-1, why: the three signs that counted most, signs }
 */
function judge(text, scene, { habits = {}, all = weights(), bold = 0, whole = false } = {}) {
  const found = signs(text, scene, all.words), parts = [];
  let sum = all.signs['*'], own = habits['*'] || 0;
  for (const [k, v] of Object.entries(found)) {
    if (!v) continue;
    const by = v * (all.signs[k] || 0), his = v * (habits[k] || 0);
    sum += by;
    own += his;
    parts.push([k, by + his]);
  }
  if (all.trees) sum = (sum + all.trees.reduce((s, tree) => s + climb(tree, found), 0)) / 2;
  sum += own;
  const chance = 1 / (1 + Math.exp(-sum)), costly = COSTLY.test(text) || scene.call || scene.bob === 'yes';
  // A question, a wish or what one of his skills knows, within seconds of their talk with him, and nobody else has spoken since: that is the talk going on.
  // A question to "you" while he works is mostly about his work, and an answer costs next to nothing. What he misses in a job, it goes wrong by,
  // and a "stop" that he misses is worse than one that was for the children.
  const goesOn = found.near >= 0.75 && !found.roomAt && !found.other && (found.asks || found.order || found.wish || found.plan || found.skill);
  const does = found.yesNo ? REFUSES : costly ? COSTLY_DO : found.named ? NAMED : found.hushes ? HUSHES : goesOn ? (begins(text, scene.theirs) ? AGAIN : found.worksYou ? ITS_JOB : (found.asks || found.order) && !found.off ? ASKS_ON : GOES_ON) : found.known || found.works ? KNOWN : DO;
  // Said to somebody at the door or on the telephone, or told again: nothing in it is a wish, unless a sentence of its own asks for one.
  const t = straight(text), elsewhere = !found.named && !found.asked && !found.yes && !/\b(?:open|play|set|remind|show|search|close my|timer)\b/i.test(GREETS.test(t) ? t : '') && ((GREETS.test(t) && !!calledOther(t, scene.named) && !found.talks) || RETOLD.test(t) || (found.about && TALE.test(t)));
  if (elsewhere) return { act: 'leave', chance: Math.min(chance, 0.02), why: ['-elsewhere'], signs: found };
  // He records, and what they sing is for the recording. Only his name at the very beginning is for him, or a word about the recording itself.
  if (scene.records && !found.yes && !found.asked && found.near < 0.75 && !/^\W*(?:(?:hey|hi|ok|okay|stop|wait)\W+)?bob\b/i.test(t) && !/\b(?:(?:the|this|my) )?(?:recording|this take|the take)\b/i.test(t)) return { act: 'leave', chance: Math.min(chance, 0.02), why: ['-records'], signs: found };
  // His own words out of the speakers are nobody's. After a question they are an answer: "the second one". And what he can do is a wish: he has just told them to say it.
  const himself = (found.echo > 0.9 || (found.echo > 0.6 && list(text).length > 5)) && !found.asked && !found.yes && !found.named && !found.known && !/\?\s*$/.test(text) && list(text).length > 2;
  const together = found.named || found.asked || found.yes || found.works || found.talks || found.near >= 0.75;
  const wants = found.order || found.asks || found.wish || found.canYou || found.plan || found.skill || found.lean || found.playing || (found.cut && !found.states);
  const shows = found.named ? 0 : (together ? 0 : !wants ? SHOW_TALK : scene.call || found.roomAt || found.video ? SHOW : SHOW_ALONE) + bold;
  const why = parts.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([k, by]) => `${by < 0 ? '-' : '+'}${k}`);
  const act = himself ? 'leave' : chance >= does ? 'do' : chance >= shows ? 'show' : 'leave';
  // "Hang on, Mum. Open my calendar": the first is for Mum, and the second is looked at by itself before he says nothing.
  const last = act === 'leave' && !himself && !whole && /[.!?…,]\s+(\S[^.!?…,]*[.!?…]*)$/.exec(text)?.[1];
  if (last && list(last).length > 2) {
    const then = judge(last, scene, { habits, all, bold, whole: true });
    if (then.act !== 'leave' && (then.signs.order || then.signs.canYou || then.signs.wish || then.signs.named)) return { ...then, act: 'show' };
  }
  return { act, chance, why, signs: found };
}

/**
 * What this user is like: some always talk to somebody beside a job, some never. When they say "I wasn't talking to
 * you" or "yes, you", the signs that were there then count a little more or less from now on.
 * A few numbers. No words, no voice.
 */
class Habits {
  constructor(file = '', { read, write } = {}) {
    Object.assign(this, { file, write, by: {}, times: 0 });
    try {
      const was = JSON.parse((read || ((f) => require('fs').readFileSync(f, 'utf8')))(file));
      for (const k of ['*', ...TOLD]) if (Number.isFinite(was.by?.[k])) this.by[k] = clamp(was.by[k], -MOST, MOST);
      this.times = Number.isSafeInteger(was.times) && was.times > 0 ? was.times : 0;
    } catch {} // the first time
  }

  /** @param found { chance, signs } of judge()  @param his whether it was for him after all  @param sure how plainly they said so, 0-1 */
  learn(found, his, sure = 1) {
    if (!found) return;
    const miss = (his ? 1 : 0) - found.chance, step = STEP * sure * miss;
    for (const k of Object.keys(this.by)) this.by[k] *= FADES;
    const there = TOLD.filter((k) => found.signs[k]);
    this.by['*'] = clamp((this.by['*'] || 0) + step * 0.4, -MOST, MOST);
    for (const k of there) this.by[k] = clamp((this.by[k] || 0) + step * found.signs[k], -MOST, MOST);
    this.times++;
    this.save();
  }

  forget() {
    this.by = {};
    this.times = 0;
    this.save();
  }

  save() {
    if (this.file) (this.write || require('./safe-file').writeSync)(this.file, JSON.stringify({ by: Object.fromEntries(Object.entries(this.by).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), times: this.times }));
  }
}

module.exports = { judge, signs, traits, wording, byName, calledOther, Habits, DO, SHOW };
