'use strict';
// How things stand, asked the way people ask each other: "everything okay over there?", "give me a quick update", "are you
// still on that biology thing?", "what have you found so far?", "you can stop there". All of it is known on this PC.
const { Opened } = require('../opening');
const HI = /^(?:(?:ok(?:ay)?|hey|and|so|now|oh|alright|right|bob|please|wait|actually|just|um|uh|can you|could you|would you|will you)[, ]+)+/i;
const END = /[,.!? ]+(?:please|bob|thanks|thank you|mate|buddy|for me|real quick|quickly|right now|at the moment|by now|then)$/i;
const plain = (t) => {
  let s = String(t).trim().replace(/[‘’]/g, "'").replace(/\b(gimme)\b/i, 'give me').replace(/\bwhatcha\b/i, 'what are you').replace(HI, '').replace(/[.!?\s]+$/, '');
  for (let was = ''; was !== s; ) s = (was = s).replace(END, '');
  return s;
};
const re = (...s) => new Opened(`^(?:${s.join('|')})$`, 'i');

const THERE = '(?:over there|back there|in there|on your (?:end|side)|in the background|behind the scenes|with (?:you|everything|all that|all of (?:it|that)|the work|your work|the jobs?|the tasks?))';
const GIVE = "(?:give me |can i (?:get|have) |i(?:'d| would) like |let me have )?(?:(?:an?|the) )?(?:quick |short |brief |little |full )*", OF_IT = "(?:of|on|about) (?:what(?:'s| is| has| all)? ?(?:you(?:'ve| have|'re| are)?|going on|running|happening|been done|done)[^,;]{0,30}|(?:all )?(?:your|the) (?:jobs|tasks|work|progress)|where (?:you are|things stand|we are)|how (?:it's|things are|you're|it is) (?:going|doing|getting on))";
const ALL = re(
  `(?:is )?(?:everything|all)(?: going)? (?:ok(?:ay)?|al(?:l )?right|fine|good|well|smoothly|on track|under control)(?: ${THERE})?`,
  `how(?:'s| is| are|'re) (?:it|things|everything|you|that|the work) (?:going|coming along|looking|doing|getting on|getting along|progressing)(?: so far)? ${THERE}`, `how are (?:things|you) ${THERE}`, `what(?:'s| is) (?:going on|happening|up|the situation) ${THERE}`,
  'how(?: far)? (?:are you|have you got(?:ten)?|did you get)(?: (?:along|on|so far))(?: with (?:everything|all that|all of (?:it|that)))?', "how far along are you", "where (?:are we|do we stand|are things|do things stand)(?: (?:at|with (?:everything|all that)))?", "how do things stand",
  `${GIVE}(?:rundown|run-down|update|status(?: update| report)?|progress report)(?: (?:on|of) everything| ${OF_IT})?`, `${GIVE}(?:overview|summary|recap|list) ${OF_IT}`,
  "(?:tell me |show me )?what(?: all)?(?: have you|'ve you| do you have| are you)(?: got)? (?:going|on your plate|on the go|under way|in the works)(?: on)?(?: (?:right )?now)?", '(?:tell me )?where (?:you are|things stand|you stand|we stand)', `any(?:thing)? (?:news|progress|new|updates?)(?: ${THERE})?`,
  `(?:are )?you (?:still |all |nearly |almost |getting |making )?(?:busy|working|at it|going|anywhere|(?:any |good )?progress|nearly there|almost there)(?: ${THERE})?`, 'how much (?:longer|more time) (?:do|will) you (?:need|take|be)', '(?:how are|how\'re) (?:my|your|the|all the) (?:jobs|tasks) (?:doing|going|coming along|getting on|looking)',
  `(?:catch me up|fill me in|bring me up to (?:speed|date)|get me up to speed)(?: (?:on|about|with) (?:everything|(?:your|the) (?:work|jobs|tasks|progress)|what you(?:'re| are|'ve| have) (?:been )?(?:doing|done|up to)))?`, `(?:is|are) (?:it|they|things|everything) (?:all )?(?:going|coming along|doing) (?:ok(?:ay)?|al(?:l )?right|fine|good|well|smoothly)(?: ${THERE})?`,
  `what(?:'s| is) the (?:latest|status|state of (?:things|play)|progress)(?: ${THERE})?`, "what(?:'s| is) (?:still )?left(?: (?:to do|for you(?: to do)?))?", "what(?:'s| is) still (?:open|going|running|to do|missing)");
