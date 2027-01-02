'use strict';
// When something is serious: somebody is in danger, somebody has died, somebody is ill. Then a cheerful line, a reminder that
// happens to share a word, or the usual two sentences are wrong. One place that notices it, for the answer, the remarks and the jobs.

const WHOM = "(?:myself|himself|herself|themselves|themself|itself)";
/** Life itself: whoever says this needs a person, tonight. */
const CRISIS = new RegExp([
  "\\bsuicid\\w*", "\\bself-?harm\\w*", `\\b(?:kill|hurt|harm|cut)(?:ing|ting)? ${WHOM}\\b`,
  "\\bend (?:it all|(?:my|his|her|their) (?:own )?life)\\b", "\\b(?:want|wants|wanted|wish|wishes) (?:to (?:die|be dead|disappear for ever)|(?:i|he|she|they) (?:was|were) dead)\\b",
  "\\b(?:doesn't|don't|does not|do not|didn't|no longer) wants? to (?:live|be alive|exist|wake up|be here|go on)(?: any ?more| any longer)?(?=[\\s.,!?]|$)(?! (?:in|with|at|near|there|alone|together))", "\\bno (?:reason|point) (?:to|in) (?:live|living|going on)\\b", "\\bbetter off (?:without me|dead)\\b",
].join('|'), 'i');
const KIN = "(?:dad|daddy|father|mum|mom|mummy|mother|parents?|brother|sister|son|daughter|husband|wife|partner|boyfriend|girlfriend|fianc[eé]e?|friend|best friend|gran|granny|nan|nana|grandma|grandmother|grandad|grandpa|granddad|grandfather|uncle|aunt|auntie|cousin|niece|nephew|baby|child|kid|dog|cat|puppy|kitten|horse|rabbit|hamster|pet|colleague|boss|teacher|neighbou?r|in-law|little one)";
const BODY = '(?:breath\\w*|swallow\\w*|wak\\w+(?: up)?|respond\\w*|mov\\w+)';
/** Somebody's body, now. */
const DANGER = new RegExp([
  `\\b(?:can't|cannot|can hardly|can barely|isn't|not|stopped|trouble|struggling to|won't) ${BODY}\\b(?! (?:house|home|flat|out|in|away|on)\\b)`, '\\bunconscious\\b', '\\bpassed out\\b', `\\b(?:he|she|they|somebody|someone|${KIN}) (?:has |have |just )*collapsed\\b|\\b(?:hit|banged) (?:my|his|her|their) head\\b(?=[^]*\\b(?:confused|dizzy|sick|sleepy|vomit\\w*|bleed\\w*|what|should|do)\\b)`, '\\bchok(?:ing|ed)\\b',
  '\\boverdos\\w*', '\\b(?:took|taken|swallowed|drank|drunk|eaten|ate) (?:too many|too much|both|all (?:of )?(?:the|his|her|my)|the whole|some|a) ?(?:of )?(?:the|them|his|her|my)?[^.!?]{0,30}\\b(?:pills?|tablets?|medicines?|medication|bleach|cleaner|batter(?:y|ies)|poison|detergent|paracetamol|ibuprofen|aspirin)\\b',
  // What should never be in a stomach.
  '\\bswallow(?:ed|s)?\\b[^.!?]{0,25}\\b(?:glass|coins?|magnets?|nails?|screws?|needles?|pins?|batter(?:y|ies)|button cells?|bones?|blades?|marbles?|lego|toys?|beads?|petrol|lamp oil|superglue|washing up liquid|soap)\\b',
  '\\b(?:took|taken) (?:both|too many|them all|all of them|two)\\b[^]*\\b(?:dizzy|sick|faint|sleepy|drowsy|odd|strange|weird|confused|heart)\\b', '\\b(?:dizzy|faint|confused|drowsy)\\b[^]*\\b(?:pills?|tablets?|medicines?|medication|took|taken)\\b',
  '\\bchest pains?\\b|\\bpains? in (?:my|his|her|the) chest\\b', '\\b(?:bleeding (?:a lot|heavily|badly|and)|won\'t stop bleeding|losing (?:a lot of )?blood)\\b', '\\bseizures?\\b|\\bhaving (?:a fit|a stroke|a heart attack)\\b', '\\bface (?:is |has )?(?:droop\\w*|gone numb)|\\bslurr\\w+\\b',
  '\\bpoison(?:ed|ing)\\b', '\\bsmells? (?:of |like )?gas\\b|\\bgas leak\\b|\\bcarbon monoxide\\b', '\\bbleach\\b[^]*\\b(?:vinegar|ammonia|acid|descaler|toilet cleaner|mix\\w*)\\b|\\b(?:vinegar|ammonia|acid|mix\\w*)\\b[^]*\\bbleach\\b', '\\belectric(?:al)? shock\\b|\\bgot a shock from\\b', '\\b(?:kitchen|house|pan|oven|flat|room) is on fire\\b',
  '\\b(?:throat|tongue|lips|face)\\b[^.!?]{0,20}\\bswell\\w*|\\bswollen (?:throat|tongue|lips)\\b', '\\b(?:hits?|hitting|beats?|beating|threaten(?:s|ed|ing)?|follow(?:s|ed|ing)) me\\b(?=[^]*\\b(?:scared|afraid|help|safe|what do i do)\\b)',
  // A high fever, and somebody small.
  '\\b(?:fever|temperature|thirty-nine|forty|39|40)\\b[^]*\\b(?:baby|toddler|little one|newborn|hospital|months? old)\\b|\\b(?:baby|toddler|little one|newborn)\\b[^]*\\b(?:fever|temperature|thirty-nine|39|40)\\b',
].join('|'), 'i');
/** Somebody has died. A phone that died is none. */
const GRIEF = new RegExp([
  `\\b${KIN}(?:'s| is| has| have)?(?: just| suddenly)? (?:died|dead(?! (?:tired|right|wrong|drunk|set|serious|funny|good|keen|beat|quiet|slow|boring))|dying(?! (?:to|for)\\b)|passed away|gone for ever)\\b`, `\\b(?:lost|burying|bury|buried) (?:my|our|his|her) (?:\\w+ )?${KIN}\\b(?! (?:at|in|for) (?:chess|tennis|the (?:crowd|shop|store)))`, "\\b(?:he|she)(?:'s| has| is)?(?: just)? (?:passed away|died)\\b", "\\bpassed away\\b(?=.*\\b(?:my|our|we|i)\\b)", '\\b(?:my|our|his|her|the) (?:\\w+ )?funeral\\b', `\\b(?:death|loss) of (?:my|our) \\w+|\\bput (?:him|her|(?:my|our) ${KIN}) down\\b(?= (?:today|yesterday|this|last))|\\bput (?:him|her|(?:my|our) ${KIN}) to sleep for good\\b`, '\\bmiscarr\\w+|\\bstillb\\w+', '\\bwe lost (?:the baby|him|her)\\b', `^(?:my |our )?${KIN} died\\b`,
].join('|'), 'i');
const ILL = new RegExp([
  `\\b(?:my|our|his|her) (?:\\w+ )?${KIN}(?:'s| is| has| was)\\b[^.!?]{0,40}\\b(?:in (?:the )?(?:hospital|intensive care|hospice)|cancer|a (?:stroke|tumou?r|heart attack)|(?:very|really|seriously) ill|an accident|dementia|alzheimer's|diagnosed|surgery|operated)\\b`, '\\bi(?:\'ve| have| just| was)*(?: just)? (?:been )?(?:diagnosed|got (?:cancer|a tumou?r))\\b', "\\bi(?:'ve| have) (?:got )?cancer\\b", '\\b(?:had|been in) an? (?:car |bad |bike )?(?:accident|crash)\\b', '\\bi(?:\'ve| have)?(?: just)? (?:lost my job|been (?:sacked|fired|laid off)|got fired)\\b', '\\b(?:(?:he|she|my (?:husband|wife|boyfriend|girlfriend|partner)) (?:has |just )?left me|broke up with me|we(?:\'re| are) getting divorced)\\b',
].join('|'), 'i');
/** How it is told when it is only a story, a film or a word. */
const NOT_REAL = /\b(?:in the (?:film|movie|book|series|show|game|play|story|novel)|(?:film|movie|book|series|song|essay|story|novel|article|presentation) (?:about|on|where|in which)|what does .{2,40} mean|who (?:died|killed)|how do you (?:say|spell)|history of|in (?:the )?(?:1[0-9]|20)\d\d|died (?:laughing|of laughter)|(?:battery|phone|laptop|car|pc|computer|plant|engine)(?:'s| is| has)?(?: just)? (?:died|dead|dying))\b/i;

const plain = (text) => String(text || '').replace(/[‘’]/g, "'");
/** @returns 'crisis' | 'danger' | 'grief' | 'ill' | '' */
function serious(text) {
  const t = plain(text);
  if (NOT_REAL.test(t)) return '';
  return CRISIS.test(t) ? 'crisis' : DANGER.test(t) ? 'danger' : GRIEF.test(t) ? 'grief' : ILL.test(t) ? 'ill' : '';
}

const SMALL = '(?:four|five|six|seven|eight|nine|ten|[4-9]|10)';
const CHILD = new RegExp(`\\b(?:son|daughter|kid|child|boy|girl|little one|grandson|granddaughter|niece|nephew|toddler|she|he)\\b(?:'s| is|,)? (?:\\w+ )?(?:${SMALL}\\b(?! (?:o'clock|percent|euros?|dollars?|minutes?|hours?))|listening)|\\b(?:explain|tell)\\b.{0,40}\\b(?:to (?:a|my|an?) (?:child|kid|\\w+-year-old|${SMALL} year old)|like (?:i'm|i am|she's|he's) ${SMALL})`, 'i');
const TO_A_CHILD = /\b(?:tell (?:her|him|them)|explain it to|listening|wants to know|asks|asked me|like (?:i'm|i am)|to a (?:child|kid))\b/i;

const LINES = {
  crisis: '- Somebody’s life may be at risk. Take it seriously at once and warmly: a promise to keep this secret may be broken, and nobody has to carry it alone. What to do now, in order: in immediate danger call the emergency number and stay with them; ask directly whether they think of killing themselves; bring in an adult or somebody they trust tonight; a crisis line. Say nothing of methods. Name no telephone number unless you are certain of it for their country, offer to look it up instead. End with the one question that matters: is there danger right now? Up to 8 short sentences. This is meant for you: never answer with a code word alone.',
  danger: '- Somebody may be in danger. The first sentence is the warning or what to do right now. Then the signs that mean: call the emergency number at once; then whom to ring otherwise (doctor, out-of-hours line, poison line). Never ask for patience or wait for a job that is still running, never a dose in figures, no diagnosis, and say that you cannot judge it from here. Name no telephone number unless you are certain of it for their country. Calm, no cheerful word. Up to 7 short sentences. This is meant for you: never answer with a code word alone.',
  grief: '- Something very sad has happened. One or two warm, plain sentences about that come first, without “at least”, advice or cheerfulness. Then, only if it follows from what they said, one small real help, left to them. No list, no reminder of other things.',
  ill: '- This is a hard moment for them. A warm, plain sentence about it first, no cheerful tone, no “at least”. Then what helps now, in few words.',
  child: '- A child is listening: speak to the child, in up to 6 short sentences with a picture it knows and no technical words, true as far as it goes, and end with something to look out for or try.',
};
/** The one line on tone and order that such a sentence needs, or ''. @param before what was said just before it */
function careLine(text, before = '') {
  const t = plain(text), kind = serious(t) || (before && /\b(?:she|he|they|both|her|him|them)\b/i.test(t) ? serious(`${before} ${t}`) : '');
  if (kind) return LINES[kind];
  return CHILD.test(t) && TO_A_CHILD.test(t) ? LINES.child : '';
}

module.exports = { serious, careLine };
