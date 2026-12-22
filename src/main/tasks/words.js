'use strict';
// How Bob talks about tasks, and what he makes of the words of a request.
const { whenText, inline, repeats, cap, list, spanText } = require('./when');

// Things Bob can do on a PC, and things only a person can.
const DOES = 'open|launch|start|close|quit|check|read|summari[sz]e|play|pause|mute|unmute|search|google|look up|look for|look at|find|show|list|draft|write|update|refresh|reload|download|upload|copy|paste|move|rename|sort|sort out|organi[sz]e|clean up|tidy(?: up)?|back up|backup|export|import|convert|run|post|send|reply|answer|forward|email|message|text|take a screenshot|screenshot|add|put|enter|fill(?: in| out)?|log|record|track|compare|create|make|generate|print|translate|turn|switch|lock|shut down|restart|go to|visit|browse|book|order|tell me|give me|collect|gather|get me|get the|scan|monitor|watch|archive|unsubscribe|delete|clear|empty|remove|save|scrape|calculate|work out|review|proofread|prepare|set up|type|go through|see if|see whether|join|submit|publish|share|sync';
const HUMAN = 'buy|call|ring|phone|pick up|collect|drop off|pay|go|walk|take|clean|wash|water|feed|visit|meet|ask|tell|finish|study|exercise|stretch|drink|eat|cook|bake|sleep|wake up|get|bring|return|fix|repair|book|renew|cancel|schedule|plan|think|learn|practi[sc]e|call back|mail|sign|charge|stand|sit|breathe|rest|leave|turn|do|prepare|pack|order|find|check|talk|speak|thank|wish|congratulate|remind|move|change|replace|empty|vacuum|mow|iron|fold|hang|make|give|put|use|try|look|work|write|read|send|email|text|message|submit|start|stop|start on|review|register|apply|vote|invite|celebrate|look into|follow up|reply|respond|hand in|train|run|jog|swim|shower|brush|floss|shave|meditate|pray|play|watch|listen|open|close|lock|print|download|install|update|back up|sell|donate|deposit|withdraw|transfer|save|join|attend|confirm|reschedule|catch|set|say|order|smile|relax|be|have|keep|let|see|grab|clear|sort|organi[sz]e|tidy|dust|sweep|mop|polish|paint|build|draw|sew|knit|plant|weed|rake|shovel|defrost|marinate|preheat|mix|stir|chop|slice';
const canDo = (text) => new RegExp(`^(?:${DOES})\\b`, 'i').test(text);
const isVerb = (text) => new RegExp(`^(?:${DOES}|${HUMAN})\\b`, 'i').test(text);
// "Watch the kids", "open the shutters", "send flowers": words that only seem to be for Bob.
const canOnlySeem = /^(?:watch|get|find|move|take|make|put|turn|switch|start|clean|sort|collect|order|book|open|close|lock|run|text|prepare|add|join|print|read|play|write|answer|return|empty|clear|share|save|give) (?:the |my |some |a |an |up |out |off |on )*(?:kids?|children|baby|dog|cat|car|shutters?|curtains?|windows? in|garage|front door|back door|door|gate|oven|heating|boiler|lights?|laundry|dishwasher|dishes|washing machine|washing|trash|garbage|bins?|rubbish|recycling|plants?|garden|lawn|fridge|freezer|dinner|lunch|breakfast|coffee|tea|soup|medicine|pills?|medication|vitamins?|milk|water|bread|eggs?|groceries|flowers|gift|present|cake|keys|wallet|shoes|doctor|dentist|haircut|passport|table|bed|bath|shower|errands?|marathon|mile|piano|guitar|violin|football|tennis|parcel|package|letters? in|stairs|room|kitchen|bathroom|house|flat|apartment)\b/i;

/** Would Bob do this himself, or is it something for the person? */
const forBob = (text) => canDo(text) && !canOnlySeem.test(text);

const IRREGULAR = { goes: 'go', does: 'do', has: 'have', is: 'be', tells: 'tell', gives: 'give' };
const base = (w) => IRREGULAR[w.toLowerCase()] || (/ies$/i.test(w) ? w.replace(/ies$/i, 'y') : /(?:ch|sh|ss|x|zz)es$/i.test(w) ? w.slice(0, -2) : w.replace(/s$/i, ''));
/** "opens my budget and adds the sales" to "open my budget and add the sales" */
function commanding(text) {
  const said = (verb) => (isVerb(base(verb)) && !/(?:ss|us)$/i.test(verb) ? base(verb) : verb);
  // After "and" a word may also be a thing: "reads my news and emails".
  return text.replace(/^[a-z]+s\b/i, said).replace(/(,? (?:and then|and|then|or) |, )([a-z]+s)(?= (?:the|my|me|an?|all|any|it|them|what\w*|every|each|that|to|up|out|new|yesterday|today|tomorrow|both|some|if|for)\b)/gi, (_, join, verb) => join + said(verb));
}

