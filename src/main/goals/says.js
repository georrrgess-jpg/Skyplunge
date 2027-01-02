'use strict';
// What is said about large things: a wish that takes days, or a word about one that is under way. By words alone, on this PC and
// free; in doubt it is none, and the sentence goes its usual way. Pure: `now` and all that it knows are given.
//
//   understand(text, { goals, current, pending, last, now, vetoed, named }) → null | intent
//       goals:   as the store has them, and those in the making as { state: 'planning' }; only those that are not done can be
//                meant, but for opening, forgetting, telling and bringing back
//       current: { id, at } the goal spoken of last;  last: { id } one whose change was the last thing that happened at all
//       named:   the step that Bob has just spoken of, for “done” and “not today”
//       pending: { kind: 'due'|'about'|'which'|'change', id, which?, then? } a question of Bob's about a goal that is open
//       vetoed(text): whether one of his other abilities takes it. Asked last, as it is the dear part
//   intent = { do, id?, … }
//       new { wish, due, kind, ask: ''|'due'|'about', title }   of { }  "make a goal of it": the wish is what was said before
//       next, far, needs, open, pause, go, begin, forget, undo, calendar, just { id }: without an id it is about all of them
//       end { id }: it is over;  off { id }: it is cancelled;  day { id, due }: a month without a day;  remind { id, step, text }
//       tell { id, about: 'due'|'fact'|'spent'|'found', key?, steps? }   a question that is answered here
//       sure { id, then }: only the kind of the goal was named, so it is asked once whether that one is meant
//       ops { id, ops }   change { id, text }   make { id, text }   limit { id, usd }   reply { kind, id, … }
//       which { ids, then }: two or more fit; `then` is the intent that only lacks its id
//   titled(wish, now) → 'Trip to Lisbon', until the plan has a better one;  money(text) → dollars | null;  within(goal, words) → [steps]
//   belongs(goal, text): whether something of that goal is named;  maybe(text, now): help with something in the days ahead, too vague to be sure
//
// The words of an order that touches a goal must all be about it: “open the Lisbon plan” is one, “open the Lisbon folder” is not.
const { deadlineIn, dayIn, between, today, add } = require('./when');
const { over, stepOf } = require('./store');
const { money, sumIn, tidy } = require('./sums');
const { unfilled } = require('./yes');

const JUST = 2 * 60e3, SPOKEN = 15 * 60e3; // so long "it" means the goal spoken of last, and "the project" or "the trip" does
const SOON = 3; // days: what is due earlier is a task and no goal

