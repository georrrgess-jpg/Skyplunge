'use strict';
// Two wishes in one sentence, of which somebody here would hear only one: "Open Word and set a timer for 20 minutes",
// "What's on my calendar tomorrow, and find my latest PDF". Each half goes to whoever understands it, and what one
// of them leaves over goes to the model. What may belong to the first half stays with it: "remind me to call Mum and
// close Chrome", "note: buy milk and open the parcel".
const FREE = /\b(?:remind|reminder|notes?|sa(?:y|ys|ying)|lists?|to-?do|remember|write|type|tell|when(?:ever)?|every|if|as)\b/i; // goes on in their own words
const ASKING = /^(?:please |also )*(?:what|how|who|when|where|which|any|show me|read me)\b/i;
const CLOCKS = /\b(?:timer|stopwatch|countdown|pomodoro|alarm)\b/i;
const ANOTHER = /^(?:please |just |also )*(?:open|close|play|find|search|write|send|e-?mail|reply|go to|put|create|draw|check|read|look up|summari[sz]e|print|move|book|order|make|quiz|mute|unmute|translate|explain|merge|zip|compress|convert|rename|scan) \S/i;
const HANGS_ON = /\b(?:it|that|this|them|these|those|one|both|at the end|when|after|timer|stopwatch|alarm|sound|on (?:the|my) screen)\b/i;
const ASKED = /^(?:please |also )*(?:what|how|who|when|where)(?:['’]s| is| are| time is| do| does| will)\b/i, WONDERS = /\b(?:ask|find out|check|know|see|figure|look|write|says?|tell|note|remember|decide|explain|show)\b/i;
const ALSO = /[\s,]and also\s/i;

/**
 * @param ways the ways to cut it, see pieces() in ../plainer.js
 * @param known whether somebody here understands a piece that stands beside another  @param alone whether they do when it stands alone
 * @param here whether it is done on the spot  @param taken whether somebody takes the whole
 */
function halves(text, ways, { known, alone, here, taken }) {
  const first = (p) => !FREE.test(p) || ASKING.test(p) || ALSO.test(text);
  const both = ways.find((way) => way.every(ALSO.test(text) ? alone : known) && (here(way[0]) || (first(way[0]) && here(way.at(-1)))));
  if (both) return { text, parts: both };
  // "Remind me at 5 to call Mum, and what's the weather?" Nobody is to be reminded of a question, unless there is something to ask or to find out.
  const asked = ways.find((way) => way.length === 2 && /\bremind(?:er)?\b/i.test(way[0]) && ASKED.test(way[1]) && !WONDERS.test(way[0]) && known(way[0]) && alone(way[1]));
  if (asked) return { text, parts: asked };
  const own = (p) => (CLOCKS.test(p) || ASKING.test(p)) && !/^remind/i.test(p) && alone(p);
  for (const way of ways.filter((w) => w.length === 2)) {
    const i = way.findIndex((p, n) => own(p) && ANOTHER.test(way[1 - n]) && !CLOCKS.test(way[1 - n]));
    if (i < 0) continue;
    // The half for the model comes last: a timer does not wait for that.
    if (!HANGS_ON.test(way[1 - i])) return { text, parts: [way[i], way[1 - i]] };
    // "What's on my calendar, and mail it to Dana": the second half needs the first, so one mind does both.
    if (ASKING.test(way[0]) && i === 0 && taken()) return { text, deep: true };
  }
  return null;
}

const AT = "(?:\\d{1,2}(?:[:. ]\\d{2})?(?: ?(?:[ap]\\.?m\\.?|o'clock))?|(?:half|quarter|ten|five|twenty) (?:past |to )?(?:\\d{1,2}|[a-z]+)|noon|midnight)";
const TWO = new RegExp(`^(?:(?:please )?(?:set|make|give me|put|i need|i want|create)(?: me)? (?:(?:an|two|2|a couple of|some|my) )?alarms?(?: (?:for|at)|,)?|wake me(?: up)? at) (${AT})(?:,? and (?:then )?|, )(?:(?:set )?(?:an(?:other)?|a second|one)(?: (?:alarm|one))? (?:for|at) |again at |(?:for|at) )?(${AT})((?: (?:tomorrow|today|tonight|every (?:day|morning|weekday|week|\\w+day)|on \\w+days?|in the morning))*)$`, 'i');

/** Two alarms in one sentence: "set two alarms, 7 and 7:15", "wake me at 7 and again at 7:15 tomorrow". */
function alarms(text) {
  const m = TWO.exec(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''));
  if (!m) return null;
  const half = /[ap]\.?m\.?$/i, late = half.exec(m[2])?.[0], first = late && /^\d/.test(m[1]) && !half.test(m[1]) ? `${m[1]} ${late}` : m[1];
  return [first, m[2]].map((at) => `set an alarm for ${at}${m[3]}`);
}

module.exports = { halves, alarms };
