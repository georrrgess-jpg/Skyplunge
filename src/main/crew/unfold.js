'use strict';
// People leave out what the other one can fill in: "write a poem about rain and one about trains", "three posters: one for the
// bake sale, one for the car wash", "I need a packing list, the weather there and a message to Tom", "make a cover for each". Here
// each of these gets its own verb and its own thing again, before ./wishes.js and ./made.js look where one ends and the next
// begins. Only what was said is repeated; where the count or the words do not fit, the sentence stays as it was.
const { unquoted } = require('./clauses');

const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, both: 2 };
const MAKING = '(?:make|write|create|design|draw|draft|compose|build|model|generate|prepare|produce|do|print|record|render|find|look for|search for|get|book)';
const START = `(?:^|(?<=[,;.:!?] |[,;.:!?] and | and | then |, also | also ))(?:(?:please|can you|could you|now|also|then) )*`;
const ABOUT = '(?:about|for|to|on|of|with|in|from|at|near|under|by|that|which|as)';
const SPLIT = /\s*,\s*(?:and\s+|then\s+)*|\s+and\s+(?:then\s+)?/i;
const singular = (n) => n.replace(/(\S+)$/, (w) => (/(?:ss|us|is)$/i.test(w) ? w : w.replace(/ies$/i, 'y').replace(/(?<=(?:sh|ch|x|ss))es$/i, '').replace(/s$/i, '')));
const an = (n) => `${/^(?:[aeio]|u(?!ni|se|sb))/i.test(n) ? 'an' : 'a'} ${n}`;

/** "Make three posters: one for A, one for B and one for C". */
const COUNTED = new RegExp(`(${START})(${MAKING}(?: me| us)?) (two|three|four|five|six|\\d|some|a few|both|separate|different)? ?(?:(?:different|separate|new) )?((?:[\\p{L}\\d-]+ ){0,3}?[\\p{L}\\d-]+s)\\s*[:,;(-]+\\s*((?:an?|one|the first(?: one)?) ${ABOUT} .+)$`, 'iu');
const ONE = new RegExp(`^(?:an?|one|another(?: one)?|a second(?: one)?|a third(?: one)?|the (?:first|second|third|fourth|last|other)(?: one)?)(?: is)? (?=${ABOUT}\\b)`, 'i');
function counted(text) {
  const m = COUNTED.exec(text);
  if (!m) return text;
  const [, lead, verb, many, things, list] = m, rows = [], tail = [];
  for (const piece of list.replace(/\)/g, ' ').split(new RegExp(`(?:${SPLIT.source})(?=(?:one|another|a second|a third|the (?:second|third|fourth|last|other))(?: one)? ${ABOUT}\\b|${MAKING} )`, 'i'))) (ONE.test(piece) && !tail.length ? rows : tail).push(piece.trim());
  if (rows.length < 2 || (many && NUMBERS[many.toLowerCase()] && NUMBERS[many.toLowerCase()] !== rows.length) || (Number(many) && Number(many) !== rows.length)) return text;
  return `${text.slice(0, m.index)}${lead}${[...rows.map((r) => `${verb} ${an(singular(things))} ${r.replace(ONE, '')}`), ...tail].join(', ')}`;
}

/** "Write a letter to grandpa and one to grandma": the second is a letter, too. */
const FIRST = new RegExp(`${START}(${MAKING}(?: me| us)?) (?:an?|the|my|our|two|three|four|five|\\d+) ((?:(?!${ABOUT}\\b)[\\p{L}\\d'-]+ ){0,3}?(?!${ABOUT}\\b)[\\p{L}\\d'-]+) ${ABOUT}\\b`, 'giu');
const ANOTHER = new RegExp(`(,\\s*(?:and\\s+)?(?:then\\s+)?|\\s+and\\s+(?:then\\s+|also\\s+)?)(one|another(?: one)?|a second(?: one)?|two|three|four|five) (?=${ABOUT}\\b)`, 'gi');
function elliptic(text) {
  let last = 0, out = '';
  for (const m of text.matchAll(ANOTHER)) {
    const before = text.slice(0, m.index), said = [...before.matchAll(FIRST)].at(-1);
    // "A hotel with a pool and one with a gym", but not "a plan that has one for each".
    if (!said || /^(?:find|look for|search for|get|book|print)/i.test(said[1]) || new RegExp(`(?:${SPLIT.source})(?:${MAKING}) `, 'i').test(before.slice(said.index + said[0].length))) continue;
    const several = NUMBERS[m[2].toLowerCase()], rest = text.slice(m.index + m[0].length), mine = rest.split(SPLIT)[0];
    // "An email to my landlord about the leak, one to the plumber": about the leak as well.
    const about = !/^about\b|\babout\b/i.test(mine) && /\b(?:to|for) [^,]*?( about .+)$/i.exec(before.slice(said.index).split(/\s*,\s*/)[0])?.[1];
    out += `${text.slice(last, m.index)}${m[1]}${said[1]} ${several ? `${m[2]} ${singular(said[2])}s` : an(singular(said[2]))} ${about ? mine + about : ''}`;
    last = m.index + m[0].length + (about ? mine.length : 0);
  }
  return last ? out + text.slice(last) : text;
}

