'use strict';
// What is said about large things: a wish that takes days, or a word about one that is under way. By words alone, on this PC and
// free; in doubt it is none, and the sentence goes its usual way. Pure: `now` and all that it knows are given.
//
//   understand(text, { goals, current, pending, last, now, vetoed }) → null | intent
//       goals:   as the store has them; only those that are not done can be meant, but for opening, forgetting and bringing back
//       current: { id, at } the goal spoken of last;  last: { id } one whose change was the last thing that happened at all
//       pending: { kind: 'due'|'about'|'which'|'change', id, which?, then? } a question of Bob's about a goal that is open
//       vetoed(text): whether one of his other abilities takes it. Asked last, as it is the dear part
//   intent = { do, id?, … }
//       new { wish, due, kind, ask: ''|'due'|'about', title }   of { }  "make a goal of it": the wish is what was said before
//       next, far, needs, open, pause, go, begin, forget, undo, calendar, just { id }: without an id it is about all of them
//       ops { id, ops }   change { id, text }   make { id, text }   limit { id, usd }   reply { kind, id, … }
//       which { ids, then }: two or more fit; `then` is the intent that only lacks its id
//   titled(wish, now) → 'Trip to Lisbon', until the plan has a better one;  money(text) → dollars | null;  within(goal, words) → [steps]
//
// The words of an order that touches a goal must all be about it: “open the Lisbon plan” is one, “open the Lisbon folder” is not.
const { deadlineIn, dayIn, between, today, add } = require('./when');
const { over } = require('./store');

const JUST = 2 * 60e3, SPOKEN = 15 * 60e3; // so long "it" means the goal spoken of last, and "the project" or "the trip" does
const SOON = 3; // days: what is due earlier is a task and no goal

