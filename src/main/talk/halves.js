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

const AT = "(?:\\d{1,2}(?:[:. ]\\d{2})?(?: ?(?:[ap]\\.?m\\.?|o'clock))?|(?:half|quarter|ten|five|twenty) (?:past |to )?(?:\\d{1,2}|[a-z]+)|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:fifteen|twenty|thirty|forty|forty-five|o'clock))?|noon|midnight)";
const DAYS = "(?:tomorrow|today|tonight|every (?:day|morning|weekday|week|\\w+day)|(?:on )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekdays|weekends)|in the (?:morning|afternoon|evening)|(?:this|tomorrow) (?:morning|afternoon|evening))";
const ALARMS = /^(?:(?:please )?(?:(?:set|make|give me|put(?: on)?|i need|i want|create|add)(?: me)? )?(?:(?:an|one|two|three|2|3|a couple of|a few|some|my) )?alarms?(?: clocks?)?(?: on)?(?: (?:for|at)|,|:)?|wake me(?: up)?(?: at)?|get me up(?: at)?) (?:(?:one|the first)(?: one)? (?:for|at) )?/i;
const NEXT = /^(?:,|,? and|,? then|,? plus|,? and then)(?: then)? (?:(?:set )?(?:an(?:other)?|a (?:second|third)|one|the (?:second|other|next|last))(?: (?:alarm|one))? (?:for|at) |again at |(?:for|at) )?/i;
const WHEN_AT = new RegExp(`^(${AT})((?: ${DAYS})*)(?=$|,| and | then | plus )`, 'i');
/** Why there are two: “in case I sleep through the first”. It changes nothing about either. */
const JUST_IN_CASE = /,? (?:(?:just )?in case|so (?:that )?i|because|as i|since i|cause)\b.*$/i;

/** Several alarms in one sentence: "set two alarms, 7 and 7:15", "wake me at 7 and again at 7:15 tomorrow", "alarm for 7 tomorrow and another for 8 on Thursday". */
function alarms(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(JUST_IN_CASE, '').replace(/,? please$/i, ''), lead = ALARMS.exec(t);
  if (!lead) return null;
  const all = [];
  for (let rest = t.slice(lead[0].length); ;) {
    const m = WHEN_AT.exec(rest);
    if (!m) return null;
    all.push({ at: m[1], day: m[2] });
    rest = rest.slice(m[0].length);
    if (!rest) break;
    const on = NEXT.exec(rest);
    if (!on) return null;
    rest = rest.slice(on[0].length);
  }
  const counted = /\b(two|2|three|3)\b(?=.*\balarm)/i.exec(lead[0]), wanted = counted ? (/^(?:two|2)$/i.test(counted[1]) ? 2 : 3) : 0;
  if (all.length < 2 || all.length > 6 || (wanted && wanted !== all.length)) return null;
  // “6, 6:15 and half past” needs somebody who knows which hour the half belongs to.
  if (all.some((x) => /^(?:half|quarter|ten|five|twenty) (?:past|to)?$/i.test(x.at.trim()))) return null;
  // The day and the half of the day that are said once, at the end, are meant for each; a day with each is its own.
  const half = /[ap]\.?m\.?$/i, { at: last, day } = all.at(-1), late = half.exec(last)?.[0], own = all.slice(0, -1).some((x) => x.day);
  return all.map((x) => `set an alarm for ${late && /^\d/.test(x.at) && !half.test(x.at) ? `${x.at} ${late}` : x.at}${x.day || (own ? '' : day)}`);
}

module.exports = { halves, alarms };