// Things that are asked for by their names alone, and what is done to get one.
const WRITTEN = /^(?:an?|the|my|some|two|three|\d) (?:(?!(?:of|for|about|on|with|to|from|in)\b)[\p{L}\d'-]+ ){0,4}?(?:lists?|messages?|notes?|letters?|e-?mails?|texts?|poems?|stor(?:y|ies)|speech(?:es)?|essays?|plans?|recipes?|schedules?|agendas?|scripts?|captions?|descriptions?|summar(?:y|ies)|names?|ideas?|slogans?|invitation text|toasts?|bios?|posts?|versions?)(?= |$)/iu;
const LOOKED = /^(?:the|a|some|my) (?:(?!(?:of|for|about|on|with|to|from|in)\b)[\p{L}\d'-]+ ){0,3}?(?:weather|forecast|prices?|scores?|news|opening hours|hours|address|phone number|rules|directions|times?|results|exchange rate|population|date|cost|restaurants?|hotels?|flights?|trains?|gifts?|videos?|tickets?)(?= |$)/iu;
const VERBS = new RegExp(`^(?:${MAKING}|look|check|compare|research|translate|summari[sz]e|remind|set|tell|send|put|add|save|open|play|turn|sort|rename|zip|tidy|clean|email|text|call|order|buy|explain|show|give|start|come up|think of|work out|figure out|plan|what|who|when|where|how) `, 'i');
const LISTED = /^((?:(?:please|ok(?:ay)?|so|hey|bob)[, ]+)*)(?:i(?:'d| would)? (?:need|want|like)(?: you to (?:do|make|get))?|(?:can|could) (?:i|you) (?:get|have|give me)|give me|get me|bring me)(?: (?:two|three|four|five|six|a few|several|some|these|the following|\d)(?: \w+)? (?:things|items|jobs|tasks|favou?rs))?(?: (?:please|for (?:me|tomorrow|today)))?\s*[:,-]?\s+(?=(?:an?|the|my|some|two|three)\b)/i;
const wantsTool = (p) => !!require('./plan').maker?.part?.(p);
/** "A packing list for Iceland, the weather there and a message to Tom". @returns the clauses with their verbs, or null when one of them has no plain one */
function verbs(list, given) {
  const out = [];
  for (const p of list) {
    if (VERBS.test(p)) out.push(p);
    else if (wantsTool(`make ${p}`)) out.push(`make ${p}`);
    else if (/^an? .*\b(?:with|from|using|of) (?:it|them|both|the [\w-]+)$/i.test(p) && !WRITTEN.test(p)) out.push(`make ${p}`); // "a short video with the logo"
    else if (LOOKED.test(p)) out.push(`${/^the\b/i.test(p) ? 'look up' : 'find'} ${p}`);
    else if (WRITTEN.test(p)) out.push(`write ${p}`);
    else if (given && out.length) out[out.length - 1] += `, ${p}`; // "a list of milk, bread and pears"
    else return null;
  }
  return out;
}
const ITEMS = /\s*,\s*(?:and\s+(?:also\s+)?|then\s+)*|\s+and\s+(?:also\s+|then\s+)?(?=(?:an?|the|my|some|two|three)\b)|\s+and\s+(?=\S+ (?:it|them|both|all|me|my|the|an?)\b)/i;
function listed(text) {
  const m = LISTED.exec(text);
  if (!m) return text;
  const list = text.slice(m[0].length).split(ITEMS).map((p) => p.trim()).filter(Boolean);
  if (list.length < 2 || list.filter((p) => !VERBS.test(p)).length < 2) return text;
  const all = verbs(list);
  return all ? all.join(', ') : text;
}

/** "Write a poem about my cat, a short bio of me as a poet", "find a train to Ottawa, the opening hours of the museum": what stands there without a verb has the same one. */
const SAME = new RegExp(`(${START}(?:write|draft|compose|find|look up|check|get)(?: me| us)? (?:(?!${VERBS.source.slice(1)})[^,;:.])*? (?:about|for|of|to|on|in|from) [^,;:.]*?)((?:,| and |, and )[^;:.]*)$`, 'i'), GOES = /^(?:an?|the) [^,]*? (?:about|for|of|to|in|at|near|with|that|which) \S/i;
function same(text) {
  const m = SAME.exec(text);
  if (!m) return text;
  const looks = /(?:find|look up|check|get)(?: me| us)? (?!.*(?:^|[ ,])(?:write|draft|compose) )/i.test(m[1]), one = looks && /\bfind(?: me| us)? /i.test(m[1]) && !/\b(?:with|without|between|like|that|which|has|have)\b/i.test(m[1]);
  // Nothing but things to be found, all said alike, is taken apart where that is known, see eachSought in ./wishes.js.
  const items = m[2].split(/, and |, | and /).filter(Boolean);
  if (looks && items.length > 1 && items.every((p) => /^(?:an?|some|two|three) /i.test(p))) return text;
  const fits = (p) => GOES.test(p) && (/^an? /i.test(p) && looks ? one : (looks ? LOOKED : WRITTEN).test(p)), verb = (p) => (!looks ? 'write' : /^an? /i.test(p) ? 'find' : 'look up');
  return m[1] === undefined ? text : text.slice(0, m.index) + m[1] + m[2].replace(/(, and |, | and )(?=(?:an?|the) )([^,]*?)(?=,| and |$)/gi, (all, joint, p) => (fits(p) ? `${joint}${verb(p)} ${p}` : all));
}

/** "…, and make a cover picture for each", after two or more of the same kind: one for each of them. */
const EACH = new RegExp(`(,\\s*(?:and\\s+)?(?:then\\s+)?|\\s+and\\s+(?:then\\s+)?)(${MAKING}(?: me| us)? (?:an? )?[^,.;]{2,60}?) (for|of|about|from|on) (?:each|every one|both)(?: (?:one|of (?:them|these|those|the (?:two|three))))?(?: separately)?$`, 'i');
const MADE = new RegExp(`^(?:please )?${MAKING}(?: me| us)? (?:an?|the|my|one) ((?:(?!${ABOUT}\\b)[\\p{L}\\d'-]+ ){0,3}?(?!${ABOUT}\\b)[\\p{L}\\d'-]+)( ${ABOUT}\\b [^,;]+)$`, 'iu');
function each(text) {
  const m = EACH.exec(text);
  if (!m || /\bboth\b/i.test(m[0].slice(m[1].length + m[2].length))) return text; // one text "for both" may be one text
  const before = text.slice(0, m.index).split(new RegExp(`(?:${SPLIT.source})(?=${MAKING} )`, 'i')).map((p) => MADE.exec(p.trim()));
  if (before.length < 2 || before.some((b) => !b) || new Set(before.map((b) => b[1].split(' ').at(-1).toLowerCase())).size > 1) return text;
  return `${text.slice(0, m.index)}${before.map((b) => `, ${m[2]} ${m[3]} the ${b[1]}${b[2]}`).join('')}`;
}

/** "Model a chair and a table in Blender … for both": two things, when it is said that they are two. "A tree and a rock in Blender" are a scene. */
const PAIR = new RegExp(`(${START})((?:make|build|create|design|model|render)(?: me| us)?) (an? (?:(?!and\\b)[\\p{L}\\d'-]+ ){0,4}?(?!and\\b)[\\p{L}\\d'-]+)((?:, an? (?:[\\p{L}\\d'-]+ ?){1,4}?)*),? and (an? (?:(?!${ABOUT}\\b)[\\p{L}\\d'-]+ ){0,3}?(?!${ABOUT}\\b)[\\p{L}\\d'-]+)( (?:in|with|using) (?:blender|tinkercad|openscad|3d))?(?=,| and | then |$)`, 'iu');
function pairs(text) {
  const m = PAIR.exec(text), rest = m && text.slice(m.index + m[0].length);
  if (!m || !m[6] || !/\b(?:for|of|about|with|to) (?:both|each|all (?:two|three|four|of them))\b|\b(?:both|each) (?:of them|one)\b/i.test(rest)) return text;
  return `${text.slice(0, m.index)}${m[1]}${[m[3], ...m[4].split(/,\s*/).filter(Boolean), m[5]].map((x) => `${m[2]} ${x}${m[6]}`).join(', ')}${rest}`;
}

/** "Start on my essay", "do my homework plan": what gets written. The other tools know their own things, see ./made.js. */
const BEGIN = /(^|, (?:and )?| and |; |\. )((?:please |also |then )*)(?:(?:start|begin|get started|get going|work)(?:ing)? (?:working )?(?:on|with)|do) (?=(?:an?|my|our|the|some) (?:(?!(?:of|for|about|on|with|in|and)\b)[\w'-]+ ){0,4}?(?:essay|article|story|poem|letter|summary|speech|blog post|script|paper|introduction|(?:study|lesson|meal|workout|training|homework|project|marketing|business|travel) plan|schedule)\b)/gi;

/** "A timer for twelve minutes for the eggs and another one for forty for the bread": two timers, and the second in minutes as well. */
const TIMERS = /\b((?:set|start|make|put on)(?: me)? (?:a |an |the )?timer (?:for|of) )((?:(?!(?:and|for|another)\b)[\w.-]+ ){1,4}?)(minutes?|hours?|seconds?)\b((?: for (?:the |my )?[\w' -]{2,30}?)?),? and (?:then )?(?:another|a second|one)(?: one| timer)? (?:for|of) ((?:(?!(?:and|for|to)\b)[\w.-]+ ?){1,4}?)(?: (minutes?|hours?|seconds?))?(?=$|[,.;]| (?:for|and|then)\b)/i;
const timers = (t) => t.replace(TIMERS, (_, lead, n, unit, what, m, own) => `${lead}${n}${unit}${what}, and ${lead.charAt(0).toLowerCase()}${lead.slice(1)}${m.trim()}${own ? ` ${own}` : /\b(?:hour|minute|second)s?$/i.test(m.trim()) ? '' : ` ${unit}`}`);
/** "Make a poster and, when that's done, print it", "write the card, oh and how long is it until Easter": where the next one begins, in the words that everybody here knows. */
const DONE = /(?:\s*[,.;]\s*(?:and,? )?|,? and,? )(?:when|once|as soon as|after) (?:that|this|it|you|they|those)(?:'s|'re|'ve| is| are| have)? (?:all )?(?:done|finished|ready|there|through)(?: with (?:that|it|them))?, (?=\w)/gi;
/** The same without the comma behind it, where an order follows. */
const DONE_TOO = new RegExp(`(?:\\s*[,.;]\\s*(?:and,? )?|,? and,? )(?:when|once|as soon as|after) (?:that|this|it|they|those)(?:'s|'re| is| are) (?:all )?(?:done|finished|ready|made|complete),? (?=(?:then )?(?:${MAKING}|open|e-?mail|mail|send|post|share|upload|save|put|add|show me|read|play|copy|move|attach|translate|convert|export|give|set|use) )`, 'gi');
/** What goes on for a while by itself. "Set a timer, and when it's done, turn off the music" is for later, and who does one thing after the other would do it now. */
const LASTS = /\b(?:timers?|alarms?|countdown|stopwatch|pomodoro|(?:play|listen to|watch|put on|start)\b.*\b(?:song|track|album|music|video|film|movie|episode|podcast|playlist|radio|this|that|it)|play|download\w*|upload\w*|install\w*|updat(?:e|ing)|back ?up|defrag\w*)\b/i;
const WHEN_OVER = /\b(?:when|once|as soon as|after) (?:that|this|it|they|those|the (?:[\w'-]+ ){0,2}[\w'-]+)(?:'s|'re| is| are| has| have)? (?:all )?(?:been )?(?:done|finish(?:ed|es)?|over|through|up|complete[ds]?|ends?|ended|r[iu]ngs?|goes off)\b/i;
/** Whether something in here waits for what takes its time and tells nobody when it is over. */
const whenOver = (text) => { const t = String(text).replace(/[’]/g, "'"), m = WHEN_OVER.exec(t); return !!m && (LASTS.test(t.slice(0, m.index)) || (!m.index && LASTS.test(t))); };
const onward = (re) => (t) => t.replace(re, (all, at) => (LASTS.test(t.slice(0, at).split(/[.;]\s/).at(-1)) ? all : ', then '));
const MEANTIME = /(?:\s*,\s*(?:and,? )?|,? and,? )(?:while you(?:'re| are)? do(?:ing)? (?:that|this|it)|in the meantime|meanwhile), (?=\w)/gi;
/** "A poster for a garage sale, text Saturday 10 to 4": what stands on it, and no message to Saturday. */
const WRITTEN_ON = /(\b(?:make|create|design|draw|build)(?: me| us)? (?:an?|the|my|our) [^,.;]*?\b(?:poster|flyer|leaflet|sign|banner|card|label|logo|invitation|sticker|ticket|menu)\b[^,.;]*), (?:the )?text:? (?=(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d|\d|['"“])/i;
const joints = (t, mark = '; ') => onward(DONE_TOO)(onward(DONE)(t.replace(/[’]/g, "'").replace(WRITTEN_ON, '$1 with the text '))).replace(MEANTIME, ', and ').replace(/[,.;]\s*(?:(?:oh|ah|um+|uh+|ooh)[, ]+(?:and (?:also )?|also )|(?:(?:oh|and|but)[, ]+)*by the way,? )(?=\S)/gi, mark);
/** Only what makes two sentences of it: for who reads a wish before the crew does. What is in quotes stays as it was said. */
const QUOTED = /((?<=^|\s)['‘"“][^'‘"“”]+['’"”](?=[\s,.;!?]|$))/;
/** "Delete 'buy stamps' from my list": typed in quotes, and called so without them. */
const ENTRY = /^((?:please )?(?:delete|remove|take off|tick off|check off|cross off|take) )['‘"“]([^'‘"“”]{2,60})['’"”]((?: (?:from|off|on) (?:my|the) (?:[\w-]+ )?list)[.!\s]*)$/i;
const inFull = (text) => {
  const said = String(text), full = said.replace(ENTRY, '$1$2$3').split(QUOTED).map((p, i) => (i % 2 ? p : timers(joints(p, (m) => (/by the way/i.test(m) ? '; ' : '; also '))))).join(''); // the "also" stays: by it talk/wishes.js knows that this is no part of what is to be remembered
  return full === said.replace(/’/g, "'") ? said : full;
};
/** @returns the sentence with every part said in full, or as it was */
function unfold(text) {
  const said = String(text);
  if (said.length > 1200 || unquoted(said) !== said) return said; // what is to be written down stays as it stands
  if (!/,| and |:/i.test(said)) return said;
  let t = said.trim().replace(/[.!?\s]+$/, '');
  const was = t;
  // "..., all at once if you can": how they are to be done, and that is how he does them anyway.
  t = t.replace(/[.,;]\s+(?:and )?(?:(?:do |run )?(?:(?:it|them) )?all )?(?:at once|at the same time|in parallel|together)(?: if (?:you can|that's possible|possible))?$/i, '');
  // "One, find a hotel in Rome. Two, write a poem": the numbers are none of it.
  if (/(?:^|[.;!:]\s+)one[,:]\s/i.test(t) && /[.;!,]\s+(?:and )?two[,:]\s/i.test(t)) t = t.replace(/(^|[.;!:,]\s+(?:and )?)(?:one|two|three|four|five|six)[,:]\s+(?=\p{L})/giu, '$1');
  t = listed(t.replace(BEGIN, '$1$2write '));
  t = pairs(same(elliptic(counted(timers(joints(t))))));
  t = each(t);
  return t === was ? said : t;
}

module.exports = { unfold, inFull, whenOver };