const FLIP = { my: 'your', mine: 'yours', me: 'you', i: 'you', "i'm": 'you’re', "i've": 'you’ve', "i'll": 'you’ll', "i'd": 'you’d', myself: 'yourself', am: 'are', your: 'my', yours: 'mine', our: 'your', we: 'you', us: 'you' };
/** From the user's side to Bob's: "check my email" to "check your email". */
const yours = (text) => text.replace(/[‘’]/g, "'").replace(/\b(?:i'm|i've|i'll|i'd|my|mine|me|i|myself|am|yours?|our|we|us)\b/gi, (w) => FLIP[w.toLowerCase()] || w).replace(/'/g, '’');

const ACRONYM = /^(?:[A-Z]{2,}|I\b|I')/;
/** For the middle of a sentence. Names keep their capital: "Dentist" loses it, "Sam's party" does not. */
const lower = (title) => (ACRONYM.test(title) || !(isVerb(title) || /^(?:The|A|An|My|Your|Our|Some|All)\b/.test(title)) ? title : title.charAt(0).toLowerCase() + title.slice(1));

/** A short title for the card. */
function titleOf(text) {
  const t = text.trim().replace(/^["“'‘]+|["”'’.,!?;:\s]+$/g, '').replace(/\s+/g, ' ');
  if (t.length <= 72) return cap(t);
  const cut = t.slice(0, 70);
  return cap(`${cut.slice(0, Math.max(40, cut.lastIndexOf(' '))).replace(/[\s,]+$/, '')}…`);
}

const short = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const isAlarm = (t) => /^(?:alarm|wake up)$/i.test(t.title);

/** "to call Sam", "about the dentist" */
const about = (title) => (isVerb(title) ? `to ${yours(lower(title))}` : `about ${yours(lower(title)).replace(/^(?=[a-z])/, '')}`);

/** When it is time. */
function timeFor(t) {
  if (t.when?.type === 'timer') return `Time’s up. ${/^timer$/i.test(t.title) ? `Your ${spanText(t.when.ms).replace(/(\d+) (\w+?)s?\b(?=$| and|,)/g, '$1-$2')} timer is done` : `Your ${lower(t.title).replace(/^(?:the|my|your) /i, '').toLowerCase()} is done`}.`;
  if (/^alarm$/i.test(t.title)) return 'This is your alarm.';
  if (/^wake up$/i.test(t.title)) return 'Time to wake up!';
  if (t.prompt || isVerb(t.title)) return isVerb(t.title) ? `Time to ${yours(lower(t.title))}.` : `Time for your ${yours(lower(t.title)).replace(/^(?:the|your|a|an) /i, '')}.`;
  return `Here’s your reminder: ${yours(lower(t.title))}.`;
}

/** What Bob says when he has saved something. */
function saved(t, { now, h12, guessed = false, ask = false }) {
  const when = inline(whenText(t.when, { now, h12, long: true }));
  if (ask) return `Added. When should I remind you?`;
  if (!t.when) return t.prompt ? `Saved. Say “run it” or press play and I’ll ${short(yours(lower(t.title)), 70)}.` : `Added “${short(t.title, 50)}” to your list.`;
  const other = guessed ? ' Tell me if you’d like another time.' : '';
  if (isAlarm(t)) return `Alarm set for ${when.replace(/^on /, '')}.${other}`;
  if (!t.prompt) return `I’ll remind you ${when} ${about(short(t.title, 70))}.${other}`;
  const often = t.when.type === 'every' && t.when.ms < 30 * 60e3 ? ' Each run costs a little, so switch it off when you’re done.' : '';
  const todo = isVerb(t.title) ? `I’ll ${short(yours(lower(t.title)), 70)}` : `I’ll run “${short(t.title, 50)}”`;
  return repeats(t.when) ? `${cap(when)}, ${todo}.${other}${often}` : `${todo} ${when}.${other}`;
}

module.exports = { forBob, canDo, isVerb, commanding, yours, lower, titleOf, timeFor, saved, short, isAlarm, list };