const straight = (s) => String(s ?? '').replace(/[‘’`´]/g, "'").replace(/[“”„«»]/g, '"').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|hi|hello|ok(?:ay)?|so|well|um+|uh+|er+|alright|and|also|please|bob|oh no|oh|sorry)(?:[\s,.!]+|$)|(?:right|now|then|listen|look)[,.!]+\s*)+/i;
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
  ['event', "wedding|marriage|engagement|birthday|\\d{2,3}(?:st|nd|rd|th)|party|reunion|anniversary|fair|festival|fund-?raiser|conference|workshop|exhibition|retirement|baby shower|christening|baptism|communion|confirmation|mitzvah|graduation|prom|gala|funeral|memorial|celebration|open (?:day|house|evening)|(?:flea |christmas |craft |street )?market|(?:charity|sponsored|fun) run|tournament|championships?|(?:summer |holiday |training )?camp|(?:team |company |staff )?(?:off-?site|away ?day|outing)|summit|seminar|webinar|meet-?up|barbecue|bbq|cook-?out|house-?warming(?: party)?|leaving do|(?:board|annual|general|shareholders'?) meeting|audit|ceremony|proposal|thanksgiving|christmas(?: at home)?|(?:benefit |school |charity )concert|school play|sale of work|garage sale|hackathon|retreat"],
  ['project', '(?:science|school|group|history|biology|art|research|final|thesis|building|house|garden|community)? ?project|thesis|dissertation|(?:job |university |college |visa |grant )?applications?|scholarship|portfolio|launch|campaign|renovations?|refurbishment|remodel(?:ling|ing)?|extension|garden|start-?up|coursework|(?:term|\\d+[- ]page|research) paper|(?:book|lab|annual|quarterly) (?:report|review)|(?:science|history|art) fair project'],
  ['move', '(?:house |home |office )?move|relocation|moving(?: house| out| in| home)?'],
  ['learn', '(?:\\w+ )?exams?|(?:\\w+ )?finals?(?: exams?)?|(?:driving|citizenship|language|entrance|theory|aptitude) test|test|(?:half |half-)?marathon|10 ?k|5 ?k|triathlon|ironman|(?:job )?interview|audition|recital|olympiad|competition|contest|university|college|new job|certification|(?:driving |motorbike |pilot(?:\'s)? |boat )?licen[cs]e'],
];
const LARGE = KINDS.map(([kind, words]) => [kind, new RegExp(`(?:^|[\\s'])(?:${words})$`, 'i'), new RegExp(`(?<![\\p{L}\\d'-])(?:${words})(?![\\p{L}\\d-])`, 'iu')]);
// "The surprise party for my brother": what stands before the first of these is the thing itself.
const CUT = /\s(?:to|in|for|with|on|about|at|of|from|near|by|around|and|before|during|this|next|that|where|which|when|while|over|after|until|as|so|but|because|together|along|across|through|among|between|abroad for|due|or)(?=\s|$)|[,;:.]/i;
const ANY_WEEKEND = /^(?:(?:a|an|my|our|the|this|next|that|whole|long|nice|quiet|free|coming) )*weekend$/i;
/** Half an hour, and no undertaking: nobody plans a trip to the dentist over days. */
const ERRAND = /\b(?:to|at|in) (?:the |my |our |a )?(?:gym|dentist|doctors?|doctor's|airport|shops?|supermarket|grocery store|station|bank|hairdressers?|post office|vet|pharmacy|library|mall|office|game|sims|kitchen|bathroom|park|playground|document|file|editor|spreadsheet)\b|\bfor (?:this|the) (?:function|class|code|method|component|page)\b|\bstuck on\b/i;
/** The kind of undertaking that a phrase is about, or ''. Its last word counts: “the wedding speech” is a speech. */
function kindOf(phrase) {
  const whole = String(phrase).trim(), head = whole.split(CUT)[0].trim();
  if (!head || head.split(' ').length > 8) return '';
  if (/\bweekend$/i.test(head)) return !ANY_WEEKEND.test(head) || /weekend (?:in|at|on|near) (?:the )?\p{Lu}/u.test(whole) ? (/\b(?:hen|stag|bachelor\w*|wedding|birthday)\b/i.test(head) ? 'event' : 'trip') : '';
  return LARGE.find(([, end]) => end.test(head))?.[0] || '';
}
/** Whether an undertaking is named anywhere in it. */
const kindIn = (text) => LARGE.find(([, , any]) => any.test(text))?.[0] || '';

const ME = "(?:me|us|my (?:\\w+ )?\\w+|our (?:\\w+ )?\\w+|him|her|them)", MAKE = '(?:start )?(?:plan(?:ning)?|organi[sz]e|organi[sz]ing|prepar(?:e|ing)|arrang(?:e|ing)|sort(?:ing)? out|put(?:ting)? together|get(?:ting)? (?:everything )?ready|host(?:ing)?|throw(?:ing)?|set(?:ting)? up)(?: (?:and|or) (?:plan|organi[sz]e|prepare|arrange|run|book))?(?: for)?';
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
  [/^work with (?:me|us) on (.+)$/i, true],
  [/^(?:i|we) need (?:help|some help|a hand) (?:with|planning|organi[sz]ing|preparing(?: for)?) (.+)$/i],
  [/^(?:i|we) need (?:a|some) (?:good |proper )?plan for (.+)$/i], [/^(?:make|give|write) (?:me|us) a plan for (.+)$/i],
  [/^(?:plan|organi[sz]e|prepare(?: for)?|arrange|host|throw|set up) (.+)$/i],
];
// Deeds that take weeks. A day has to be named with them, or it is only something that somebody would like.
const THING = '(?:my |our |the |a |an |his |her |their |this )?(?:[\\p{L}\\d\'-]+ ){0,4}?';
const WORK = "(?:thesis|dissertation|novel|book|memoirs?|manuscript|screenplay|album|portfolio|photo ?book|degree|masters?|master's|phd|course|collection|tax return|cookbook|short film|documentary|website|app|game|thesis paper|term paper|applications?|quilt|model railway|family tree)";
const BUILT = "(?:shops?|store|business|company|bakery|café|cafe|restaurant|stall|studio|podcast|channel|start-?up|practice|salon|website|app|shed|deck|patio|tree ?house|greenhouse|pond|fence|extension|garage|boat|kitchen|conservatory|pergola|bed|summer ?house|charity|club|newsletter|blog|magazine|gallery|school)";
const ROOMS = "(?:house|flat|apartment|home|kitchen|bathroom|bedroom|living room|garage|attic|basement|cellar|garden|office|nursery|roof|terrace|balcony|hallway|rooms?|shed|loft|studio|van|boat|car|motorbike|bike)";
/** After the thing the clause ends, or says more of it: “a course reservation” is a reservation. */
const ENDS = '(?=$|[,.;:!?]| (?:about|for|on|in|by|before|with|to|of|and|until|at|that|which|this|next|from|ready|done|finished|together|called|over|during|as|again|online|myself|ourselves)(?![\\p{L}-]))';
const DEEDS = [
  ['project', new RegExp(`^(?:finish|complete|write|publish|record|hand in|submit|get|make|design|illustrate|edit)(?: writing)? ${THING}${WORK}${ENDS}`, 'iu')],
  ['project', new RegExp(`^(?:write|publish|illustrate|finish writing) ${THING}book(?![\\p{L}-])`, 'iu')],
  ['project', new RegExp(`^(?:launch|open|start|set up|found|build|create|establish) ${THING}${BUILT}(?![\\p{L}-])`, 'iu')],
  ['project', new RegExp(`^(?:renovate|redecorate|decorate|repaint|paint|remodel|refurbish|declutter|clear out|do up|restore|landscape|insulate|rebuild|convert|empty) ${THING}${ROOMS}(?![\\p{L}-])`, 'iu')],
  ['move', /^(?:move|be moving|relocate|emigrate)(?:$| (?:house|home|flats?|apartments?|places?|offices?|out\b|in\b|abroad|into |to (?:the )?\p{Lu}|(?:in)?to (?:a |an |another |our |my |the )?(?:(?:new|own|bigger|larger|smaller|better|different|cheaper|nicer) )*(?:flat|apartment|house|home|place|office|city|country|town|studio)\b)|,)/iu],
  ['move', /^(?:find|get|rent|buy) (?:me |us )?(?:a |an |another |our |my |somewhere )(?:(?:new|own|bigger|larger|smaller|better|different|cheaper|nicer|first|\w+-bedroom) )*(?:flat|apartment|house|home|place|place to live|to live|room to rent)(?![\p{L}-])/iu],
  ['project', /^(?:find|get|land) (?:me |us )?(?:a |an |another )(?:(?:new|better|summer|full-time|part-time|different|holiday) )*(?:job|internship|apprenticeship|traineeship|placement|university place|nanny|childminder|nursery place)(?![\p{L}-])/iu],
  ['project', /^(?:do|file|finish|complete|sort out|get) (?:my |our |the )?(?:\w+ )?(?:tax(?:es)?|tax returns?|bookkeeping)(?: done| filed| finished)?(?![\p{L}-])/iu],
  ['event', new RegExp(`^(?:run|host|hold|give|throw|put on|stage) ${THING}(?:workshop|conference|party|barbecue|bbq|seminar|webinar|tournament|exhibition|concert|festival|fund-?raiser|reunion|open day|dinner party|retreat|hackathon|charity run)(?![\\p{L}-])`, 'iu')],
  ['trip', /^(?:visit|see) (?:my |our |his |her )?(?:\w+ ){1,2}(?:in|on) (?:the )?\p{Lu}/u],
  ['learn', /^(?:study|revise|train|prepare) for (?:my |our |the |a )?(?:\w+ )?(?:exams?|finals?|tests?|marathon|race|competition|a-levels|gcses)(?![\p{L}-])/iu],
  ['other', /^(?:lose \d+ ?(?:kilos?|kg|pounds|lbs)|save (?:up )?(?:[$€£]?\d|a thousand|two thousand|enough)|get fit)(?![\p{L}-])/iu],
  ['learn', new RegExp(`^(?:run|swim|ride|cycle|climb|walk|hike|row|finish|complete|do) ${THING}(?:marathon|10 ?k|5 ?k|triathlon|ironman|race|kilomet\\w+|miles?|lake|channel|mountain|mont blanc|kilimanjaro|camino|trail|coast)(?![\\p{L}-])`, 'iu')],
  ['learn', new RegExp(`^(?:pass|take|get|get through) ${THING}(?:exams?|test|licen[cs]e|certificate|certification|diploma|grade \\w+|driving test|belt)(?![\\p{L}-])`, 'iu')],
  ['learn', /^learn (?:enough |some |to (?:speak|play|swim|drive|sew|cook|code|sail|ski|dance) ?|the )?\S+/i],
  ['trip', /^(?:go|travel|fly|drive|cycle) (?:to|through|across|around) (?:the )?\p{Lu}/u],
];
// "Get my portfolio ready", "have the flat finished"
const READY = new RegExp(`^(?:get|have) ${THING}(${WORK}|${ROOMS})\\b.{0,60}\\b(?:ready|done|finished|sorted|in order|through)\\b`, 'iu');
// Things that happen to people and want a plan: with a cry for help behind them, or none.
const STATES = [['event', /\b(?:get(?:s|ting)?|be(?:ing)?) married\b|\bturn(?:s|ing)? \d\d\b|\bhost(?:s|ing)? (?:\w+ )?(?:thanksgiving|christmas|easter|a |the |our )/i], ['other', /\b(?:have|having|expecting|get|getting) (?:a|our|another|the|twins|my)(?: \w+)? ?(?:baby|child|twins)\b|\btwins\b|\bbecoming (?:parents|a (?:mum|mom|dad|father|mother))\b/i],
  ['move', /\b(?:move|moving) (?:house|home|out|in|into|to|abroad|flat)\b/i], ['trip', /\b(?:go(?:ing)?|travel(?:l?ing)?|fly(?:ing)?|off) to (?:the )?\p{Lu}|\b(?:hik(?:e|ing)|cycl(?:e|ing)|sail(?:ing)?|driv(?:e|ing)|walk(?:ing)?) (?:in |across |through |around |along |up |down )?(?:the )?\p{Lu}/u], ['learn', /\b(?:run(?:ning)?|swim(?:ming)?) (?:a|the|my|across|in)\b/i], ['project', /\b(?:presentation|talk|speech|assignment|essay|homework|paper)\b/i]];
const HELP = /^(?:(?:so |and )?(?:please )?(?:help(?: (?:me|us))?(?: out)?(?: (?:to )?(?:prepare|train|revise|practi[sc]e|get (?:everything )?ready|get (?:it|this|that|everything) (?:done|ready|sorted)|(?:plan|organi[sz]e|prepare|arrange|manage)(?: (?:it|this|that|everything|it all|for it|for that))?|with (?:it|that|this|everything)))?|get (?:it|that|this|it all|everything|all of (?:it|this)) (?:planned|organi[sz]ed|prepared|arranged|ready|sorted)|(?:let's|let us|we should|we have to|we need to|i have to|i need to|i want to|we want to) (?:plan|organi[sz]e|prepare|arrange)(?: (?:it|that|this|for it|everything|something))?(?: together)?|get (?:me|us) (?:ready|prepared)(?: for (?:it|that|this))?|prepare (?:me|us)(?: for (?:it|that|this))?|(?:make|give) (?:me|us) a plan|(?:i|we) need (?:a plan|help|your help)(?: (?:with|for) (?:it|that|this))?|plan (?:it|this|that)(?: (?:with|for) (?:me|us))?))$/i;
const BABY = /^(?:(?:the|our|a|my) )?(?:new )?(?:baby|birth|twins|new tenants|arrival of .+)\b/i;

const ALWAYS = /^(?:(?:(?:a |my |our |the )?(?:new|next|another|big)|(?:start|set|add|create|make|begin)(?: me| us)?(?: up)? (?:a|another)(?: (?:new|big))?|(?:i|we) have (?:a|another)(?: (?:new|big))?) goal)(?:\s*[:,;–—-]\s*| (?:is )?(?=to )|: ?| (?:called|named|for) )(?:to )?(.{3,})$/i;
const OF_IT = /^(?:(?:make|turn) (?:(?:it|that|this) (?:in)?(?:to )?(?:a |my )?(?:new )?goal|(?:a )?(?:new )?goal (?:out )?of (?:it|that|this))|(?:start|add|set|make) (?:it|that|this) as (?:a |my )?(?:new )?goal)$/i;
const QUESTION = /^(?:how|what|what's|which|when|where|who|whose|why|should|shall|is|are|do|does|did|was|were|am|has|have (?:you|i|we)|may|any|if)\b/i;
/** In which states a goal can be begun, held or gone on with. */
const FROM = new Map([['begin', ['draft', 'paused']], ['pause', ['on']], ['go', ['paused', 'on']]]);
const NEVER = /\b(?:claude|chat ?gpt|gpt|gemini|copilot|perplexity|grok|mistral|deepseek|le chat)\b|\b(?:remind(?:er)?s?|alarm|timer|check-?list|shopping list|to-?do(?: list)?|packing list|calendar|sticky note|countdown|widget|spreadsheet|sheet|slides?|powerpoint|excel|e-?mail|ideas? (?:for|of|about)|quote|playlist|seating|menu|route|flash ?cards?|quiz|homework|folder|files?|photos|photo(?! ?book)|pictures?|video|poster|screen|window|tab|browser|document|invitations?|speech|toast)\b|\b(?:in|with|using) (?:word|excel|notion|photoshop|canva|blender|outlook|trello|google \w+)\b|\bstudy (?:plan|for|session)\b/i;
const NOT_LONG = /\b(?:today|tonight|tomorrow|right now|this (?:morning|afternoon|evening)|in (?:\w+ )?(?:minutes?|hours?|an hour))\b/i;

const HOUR = /\b(?:at|by|until|till|before|from) (?:about )?(?:\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\.?)?|noon|midnight|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: o'clock)?(?=$|[\s,.;!?])(?! (?:people|guests|weeks|days|months|percent|of|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\b\d{1,2} ?[ap]\.?m\b/i;
/** What is an undertaking by itself, though no day is named: a wedding is, and “my project” or “a test” may be this afternoon. */
function alone(rest, kind, frame) {
  const head = rest.split(CUT)[0].trim();
  if (/^prepare (?!for\b|me\b|us\b|everything\b)/i.test(frame) || /\bprepare (?:my|a|an|the|our) /i.test(frame) && !/\bprepare \w+ [^.]*\bfor\b/i.test(frame)) return false; // “prepare a proposal” is something to make now
  if (kind === 'learn' || (/\bproposals?$/i.test(head) && !/\b(?:marriage|wedding)\b/i.test(head))) return false; // one is mostly a paper
  if (kind === 'trip' && /\btrips?$/i.test(head) && !/\btrips? (?:to|in|through|across|around|along) (?:the |our |my )?(?:\w+ )?\p{Lu}/u.test(rest)) return /\b(?:road|city|ski|hiking|class|school|sailing|camping|study|business|cycling|summer|winter|family|round-the-world|big)\b/i.test(head) || !/\btrips? \w/i.test(rest);
  return !(kind === 'project' && /^(?:the |my |our |a |an |this |that )?(?:projects?|applications?|portfolio|launch|campaign|extension|market)$/i.test(head));
}

const cutOut = (text, said) => (said ? text.replace(said, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim() : text);
const parts = (t) => t.split(/\s*[,;.!?]\s+|\s+(?:and|so|but)\s+(?=(?:i|we|please|can|could|help|get)\b)|(?<!\b(?:you|to|please|and|so|but|not|will|just|that)) (?=help (?:me|us)\b)/i).map((p) => bare(p)).filter(Boolean);

// "We want to go to Egypt in November. Have a look what flights would cost": they say what is to be done now, and the trip is why.
const LOOKS = /^(?:(?:please|first|just|then|maybe|(?:can|could|would) you|i need you to|i'd like you to) )*(?:(?:have|take) a (?:quick |good )?look (?!after|forward)|look (?!after|forward)|find\b|search\b|check\b|compare\b|google\b|research\b|see (?:what|how|if|whether|which|when|where)\b|(?:tell|show|give) (?:me|us)\b|work out (?:what|how)\b|write\b|make (?:me |us )?an? |remind (?:me|us)\b)/i;
const PLANS = /\b(?:plan|organi[sz]e|goal|arrange|prepare|help (?:me|us)|get (?:us|me|everything|it all) ready)\b/i;
/** Whether the wish is only the reason, and a plain order comes behind it. */
const onlyWhy = (all) => { const n = all.findIndex((p, i) => i > 0 && LOOKS.test(p)); return n > 0 && !all.some((p) => PLANS.test(p)); };

/** @returns null | { kind, wish } of a sentence that is not about a goal which is there */
function large(t, due, now) {
  if (QUESTION.test(t) || NEVER.test(t) || (NOT_LONG.test(t) && !(due && between(today(now), due.day) >= SOON))) return null;
  if (due && between(today(now), due.day) < SOON && between(today(now), due.day) < 2) return null;
  const without = cutOut(t, due?.said), all = parts(without), far = !!due && between(today(now), due.day) >= SOON;
  if (ERRAND.test(t) || (!far && HOUR.test(t)) || onlyWhy(all)) return null;
  // Before what they ask for only something that tells how things are, and no other order.
  const tells = (p) => /^(?:i|we|my|our|it|there|the|he|she|they|this|that|\p{Lu}[\p{L}']+)(?:'\w+)?\b/iu.test(p);
  for (const [n, p] of all.entries()) {
    if (all.slice(0, n).some((x) => !tells(x)) && !all.slice(0, n).every((x) => !x)) break;
    if (QUESTION.test(p)) return null;
    for (const [re, dated, as] of FRAMES) {
      const rest = re.exec(p)?.at(1);
      if (!rest) continue;
      // “Help me with …” is mostly about something here and now: without a day only what has a name of its own.
      if (dated && !due && !/^(?:my |our |the |a |his |her )?(?:(?:science|history|biology|art|group|school|research|community)(?: \w+)? project|thesis|dissertation|wedding|renovations?|relocation|house move)$/i.test(rest.trim())) continue;
      if (!far && kindOf(rest) && !alone(rest, kindOf(rest), p)) continue;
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
  const t = bare(wish).replace(/^(?:my |our )?\p{L}+ and i (?=are\b|want\b|need\b|have\b|will\b)/iu, 'We '), due = deadlineIn(t, now), all = parts(cutOut(t, due?.said)), clean = (s) => { const x = s.replace(/^(?:i|we)(?:'m| am|'re| are|'ve got| have got| have|'ve)(?: (?:going on|having))? /i, '').replace(/^(?:to |for |with |my |our |the |a |an )+/i, '').replace(/[\s,]+(?:in|on|by|for|at|before|the|is|are|it|is due|it's|due|this)*$/i, '').trim(); return x ? x[0].toUpperCase() + x.slice(1, 60) : ''; };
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
  const said = tokens(phrase), all = said.filter((w) => !SMALL.has(w) && w !== 'thing').map(one), near = (ms) => !!current && now - current.at <= ms && goals.some((g) => g.id === current.id);
  const own = all.filter((w) => !CALLED.has(w) && !SORTS[w]), sorts = all.filter((w) => SORTS[w]), called = said.some((w) => CALLED.has(w));
  if (own.length) {
    const ids = goals.filter((g) => { const w = wordsOf(g); return own.every((x) => w.has(x)) && sorts.every((x) => w.has(x) || SORTS[x] === g.kind); }).map((g) => g.id);
    return ids.length ? { ids, by: 'name', called: called || sorts.length > 0 } : null;
  }
  if (sorts.length) {
    const ids = goals.filter((g) => { const w = wordsOf(g); return sorts.every((x) => w.has(x)) || sorts.every((x) => SORTS[x] === g.kind && (x === g.kind || g.kind === 'trip' || (g.kind === 'event' && ANY_EVENT.has(x)))); }).map((g) => g.id);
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
const N = `(\\d+(?:[.,]\\d{1,2})?|${Object.keys(NUMBERS).join('|')})`;

// What of the day itself can be named: "the flight is on the 9th", "we leave on Friday", "the deadline has moved to the 20th".
const STARTS = { trip: 'flight departure leave leaving depart fly flying train ferry travel', event: 'celebration', project: 'deadline submission due handin', learn: 'deadline', move: 'moving', other: 'deadline' };
const MOVED = new Set("is are was were be been has have had got get now instead actually only already due starts start begins begin takes place goes go moved postponed pushed back brought forward changed rescheduled delayed later earlier set put change move shift date day new then really it's we're i'm hand hands handed in s re m no not wait sorry yes yeah but make meant mean rather say said take one leaving off".split(' '));

/** The day that they speak of, so that “the 9th” is the one of its month: { day, month: only the month is known }. */
const nearOf = (goal) => (goal?.due ? { day: goal.due.day, month: goal.due.sure === false && goal.due.from !== 'calendar' && !goal.due.took } : null);
// Words that stand in every plan and say nothing about which.
const ANYWHERE = new Set('time times day way week list idea place home work best good first next options option price prices question two three four five people name one'.split(' ').map((w) => root(w)));
/** The steps with a result that a sentence is about, for what goes along with a question: at most two. */
function foundFor(goal, text) {
  const want = new Set(roots(text).filter((w) => w.length > 2 && !ANYWHERE.has(w))), own = new Set([...wordsOf(goal)].map(root));
  return goal.steps.filter((s) => s.out).map((s) => ({ id: s.id, n: new Set([...roots(s.title), ...roots(s.out.line)].filter((w) => want.has(w) && !own.has(w))).size })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 2).map((x) => x.id);
}
const PARTY = /\bwe(?:'re| are| will be|'ll be) (?:\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)(?: (?:people|persons|adults|of us|in all|now))?$/i;
const TALK = /\b(?:the|this|that|my|our|your) (?:plan|goal|steps?|day trips?|due day|deadline|departure|wish)\b/i, COMING = /\b(?:is|are|isn't|aren't|will be|won't be|can't|cannot|not) (?:also )?(?:com(?:e|ing)|join(?:ing)?)\b/i;
/** Whether something in it is part of the goal: the thing of a step, a fact, an answer, its name or what it is. */
function belongs(goal, text) {
  if (['trip', 'event'].includes(goal.kind) && PARTY.test(straight(text).replace(/[.!\s]+$/, ''))) return true;
  if (TALK.test(straight(text)) || (COMING.test(straight(text)) && ['trip', 'event'].includes(goal.kind))) return true;
  if (tokens(text).some((w) => SORTS[one(w)] === goal.kind)) return true;
  const own = new Set([...goal.steps.flatMap((s) => [...roots(s.title).slice(s.who === 'decide' ? 0 : 1), ...roots(s.answer), ...s.options.flatMap((o) => roots(o.label))]), ...goal.facts.flatMap((f) => [...roots(f.label), ...roots(f.value)]), ...[...wordsOf(goal)].map(root), ...(STARTS[goal.kind] || '').split(' ').filter((w) => !/^(?:leave|leaving|travel|moving)$/.test(w)).map(root)]);
  return roots(text).some((w) => w.length > 2 && !ANYWHERE.has(w) && !/^\d+$/.test(w) && own.has(w));
}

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
  const spoken = about.named && spot && stepOf(spot, about.named) && !over(stepOf(spot, about.named)) ? about.named : '';
  if (spoken) {
    const mine = (ops) => ({ id: here, ops, sure: true }), later = dayIn(c, now, { near: { day: stepOf(spot, spoken).day || today(now) } });
    if (DONE_IT.test(c)) return mine([{ op: 'tick', step: spoken, on: true }]);
    if (SKIP_IT.test(c)) return mine([{ op: 'skip', step: spoken, on: true }]);
    if (/^(?:i(?:'ll| will| can| want to| could)?|let me|we(?:'ll| will| can)?) (?:only )?(?:do|have time for|manage) (?:that|it|this)(?: one)? .+$/i.test(c) && later) return mine([{ op: 'move', step: spoken, day: later }]);
    if (NOT_NOW.test(c)) return mine([{ op: 'move', step: spoken, day: add(today(now), 1) }]);
    if (/^(?:you do|you can do|do) (?:that|it|this)(?: one)?(?: for (?:me|us))?$/i.test(c) && (about.forMe || /^you/i.test(c))) return mine([{ op: 'give', step: spoken, who: 'bob' }]);
  }
  let m = /^(?:i|we) (?:haven't|have not|didn't|did not|never) (?:actually |really |even )?(\p{L}+) (.+?)(?: (?:yet|after all|at all|though))*$/iu.exec(c);
  if (m) { // “I haven’t booked the flight yet”: it was ticked off too early
    const hit = steps(`${m[1]} ${m[2]}`, { who: ['you'], open: false });
    if (hit && hit.found[0].state === 'done') return { id: hit.id, ops: [{ op: 'tick', step: hit.found[0].id, on: false }], sure: true };
    if (spot && !hit) return null;
  }
  m = /^(?:the |my |our )?(.+?) (?:is|are|was|were)(?:n't| not) (\p{L}+(?:ed|ne|ten|ght|id|nt)) (?:yet|after all)$/iu.exec(c);
  if (m) {
    const hit = steps(`${m[2]} ${m[1]}`, { who: ['you'], open: false });
    if (hit && hit.found[0].state === 'done') return { id: hit.id, ops: [{ op: 'tick', step: hit.found[0].id, on: false }], sure: true };
  }
  m = /^(?:(?:i|we)(?:'ve| have)?(?: (?:just|already|now|finally))* (?!will|want|need|would|am|can|could|should|don't|do\b|like|think)(\p{L}+) (.+?)|(?:tick|check|cross) off (.+)|mark (.+?) as (?:done|finished|complete)|(?:(?:i'm|i am|we're|we are) )?(?:all )?done (?:with )?(.+)|(?:the |my |our )?(.+?)(?: (?:is|are|has been|have been))? (?:done|finished|ready|booked|bought|packed|sent|paid|ordered|sorted|ticked off))(?: (?:now|already|today|yesterday|finally))?$/iu.exec(c);
  if (m) {
    const said = m[1] ? (/^(?:did|done|finished|completed|managed|sorted)$/i.test(m[1]) ? m[2] : `${m[1]} ${m[2]}`) : m[3] || m[4] || m[5] || m[6], past = !m[1] || PAST[m[1].toLowerCase()] || /ed$/i.test(m[1]);
    const hit = past && steps(said, { who: m[3] || m[4] ? null : ['you'] });
    if (hit) return { id: hit.id, ops: [{ op: 'tick', step: hit.found[0].id, on: true }], sure: true };
  }
  m = /^(?:leave out|leave|skip|drop|take out|cut|remove|no|without|forget about|(?:i|we) (?:don't|do not) (?:need|want)) (.+?)(?: out)?(?: (?:of|from) (?:the plan|it|there))?$/i.exec(c);
  if (m) {
    const hit = steps(m[1], { most: 3 });
    if (hit) return { id: hit.id, ops: hit.found.map((s) => ({ op: 'drop', step: s.id })), sure: true };
    if (spot && !/^(?:one|two|three|this|that|it)$/i.test(m[1])) return { id: here, change: true };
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
  const near = nearOf(spot), when = (g) => deadlineIn(c, now, { near: nearOf(g) });
  const day = dayIn(c, now, { near: near && (about.stepDay || near) });
  // “The flight” is the day itself when that is what they leave by, and not the step of booking it.
  const itself = (words) => !!spot?.due?.is && tokens(words).filter((w) => !SMALL.has(w)).join(' ') === spot.due.is.toLowerCase();
  // “Push the project back a week”, and the same of a step.
  const pushed = /^(?:push|move|put|bring|shift|postpone|delay) (.+?)(?: (back|forward|off|up|out))?(?: by)? (a|an|one|two|three|four|five|six|\d{1,2}) (days?|weeks?)(?: (later|earlier|back|forward))?$/i.exec(c);
  if (pushed) {
    const n = (NUMBERS[pushed[3].toLowerCase()] || Number(pushed[3]) || 1) * (/week/i.test(pushed[4]) ? 7 : 1) * (/forward|up|earlier/i.test(`${pushed[2]} ${pushed[5]}`) ? -1 : 1), it = itself(pushed[1]) || /^(?:it|that|this|everything|the (?:date|day|deadline|due date))$/i.test(pushed[1]), who = it ? null : meant(pushed[1], { goals, current: about.current, now }), g = it ? spot : who?.ids.length === 1 && !steps(pushed[1], { who: ['you'] }) && at(who.ids[0]), step = !it && !g && steps(pushed[1], { who: ['you', 'decide'] });
    if (g?.due) return { id: g.id, ops: [{ op: 'due', day: add(g.due.day, n), from: 'said' }], sure: true };
    if (step && step.found[0].day) return { id: step.id, ops: [{ op: 'move', step: step.found[0].id, day: add(step.found[0].day, n) }], sure: true };
  }
  let shift = spot && spot.due && SHIFTED.exec(c);
  if (shift && (!shift[1] || STARTS[spot.kind].split(' ').includes(shift[1].toLowerCase()) || SORTS[one(shift[1].toLowerCase())] === spot.kind || wordsOf(spot).has(one(shift[1].toLowerCase())))) {
    const n = (NUMBERS[shift[2].toLowerCase()] || Number(shift[2])) * (/week/i.test(shift[3]) ? 7 : 1) * (/earl|soon|before/i.test(shift[4]) ? -1 : 1), to = add(spot.due.day, n);
    return { id: here, ops: [{ op: 'due', day: to, from: 'said' }], sure: true };
  }
  const found = when(spot);
  m = day && (/^(?:move|push|put|shift|do) (.+?) (?:to|on|until|back to|forward to|off (?:to|until)) .+$/i.exec(c) || /^(?:i|we)(?:'ll| will| can only| can)(?: do)? (.+?) (?:on|by|next|tomorrow) ?.*$/i.exec(c) || /^(?:i|we)(?:'ll| will| can only| can)(?: do)? (.+?) the ?.*$/i.exec(c));
  if (m && itself(m[1]) && found) return { id: here, ops: [{ op: 'due', day: found.day, from: 'said' }], sure: true };
  if (m) {
    const hit = steps(m[1], { who: ['you', 'decide', 'bob'] }), s = hit?.found[0];
    if (hit) return { id: hit.id, ops: [{ op: 'move', step: s.id, day: dayIn(c, now, { near: (s.day && { day: s.day }) || nearOf(at(hit.id)) }) || day }], sure: true };
  }
  if (/^(?:not today|(?:i(?:'ll| will) do it )?tomorrow(?: then)?|later(?: this week)?)$/i.test(c) && spot && about.yours) return { id: here, ops: [{ op: 'move', step: about.yours.id, day: add(today(now), 1) }], sure: true };
  // “We fly back on the 14th”, “we stay until the 15th”: the end of the trip, and no other departure.
  if (spot?.due && found && ['trip', 'event', 'move'].includes(spot.kind) && /^(?:and |but )?(?:we|i)\b(?!.*\b(?:put|push|move|bring|call|ring|write)\w* .*back\b).*\b(?:(?:fly|flying|go|going|come|coming|are|am|be|drive|driving|get|travel|head|heading)(?: home)? back|return|returning|(?:fly|go|come|drive|head)(?:ing)? home|stay|staying)\b/i.test(c) && !SHIFTED.test(c)) {
    const back = dayIn(c, now, { near: { day: spot.due.day } }), last = back && !back.last && (back.day || back);
    return typeof last === 'string' && last > spot.due.day ? { id: here, ops: [{ op: 'due', day: spot.due.day, last, sure: spot.due.sure, from: spot.due.from || 'said' }], sure: true } : null;
  }
  // “12/3” is one of two days: the nearer one is taken, and said. A month alone is asked about.
  if (found && (found.sure || found.took || (spot && MONTH_ONLY.test(found.said)))) {
    const rest = tokens(cutOut(c, found.said).replace(/hand-in/gi, 'handin').replace(/-/g, ' ')).filter((w) => !/^\d{1,2}(?:st|nd|rd|th)$/.test(w)), left = rest.filter((w) => !SMALL.has(w) && !MOVED.has(w)), saysSo = rest.some((w) => MOVED.has(w)) || STARTS.trip.split(' ').some((w) => rest.includes(w));
    const only = !left.length && spot && about.corrects; // “no, the 10th”
    if ((saysSo || only) && !/^(?:remind|add|show|open|find|book|call|send|schedule|what|when)\b/i.test(c)) {
      const kinds = (g, w) => new Set((STARTS[g.kind] || '').split(' ')).has(w) || (SORTS[one(w)] === g.kind && (g.kind !== 'event' || ANY_EVENT.has(one(w))));
      const fits = goals.filter((g) => { const own = wordsOf(g); return left.length ? left.every((w) => own.has(one(w)) || kinds(g, w)) : g.id === here && (only || rest.some((w) => /^(?:it|it's|we|i|due|date|day|s)$/.test(w))); });
      const byName = fits.filter((g) => { const own = wordsOf(g); return left.some((w) => own.has(one(w)) && !SORTS[one(w)]); }), evidence = left.length || (rest.includes('due') && fits.length);
      // “My birthday” is not the one that is planned for somebody else.
      const others = (g) => /^(?:my|our)\b/i.test(c) && left.some((w) => SORTS[one(w)] === g.kind) && /^\p{Lu}[\p{L}]*'s\b/u.test(straight(g.title)) && !byName.includes(g);
      const all = fits.filter((g) => !others(g)), op = (g) => { const d = when(g); return { op: 'due', day: d.day, from: 'said', ...(d.last && { last: d.last }), ...(!d.sure && d.took && { took: d.took }) }; };
      if (all.length && (evidence || here)) {
        const is = here && all.find((g) => g.id === here), g = is || all[0];
        if (!found.sure && !found.took) return is ? { id: here, day: when(is), sure: true } : null;
        if (is || all.length === 1) {
          // Only the kind of it was named, and nothing says that a day has changed: “the party is on Saturday” may be any party.
          const doubt = !is && !byName.length && !rest.some((w) => CHANGED.has(w)) && left.some((w) => SORTS[one(w)] === g.kind && (g.kind !== 'event' || ANY_EVENT.has(one(w))));
          return { ids: [g.id], ops: [op(g)], sure: true, ...(doubt && { doubt }) };
        }
        return { ids: all.map((x) => x.id), by: Object.fromEntries(all.map((x) => [x.id, [op(x)]])), sure: true };
      }
    }
  }
  // Facts that it goes by.
  m = /^(?:(double|halve) (?:the |my |our )?|(?:make|set) (?:the |my |our )?)?([\p{L} ]{2,30}?)(?: (?:is|be))?(?: (twice|double|half|three times)(?: (?:as much|that|of it|as high|as big))?)?$/iu.exec(c);
  if (m && (m[1] || m[3]) && spot) {
    const f = spot.facts.find((x) => ['money', 'number'].includes(x.type) && [x.key.replace(/_/g, ' '), x.label.toLowerCase()].includes(m[2].toLowerCase())), n = f && sumIn(f.value)?.value, by = { double: 2, twice: 2, halve: 0.5, half: 0.5, 'three times': 3 }[(m[1] || m[3]).toLowerCase()];
    if (n) return { id: here, ops: [{ op: 'set', key: f.key, value: String(Math.round(n * by * 100) / 100) }], sure: true };
  }
  const NOW = '(?: (?:now|instead|only|just|actually|about|around|up to|at most|in total|in all|altogether))*';
  const some = new RegExp(`^(?:we|there)(?:'re| are|'ll be| will be)${NOW} ${N}(?: (?:people|persons|guests|adults|friends))?(?: of us)?${NOW}(?: (?:for|on|at|in) (?:the |my |our )?(.+))?$`, 'i').exec(c);
  m = some && (/\b(?:people|persons|guests|adults|of us|friends)\b/i.test(c) || here) ? [c, '#people', some[2], some[1]] : null;
  m ||= new RegExp(`^(?:(?:the|my|our|a) )?([\\p{L} ]{2,30}?)(?: (?:for|of) (?:the |my |our )?(.+?))?${NOW} (?:is|are|=|should be|can be|(?:has gone|went) (?:up|down) to|goes (?:up|down) to|(?:has )?changed to|has to be)${NOW} (.{1,60}?)${NOW}$`, 'iu').exec(c)
    || new RegExp(`^(?:make|set|change|raise|lower|cut|put|increase|reduce) (?:(?:the|my|our) )?([\\p{L} ]{2,30}?)(?: (?:for|of) (?:the |my |our )?(.+?))?(?: (?:to|at))?${NOW} (.{1,60}?)${NOW}$`, 'iu').exec(c)
    || new RegExp(`^(budget) (?:(?:for|of) (.+?) )?(.{1,40}?)${NOW}$`, 'iu').exec(c);
  if (m) {
    const tail = !m[2] && /\d/.test(m[3]) && / (?:for|of|on) (?:the |my |our )?([\p{L} ]{2,30})$/iu.exec(m[3]); // “the budget is 700 for the trip”
    if (tail && meant(tail[1], about)) m = [m[0], m[1], tail[1], m[3].slice(0, tail.index)];
    const [, label, whose, value] = m, key = tokens(label).filter((w) => !SMALL.has(w)).map(one).join(' '), told = whose ? meant(whose, about) : null;
    if (whose && !told) return null;
    const factOf = (g) => g.facts.find((f) => (label === '#people' ? /^(?:people|persons?|guests?|travell?ers?|participants|kids|friends)$/i.test(f.key) : [f.key.replace(/_/g, ' '), f.label.toLowerCase()].some((x) => x === key || one(x) === key)));
    const among = goals.filter((g) => !told || told.ids.includes(g.id)), have = among.filter(factOf), counts = /\d/.test(value) || Object.hasOwn(NUMBERS, value.toLowerCase().split(' ')[0]);
    const ids = here && have.some((g) => g.id === here) && !told ? [here] : have.map((g) => g.id);
    const fine = (g) => { const f = factOf(g); return counts || (f.type === 'text' && (told || g.id === here)); };
    if (ids.length && ids.every((id) => fine(at(id)))) {
      const op = (g) => { const f = factOf(g); let v = value.trim(); if (/^[a-z]+$/i.test(v) && Object.hasOwn(NUMBERS, v.toLowerCase())) v = String(NUMBERS[v.toLowerCase()]); if (f.type === 'money') v = tidy(v, f.value) || v; return { op: 'set', key: f.key, value: v }; };
      return ids.length === 1 ? { id: ids[0], ops: [op(at(ids[0]))], sure: true } : { ids, by: Object.fromEntries(ids.map((id) => [id, [op(at(id))]])), sure: true };
    }
    if (key === 'budget' && counts && (told || here)) return { ids: told ? told.ids : [here], ops: [{ op: 'set', key: 'budget', label: 'Budget', value: value.trim(), type: 'money' }], sure: true };
  }
  return null;
}

// --- a word about a goal ----------------------------------------------------------------------------------------------------------------
// What is said of the step that he has just named.
const DONE_IT = /^(?:(?:(?:that|this|it)(?:'s| is| has been| was)? |i(?:'m| am) |we(?:'re| are) )?(?:all |already |now )?(?:done|finished|sorted|booked|bought|paid|ordered|packed|taken care of|ticked off)(?: (?:with (?:that|it|this)|already|now|too|that|it))*|(?:i|we)(?:'ve| have)?(?: (?:just|already))* (?:did|done|finished|completed|sorted|handled|got) (?:that|it|this)(?: one)?(?: (?:already|now|too|done|yesterday|today|just now|last \w+))*|(?:tick|check|cross) (?:it|that|this) off|check|got it done)$/i;
const SKIP_IT = /^(?:(?:skip|leave out|drop) (?:it|that|this)(?: one| step)?|leave (?:it|that) out|(?:i|we) (?:don't|do not|won't) (?:need|have|want) (?:that|it|this|to(?: do (?:that|it))?)|(?:that|it)(?:'s| is) not (?:needed|necessary))$/i;
const NOT_NOW = /^(?:(?:i|we) (?:can't|cannot|can not|won't|couldn't|don't have time)(?: (?:do|manage|make|get to|for))?(?: (?:that|it|this))?(?: (?:today|now|right now|yet|this (?:morning|afternoon|evening)))|(?:do|move|put) (?:that|it) (?:off|(?:to|until|till) tomorrow|tomorrow)|not (?:today|now))(?: (?:please|sorry))?$/i;
const MONTH_ONLY = /^(?:(?:to|in|until|till|into) )?(?:next |this )?(?:january|february|march|april|may|june|july|august|september|october|november|december)$/i;
/** What any celebration can be called: a wedding is not somebody's birthday. */
const ANY_EVENT = new Set('party event celebration dinner day'.split(' '));
const CHANGED = new Set('now moved instead actually postponed pushed brought changed rescheduled delayed later earlier set move change shift put'.split(' '));
/** “The flight is one day later”, “a week earlier”, “it’s been put back two weeks”. */
const SHIFTED = new RegExp(`^(?:(?:the |my |our )?(?:(\\p{L}+)(?: (?:is|was|leaves|starts|has been|got|has|goes|been|moved|put back|pushed back|postponed|delayed|by|now))+|we(?:'re| are)? (?:leave|leaving|go|going|fly|flying)|it(?:'s| is| was| has been| got)?(?: (?:moved|put back|pushed back|postponed|delayed|by|been))*|make it|let's go) )?(\\d{1,2}|a|an|one|two|three|four|five|six) (days?|weeks?) (later|earlier|sooner|after|before)(?: than (?:planned|that))?(?: now)?$`, 'iu');

// [pattern, do, what it takes to be sure: 'any' (a question, which does nothing), 'plan' (it has to be called so), 'name']
const WORDS = [
  [/^(?:what(?:'s| is| comes| are)(?: the| my| our)? next(?: steps?| thing)?|what (?:do|should|can|must) (?:i|we) (?:have to |need to )?do(?: next| now| today)?|what(?:'s| is)(?: still)? left(?: to do)?|what(?:'s| is) (?:still )?(?:to do|open|missing)|what(?:'s| is) the plan) (?:for|with|on|in|about) (.+)$/i, 'next', 'any'],
  [/^(?:what(?:'s| is| comes) next|and next|what now|what next|what (?:do|should) i do (?:next|now)|and (?:after|then) (?:that)?)$/i, 'next', 'it'],
  [/^(?:how far (?:are (?:we|you)|am i|have (?:we|you) (?:got|come)|is it)|how(?:'s| is) it (?:going|coming(?: along| on)?)|how (?:are|am) (?:we|i|you|things) (?:doing|going|getting on|coming along)|where (?:are we|do we stand|am i)|(?:what(?:'s| is) the )?(?:status|progress|state)|are (?:we|you) (?:on time|on track|late|in time)|am i (?:on time|on track|late)) (?:for|with|on|of|in) (.+)$/i, 'far', 'any'],
  [/^(?:how far (?:are we|am i|have (?:we|you) (?:got|come)|is it)|how(?:'s| is) it (?:going|coming(?: along| on)?)|where do we stand|are we (?:on time|on track|late|in time)|am i (?:on time|on track|late))$/i, 'far', 'it'],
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
const CALENDAR = /^(?:put|add|enter|write|copy) (?:all )?(?:my|the|our|these|those)(?: open)?(?: (?!open\b)(.+?))? steps(?: (?:for|of|from) (.+?))? (?:in(?:to)?|on|to) (?:my |the |our )?calendar$/i;
const LIMITS = [new RegExp(`^(?:set|raise|change|lower|increase|put|make|reduce) (?:the |its |my )?(?:spending |cost )?limit(?: (?:for|of|on) (.+?))?(?: (?:to|at)) (.+)$`, 'i'), new RegExp(`^(?:you|bob) (?:can|may|could) (?:spend|use|take)(?: up to| at most| as much as)? (.+?)(?: (?:on|for) (.+))?$`, 'i'),
  new RegExp(`^(?:the )?limit(?: (?:for|of|on) (.+?))? is(?: now)? (.+?)(?: now)?$`, 'i'), /^(?:(?:don't|do not|never) (?:spend|use) (?:more than|over)|spend (?:no more than|at most|not more than)) (.+?)(?: (?:on|for) (.+))?$/i];
const MAKER = /^(make|create|write|draw|build|design|do|draft|prepare|record|compose|produce) (.+?) for (.+)$/i;
const CHANGES = [/^(?:for|with|on|in|about) ([^,:]+?)[,:] ?(?:please )?(.+)$/i, /^((?:the |my |our )?.+?) should (?!i\b|we\b)(.+)$/i, /^(?:make|change|adjust|adapt|simplify|shorten|rework|update|redo) (.+?)( (?:cheaper|shorter|longer|simpler|easier|smaller|bigger|greener|nicer|quicker|less .+|more .+|so (?:that )?.+|to .+|a (?:bit|little) .+|without .+|with .+)|)$/i,
  /^(?:add|include|plan|put|fit) (.+) (?:to|in|into) (.+)$/i, /^(?:leave|take|cut|drop|remove) (.+?) (?:out of|out from|from) (.+)$/i];
const ORDERS = /^(?:add|find|include|also|leave|plan|skip|drop|no|not|we|i|make|look|change|swap|compare|check|get|only|take|replace|use|try|put|without|less|more)\b/i;
const HERE = /^(?:add|include|leave out|leave|skip|drop|change|swap|replace|instead|also|make (?:it|that|the plan)|no\b|not so|without|we(?:'d| would|'re| are)?|i(?:'d| would)? (?:also |rather |don't |do not )?(?:want|like|prefer|need)|only|more|less|fewer|plan (?:in|for)|put in|take out|use|there should)\b/i;
const UNSURE = /^(?:(?:i(?:'m| am) )?not (?:sure|decided|fixed|clear)(?: yet)?|(?:i )?(?:don't|do not) know(?: yet)?|no idea(?: yet)?|(?:it's )?(?:still )?open|whenever|any ?time|(?:i'll|we'll) (?:see|tell you(?: later)?)|(?:that )?(?:doesn't|does not) matter|no date(?: yet)?|there(?:'s| is) no (?:date|deadline)(?: yet)?|no deadline|nothing (?:yet|special)|skip(?: that)?|you (?:decide|choose)|later)$/i;
const NOW_DO = /^(?:(?:no,? )?just do it(?: (?:now|right away|yourself))?|no (?:goal|plan)(?: needed)?,? just do it|do it (?:right )?now|don't plan it,? just do it|no,? not as a goal)$/i;

// --- questions that are answered here, for nothing ---
const ABOUT_IT = '(?:(?:about|on|for|of|with|regarding|in|to) )';
const ASKS_DAY = /^(?:when|what day|which day|what date|on (?:what|which) day)(?:'s| is| are| do| does| did| will| was| should| must)? (.+?)(?: (?:again|due|leaving|going|starting|start|over|have to be done|supposed to be (?:done|ready)|be (?:done|ready)))*$/i;
const ASKS_LONG = /^how (?:long|many (?:days|weeks))(?: (?:is it|is there|are there|are left|is left|do (?:i|we) (?:still )?have|have we got|have i got))*(?: left)?(?: (?:until|till|to|before|for) (.+?))?$/i;
const ASKS_COST = /^(?:how much|what) (?:has|have|did|does|do|is|was|will|would)(?: (it|that|this|you|we|i|(?:the |my |our ).+?))? ?(?:cost|costs|costing|spent|spend|used|use|left|paid|pay)(?: (?:you|me|us))?(?: (?:so far|already|up to now|until now|altogether|in total|for it|on it))*(?: (?:for|on|of|with) (.+?))?(?: (?:so far|already|up to now|until now))?$/i;
const ASKS_FOUND = new RegExp(`^(?:what (?:did|have|has|do)(?: (?:you|bob))?(?: already)? (?:find|found|found out|get|got|made|make|done|written|write|come up with|have|prepared|collected)(?: (?:out|so far|already|yet|for me|for us|up to now))*|what (?:is|are|was|were)(?: the| your)? (?:results?|findings?)|what came (?:out|of it)|(?:which|what) .{3,40} (?:did|have) you (?:find|found|got)|(?:show|tell|read|give) me (?:what you(?:'ve| have)? (?:found|made|got|written)(?: out)?|(?:the|your) (?:results?|findings?))|did you find (?:anything|something|out))(?: ${ABOUT_IT}?(.+?))?(?: (?:so far|already|yet))?$`, 'i');
const SHOWS = /^(?:show(?: me)?|read(?: me| out| me out)?|open|see|let me see|tell me about) (?:the |my |your )(.+?)(?: again)?$/i;
const ASKS_FACT = /^(?:what(?:'s| is| was)|how (?:much|high|big|many)(?: is| are| was)?|tell me|remind me what) (?:the |my |our )?([\p{L} ]{2,30}?)(?: (?:is|are|we|are we|are (?:coming|there|going)|do we have))?(?: (?:for|of|on|in) (.+?))?(?: (?:again|now))*$/iu;
/** Its result about these words, the last of what he has found first. */
function resultsOf(goal, words = '') {
  const all = goal.steps.filter((s) => s.out && ['done', 'part', 'stale'].includes(s.state)).sort((a, b) => b.at - a.at), want = roots(words), own = new Set([...wordsOf(goal)].map(root)), left = want.filter((w) => !own.has(w));
  if (!left.length) return all;
  const has = (s) => new Set([...roots(s.title), ...roots(s.out.line)]);
  return all.filter((s) => left.every((w) => has(s).has(w))).sort((a, b) => left.filter((w) => roots(b.title).includes(w)).length - left.filter((w) => roots(a.title).includes(w)).length);
}
function told(text, t, about, whom) {
  const { goals, current, now, vetoed, named } = about, near = !!current && now - current.at <= JUST && goals.find((g) => g.id === current.id), open = goals.filter((g) => g.state !== 'done');
  const lone = open.length === 1 ? open[0] : null, by = (phrase) => { const who = whom(phrase, goals); return who?.ids.length === 1 && (who.called || who.by !== 'sort') ? goals.find((g) => g.id === who.ids[0]) : null; };
  const start = (g, w) => !!g && STARTS[g.kind].split(' ').includes(one(w.toLowerCase()));
  let m = ASKS_DAY.exec(t);
  if (m) {
    const phrase = m[1], who = whom(phrase, goals);
    if (near && named && /\b(?:do|does|be)\b.*\b(?:it|that|this)\b|^(?:it|that|this)$/i.test(phrase)) return { do: 'tell', id: near.id, about: 'step', step: named };
    const g = (who?.ids.length === 1 && (who.called || who.by === 'it') && goals.find((x) => x.id === who.ids[0])) || (near && (/^(?:we|i) (?:leave|fly|go|start|travel|depart|move|be there)\b/i.test(phrase) || tokens(phrase).filter((w) => !SMALL.has(w)).every((w) => start(near, w))) ? near : null);
    if (g?.due && !vetoed(text)) return { do: 'tell', id: g.id, about: 'due' };
    return null;
  }
  m = ASKS_LONG.exec(t);
  if (m) { const g = m[1] ? by(m[1]) || (near && start(near, tokens(m[1]).at(-1) || '') ? near : null) : near; return g?.due && !vetoed(text) ? { do: 'tell', id: g.id, about: 'due' } : null; }
  m = ASKS_COST.exec(t);
  if (m) {
    const whose = m[2] || (/^(?:the|my|our) /i.test(m[1] || '') ? m[1] : ''), g = whose ? by(whose) : near;
    return g ? { do: 'tell', id: g.id, about: 'spent' } : null;
  }
  m = ASKS_FOUND.exec(t) || (near && SHOWS.exec(t));
  if (m) {
    const words = m[1] || '', whole = words && by(words), among = whole ? [whole] : near ? [near] : lone ? [lone] : open;
    if (!words && (near || lone) && !(near ? false : vetoed(text))) return { do: 'tell', id: (near || lone).id, about: 'found', steps: resultsOf(near || lone).slice(0, 2).map((s) => s.id) };
    if (whole && !SHOWS.test(t)) return { do: 'tell', id: whole.id, about: 'found', steps: resultsOf(whole, words).slice(0, 2).map((s) => s.id) };
    // “The hotels in Lisbon”: a result, and whose it is.
    const tail = / (?:for|of|in|on) ((?:the |my |our )?[\p{L}\d' ]+)$/iu.exec(words), of = tail && by(tail[1]);
    for (const g of of ? [of] : among) {
      const found = resultsOf(g, of ? words.slice(0, tail.index) : words);
      if (found.length && (g === near || of || !vetoed(text))) return { do: 'tell', id: g.id, about: 'found', steps: [found[0].id] };
    }
    if (ASKS_FOUND.test(t) && near && belongs(near, words)) return { do: 'tell', id: near.id, about: 'found', steps: [], words };
    return null;
  }
  m = ASKS_FACT.exec(t);
  if (m) {
    const key = tokens(m[1]).filter((w) => !SMALL.has(w)).map(one).join(' '), g = m[2] ? by(m[2]) : near, f = g && g.facts.find((x) => x.value && [x.key.replace(/_/g, ' '), x.label.toLowerCase()].some((l) => l === key || one(l) === key));
    return f ? { do: 'tell', id: g.id, about: 'fact', key: f.key } : null;
  }
  return null;
}
const OVER_IT = /^(?:(?:(.+?)(?:'s| is| was| are| has been)(?: all| now| finally)* (?:over|finished|done|behind (?:us|me))|(?:we|i)(?:'re| are|'m| am)(?: all)? (?:back|home)(?: (?:again|home|now))*(?: from (.+?))?)(?: (?:now|already|and it was .+))?)$/i;
const OFF_IT = /^(?:(.+?)(?:'s| is| was| has been| got| are)(?: all| now)* (?:off|cancell?ed|called off)(?: (?:now|after all))?|cancell?ed|(?:we|i)(?:'re| are|'m| am) not (?:going|doing (?:it|that)|moving)(?: (?:any ?more|after all|to .+))*|(?:i|we) (?:don't|do not) (?:want|need) (.+?) any ?more)$/i;
/** It is over, or it will not be: neither is a step that is done. */
function ended(t, about, whom, near) {
  const { goals } = about, open = goals.filter((g) => g.state !== 'done'), here = near && open.find((g) => g.id === about.current.id);
  for (const [re, what] of [[OFF_IT, 'off'], [OVER_IT, 'end']]) {
    const m = re.exec(t);
    if (!m) continue;
    const phrase = m[1] || m[2] || '', it = !phrase || /^(?:it|that|this|everything)$/i.test(phrase);
    if (it) {
      if (what === 'end' && !phrase) { // “we’re back”
        const trips = open.filter((g) => g.kind === 'trip' && g.due && g.due.day <= today(about.now)), g = here?.kind === 'trip' ? here : trips.length === 1 ? trips[0] : null;
        return g ? (g.due && g.due.day <= today(about.now) ? { do: 'end', id: g.id } : { do: 'sure', id: g.id, then: { do: 'end' } }) : null;
      }
      if (!here || (phrase && about.named)) return null;
      return what === 'off' || /\bover\b/i.test(t) || (here.due && here.due.day <= today(about.now)) ? { do: what, id: here.id } : { do: 'sure', id: here.id, then: { do: 'end' } };
    }
    const who = whom(phrase, open);
    if (!who || who.ids.length !== 1) return null;
    const g = open.find((x) => x.id === who.ids[0]);
    if (what === 'end' && within(g, phrase, { who: ['you'] }).length && !tokens(phrase).some((w) => SORTS[one(w)] || CALLED.has(w))) return null; // a step of that name
    return who.by === 'sort' && !(g.due && g.due.day <= today(about.now)) ? { do: 'sure', id: g.id, then: { do: what } } : { do: what, id: g.id };
  }
  return null;
}

/** The last tick was one too early, and has put the whole goal away. */
const UNTICKS = /\b(?:haven't|have not|didn't|did not|isn't|is not)\b/i;
const ADDS = /^(?:add|include|plan (?:in|for)|leave out|put in)\b(?!.*\b(?:word|text|sentence|paragraph|line|page|table|row|column|cell|chart|total|font|title|heading|footer|header|picture|image|photo|logo|link|file|folder|window|tab|list|note|name|number|comma|space|contact|playlist|song|to it|cart|basket|alarm|event|meeting|appointment)s?\b)/i;
const SHOULD = /^(?:the|my|our|it|that|there|\p{Lu}[\p{L}]+)\b.*\b(?:should|must|has to|have to|needs? to|isn't|is not|aren't|can't|won't|is coming|are coming)\b/u;
const CANNOT = /^(?:i|we) (?:can't|cannot|can not|won't) (?:go|leave|travel|fly|come|make it|do it|move)\b/i;
const BETTER = /^(?:make (?:it|that|the plan) |(?:a (?:bit|little)|much|far) )*(?:cheaper|shorter|simpler|easier|fewer steps|less work|less expensive|more relaxed)(?: (?:please|overall|for (?:me|us)))?$/i;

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
  const reminds = near && about.named && /^remind me (?:(?:of|about) (?:that|it|this)(?: one)?(?: (.+))?|(.+?) (?:of|about) (?:that|it|this)(?: one)?|to do (?:that|it|this)(?: one)?(?: (.+))?)$/i.exec(t);
  if (reminds) return { do: 'remind', id: current.id, step: about.named, text: reminds[1] || reminds[2] || reminds[3] || 'tomorrow' };
  const answer = told(text, t, about, whom);
  if (answer) return answer;
  const gone = !asks && ended(t, about, whom, near);
  if (gone) return gone.do === 'sure' && vetoed(text) ? null : gone;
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
    if (need === 'name' && who.by === 'sort' && !tokens(phrase).some((w) => CALLED.has(w))) {
      // “Begin the birthday” may be anything, but with a plan that waits for just that, it is worth asking.
      if (what === 'begin' && ids.length === 1 && goals.find((g) => g.id === ids[0]).state === 'draft' && !vetoed(text)) return { do: 'sure', id: ids[0], then: { do: 'begin' } };
      continue;
    }
    if (who.by === 'sort' && vetoed(text)) continue;
    return made(ids, { do: what === 'begin' && goals.find((g) => g.id === ids[0]).state === 'paused' ? 'go' : what });
  }
  let m = CALENDAR.exec(t);
  if (m) { const who = m[1] || m[2] ? whom(m[1] || m[2]) : near ? { ids: [current.id] } : { ids: open.filter((g) => g.state === 'on').map((g) => g.id) }; if (who?.ids.length) return made(who.ids, { do: 'calendar' }); }
  for (const [n, re] of LIMITS.entries()) {
    const [, a, b] = re.exec(t) || [], sumFirst = n % 2 === 1, usd = money((sumFirst ? a : b) || ''), whose = sumFirst ? b : a;
    if (usd === null || (a === undefined && b === undefined)) continue;
    const who = whose ? whom(whose) : near ? { ids: [current.id] } : null;
    if (!who) continue;
    // “You can spend 40 euros on the birthday” is about the birthday: nobody gives that for the work of an assistant.
    if (sumFirst && usd >= 5) return made(who.ids, { do: 'ops', ops: [{ op: 'set', key: 'budget', label: 'Budget', value: tidy(a.trim()), type: 'money' }] });
    return made(who.ids, { do: 'limit', usd });
  }
  if (asks && !/^(?:can|could|would) you\b/i.test(straight(text).replace(LEAD, ''))) return null;
  m = /^(?:call|name) (?:the goal|it|this goal|that goal) (?!back|off|up|a\b)(.{2,60})$/i.exec(t) || /^rename (.+?) (?:to|into|as) (.{2,60})$/i.exec(t);
  if (m) { const who = m.length > 2 ? whom(m[1]) : near ? whom('it') : null; if (who?.ids?.length === 1 && (m.length < 3 || who.called)) return { do: 'ops', id: who.ids[0], ops: [{ op: 'name', title: m.at(-1).replace(/^"|"$/g, '') }] }; }
  m = MAKER.exec(t);
  if (m) { const who = whom(m[3]); if (who && about.maker(text)) return made(who.ids, { do: 'make', text: straight(text) }); }

  // --- changes, clause by clause: all of them are read here, or the whole goes to the model ---
  const loose = near ? unfilled(t) : { rest: t, corrects: false }, said = loose.rest.replace(/(?<=\S),? not (?:on |in )?(?:the )?\d{1,2}(?:st|nd|rd|th)?(?: of \p{L}+)?(?= |$)/iu, ''), spot = near ? (UNTICKS.test(t) ? goals : open).find((g) => g.id === current.id) : null;
  const corrects = !!about.corrects || loose.corrects || said !== loose.rest, clauses = said.split(/\s*[;.]\s+|,\s+(?:and |but |then )?|\s+and\s+(?=(?:i|we|you|leave|skip|drop|move|the|no|make|add)\b)/i).filter(Boolean);
  const start = near ? current.id : null, ctx = { goals: spot && !open.includes(spot) ? [spot, ...open] : open, current, now, here: spot ? start : null, trouble: about.trouble, yours: about.yours, named: about.named, corrects, forMe: /\b(?:can|could|will|would) you\b|\bfor (?:me|us)\b/i.test(straight(text)) }, got = [];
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
  if (got.length === 1 && got[0]?.day) return { do: 'day', id: got[0].id, day: got[0].day };
  if (got.length && got.every((x) => x?.sure && !x.day)) {
    const ids = [...new Set(got.flatMap((x) => (x.id ? [x.id] : [])))], many = got.find((x) => x.ids?.length > 1);
    if (got.length === 1 && got[0].doubt) return vetoed(text) ? null : { do: 'sure', id: got[0].ids[0], then: { do: 'ops', ops: got[0].ops } };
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
  // Without a name only what is plainly a part of it: “I need a recipe for pancakes” is a wish of its own.
  const long = said.split(' ').length, dated = (x) => x?.sure && x.ops?.every((o) => o.op === 'due');
  // “The flight was cancelled, we fly on the 16th now”: the day is plain, and what stands beside it may matter too.
  const half = !!spot?.due && ((got.some(dated) && !clauses.some((c, n) => !got[n] && COMMANDS.test(bare(c)))) || (CANNOT.test(said) && !ERRAND.test(said) && clauses.some((c) => deadlineIn(c, now))));
  if (spot && spot.state !== 'done' && long < 40 && !NEVER.test(said) && (BETTER.test(said) || (long > 2 && (HERE.test(said) || corrects || SHOULD.test(said) || got.some((x) => x?.change)) && (ADDS.test(said) || belongs(spot, said))) || half) && !vetoed(text)) return { do: 'change', id: current.id, text: straight(text) };
  return null;
}

/** “How plants react to music” is what a project is about, and no question. */
const THEME = /^(?:how|why|what|whether|who) (?!do\b|does|did|is\b|are\b|can\b|could|should|would|will|am\b|was|were|much|many|to\b|about|far|long|late|old|time|day|now|next|else|if\b)(?:\S+ ){1,}\S+$/i;
/** An answer to a question of Bob's about a goal. */
function reply(text, t, { pending, goals, now, vetoed }) {
  if (pending.kind === 'which') { const g = chosen(text, pending, goals); return g ? { do: 'reply', kind: 'which', id: g.id, then: { ...pending.then, id: g.id } } : null; }
  if ((/\?\s*$/.test(straight(text)) || (QUESTION.test(t) && !/^any\b/i.test(t) && !(pending.kind !== 'due' && THEME.test(t)))) && !UNSURE.test(t)) return null;
  if (UNSURE.test(t)) return { do: 'reply', kind: pending.kind, id: pending.id, none: true };
  if (pending.kind === 'due') {
    // “After Easter”, “not before the 10th”: the first day after it, as a guess.
    const after = /^(?:some ?time |any ?time )?(?:after|not before) (.+)$/i.exec(t), past = after && deadlineIn(after[1], now, { answer: true, near: pending.near });
    const due = past ? { ...past, day: add(past.last || past.day, 1), sure: false, last: undefined, said: t, took: t } : deadlineIn(t, now, { answer: true, near: pending.near });
    if (!due || NEVER.test(t)) return null;
    const left = cutOut(t, due.said), rest = tokens(left).filter((w) => !SMALL.has(w) && !MOVED.has(w) && !/^(?:leave|leaving|fly|flying|probably|maybe|think|guess|sometime|somewhere|back|until|staying|stay|go|going|be|should|party|wedding|exam|s|i'll|flight|there|home|return|returning|coming|come|around|perhaps|yes|yeah|no|on)$/.test(w));
    // “The 9th, with my wife and two kids”: the day, and more to plan with.
    const more = rest.length > 2 && t.length < 200 && t.indexOf(due.said) >= 0 && t.indexOf(due.said) < 24 && /^[,;]? ?(?:with|and|for|we|i|my|our|there|it)\b/i.test(t.slice(t.indexOf(due.said) + due.said.length).trim()) ? left.replace(/^[\s,;]+/, '') : '';
    return rest.length <= 2 || more ? { do: 'reply', kind: 'due', id: pending.id, due, ...(more && { more }) } : null;
  }
  // What it is about is a thing, and no order, no remark and nothing that somebody else is called.
  if (t.length > 300 || t.length < 3 || COMMANDS.test(t) || REMARK.test(t) || /\bhttps?:|\b[\w-]+\.(?:com|org|net|de|co|io)\b/i.test(t) || vetoed(text)) return null;
  return { do: 'reply', kind: pending.kind, id: pending.id, text: straight(text) };
}
const COMMANDS = /^(?:open|close|stop|play|pause|show|remind|turn|set|send|call|yes|no|cancel|undo|redo|take|go|make|read|mute|unmute|write|type|click|scroll|press|search|google|find|look|tell|give|put|add|delete|remove|move|copy|paste|save|print|start|restart|shut|lock|unlock|switch|change|help|wait|hold|hang|come|speak|say|repeat|again|check|translate|summari[sz]e|draw|minimi[sz]e|maximi[sz]e|zoom|forget|record|download|upload|install|buy|order|book|skip|next|previous|back|continue|louder|quieter|faster|slower|darker|brighter|bigger|smaller|never ?mind|let me|let's|please|good (?:morning|evening|night|afternoon)|hello|hi|bye|quiet|enough|just|don't|do|be|wake|sleep|log|sign|run|try|use|pick|answer|hang up|listen|leave|thanks?|cheers|sorry|oops|volume (?:to|up|down|\d+)|brightness|(?:great|nice|cool|perfect|wonderful|lovely|super)$)\b/i;
const REMARK = /^(?:(?:that|this|it|you|i|we|he|she|they)(?:'s|'re|'m|'ve|'ll|'d)?(?: (?:is|are|am|was|were|have|has|need|want|think|don't|do|did|will|would|can|can't|had|got|feel|like|meant))\b|(?:that|it|this)(?:'s)\b|(?:i|we|you)(?:'m|'re|'ve|'ll|'d)\b|(?:\p{L}+ ){1,2}(?:is|are) (?:\p{L}+ing|here|there|back|ready|wrong|broken|off|on|empty|full|low)\b)/iu;

const nothing = () => false;
function understand(text, { goals = [], lost = [], current = null, pending = null, last = null, now = Date.now(), vetoed = nothing, maker = null, trouble = null, yours = null, named = '', corrects = false } = {}) {
  const t = bare(text);
  if (!t || t.length > 600) return null;
  const about = { goals, lost, current, pending, last, now, vetoed, maker: maker || nothing, trouble, yours, named, corrects };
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
const FRAME = /\b(?:help|ready|host|throw|set up|work with|plan|planning|organi[sz]\w*|prepar\w+|arrang\w+|let's|let us|lets|want|wanna|need|have to|has to|like to|love to|must|goal)\b/i;
/** The undertaking that was only the reason for what they have asked: offered as a goal once that is answered. '' when there is none. */
function behind(text, now) {
  const t = bare(text), all = parts(t);
  if (t.length > 400 || !onlyWhy(all)) return '';
  const n = t.indexOf(all.find((p, i) => i > 0 && LOOKS.test(p))), why = n > 0 ? t.slice(0, n).replace(/(?:[\s,;.!]|\b(?:so|and|please|can you|could you))+$/i, '') : '';
  return why && understand(why, { now })?.do === 'new' ? why : '';
}
/** They want help with something that is a week or more ahead, in words that nothing here knows: worth it to let the model offer a goal. */
function maybe(text, now) {
  const t = bare(text), due = /\b(?:help|plan|organi[sz]e|prepare|arrange|get (?:me|us|everything|it|all of it) (?:ready|done|sorted|planned|organi[sz]ed|prepared|arranged))\b|\b(?:project|essay|paper|assignment|presentation|thesis|report|application)\b.* due\b/i.test(t) && !QUESTION.test(t) && !NEVER.test(t) && t.length < 400 ? deadlineIn(t, now) : null;
  return !!due && between(today(now), due.day) >= 7;
}
/** Whether a sentence is worth a closer look at all, when there is no goal and no question open. */
const could = (text) => FRAME.test(text);

module.exports = { understand, could, maybe, behind, foundFor, belongs, titled, money, within, bare, kindOf, tokens, wordsOf, spokenOf };