const straight = (s) => String(s ?? '').replace(/[‘’`´]/g, "'").replace(/[“”„«»]/g, '"').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|hi|hello|ok(?:ay)?|so|well|um+|uh+|er+|alright|and|also|please|bob|oh)(?:[\s,.!]+|$)|(?:right|now|then|listen|look)[,.!]+\s*)+/i;
const ASKS = /^(?:(?:can|could|would|will) you (?:please |maybe |also |just )?|(?:i(?:'d| would) like you to|i want you to|i need you to|you should) )/i;
const TAIL = /[\s,]+(?:please|thanks|thank you|bob|for me|will you|would you|ok(?:ay)?)[\s.!?]*$/i;
function bare(text) {
  let t = straight(text).replace(/[\s.!?]+$/, '');
  for (let was = ''; was !== t; ) (was = t), (t = t.replace(LEAD, '').replace(ASKS, '').replace(TAIL, ''));
  return t;
}

// --- large things ------------------------------------------------------------------------------------------------------------------------
const KINDS = [
  ['trip', '(?:road |city |ski |hiking |class |school |sailing |camping |study |business |cycling )?trips?|holidays?|vacations?|honeymoon|journey|getaway|city break|weekend away|cruise|safari|expedition|trek|pilgrimage|interrail|gap year|(?:year|semester|term) abroad|travels'],
  ['event', "wedding|marriage|engagement|birthday|\\d{2,3}(?:st|nd|rd|th)|party|reunion|anniversary|fair|festival|fund-?raiser|conference|workshop|exhibition|retirement|baby shower|christening|baptism|communion|confirmation|mitzvah|graduation|prom|gala|funeral|memorial|celebration|open (?:day|house|evening)|(?:flea |christmas |craft |street )?market|(?:charity|sponsored|fun) run|tournament|championships?|(?:summer |holiday |training )?camp|ceremony|proposal|thanksgiving|christmas(?: at home)?|(?:benefit |school |charity )concert|school play|sale of work|garage sale|hackathon|retreat"],
  ['project', '(?:science|school|group|history|biology|art|research|final|thesis|building|house|garden|community)? ?project|thesis|dissertation|(?:job |university |college |visa |grant )?applications?|scholarship|portfolio|launch|campaign|renovations?|refurbishment|remodel(?:ling|ing)?|extension|garden|start-?up|coursework|term paper'],
  ['move', '(?:house |home |office )?move|relocation|moving(?: house| out| in| home)?'],
  ['learn', '(?:\\w+ )?exams?|finals|(?:driving|citizenship|language|entrance|theory|aptitude) test|test|(?:half |half-)?marathon|10 ?k|5 ?k|triathlon|ironman|(?:job )?interview|audition|recital|olympiad|competition|contest|university|college|new job|certification|(?:driving |motorbike |pilot(?:\'s)? |boat )?licen[cs]e'],
];
const LARGE = KINDS.map(([kind, words]) => [kind, new RegExp(`(?:^|[\\s'])(?:${words})$`, 'i'), new RegExp(`(?<![\\p{L}\\d'-])(?:${words})(?![\\p{L}\\d-])`, 'iu')]);
// "The surprise party for my brother": what stands before the first of these is the thing itself.
const CUT = /\s(?:to|in|for|with|on|about|at|of|from|near|by|around|and|before|during|this|next|that|where|which|when|while|over|after|until|as|so|but|because|together|along|across|through|among|between|abroad for|or)(?=\s|$)|[,;:.]/i;
const ANY_WEEKEND = /^(?:(?:a|an|my|our|the|this|next|that|whole|long|nice|quiet|free|coming) )*weekend$/i;
/** The kind of undertaking that a phrase is about, or ''. Its last word counts: “the wedding speech” is a speech. */
function kindOf(phrase) {
  const whole = String(phrase).trim(), head = whole.split(CUT)[0].trim();
  if (!head || head.split(' ').length > 8) return '';
  if (/\bweekend$/i.test(head)) return !ANY_WEEKEND.test(head) || /weekend (?:in|at|on|near) (?:the )?\p{Lu}/u.test(whole) ? (/\b(?:hen|stag|bachelor\w*|wedding|birthday)\b/i.test(head) ? 'event' : 'trip') : '';
  return LARGE.find(([, end]) => end.test(head))?.[0] || '';
}
/** Whether an undertaking is named anywhere in it. */
const kindIn = (text) => LARGE.find(([, , any]) => any.test(text))?.[0] || '';

const ME = "(?:me|us|my (?:\\w+ )?\\w+|our (?:\\w+ )?\\w+|him|her|them)", MAKE = '(?:start )?(?:plan(?:ning)?|organi[sz]e|organi[sz]ing|prepar(?:e|ing)|arrang(?:e|ing)|sort(?:ing)? out|put(?:ting)? together|get(?:ting)? (?:everything )?ready|host(?:ing)?)(?: (?:and|or) (?:plan|organi[sz]e|prepare|arrange|run|book))?(?: for)?';
const WISH = "(?:i|we)(?:'d|'ve| would|'ll| will| really)? ?(?:really |also |still |just )?(?:(?:want|need|have|hope|have got|plan) to|(?<=(?:'d|would) (?:really )?)(?:like|love) to|must|should|gotta|wanna)";
// [how it begins, whether it is only one together with a day]
const FRAMES = [
  [new RegExp(`^(?:get|make) (?:${ME}|everything|it all|all) (?:all )?(?:ready|prepared|set|fit) for (.+)$`, 'i')],
  [new RegExp(`^prepare (?:me|us) for (.+)$`, 'i')],
  [new RegExp(`^(?:help|assist) ${ME} (?:to )?(?:get (?:everything )?(?:ready|fit)|prepare|train|revise) for (.+)$`, 'i')],
  [new RegExp(`^(?:help|assist) ${ME} (?:to |with )?${MAKE} (.+)$`, 'i')],
  [new RegExp(`^(?:help|assist) ${ME} (?:to )?apply for (.+)$`, 'i'), false, 'project'],
  [new RegExp(`^(?:help|assist) ${ME} with (.+)$`, 'i'), true],
  [new RegExp(`^(?:help|assist) (?:to )?${MAKE} (.+)$`, 'i')],
  [new RegExp(`^(?:let's|let us|lets|we should) (?:start )?${MAKE} (.+)$`, 'i')],
  [new RegExp(`^${WISH} ${MAKE} (.+)$`, 'i')],
  [/^(?:i|we) need (?:help|some help|a hand) (?:with|planning|organi[sz]ing|preparing(?: for)?) (.+)$/i],
  [/^(?:i|we) need (?:a|some) (?:good |proper )?plan for (.+)$/i], [/^(?:make|give|write) (?:me|us) a plan for (.+)$/i],
  [/^(?:plan|organi[sz]e|prepare(?: for)?|arrange) (.+)$/i],
];
// Deeds that take weeks. A day has to be named with them, or it is only something that somebody would like.
const THING = '(?:my |our |the |a |an |his |her |their |this )?(?:[\\p{L}\\d\'-]+ ){0,4}?';
const WORK = "(?:thesis|dissertation|novel|book|memoirs?|manuscript|screenplay|album|portfolio|photo ?book|degree|masters?|master's|phd|course|collection|tax return|cookbook|short film|documentary|website|app|game|thesis paper|term paper|applications?|quilt|model railway|family tree)";
const BUILT = "(?:shops?|store|business|company|bakery|café|cafe|restaurant|stall|studio|podcast|channel|start-?up|practice|salon|website|app|shed|deck|patio|tree ?house|greenhouse|pond|fence|extension|garage|boat|kitchen|conservatory|pergola|bed|summer ?house|charity|club|newsletter|blog|magazine|gallery|school)";
const ROOMS = "(?:house|flat|apartment|home|kitchen|bathroom|bedroom|living room|garage|attic|basement|cellar|garden|office|nursery|roof|terrace|balcony|hallway|rooms?|shed|loft|studio|van|boat|car|motorbike|bike)";
const DEEDS = [
  ['project', new RegExp(`^(?:finish|complete|write|publish|record|hand in|submit|get|make|design|illustrate|edit)(?: writing)? ${THING}${WORK}(?![\\p{L}-])`, 'iu')],
  ['project', new RegExp(`^(?:write|publish|illustrate|finish writing) ${THING}book(?![\\p{L}-])`, 'iu')],
  ['project', new RegExp(`^(?:launch|open|start|set up|found|build|create|establish) ${THING}${BUILT}(?![\\p{L}-])`, 'iu')],
  ['project', new RegExp(`^(?:renovate|redecorate|decorate|repaint|paint|remodel|refurbish|declutter|clear out|do up|restore|landscape|insulate|rebuild|convert|empty) ${THING}${ROOMS}(?![\\p{L}-])`, 'iu')],
  ['move', /^(?:move|be moving|relocate|emigrate) (?:house|home|out\b|in\b|abroad|into |to (?:the )?\p{Lu})/u],
  ['learn', new RegExp(`^(?:run|swim|ride|cycle|climb|walk|hike|row|finish|complete|do) ${THING}(?:marathon|10 ?k|5 ?k|triathlon|ironman|race|kilomet\\w+|miles?|lake|channel|mountain|mont blanc|kilimanjaro|camino|trail|coast)(?![\\p{L}-])`, 'iu')],
  ['learn', new RegExp(`^(?:pass|take|get|get through) ${THING}(?:exams?|test|licen[cs]e|certificate|certification|diploma|grade \\w+|driving test|belt)(?![\\p{L}-])`, 'iu')],
  ['learn', /^learn (?:enough |some |to (?:speak|play|swim|drive|sew|cook|code|sail|ski|dance) ?|the )?\S+/i],
  ['trip', /^(?:go|travel|fly|drive|cycle) (?:to|through|across|around) (?:the )?\p{Lu}/u],
];
// "Get my portfolio ready", "have the flat finished"
const READY = new RegExp(`^(?:get|have) ${THING}(${WORK}|${ROOMS})\\b.{0,60}\\b(?:ready|done|finished|sorted|in order|through)\\b`, 'iu');
// Things that happen to people and want a plan: with a cry for help behind them, or none.
const STATES = [['event', /\b(?:get(?:s|ting)?|be(?:ing)?) married\b|\bturn(?:s|ing)? \d\d\b|\bhost(?:s|ing)? (?:\w+ )?(?:thanksgiving|christmas|easter|a |the |our )/i], ['other', /\b(?:have|having|expecting|get|getting) (?:a|our|another|the|twins|my)(?: \w+)? ?(?:baby|child|twins)\b|\btwins\b|\bbecoming (?:parents|a (?:mum|mom|dad|father|mother))\b/i],
  ['move', /\b(?:move|moving) (?:house|home|out|in|into|to|abroad|flat)\b/i], ['trip', /\b(?:go(?:ing)?|travel(?:l?ing)?|fly(?:ing)?|off) to (?:the )?\p{Lu}/u], ['learn', /\b(?:run(?:ning)?|swim(?:ming)?) (?:a|the|my|across|in)\b/i], ['project', /\b(?:presentation|talk|speech|assignment|essay|homework|paper)\b/i]];
const HELP = /^(?:(?:so |and )?(?:please )?(?:help(?: (?:me|us))?(?: out)?(?: (?:to )?(?:prepare|train|revise|practi[sc]e|get (?:everything )?ready|get (?:it|this|that|everything) (?:done|ready|sorted)|(?:plan|organi[sz]e|prepare|arrange|manage)(?: (?:it|this|that|everything|it all|for it|for that))?|with (?:it|that|this|everything)))?|get (?:me|us) (?:ready|prepared)(?: for (?:it|that|this))?|prepare (?:me|us)(?: for (?:it|that|this))?|(?:i|we) need (?:a plan|help|your help)(?: (?:with|for) (?:it|that|this))?|plan (?:it|this|that)(?: (?:with|for) (?:me|us))?))$/i;
const BABY = /^(?:(?:the|our|a|my) )?(?:new )?(?:baby|birth|twins|new tenants|arrival of .+)\b/i;

const ALWAYS = /^(?:(?:(?:a |my |our |the )?(?:new|next|another|big)|(?:start|set|add|create|make|begin)(?: me| us)?(?: up)? (?:a|another)(?: (?:new|big))?|(?:i|we) have (?:a|another)(?: (?:new|big))?) goal)(?:\s*[:,;–—-]\s*| (?:is )?(?=to )|: ?| (?:called|named|for) )(?:to )?(.{3,})$/i;
const OF_IT = /^(?:(?:make|turn) (?:(?:it|that|this) (?:in)?(?:to )?(?:a |my )?(?:new )?goal|(?:a )?(?:new )?goal (?:out )?of (?:it|that|this))|(?:start|add|set|make) (?:it|that|this) as (?:a |my )?(?:new )?goal)$/i;
const QUESTION = /^(?:how|what|what's|which|when|where|who|whose|why|should|shall|is|are|do|does|did|was|were|am|has|have (?:you|i|we)|may|any|if)\b/i;
/** In which states a goal can be begun, held or gone on with. */
const FROM = new Map([['begin', ['draft', 'paused']], ['pause', ['on']], ['go', ['paused', 'on']]]);
const NEVER = /\b(?:claude|chat ?gpt|gpt|gemini|copilot|perplexity|grok|mistral|deepseek|le chat)\b|\b(?:remind(?:er)?s?|alarm|timer|check-?list|shopping list|to-?do(?: list)?|packing list|calendar|sticky note|countdown|widget|spreadsheet|sheet|slides?|powerpoint|excel|e-?mail|ideas? (?:for|of|about)|quote|playlist|seating|menu|route|flash ?cards?|quiz|homework|folder|files?|photos|photo(?! ?book)|pictures?|video|poster|screen|window|tab|browser|document|invitations?|speech|toast)\b|\b(?:in|with|using) (?:word|excel|notion|photoshop|canva|blender|outlook|trello|google \w+)\b|\bstudy (?:plan|for|session)\b/i;
const NOT_LONG = /\b(?:today|tonight|tomorrow|right now|this (?:morning|afternoon|evening)|in (?:\w+ )?(?:minutes?|hours?|an hour))\b/i;

const cutOut = (text, said) => (said ? text.replace(said, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim() : text);
const parts = (t) => t.split(/\s*[,;.!?]\s+|\s+(?:and|so|but)\s+(?=(?:i|we|please|can|could|help|get)\b)/i).map((p) => bare(p)).filter(Boolean);

/** @returns null | { kind, wish } of a sentence that is not about a goal which is there */
function large(t, due, now) {
  if (QUESTION.test(t) || NEVER.test(t) || (NOT_LONG.test(t) && !(due && between(today(now), due.day) >= SOON))) return null;
  if (due && between(today(now), due.day) < SOON && between(today(now), due.day) < 2) return null;
  const without = cutOut(t, due?.said), all = parts(without), far = !!due && between(today(now), due.day) >= SOON;
  // Before what they ask for only something that tells how things are, and no other order.
  const tells = (p) => /^(?:i|we|my|our|it|there|the|he|she|they|this|that|\p{Lu}[\p{L}']+)(?:'\w+)?\b/iu.test(p);
  for (const [n, p] of all.entries()) {
    if (all.slice(0, n).some((x) => !tells(x)) && !all.slice(0, n).every((x) => !x)) break;
    if (QUESTION.test(p)) return null;
    for (const [re, dated, as] of FRAMES) {
      const rest = re.exec(p)?.at(1);
      if (!rest || (dated && !due)) continue;
      const kind = kindOf(rest) || (as && rest ? as : '') || (/^(?:get|help|prepare|let)/i.test(p) && BABY.test(rest) ? 'other' : '');
      if (kind) return { kind };
    }
    const deed = new RegExp(`^(?:${WISH}|help ${ME}(?: to)?|let's|let us) (.+)$`, 'i').exec(p)?.at(1) || '';
    if (far && deed) {
      const kind = READY.test(deed) ? kindIn(deed) || 'project' : DEEDS.find(([, re]) => re.test(deed))?.[0];
      if (kind) return { kind };
    }
    if (HELP.test(p) && n > 0) {
      const told = all.slice(0, n).join(', '), kind = kindIn(told) || STATES.find(([, re]) => re.test(told))?.[0];
      if (kind) return { kind };
    }
  }
  return null;
}

/** "Trip to Lisbon", until the plan has a title. */
function titled(wish, now) {
  const t = bare(wish), due = deadlineIn(t, now), all = parts(cutOut(t, due?.said)), clean = (s) => { const x = s.replace(/^(?:to |for |with |my |our |the |a |an )+/i, '').replace(/[\s,]+(?:in|on|by|for|at|before|the|is|are|it|is due|it's|due|this)*$/i, '').trim(); return x ? x[0].toUpperCase() + x.slice(1, 60) : ''; };
  for (const p of all) {
    if (HELP.test(p)) continue;
    for (const [re] of FRAMES) { const rest = re.exec(p)?.at(1); if (rest && kindOf(rest)) return clean(rest); }
  }
  const deed = new RegExp(`^(?:${WISH}|help ${ME}(?: to)?|let's|let us) (.+)$`, 'i').exec(all[0] || '')?.at(1);
  return clean(deed || all[0] || t) || 'New goal';
}

const ABOUT = /\b(?:project|assignment|thesis|dissertation|coursework|term paper)\b/i, TOPIC = /\b(?:about|on the topic|on (?!\d|the \d|mon|tue|wed|thu|fri|sat|sun)|called|titled|regarding|with the title|where|comparing|testing|of (?:my|our|a|the) \w+|to (?!hand|do|finish|be|have|get|make|submit))\b/i;
function fresh(wish, kind, due, now) {
  const word = bare(wish), rest = cutOut(word, due?.said);
  const ask = kind === 'project' && ABOUT.test(rest) && !TOPIC.test(rest.replace(/\b(?:help|get|ready|due|hand)\b.*?\bwith\b/i, '')) ? 'about' : !due || !due.sure ? { trip: 'due', event: 'due', project: ABOUT.test(rest) ? 'due' : '', move: 'due' }[kind] || '' : '';
  return { do: 'new', wish: straight(wish), due, kind, ask, title: titled(wish, now) };
}

// --- goals that are there -------------------------------------------------------------------------------------------------------------------
const SMALL = new Set('the my our your a an this that these those to for of in on at with and or is are it its one ones all any s from about by up me us we i you please now just still also then'.split(' '));
const CALLED = new Set(['goal', 'goals', 'plan', 'plans']);
const SORTS = { trip: 'trip', holiday: 'trip', vacation: 'trip', journey: 'trip', travel: 'trip', honeymoon: 'trip', project: 'project', thesis: 'project', application: 'project', event: 'event', party: 'event', wedding: 'event', birthday: 'event', reunion: 'event', move: 'move', exam: 'learn', test: 'learn' };
const tokens = (s) => straight(s).toLowerCase().replace(/'s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const one = (w) => (w.length > 3 && /[^su]s$/.test(w) ? w.slice(0, -1) : w);
const wordsOf = (goal) => new Set([...goal.names, goal.title].flatMap(tokens).filter((w) => !SMALL.has(w) && !CALLED.has(w)).map(one));

/** The goal that a sentence speaks of by a name of its own; “the trip” alone is no name. */
const spokenOf = (text, goals) => { const said = new Set(tokens(text).map(one)); return goals.find((g) => [...wordsOf(g)].some((w) => w.length > 2 && !SORTS[w] && !COMMON.has(w) && said.has(w))) || null; };
const COMMON = new Set('new get big plan plans home house work ready best first year day week month spring summer autumn winter old good great own learn make run open start build write get move help family party dinner garden shop'.split(' '));

/** Whom a phrase means, when nothing in it is about something else: { ids, by: 'name' | 'sort' | 'goal' | 'it' }, else null. */
function meant(phrase, { goals, current, now }) {
  const said = tokens(phrase), all = said.filter((w) => !SMALL.has(w)).map(one), near = (ms) => !!current && now - current.at <= ms && goals.some((g) => g.id === current.id);
  const own = all.filter((w) => !CALLED.has(w) && !SORTS[w]), sorts = all.filter((w) => SORTS[w]), called = said.some((w) => CALLED.has(w));
  if (own.length) {
    const ids = goals.filter((g) => { const w = wordsOf(g); return own.every((x) => w.has(x)) && sorts.every((x) => w.has(x) || SORTS[x] === g.kind); }).map((g) => g.id);
    return ids.length ? { ids, by: 'name', called: called || sorts.length > 0 } : null;
  }
  if (sorts.length) {
    const ids = goals.filter((g) => { const w = wordsOf(g); return sorts.every((x) => w.has(x)) || sorts.every((x) => SORTS[x] === g.kind && (x === g.kind || g.kind === 'trip')); }).map((g) => g.id);
    if (!ids.length) return null;
    return { ids: ids.length > 1 && near(SPOKEN) && ids.includes(current.id) ? [current.id] : ids, by: near(SPOKEN) && ids.includes(current.id) ? 'it' : 'sort', called };
  }
  if (called) return goals.length === 1 ? { ids: [goals[0].id], by: 'goal', called } : near(SPOKEN) ? { ids: [current.id], by: 'it', called } : said.includes('goals') ? null : { ids: goals.map((g) => g.id), by: 'goal', called };
  return near(JUST) && said.every((w) => SMALL.has(w)) ? { ids: [current.id], by: 'it' } : null;
}

// --- steps ---------------------------------------------------------------------------------------------------------------------------------
const PAST = { bought: 'buy', paid: 'pay', sent: 'send', got: 'get', made: 'make', wrote: 'write', written: 'write', told: 'tell', found: 'find', took: 'take', taken: 'take', chosen: 'choose', chose: 'choose', rang: 'ring', read: 'read', spoke: 'speak', spoken: 'speak', brought: 'bring', set: 'set', cut: 'cut', done: 'do', did: 'do', built: 'build', kept: 'keep', gave: 'give', given: 'give', left: 'leave', met: 'meet', printed: 'print' };
const stem = (w) => PAST[w] || w.replace(/ies$|ied$/, 'y').replace(/(?<=[^aeiou])(?:ing|ed)$/, '').replace(/(?<=.{2})(?:ing|ed|es|s|e)$/, '').replace(/(.)\1$/, '$1');
const root = (w) => { const s = stem(w); return PAST[s] || stem(s); };
const BLANK = new Set([...SMALL, 'step', 'steps', 'thing', 'part', 'task', 'visit', 'already', 'some', 'new', 'today', 'yesterday', 'finally', 'have', 'has', 'been', 'done', 'do', 'off', 'out', 'as', 'was', 'be', 'myself', 'ourselves', 'so', 'far', 'which', 'where', 'whole', 'will', 'll', 've']);
const roots = (s) => [...new Set(tokens(s).filter((w) => !BLANK.has(w)).map(root))];
/** The steps of a goal that hold all of these words; the ones they fill best. @param most as many as may be meant together */
function within(goal, words, { most = 1, open = true, who = null } = {}) {
  const want = roots(words);
  if (!want.length) return [];
  const own = new Set([...wordsOf(goal)].map(root)); // "the Lisbon hotel" is the hotel
  const found = goal.steps.filter((s) => (!open || !over(s)) && (!who || who.includes(s.who))).map((s) => ({ s, has: roots(s.title) }))
    .filter(({ has }) => want.every((w) => has.includes(w) || own.has(w)) && want.some((w) => has.includes(w))).map((x) => ({ ...x, fill: want.filter((w) => x.has.includes(w)).length / x.has.length })).sort((a, b) => b.fill - a.fill);
  if (found.length > 1 && most === 1 && found[0].fill > found[1].fill) return [found[0].s];
  return found.length <= most ? found.map((x) => x.s) : [];
}
/** Whether these words name that step so well that nothing else has to say which goal is meant. */
const plain = (words, step) => { const want = roots(words), nouns = roots(step.title).slice(1); return want.length > 1 && (nouns.length ? nouns.every((w) => want.includes(w)) : true); };

const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, half: 0.5 };
const N = `(\\d+(?:[.,]\\d{1,2})?|${Object.keys(NUMBERS).join('|')})`, amount = (s) => NUMBERS[String(s).toLowerCase()] ?? Number(String(s).replace(',', '.'));
function money(text) {
  const t = straight(text), dollars = new RegExp(`(?:\\$ ?${N}|\\b${N} ?(?:dollars?|bucks?|euros?|€|usd)\\b(?:(?: and)? ${N}(?: cents?)?)?)`, 'i').exec(t), cents = new RegExp(`\\b${N} ?(?:cents?|ct|¢)`, 'i').exec(t);
  if (/\bhalf a (?:dollar|euro)\b/i.test(t)) return 0.5;
  if (dollars) return Math.round((amount(dollars[1] || dollars[2]) + (dollars[3] ? amount(dollars[3]) / 100 : 0)) * 100) / 100;
  return cents ? Math.round(amount(cents[1])) / 100 : null;
}

// What of the day itself can be named: "the flight is on the 9th", "we leave on Friday", "the deadline has moved to the 20th".
const STARTS = { trip: 'flight departure leave leaving depart fly flying train ferry travel', event: 'celebration', project: 'deadline submission due handin', learn: 'deadline', move: 'moving', other: 'deadline' };
const MOVED = new Set("is are was were be been has have had got get now instead actually only already due starts start begins begin takes place goes go moved postponed pushed back brought forward changed rescheduled delayed later earlier set put change move shift date day new then really it's we're i'm hand hands handed in s re m".split(' '));

/** One clause about a goal as ops. @returns null | { id | ids, ops, sure } */
function read(clause, about) {
  const { goals, now, here } = about, c = bare(clause), at = (id) => goals.find((g) => g.id === id);
  const spot = here && at(here), others = goals.filter((g) => g !== spot), order = spot ? [spot, ...others] : goals;
  /** Of the goal that is spoken of, or of any, when the words leave no doubt. */
  const steps = (words, options = {}) => {
    for (const g of order) {
      const found = within(g, words, options);
      if (found.length && (g === spot || found.every((s) => plain(words, s)))) return { id: g.id, found };
    }
    return null;
  };
  let m = /^(?:(?:i|we)(?:'ve| have)?(?: (?:just|already|now|finally))* (?!will|want|need|would|am|can|could|should|don't|do\b|like|think)(\p{L}+) (.+?)|(?:tick|check|cross) off (.+)|mark (.+?) as (?:done|finished|complete)|(?:i'm|i am|we're|we are) done with (.+)|(?:the |my |our )?(.+?) (?:is|are) (?:done|finished|ready|booked|bought|packed|sent|paid|ordered|sorted|ticked off))(?: (?:now|already|today|yesterday|finally))?$/iu.exec(c);
  if (m) {
    const said = m[1] ? (/^(?:did|done|finished|completed|managed|sorted)$/i.test(m[1]) ? m[2] : `${m[1]} ${m[2]}`) : m[3] || m[4] || m[5] || m[6], past = !m[1] || PAST[m[1].toLowerCase()] || /ed$/i.test(m[1]);
    const hit = past && steps(said, { who: m[3] || m[4] ? null : ['you'] });
    if (hit) return { id: hit.id, ops: [{ op: 'tick', step: hit.found[0].id, on: true }], sure: true };
  }
  m = /^(?:leave out|leave|skip|drop|take out|cut|remove|no|without|forget about|(?:i|we) (?:don't|do not) (?:need|want)) (.+?)(?: out)?(?: (?:of|from) (?:the plan|it|there))?$/i.exec(c);
  if (m) {
    const hit = steps(m[1], { most: 3 });
    if (hit) return { id: hit.id, ops: hit.found.map((s) => ({ op: 'drop', step: s.id })), sure: true };
    if (spot) return { id: here, change: true };
  }
  m = /^(?:i|we)(?:'ll| will| can| want to|'d rather|'d like to) (.+?) (?:myself|ourselves|on my own|on our own)$/i.exec(c) || /^let me (.+)$/i.exec(c);
  if (m) {
    const what = m[1].replace(/^(?:do|take care of|handle) /i, ''), hit = spot && about.trouble && /^(?:it|that|this|look|try)$/i.test(what) ? { id: here, found: [about.trouble] } : steps(what);
    if (hit) return { id: hit.id, ops: [{ op: 'give', step: hit.found[0].id, who: 'you' }], sure: true };
    if (spot) return { id: here, change: true };
  }
  m = /^you (?:can |should |may )?(?:please )?(?:(decide|choose|pick)(?: (?:on|about))?(?: (.+))?|(?:do|take|handle|take care of|look after) (.+))$/i.exec(c);
  if (m) {
    const words = m[2] || m[3] || '', hit = m[1] ? (roots(words).length ? steps(words, { who: ['decide'] }) : spot && { id: here, found: spot.steps.filter((s) => s.who === 'decide' && !over(s)).slice(0, 4) }) : steps(words);
    if (hit?.found.length) return { id: hit.id, ops: hit.found.map((s) => ({ op: 'give', step: s.id, who: 'bob' })), sure: true };
  }
  m = /^(?:do|redo|try|make|look up|check) (.+) again$/i.exec(c) || /^redo (.+)$/i.exec(c);
  if (m) {
    const hit = steps(m[1], { open: false }) || (spot && /^(?:it|that|this)$/i.test(m[1]) && about.trouble && { id: here, found: [about.trouble] });
    if (hit) return { id: hit.id, ops: [{ op: 'again', step: hit.found[0].id }], sure: true };
  }
  // Days: of a step, or of the goal itself.
  const day = dayIn(c, now), found = day && deadlineIn(c, now);
  m = day && (/^(?:move|push|put|shift|do) (.+?) (?:to|on|until|back to|forward to|off (?:to|until)) .+$/i.exec(c) || /^(?:i|we)(?:'ll| will| can only| can)(?: do)? (.+?) (?:on|by|next|tomorrow|the) ?.*$/i.exec(c));
  if (m) {
    const hit = steps(m[1], { who: ['you', 'decide', 'bob'] });
    if (hit) return { id: hit.id, ops: [{ op: 'move', step: hit.found[0].id, day }], sure: true };
  }
  if (/^(?:not today|(?:i(?:'ll| will) do it )?tomorrow(?: then)?|later(?: this week)?)$/i.test(c) && spot && about.yours) return { id: here, ops: [{ op: 'move', step: about.yours.id, day: add(today(now), 1) }], sure: true };
  if (found?.sure) {
    const rest = tokens(cutOut(c, found.said).replace(/hand-in/gi, 'handin').replace(/-/g, ' ')), left = rest.filter((w) => !SMALL.has(w) && !MOVED.has(w)), saysSo = rest.some((w) => MOVED.has(w)) || STARTS.trip.split(' ').some((w) => rest.includes(w));
    if (saysSo && !/^(?:remind|add|show|open|find|book|call|send|schedule|what|when)\b/i.test(c)) {
      const fits = goals.filter((g) => { const own = wordsOf(g), own2 = new Set((STARTS[g.kind] || '').split(' ')); return left.length ? left.every((w) => own.has(one(w)) || own2.has(w) || SORTS[one(w)] === g.kind) : g.id === here && rest.some((w) => /^(?:it|it's|we|i|due|date|day|s)$/.test(w)); });
      const due = { op: 'due', day: found.day, from: 'said' }, evidence = left.length || (rest.includes('due') && fits.length);
      if (fits.length && (evidence || here)) return { ids: here && fits.some((g) => g.id === here) ? [here] : fits.map((g) => g.id), ops: [due], sure: true };
    }
  }
  // Facts that it goes by.
  const NOW = '(?: (?:now|instead|only|just|actually|about|around|up to|at most|in total|in all|altogether))*';
  const some = new RegExp(`^(?:we|there)(?:'re| are|'ll be| will be)${NOW} ${N}(?: (?:people|persons|guests|adults|friends))?(?: of us)?${NOW}(?: (?:for|on|at|in) (?:the |my |our )?(.+))?$`, 'i').exec(c);
  m = some && (/\b(?:people|persons|guests|adults|of us|friends)\b/i.test(c) || here) ? [c, '#people', some[2], some[1]] : null;
  m ||= new RegExp(`^(?:(?:the|my|our|a) )?([\\p{L} ]{2,30}?)(?: (?:for|of) (?:the |my |our )?(.+?))?${NOW} (?:is|are|=|should be|can be|has gone (?:up|down) to|goes (?:up|down) to|(?:has )?changed to|has to be)${NOW} (.{1,60}?)${NOW}$`, 'iu').exec(c)
    || new RegExp(`^(?:make|set|change|raise|lower|cut|put|increase|reduce) (?:(?:the|my|our) )?([\\p{L} ]{2,30}?)(?: (?:for|of) (?:the |my |our )?(.+?))?(?: (?:to|at))?${NOW} (.{1,60}?)${NOW}$`, 'iu').exec(c)
    || new RegExp(`^(budget) (?:(?:for|of) (.+?) )?(.{1,40}?)${NOW}$`, 'iu').exec(c);
  if (m) {
    const [, label, whose, value] = m, key = tokens(label).filter((w) => !SMALL.has(w)).map(one).join(' '), told = whose ? meant(whose, about) : null;
    if (whose && !told) return null;
    const factOf = (g) => g.facts.find((f) => (label === '#people' ? /^(?:people|persons?|guests?|travell?ers?|participants|kids|friends)$/i.test(f.key) : [f.key.replace(/_/g, ' '), f.label.toLowerCase()].some((x) => x === key || one(x) === key)));
    const among = goals.filter((g) => !told || told.ids.includes(g.id)), have = among.filter(factOf), counts = /\d/.test(value) || Object.hasOwn(NUMBERS, value.toLowerCase().split(' ')[0]);
    const ids = here && have.some((g) => g.id === here) && !told ? [here] : have.map((g) => g.id);
    const fine = (g) => { const f = factOf(g); return counts || (f.type === 'text' && (told || g.id === here)); };
    if (ids.length && ids.every((id) => fine(at(id)))) {
      const op = (g) => { const f = factOf(g); let v = value.trim(); if (/^[a-z]+$/i.test(v) && Object.hasOwn(NUMBERS, v.toLowerCase())) v = String(NUMBERS[v.toLowerCase()]); if (/^\d[\d.,]*$/.test(v) && f.type === 'money') v = f.value.replace(/\d[\d.,]*(?<=\d)/, v); return { op: 'set', key: f.key, value: v }; };
      return ids.length === 1 ? { id: ids[0], ops: [op(at(ids[0]))], sure: true } : { ids, by: Object.fromEntries(ids.map((id) => [id, [op(at(id))]])), sure: true };
    }
    if (key === 'budget' && counts && (told || here)) return { ids: told ? told.ids : [here], ops: [{ op: 'set', key: 'budget', label: 'Budget', value: value.trim(), type: 'money' }], sure: true };
  }
  return null;
}

// --- a word about a goal ----------------------------------------------------------------------------------------------------------------
const P = '(?: (?:for|with|on|in|about|of) (.+?))?', THE = '(?:the |my |our |this |that )?';
// [pattern, do, what it takes to be sure: 'any' (a question, which does nothing), 'plan' (it has to be called so), 'name']
const WORDS = [
  [/^(?:what(?:'s| is| comes| are)(?: the| my| our)? next(?: steps?| thing)?|what (?:do|should|can|must) (?:i|we) (?:have to |need to )?do(?: next| now| today)?|what(?:'s| is)(?: still)? left(?: to do)?|what(?:'s| is) (?:still )?(?:to do|open|missing)) (?:for|with|on|in|about) (.+)$/i, 'next', 'any'],
  [/^(?:what(?:'s| is| comes) next|and next|what now|what next|what (?:do|should) i do (?:next|now)|and (?:after|then) (?:that)?)$/i, 'next', 'it'],
  [/^(?:how far (?:are (?:we|you)|am i|have (?:we|you) (?:got|come)|is it)|how(?:'s| is) it (?:going|coming(?: along| on)?)|how (?:are|am) (?:we|i|you|things) (?:doing|going|getting on|coming along)|where (?:are we|do we stand|am i)|(?:what(?:'s| is) the )?(?:status|progress|state)|are (?:we|you) (?:on time|on track|late|in time)|am i (?:on time|on track|late)) (?:for|with|on|of|in) (.+)$/i, 'far', 'any'],
  [/^how(?:'s| is| are) (.+?) (?:going|doing|coming(?: along| on)?|getting on|looking)$/i, 'far', 'any'],
  [/^(?:how far (?:is|are)|is|are) (.+?)(?: (?:on time|on track|late))?$/i, 'far', 'called'],
  [/^(?:what (?:do|would) you (?:still )?need from (?:me|us)|do you (?:still )?need (?:anything|something)(?: else)? from (?:me|us)|what are you waiting for|what(?:'s| is) waiting for (?:me|us)|what (?:decisions|choices|questions)(?: are| do (?:i|we))?(?: still)?(?: open| waiting| left| (?:have|need) to (?:make|take|answer)| ready)*|what (?:do|should) (?:i|we) (?:have to |need to )?decide)(?: (?:for|with|on|about) (.+))?$/i, 'needs', 'any'],
  [/^(?:open|show(?: me)?|go to|bring up|let me see|see|look at|display) (.+?)(?: page)?$/i, 'open', 'plan'],
  [/^(?:forget(?: about)?|scrap|give up(?: on)?|abandon) (.+)$/i, 'forget', 'name'], [/^(?:delete|remove|drop|cancel|throw away|get rid of) (.+)$/i, 'forget', 'plan'],
  [/^(?:pause|stop(?: working on)?|put on hold|halt|hold|rest) (.+?)(?: for now)?$/i, 'pause', 'name'], [/^put (.+?) on hold$/i, 'pause', 'name'],
  [/^(?:resume|unpause|go on with|carry on with|continue(?: with| working on)?|keep going with|pick up) (.+?)(?: again)?$/i, 'go', 'name'],
  [/^(?:begin|start|go ahead with|launch|get going with|start with|begin with) (.+)$/i, 'begin', 'name'],
  [/^(?:undo|take back|reverse) (?:the last change (?:to|of|in) )(.+)$/i, 'undo', 'name'], [/^(?:bring|get|put) (.+) back$/i, 'undo', 'name'], [/^restore (.+)$/i, 'undo', 'name'],
];
const ALL_OF = /^(?:all )?(?:of )?(?:my |our |the |all )*(?:goals|big (?:goals|plans)|open goals)$/i;
const BACK = /^(?:undo(?: (?:that|it|this|the last (?:one|change)))?|take (?:that|it) back|bring it back|put it back|no,? undo (?:that|it))$/i;
const CALENDAR = /^(?:put|add|enter|write|copy) (?:all )?(?:my|the|our|these|those)(?: open)? steps(?: (?:for|of|from) (.+?))? (?:in(?:to)?|on|to) (?:my |the |our )?calendar$/i;
const LIMITS = [new RegExp(`^(?:set|raise|change|lower|increase|put|make|reduce) (?:the |its |my )?(?:spending |cost )?limit(?: (?:for|of|on) (.+?))?(?: (?:to|at)) (.+)$`, 'i'), new RegExp(`^(?:you|bob) (?:can|may|could) (?:spend|use|take)(?: up to| at most| as much as)? (.+?)(?: (?:on|for) (.+))?$`, 'i'),
  new RegExp(`^(?:the )?limit(?: (?:for|of|on) (.+?))? is(?: now)? (.+?)(?: now)?$`, 'i')];
const MAKER = /^(make|create|write|draw|build|design|do|draft|prepare|record|compose|produce) (.+?) for (.+)$/i;
const CHANGES = [/^(?:for|with|on|in|about) ([^,:]+?)[,:] ?(?:please )?(.+)$/i, /^((?:the |my |our )?.+?) should (?!i\b|we\b)(.+)$/i, /^(?:make|change|adjust|adapt|simplify|shorten|rework|update|redo) (.+?)( (?:cheaper|shorter|longer|simpler|easier|smaller|bigger|greener|nicer|quicker|less .+|more .+|so (?:that )?.+|to .+|a (?:bit|little) .+|without .+|with .+)|)$/i,
  /^(?:add|include|plan|put|fit) (.+) (?:to|in|into) (.+)$/i, /^(?:leave|take|cut|drop|remove) (.+?) (?:out of|out from|from) (.+)$/i];
const ORDERS = /^(?:add|find|include|also|leave|plan|skip|drop|no|not|we|i|make|look|change|swap|compare|check|get|only|take|replace|use|try|put|without|less|more)\b/i;
const HERE = /^(?:add|include|leave out|leave|skip|drop|change|swap|replace|instead|also|make (?:it|that|the plan)|no\b|not so|without|we(?:'d| would|'re| are)?|i(?:'d| would)? (?:also |rather |don't |do not )?(?:want|like|prefer|need)|only|more|less|fewer|plan (?:in|for)|put in|take out|use|there should)\b/i;
const UNSURE = /^(?:(?:i(?:'m| am) )?not (?:sure|decided|fixed|clear)(?: yet)?|(?:i )?(?:don't|do not) know(?: yet)?|no idea(?: yet)?|(?:it's )?(?:still )?open|whenever|any ?time|(?:i'll|we'll) (?:see|tell you(?: later)?)|(?:that )?(?:doesn't|does not) matter|no date(?: yet)?|there(?:'s| is) no (?:date|deadline)(?: yet)?|no deadline|nothing (?:yet|special)|skip(?: that)?|you (?:decide|choose)|later)$/i;
const NOW_DO = /^(?:(?:no,? )?just do it(?: (?:now|right away|yourself))?|no (?:goal|plan)(?: needed)?,? just do it|do it (?:right )?now|don't plan it,? just do it|no,? not as a goal)$/i;

function chosen(words, pending, goals) {
  const all = pending.which.map((id) => goals.find((g) => g.id === id)).filter(Boolean), t = bare(words).toLowerCase(), nth = /^(?:the )?(first|second|third|last|latter|former)(?: one)?$/.exec(t)?.[1];
  if (nth) return all.at({ first: 0, former: 0, second: 1, third: 2, last: -1, latter: -1 }[nth]) || null;
  const said = tokens(t.replace(/^(?:for|i mean|i meant|it's|the one for) /, '')).filter((w) => !SMALL.has(w) && !CALLED.has(w)).map(one), fits = said.length ? all.filter((g) => { const w = wordsOf(g); return said.every((x) => w.has(x) || SORTS[x] === g.kind); }) : [];
  return fits.length === 1 ? fits[0] : null;
}

function known(text, t, about) {
  const { goals, current, now, vetoed, last } = about, open = goals.filter((g) => g.state !== 'done'), near = !!current && now - current.at <= JUST && goals.some((g) => g.id === current.id), whom = (phrase, among = open) => meant(phrase, { goals: among, current, now });
  const asks = /\?\s*$/.test(straight(text)) || QUESTION.test(t), made = (ids, then) => (ids.length === 1 ? { ...then, id: ids[0] } : { do: 'which', ids, then });
  if (BACK.test(t)) return last ? { do: 'undo', id: last.id } : null;
  if (NOW_DO.test(t)) return near && open.find((g) => g.id === current.id)?.state === 'draft' ? { do: 'just', id: current.id } : null;
  for (const [re, what, need] of WORDS) {
    const m = re.exec(t), phrase = m?.[1];
    if (!m) continue;
    if (phrase === undefined) {
      if (need === 'it') { if (near) return { do: what, id: current.id }; continue; }
      if (open.length) return { do: what };
      continue;
    }
    if (ALL_OF.test(phrase)) return ['next', 'far', 'needs', 'open'].includes(what) ? { do: what } : null;
    const who = whom(phrase, ['open', 'forget'].includes(what) ? goals : what === 'undo' ? about.lost.concat(goals) : open);
    if (!who) continue;
    const states = FROM.get(what), ids = states ? who.ids.filter((id) => states.includes(goals.find((g) => g.id === id)?.state)) : who.ids;
    if (!ids.length) continue;
    // What does something, or could mean a file or a program of that name, has to be called what it is.
    if (need === 'plan' && !(who.called && (who.by === 'name' || tokens(phrase).some((w) => CALLED.has(w))))) continue;
    if (need === 'called' && !(who.called && who.by !== 'sort')) continue;
    if (need === 'name' && who.by === 'sort' && !tokens(phrase).some((w) => CALLED.has(w))) continue;
    if (who.by === 'sort' && vetoed(text)) continue;
    return made(ids, { do: what === 'begin' && goals.find((g) => g.id === ids[0]).state === 'paused' ? 'go' : what });
  }
  let m = CALENDAR.exec(t);
  if (m) { const who = m[1] ? whom(m[1]) : near ? { ids: [current.id] } : { ids: open.filter((g) => g.state === 'on').map((g) => g.id) }; if (who?.ids.length) return made(who.ids, { do: 'calendar' }); }
  for (const [n, re] of LIMITS.entries()) {
    const [, a, b] = re.exec(t) || [], usd = money((n === 1 ? a : b) || ''), whose = n === 1 ? b : a;
    if (usd === null || (a === undefined && b === undefined)) continue;
    const who = whose ? whom(whose) : near ? { ids: [current.id] } : null;
    if (who) return made(who.ids, { do: 'limit', usd });
  }
  if (asks && !/^(?:can|could|would) you\b/i.test(straight(text).replace(LEAD, ''))) return null;
  m = /^(?:call|name) (?:the goal|it|this goal|that goal) (?!back|off|up|a\b)(.{2,60})$/i.exec(t) || /^rename (.+?) (?:to|into|as) (.{2,60})$/i.exec(t);
  if (m) { const who = m.length > 2 ? whom(m[1]) : near && whom('it'); if (who?.ids.length === 1 && (m.length < 3 || who.called)) return { do: 'ops', id: who.ids[0], ops: [{ op: 'name', title: m.at(-1).replace(/^"|"$/g, '') }] }; }
  m = MAKER.exec(t);
  if (m) { const who = whom(m[3]); if (who && about.maker(text)) return made(who.ids, { do: 'make', text: straight(text) }); }

  // --- changes, clause by clause: all of them are read here, or the whole goes to the model ---
  const said = t.replace(/^(?:yes|yeah|yep|sure|ok(?:ay)?|fine|good|great|no|nope|hm+)[,.]? (?:(?:but|and|only|just|then)[, ]+)?(?=\S+ )/i, (all) => (near ? '' : all)), clauses = said.split(/\s*[;.]\s+|,\s+(?:and |but |then )?|\s+and\s+(?=(?:i|we|you|leave|skip|drop|move|the|no|make|add)\b)/i).filter(Boolean);
  const start = near ? current.id : null, ctx = { goals: open, current, now, here: start, trouble: about.trouble, yours: about.yours }, got = [];
  // "For Lisbon, the budget is 700": the rest is about that one.
  const lead = /^(?:for|with|on|in|about) ([^,:]+)$/i.exec(clauses[0] || ''), led = (clauses.length > 1 && lead && whom(lead[1])) || null;
  if (led?.ids.length === 1 && (led.by !== 'sort' || !vetoed(text))) { ctx.here = led.ids[0]; clauses.shift(); }
  for (const c of clauses) {
    let one = read(c, ctx);
    // "… of the Lisbon trip" and "… for Lisbon" at its end say whose it is.
    const tail = !one && / (?:for|of|from|in|on|to) ((?:the |my |our )?[\p{L}\d' ]+?)(?: now)?$/iu.exec(bare(c)), whose = (tail && whom(tail[1])) || null;
    if (whose?.ids.length === 1 && whose.by !== 'it') one = read(cutOut(bare(c), tail[0]), { ...ctx, here: whose.ids[0] });
    if (one?.id && !ctx.here) ctx.here = one.id;
    got.push(one);
  }
  if (got.length && got.every((x) => x?.sure)) {
    const ids = [...new Set(got.flatMap((x) => (x.id ? [x.id] : [])))], many = got.find((x) => x.ids?.length > 1);
    if (!many) {
      const id = ids[0] || got[0].ids[0];
      if (ids.length <= 1 && got.every((x) => !x.ids || x.ids[0] === id)) return !near && got.every((x) => x.ops.every((o) => ['due', 'set'].includes(o.op))) && vetoed(text) ? null : { do: 'ops', id, ops: got.flatMap((x) => x.ops) };
    } else if (got.length === 1) return vetoed(text) ? null : { do: 'which', ids: many.ids, then: many.by ? { do: 'ops', by: many.by } : { do: 'ops', ops: many.ops } };
  }
  // --- what the PC cannot read is for the model, when it is plainly about a goal ---
  if (led?.ids.length === 1 && led.by !== 'it' && ORDERS.test(clauses[0] || '') && !vetoed(text)) return { do: 'change', id: led.ids[0], text: straight(text) };
  for (const [n, re] of CHANGES.entries()) {
    const c = re.exec(said);
    if (!c) continue;
    const phrase = n > 2 ? c[2] : c[1], rest = n > 2 ? c[1] : c[2] || '', who = whom(phrase);
    if (who?.ids.length !== 1 || who.by === 'it' || (who.by === 'sort' && !who.called && n === 0) || (n === 0 && !ORDERS.test(rest)) || (n === 2 && !rest && !/^(?:change|adjust|rework|update)/i.test(said)) || (who.by === 'sort' && n === 2)) continue;
    if (!vetoed(text)) return n === 2 && !rest ? { do: 'open', id: who.ids[0] } : { do: 'change', id: who.ids[0], text: straight(text) };
  }
  if (near && (HERE.test(said) || got.some((x) => x?.change)) && said.split(' ').length > 2 && said.split(' ').length < 40 && !NEVER.test(said) && !vetoed(text)) return { do: 'change', id: current.id, text: straight(text) };
  return null;
}

/** An answer to a question of Bob's about a goal. */
function reply(text, t, { pending, goals, now, vetoed }) {
  if (pending.kind === 'which') { const g = chosen(text, pending, goals); return g ? { do: 'reply', kind: 'which', id: g.id, then: { ...pending.then, id: g.id } } : null; }
  if ((/\?\s*$/.test(straight(text)) || (QUESTION.test(t) && !/^any\b/i.test(t))) && !UNSURE.test(t)) return null;
  if (UNSURE.test(t)) return { do: 'reply', kind: pending.kind, id: pending.id, none: true };
  if (pending.kind === 'due') {
    const due = deadlineIn(t, now), rest = due ? tokens(cutOut(t, due.said)).filter((w) => !SMALL.has(w) && !MOVED.has(w) && !/^(?:leave|leaving|fly|flying|probably|maybe|think|guess|sometime|somewhere|back|until|staying|stay|go|going|be|should|party|wedding|exam|s|i'll|flight|there|home|return|returning|coming|come|around|perhaps|yes|yeah|no|on)$/.test(w)) : [];
    return due && rest.length <= 2 && !NEVER.test(t) ? { do: 'reply', kind: 'due', id: pending.id, due } : null;
  }
  if (t.length > 300 || t.length < 3 || /^(?:open|close|stop|play|pause|show|remind|turn|set|send|call|what|how|when|who|why|where|yes|no|cancel|undo)\b/i.test(t) || vetoed(text)) return null;
  return { do: 'reply', kind: pending.kind, id: pending.id, text: straight(text) };
}

const nothing = () => false;
function understand(text, { goals = [], lost = [], current = null, pending = null, last = null, now = Date.now(), vetoed = nothing, maker = null, trouble = null, yours = null } = {}) {
  const t = bare(text);
  if (!t || t.length > 600) return null;
  const about = { goals, lost, current, pending, last, now, vetoed, maker: maker || nothing, trouble, yours };
  if (pending) { const answer = reply(text, t, about); if (answer) return answer; }
  if (OF_IT.test(t)) return { do: 'of' };
  const always = ALWAYS.exec(t)?.[1];
  if (always && !/^(?:the |a )?(?:match|game|team|kick|score)\b/i.test(always)) { const due = deadlineIn(always, now), kind = large(always, due, now)?.kind || kindIn(always) || DEEDS.find(([, re]) => re.test(always))?.[0] || 'other'; return { ...fresh(always, kind, due, now), said: true }; }
  if (goals.length || lost.length) {
    const found = known(text, t, about);
    if (found) return found;
  }
  if (!FRAME.test(t)) return null;
  const due = deadlineIn(t, now), found = large(t, due, now);
  if (!found || vetoed(text)) return null;
  // It is there already: then that one is meant, and not a second of the same.
  const want = new Set(tokens(cutOut(t, due?.said)).map(one)), same = goals.find((g) => { const own = [...wordsOf(g)].filter((w) => !SORTS[w]); return g.state !== 'done' && (g.kind === found.kind || want.has(g.kind)) && own.length > 0 && own.every((w) => want.has(w)); });
  return same ? { do: 'open', id: same.id, there: true } : fresh(text, found.kind, due, now);
}
/** The one look at every sentence: without one of these words nothing in it can be a new goal. */
const FRAME = /\b(?:help|ready|plan|planning|organi[sz]\w*|prepar\w+|arrang\w+|let's|let us|lets|want|wanna|need|have to|has to|like to|love to|must|goal)\b/i;
/** Whether a sentence is worth a closer look at all, when there is no goal and no question open. */
const could = (text) => FRAME.test(text);

module.exports = { understand, could, titled, money, within, bare, kindOf, tokens, wordsOf, spokenOf };