const STILL = /^(?:are|were) you (?:still )?(?:(?:working|busy) (?:on|with)|on|at|doing|busy with|making) (.{3,60})$|^(?:is|are) (.{3,60}?) still (?:going|running|on|under way|in the works|being (?:made|done|worked on))$|^(?:did|have) you (?:ever )?(?:finish(?:ed)?|get round to|got round to|complete[d]?) (.{3,60})$|^what(?:'s| is) (?:taking so long|happening|going on|the (?:hold-?up|status|state of play)) (?:with|on) (.{3,60})$/i;
/** With nothing said of "so far" it may be over as well. */
const OVER = re("(?:did|have) you (?:find|found|got|get|come up with)(?: me)? (?:anything|something|any|one)(?: (?:good|nice|useful|interesting|yet|already|for me|for (?:my|her|him) ?\\w*))*", 'what did you (?:find|come up with)(?: for me)?', '(?:any|anything) (?:luck|found)(?: (?:yet|with (?:it|that)))?');
const FOUND = re("what (?:have|did|'ve) you (?:find|found|got|get|gotten|come up with|dug up|turned up|seen)(?: already)?(?: (?:so far|until now|up to now|yet|by now))", "(?:what(?:'s| is)|tell me|give me|show me) the (?:best|cheapest|closest|top)(?: one| thing| offer| option| price| find| hit)? (?:so far|until now|up to now|yet)", '(?:any|anything) (?:good|interesting|useful|promising|decent|finds|results|hits|luck|found)(?: (?:so far|yet|up to now|until now))', 'have you (?:found|come up with|got) (?:anything|something|one|any)(?: (?:good|nice|useful|interesting|cheap))?(?: (?:so far|yet|already))?', '(?:tell|show) me what you(?: have|\'ve)?(?: got| found)? (?:so far|already)');
const ENOUGH = re("(?:you can|you may|you could) (?:stop|leave it|call it a day|finish)(?: (?:there|here|now|at that|looking|searching))*", "that(?:'s| is| will| 'll|'ll)(?: be)? (?:enough|plenty|good enough|all i need|do)(?:[,.;]? (?:you can )?(?:stop|finish|leave it)(?: (?:there|here|now|at that|looking|searching))*)?", "(?:no need to|you don't (?:need|have) to|don't) (?:look|search|keep looking|keep searching|go on looking)(?: any)? ?(?:further|more|any more|longer|on)?", 'stop (?:there|here|looking|searching)(?: now)?', "(?:that|this|it)(?:'s| is) good enough(?: for me)?");

/** @returns { kind: 'all' | 'found' | 'enough' } | { kind: 'still', name, finished: whether they ask if it is over } | null */
function stands(text) {
  const t = plain(text);
  if (!t || t.length > 120) return null;
  if (FOUND.test(t)) return { kind: 'found' };
  if (OVER.test(t)) return { kind: 'found', over: true };
  if (ENOUGH.test(t)) return { kind: 'enough' };
  // "All good" is a thank you; "everything okay?" is a question.
  if (ALL.test(t) && (!/^(?:everything|all)\b/i.test(t) || /\?\s*$/.test(String(text)) || new RegExp(`${THERE}$`, 'i').test(t))) return { kind: 'all' };
  const m = STILL.exec(t), name = m && m.slice(1).find(Boolean);
  return name ? { kind: 'still', ...(m[3] && { finished: true }), name: name.replace(/^(?:with|the|that|my|this|your) /i, '').replace(/ (?:thing|stuff|one|job|task)$/i, '').trim() } : null;
}

const MONEY = /[$€£¥]\s?\d|\d\s?(?:[$€£¥]|euros?\b|dollars?\b|pounds?\b|usd\b|eur\b|gbp\b)/i, PRICE = /\b(?:price|cost|fare|total|rent|fee|preis)\b/i;
const amount = (s) => { const m = /\d[\d.,]*/.exec(String(s)); return m ? Number(m[0].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')) : NaN; };
/**
 * The best of what a search has gathered by now: the cheapest where there are prices, the first otherwise.
 * @param got { head: names of the columns, rows: [[cells]], notes: [lines] }  @returns a sentence, or '' when there is nothing yet
 */
function bestOf({ head = [], rows = [], notes = [] } = {}, tidy = (s) => s) {
  const cells = (r) => r.filter((c) => String(c).trim()).slice(0, 4).map((c) => tidy(String(c)).slice(0, 70)).join(', ');
  if (rows.length) {
    const col = head.findIndex((h, i) => PRICE.test(h) && rows.some((r) => amount(r[i]) >= 0)), at = col >= 0 ? col : (rows[0] || []).findIndex((c, i) => rows.filter((r) => MONEY.test(r[i])).length > rows.length / 2);
    const priced = at >= 0 ? rows.filter((r) => amount(r[at]) > 0).sort((a, b) => amount(a[at]) - amount(b[at])) : [];
    if (priced.length > 1) return `${rows.length} so far. The cheapest: ${cells(priced[0])}.`;
    return rows.length === 1 ? `One so far: ${cells(rows[0])}.` : `${rows.length} so far. The first: ${cells(rows[0])}.`;
  }
  const last = notes.at(-1);
  return last ? `So far: ${tidy(last).slice(0, 220).replace(/[.\s]+$/, '')}.` : '';
}

module.exports = { stands, bestOf };
