'use strict';
// Two wishes in one sentence, of which somebody here would hear only one: "Open Word and set a timer for 20 minutes",
// "What's on my calendar tomorrow, and find my latest PDF". Each half goes to whoever understands it, and what one
// of them leaves over goes to the model. What may belong to the first half stays with it: "remind me to call Mum and
// close Chrome", "note: buy milk and open the parcel".
const FREE = /\b(?:remind|reminder|notes?|sa(?:y|ys|ying)|lists?|to-?do|remember|write|type|tell|when(?:ever)?|every|if|as)\b/i; // goes on in their own words
const ASKING = /^(?:please |also )*(?:what|how|who|when|where|which|any|show me|read me)\b/i;
const CLOCKS = /\b(?:timer|stopwatch|countdown|pomodoro|alarm)\b/i;
const ANOTHER = /^(?:please |just |also )*(?:open|close|play|find|search|write|send|e-?mail|reply|go to|put|create|draw|check|read|look up|summari[sz]e|print|move|book|order|make) \S/i;
const HANGS_ON = /\b(?:it|that|this|them|these|those|one|both|at the end|when|after|timer|stopwatch|alarm|sound|on (?:the|my) screen)\b/i;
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

module.exports = { halves };
