'use strict';
// What is in a sentence with several things to do, by its words alone: where one ends and the next begins, where each can be
// done, and which goes on from which. "Find a hotel in Rome, write to Sam which one it is, and remind me at five to book it"
// is a search, a letter that waits for it, and a reminder of "the hotel in Rome". Nothing is guessed: where the words leave
// a doubt, `sure` is false, and whoever asked takes a closer look.
const { ORDER } = require('../jobs');
const { clauses, unquoted } = require('./clauses');
const planner = require('./plan');
const { kindOf, HERE, ONLINE, KNOWN, MOST } = planner;
const { unfold } = require('./unfold');
const { VERB: ANY_VERB } = require('../sense/verbs');
const { opening, placed } = require('./opening');
const { checked, pointsAt, stepThere, readsThere } = require('./at-hand');
const { deed, meant } = require('./on-paper');
const conditions = require('./conditions');
const { asOrder, switchesOff, last } = require('./last');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[ \t]+/g, ' ').replace(/[.!?\s]+$/, '');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const HI = '(?:(?:ok(?:ay)?|hey|oh|so|and|now|alright|all right|great|cool|bob|please|um|uh|actually)[, ]+)*';
const POLITE = /^(?:(?:please|can you|could you|would you|will you|go ahead and|just|also|then|and|maybe|i(?:'d| would) like you to|i (?:want|need) you to|you can|quickly|you should)[, ]+)+/i;
const DOING = "(?:(?:do(?:ing)?|work(?:ing)?|at|on|busy|finish(?:ing)?|wait(?:ing)?)(?: (?:with|on|for))?(?: (?:that|this|it|the (?:rest|other|first)(?: one)?))?)";
const WHILE = `(?:while|as) (?:you(?:'re| are)? ${DOING}|(?:that|this|it)(?:'s| is)? (?:run(?:s|ning)|go(?:es|ing)(?: on)?|load(?:s|ing)|happen(?:s|ing)))`;
const PARALLEL = `(?:${WHILE}|meanwhile|in the meantime|in the meanwhile|at the same time|in parallel|simultaneously|separately)`;
const APART = `(?:${PARALLEL}|on the side|in the background|on another note|(?:one more|another|a different|a separate) (?:thing|job|task)|something else)`;
const STRONG = [new RegExp(`^${HI}(?:also[, ]+)?${APART}[,:]? +${HI}(?:also[, ]+)?(.+)$`, 'i'), new RegExp(`^${HI}(.+?),? (?:in the background|in the meantime|meanwhile|on the side|separately|while you(?:'re| are)? (?:work(?:ing)?|busy|do(?:ing)? (?:that|this|it)))(?: please)?$`, 'i')];
const WEAK = [/^(?:(?:ok(?:ay)?|oh|so|bob|please)[, ]+)*(?:(?:and|oh and|can you|could you)[, ]+)*(?:also|plus|by the way|btw|additionally|besides that)[, ]+(.+)$/i, /^(?:(?:ok(?:ay)?|oh|so|bob)[, ]+)*(.+?),? (?:too|as well|also|while you(?:'re| are) at it)$/i, /^(?:(?:can|could|would) you |please )also (.+)$/i, /^(?:oh |ok(?:ay)? |bob[, ]+)*and[, ]+(.+)$/i];

/** How it is said: 'strong' for "while you do that", 'weak' for "also", '' for nothing of the kind. @returns { how, text } */
function marked(text) {
  const t = straight(text);
  if (/\bin the background$/i.test(t) && /^(?:what|who|where|when|why|which|how)\b|\bwith (?:an?|the|some|lots of|two|three|my|our|us)\b/i.test(t)) return { how: '', text: t };
  for (const [how, list] of [['strong', STRONG], ['weak', WEAK]]) {
    const m = list.map((re) => re.exec(t)).find(Boolean);
    if (m) return { how, text: m[1].replace(POLITE, '') };
  }
  return { how: '', text: t.replace(new RegExp(`^${HI}`, 'i'), '') };
}

// --- cutting -------------------------------------------------------------------------------------
const FEW = '(?:(?:a )?(?:few|couple(?: of)?)|some|two|three|four|five|six|several|these|the following|[2-6])';
const LEAD = new RegExp(`^(?:(?:i (?:want|need|would like|'d like) you to|can you|could you|please|i(?:'ve| have)(?: got)?|there are|here are|i need|do|handle|take care of|work on|get|help me with)[, ]+)*(?:me )?${FEW}(?: \\w+)? (?:things|jobs|tasks|favou?rs)(?: (?:for (?:me|you)|to do|done|at once|at the same time|please|in parallel))*\\s*[.:;,-]\\s*`, 'i');
const COUNTED = /^(?:(?:and|then)[, ]+)?(?:(?:one|two|three|four|five|six)(?=[,:]|\s+(?:is|would be)\s)(?:\s+(?:is|would be)(?: to)?)?|(?:first|second|third|fourth|fifth|last)(?:ly)?(?: of all)?|finally|(?:number|thing) (?:one|two|three|four|five|\d)|\d+[.)]|[-*•]|after that|next)[,:]?\s+/i;
const JOINT = /(\s*[;\n]\s*|(?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no|vs|etc)|\b\p{Lu})[.!?]\s+(?=\p{Lu})|\s*,\s*(?:(?:and|also|then|plus|as well as)\s+)*|\s+(?:and|plus)\s+(?:(?:also|then)\s+)*|\s+then\s+(?:also\s+)?)/iu;
const MAKES = /^(?:make|create|prepare|put together|give me|build|plan)(?: me)? (?:an?|the) (?:[\w-]+ )?(?:plan|itinerary|summary|comparison|overview|table|list|recommendation|budget|report|check-?list|agenda|outline|schedule|menu|quiz)\b/i;
/** What sums up all that was found before it, however it is asked for. */
const SUMS_UP = /^(?:write|draft|make|create|prepare|put together|give me|tell me)\b.*\b(?:recommendation|summary|overview|comparison|conclusion|itinerary|verdict)\b(?! of (?:the|my|our|his|her) )|^(?:tell me|give me|work out|figure out|calculate|add up) (?:the|what the) (?:(?:grand|overall|rough) )?(?:totals?|sum|average|difference|total (?:cost|price)|(?:costs?|prices?)(?: together| in total)?)(?: (?:is|comes to|would be))?$|^(?:write|draft|make|prepare)(?: me| us)? an? (?:(?:short|long|one[- ]page|brief|quick|small|detailed) )?(?:report|essay|article|briefing|paragraph|blog post)$/i;
// A list of what to pack or to do stands by itself, whatever was looked for before it.
const OWN_LIST = /\b(?:(?:packing|to-?do|guest|reading|wish|play) list|check-?list|agenda|quiz)\b/i;
/** Words that are an order only with what they are done to: "clear the table", and not "clear enough". */
const WORKS = /^(?:(?:dim|brighten|lower|raise|clear|block|stop|pick|throw (?:out|away)|toss|charge|import|store|note down|jot down|put on|quiz|water|clean up) (?:me\b|(?:the|my|our|all|an?|some|every|these|those|this|that|out)\b|\d|\p{Lu}|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half)\b)|throw (?:the|my|all|those|these) .+ (?:out|away)\b|(?:give me a|let me have a) (?:shout|call|hint|heads-?up|sign)\b)/u;
const begins = (p) => ORDER.test(p) || switchesOff(p) || MAKES.test(p) || /^(?:tell|show|let) (?:me|\p{Lu})/iu.test(p) || /^(?:plan|suggest|recommend|collect|gather|investigate|figure out|summari[sz]e|proofread|rename|zip|tidy|sort|come up with|think of|brainstorm|explain|translate|list|text|email)\b/i.test(p) || WORKS.test(p.charAt(0).toLowerCase() + p.slice(1));
/** "Who won last night, and also draft a message": a question that stands by itself is one of the things to do. */
const ASKED = /^(?:who|what|when|where|why|how (?:much|many|long|far|old|tall|big|do|does|did|is|are|can)|is|are|does|did|will|which)\b(?= \S+ \S)/i;
const TOGETHER = new RegExp(`^(?:and )?${PARALLEL}(?:[, ]+|$)`, 'i');

const A_FEW = '(?:an?|some|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2})';
const ANOTHER = new RegExp(`^${A_FEW} (?!(?:days?|weeks?|months?|nights?|hours?|minutes?|years?|people|persons?|adults?|children|kids|stars?|bed(?:room)?s?|rooms?|miles?|km|metres?|meters?|percent|bit|lot|few)\\b)[\\p{L}\\d]`, 'iu');
const SEEK = /^(?:find|look for|search for|get)(?: me| us)?(?= )/i;
/**
 * "Find a venue for 40 people in Montreal, a caterer and a DJ" is three searches, each quicker and surer than one for all.
 * What stands behind "with" or "near" belongs to the one thing: "a hotel with a pool, a gym and a bar".
 */
function eachSought(part) {
  const { text, more = [] } = part, verb = SEEK.exec(text)?.[0], first = text.slice(0, text.length - more.reduce((n, m) => n + m.joint.length + m.said.length, 0));
  // Two are only taken apart when it is said where both are: "a hotel in Lisbon and a car rental".
  const two = more.length === 1 && more[0].p.split(' ').length < 5 && /\b(?:in|near|around) \p{Lu}[\p{L}'-]+$/u.test(first);
  if (!verb || (more.length < 2 && !two) || !more.every((m) => ANOTHER.test(m.p)) || /\b(?:with|without|near|between|beside|like|including|includes|that|which|where|has|have|from)\b/i.test(first)) return [part];
  const noun = new RegExp(`^${A_FEW} ((?:[\\p{L}-]+ )*?[\\p{L}-]+)(?= (?:about|for|on|in|of|under|over|below|above|to)\\b|$)`, 'iu').exec(first.slice(verb.length).trim())?.[1], where = /\b(?:in|near|around) \p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*$/u.exec(first)?.[0];
  return [{ ...part, text: first, more: [] }, ...more.map(({ p }) => {
    // "Four about science": of what, was said the first time.
    const bare = new RegExp(`^(${A_FEW}) (?=(?:about|for|on|in|of|under|over|below|above)\\b)`, 'i').exec(p);
    return { text: `${verb} ${bare && noun ? `${bare[1]} ${noun} ${p.slice(bare[0].length)}` : p}${where && !/\b(?:in|near|around) \p{Lu}/u.test(p) ? ` ${where}` : ''}`, next: false, sought: true };
  })];
}
const EACH = /^(?:make|write|create|prepare|give me)(?: me)? (?:an?|the) ((?:[\w-]+ )?(?:report|summary|overview|page|profile)) (?:of|on|about|for) each(?: (?:one|of them))?$/i;
/** "Research solar panels, heat pumps and batteries, make a report of each": a report of each is a job of its own. */
function eachStudied(all) {
  return all.flatMap((part, i) => {
    const what = all[i + 1] && EACH.exec(all[i + 1].text)?.[1], said = /^(research|look into|investigate|study)\s+(.+)$/i.exec(part.text);
    if (i && EACH.test(part.text) && /^(?:research|look into|investigate|study)\s/i.test(all[i - 1].text) && things(all[i - 1].text).length > 1) return [];
    const list = what && said ? things(part.text) : [];
    return list.length > 1 ? list.map((t) => ({ ...part, alone: true, text: `${said[1]} ${t} and write a ${what} on ${/s$/i.test(t) ? 'them' : 'it'}` })) : [part];
  });
}
/** "Research A, B and C" to its three things, when they are nothing but names of things. */
function things(text) {
  const list = text.replace(/^\S+(?: into)?\s+/, '').split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map((t) => t.trim()).filter(Boolean);
  return list.length > 1 && list.length < 7 && list.every((t) => t.split(' ').length < 5 && !/\b(?:of|in|for|with|it|them|their|how|what|that)\b/i.test(t)) ? list : [];
}

/** "What does come out and play mean?": one question, whatever stands in the words that it is about. */
const MEANS = /^(?:(?:so|and|hey|bob|ok(?:ay)?)[, ]+)*(?:what (?:do|does|did)|what(?:'s| is) meant by) .+? mean(?:s|t)?\b/i;
/** "When I say done, write dear sir": all that follows hangs on it, and none of it may begin by itself. */
const PROVIDED = /^(?:(?:so|and|hey|bob|ok(?:ay)?|please)[, ]+)*(?:when(?:ever)?|if|once|as soon as|every time|unless|until) (?!(?:is|are|was|were|does|do|did|will|can|could|should|would|has|have|had|am|upon)\b)\w[^,]*,/i;
/** The things to do, each with whether it was said to come after the one before. "Milk, bread and pears" stay together. */
function cut(text) {
  // "Right, before the weekend:" and "We're off to Porto." are in front of the wishes, and none of them. With one wish behind it, it stays as it was said.
  const open = opening(text, starts);
  if (open.said) { const rest = cutUp(open.text); return rest.length > 1 ? rest.map((r) => ({ ...r, text: placed(r.text, open.said) })) : []; }
  return cutUp(text);
}
/** "I need to write a letter to the bank" is a letter to write. */
const NEEDED = /^(?:i|we)(?: also)? ?(?:(?:need|want|have|have got|'ve got|got|would like)|'d like) to (?=(?:write|draft|find|research|look up|compare|make|create|translate|summari[sz]e)\b)/i;
/** Whether a piece in front of all others is something to do. */
const starts = (p) => { const t = p.replace(POLITE, '').replace(NEEDED, '').replace(COUNTED, '').trim(); return !!t && (begins(t) || ASKED.test(t) || PROVIDED.test(`${t},`)); };
function cutUp(text) {
  /** The last thing with an answer, when this is a condition on it. */
  const hangs = (out) => !!out.length && (conditions.asks(out.findLast((x) => !x.cond)?.text || '') || out.some((x) => x.cond));
  const out = [], pieces = clauses(straight(unfold(straight(text))).replace(LEAD, ''), JOINT);
  if (MEANS.test(straight(text)) || PROVIDED.test(straight(text))) return [];
  let always = false;
  for (let i = 0; i < pieces.length; i += 2) {
    const joint = pieces[i - 1] || '';
    let p = pieces[i].trim().replace(POLITE, '');
    const rest = p.replace(TOGETHER, '').replace(POLITE, '');
    // Only consume "meanwhile" or "while that loads" between actual requests, never
    // as part of the title of a document or text that belongs in a draft.
    if (rest !== p && begins(rest || pieces[i + 2]?.trim() || '')) p = rest;
    const next = /\bthen\b/i.test(joint) || /^(?:after that|next|then|finally)\b/i.test(p);
    p = asOrder(p.replace(COUNTED, '').replace(POLITE, '').replace(NEEDED, '').trim());
    if (!p || /^while you(?:'re| are) at it$/i.test(p)) continue;
    p = p.replace(/,? while you(?:'re| are) at it$/i, '');
    // A condition stays with its deed, and "if not, leave it" with the one before it. See ./conditions.js.
    const bare = p.replace(/^(?:(?:and|but|so|then)[, ]+)+/i, ''), hung = hangs(out), if1 = hung && conditions.both(p, begins);
    /** All that depends on the same answer is one thing: whoever has it knows which of them is meant. */
    const hang = (t) => (out.at(-1).cond ? (out.at(-1).text += `. ${capital(t)}`) : out.push({ text: t, next: false, cond: true }));
    if (if1) { if (!if1.nothing || out.at(-1).cond) hang(bare); continue; }
    if (out.length && pieces[i + 2] && conditions.waiting(p)) {
      const deed = pieces[i + 2].trim().replace(/^then /i, ''), none = conditions.nothing(deed);
      if (hung && (none || begins(deed.replace(POLITE, '')))) { i += 2; if (!none || out.at(-1).cond) hang(`${bare}, ${deed}`); continue; }
      // "Write the letter. If it is too long, shorten it": whoever writes it sees that himself.
      if (!hung && /^if (?:it|they|that|there)\b/i.test(bare) && /\b(?:it|them|that)\b/i.test(deed)) { i += 2; out.at(-1).text += `${joint}${pieces[i - 2].trim()}, ${deed}`; continue; }
    }
    if (conditions.onlyAlways(p)) { always = true; continue; }
    const ever = always ? p : conditions.always(p);
    always = false;
    if (ever && begins(ever)) { out.push({ text: ever, next: false, ever: true }); continue; }
    if (out.length && !out.at(-1).made && (TAKES.test(out.at(-1).text) || (out.length === 1 && READS_IT.test(out[0].text))) && MAKES_OF.test(p)) { Object.assign(out.at(-1), { text: out.at(-1).text + joint + pieces[i].trim(), made: true }); continue; }
    if (out.length && checked(p)) { out.at(-1).text += joint + pieces[i].trim(); continue; } // how that one is to be done, see ./at-hand.js
    if (out.length && onRow(p, out.at(-1).text, next)) { out.at(-1).text += joint + pieces[i].trim(); continue; }
    if (out.length && usedFor(p, out.at(-1).text, pieces[i + 2])) { out.at(-1).text += joint + pieces[i].trim(); out.at(-1).uses = true; continue; }
    // Behind another thing to do a question may as well be what that one is about: "find out who won and what it cost".
    if (begins(p) || (ASKED.test(p) && (!out.length ? pieces.length > 2 : /[;.\n]|\balso\b/i.test(joint)))) out.push({ text: p, next });
    else if (out.length) {
      // "find a hotel in Rome and a flight to Rome": two searches with one word for both.
      const verb = /^(?:find|look up|search for)(?: me| us)?(?= (?:an?|some) .*\b(?:in|to|for|from|near|under) \S)/i.exec(out.at(-1).text);
      if (verb && /^(?:an?|some) (?:[\w-]+ ){1,3}(?:in|to|for|from|near|under|by|at|close to|next to) \S/i.test(p)) out.push({ text: `${verb[0]} ${p}`, next });
      else {
        (out.at(-1).more ||= []).push({ joint, said: pieces[i].trim(), p });
        out.at(-1).text += joint + pieces[i].trim();
      }
    }
    else return [];
  }
  return eachStudied(out.flatMap(eachSought)).map(({ text: t, next, alone = false, sought = false, cond = false, ever = false, uses = false }) => ({ text: t, next, ...(uses && { uses }), ...(alone && { alone }), ...(cond && { cond }), ...(ever && { ever }), ...(sought && { sought }) }));
}

// --- where each belongs ----------------------------------------------------------------------------
/** Whether a part speaks of something that stands before it in the same wish: "copy it to the stick", "make the render my wallpaper" after "render it". */
function pointsBack(p, earlier = []) {
  const plain = unquoted(p.split('\n')[0]).replace(PLAIN_TIME, 'a').replace(ITSELF, 'a').replace(IT_DESK, 'the desk').replace(WHO_DOES, ' ');
  if (/\b(?:it|its|them|they|their|that|those|these|both|all of)\b/i.test(plain) && !OWN_IT.test(p)) return true;
  const nouns = (t) => (t.toLowerCase().match(/\p{L}{4,}/gu) || []).map((w) => w.replace(/s$/, '')), known = new Set(earlier.filter((e) => !TOLD.test(e)).flatMap(nouns));
  return [...plain.toLowerCase().matchAll(/\bthe ((?:\p{L}+ ?){1,2})/gu)].some((m) => nouns(m[1]).some((w) => known.has(w)));
}

/** "Take the numbers from my notes and write a report": the first is what the second is made of, and nothing by itself. */
const TAKES = /^(?:take|use|get|grab|pull|read|fetch|collect|go through|look (?:at|through|over))(?: me| out)? (?:.+? (?:from|out of|in|off) )?(?:my|our|the|that|this|these|those)\b.*\b(?:notes?|e?-?mails?|messages?|tables?|lists?|spread ?sheets?|sheets?|pages?|documents?|files?|pdfs?|articles?|essays?|chapters?|reports?)\b/i, MAKES_OF = /^(?:make|create|write|draft|compose|prepare|build|summari[sz]e|turn|put together)\b(?! .*\b(?:about|on|for) (?!it\b|them\b|that\b|this\b))/i;

/** "Write a cover letter, use my CV from Documents": what the one before it is made from, for whoever makes it. Before another thing to make it may be for that one, and is left alone. */
const USED_FOR_IT = /^(?:use|take|go by|follow|work from|base it on|start from) (?:my|our|the|that|this) (?:(?!(?:from|in|on|and)\b)[\w'-]+ ){0,4}?(?:notes?|cv|resum[eé]|photos?|pictures?|logo|lists?|tables?|files?|documents?|drafts?|letter|template|figures|numbers|data|recipe|essay|report|pdf|text|outline|plan)(?: (?:from|in|on|out of) (?:(?:my|our|the) )?(?:[\w'-]+ ){0,2}[\w'-]+)?$/i, MAKES_ONE = /^(?:please )?(?:make|create|write|draft|compose|prepare|build|design|draw|put together)(?: me| us)? (?:an?|the|my|our|some|one|two|three|four|five|\d+) /i;
const usedFor = (p, before, after = '') => USED_FOR_IT.test(p) && MAKES_ONE.test(before || '') && !/^(?:make|create|write|draft|compose|prepare|build|design|draw|put together|turn) /i.test(String(after).trim().replace(POLITE, ''));

/** "A to-do list with call the bank, fix the bike and buy stamps": what stands on a list is nothing to be done by him, and buying least of all. */
const ROW = /^(?:please )?(?:make|create|write|start|begin|set up|give|put together|draw up|do)(?: me| us)?(?: up| down)? (?:an?|my|the|another|our) (?:(?!(?:and|with|for|of|in|on)\b)[\w'-]+ ){0,3}(?:check ?-?)?list(?: (?:for|called|named) (?:(?!(?:and|then|with)\b)[\w'-]+ ?){1,5})?(?:,? (?:with|containing|including|that says)|:|,? and (?:put|write) on it:?)(?: on it:?)? (?!(?:everything|anything|whatever|all|what|ideas?|the (?:best|top|most)|\d+|ten|five)\b)\S/i;
/** What is done with the list, or to somebody, and no line of it. */
const NO_LINE = /\b(?:it|them|this|that|me|the list)\b|^(?:then|also|open|print|show|read|play|mute|minimi[sz]e|close|start|set (?:a|an|the|my) (?:timer|alarm|volume)|turn (?:up|down|the (?:volume|music|sound|brightness))|make (?:a|an|another)|look up|search|google|find out|check (?:if|whether|what|when)|tell|what|how|when|who|is|are|do|does)\b/i;
/** Only behind a first line that is something to do: "with Anna, Ben and Cleo, and write the invitation" is a list and an invitation. */
const onRow = (p, before, next) => { const row = !next && !NO_LINE.test(p) && ROW.exec(before || ''), first = row ? before.slice(row[0].length - 1) : ''; return !!first && (begins(first) || /^[\p{L}-]+ (?:the|my|our|an?) \p{L}/u.test(first) || new RegExp(`^(?:${ANY_VERB})\\b(?! (?:and|,))`, 'i').test(first)) && !/^(?:the|a|an|my|our)\b/i.test(first); };

/** "Make a table", and not a word of what belongs into it. */
const EMPTY_ONE = /^(?:make|create|start|write|give me|set up)(?: me| us)? (?:an? )?(?:[\w-]+ ){0,2}?(?:table|(?:check-?)?list|note|flash ?cards|quiz|chart)s?$/i;
/** "… in my downloads, read it, and write me a summary": what it is stands in front of all the wishes. */
const READS_IT = /^(?:read|look (?:at|over|through)|go (?:through|over)|check|open|take|use|get|study|listen to|watch) (?:it|them|this|that|these|those|all of (?:it|them))(?: (?:all|through|carefully|properly|over))?$/i;

/** What is in front of them, which only the hand with the mouse can mean. */
const FRONT = /\b(?:this(?! (?:year|month|week|weekend|morning|afternoon|evening|spring|summer|autumn|fall|winter|season)\b)|these(?! days\b)|here|(?:the|that|current|open) (?:document|page|sheet|slide|window|tab|form|cell(?! (?:cycles?|division|membranes?|biology|walls?|nucleus|theory|growth|phones?|counts?|structures?)\b)|text|picture|image|file|selection|screen|title|table|paragraph|column|row|button|field|box|link|list|inbox|e?mail|message))\b/i;
/** Small things that everybody can look up, of which one word is the answer: what is "about it" afterwards is about the thing, and not about the answer. */
const FACT = /\b(?:capital|population|height|age|size|currency|area|meaning|distance|exchange rate|birthday|founder|inventor)\b|\bhow (?:tall|old|big|far|long|deep|high|heavy|many people)\b/i;
const TELL_FACT = /^tell me (?:the (?:capital|population|height|age|size|currency|area|meaning|distance|exchange rate|founder|inventor)|how (?:tall|old|big|far|long|deep|high|heavy|many people)|who (?:invented|wrote|won|discovered|painted|founded|built)|when (?:was|did|is|does)|(?:an?|some|one|two|three|five) (?:[\w-]+ )?(?:facts?|jokes?|riddles?))\b(?!.*\b(?:my|our|i|we)\b)/i;
/** "Check the bus times to the airport" is on a page, "check my schedule" is not. */
const TIMES = /^check (?:the |for )?(?!.*\b(?:my|our|calendar|inbox|mail)\b)(?:[\w-]+ ){0,3}?(?:times?|timetable|schedule|hours|prices?|rates?|scores?|results|departures|arrivals|traffic|availability|rules|requirements|regulations|laws?|reviews|ratings|specs|ingredients)\b(?= (?:of|for|to|from|in|at|on|about) )/i;
/** "Put the ingredients into a list": of the recipe that was looked for, which is not named again. */
const OF_IT = /^(?:put|add|list|copy|enter|collect|type|paste|note down) (?:all )?the (?!(?:files?|folders?|photos?|pictures|screenshots?|downloads?|date|title|name|same)\b)[\w-]+(?: [\w-]+)? (?:in|into|to|onto|on|down)\b/i;
const NOTES_IT = /^(?:make|take|keep|write|jot down) (?:me )?an? note of the \S|^(?:write|note|jot|copy) down the \S/i;
/** Somebody is to be told, and nothing says what. */
const PASSES_ON = /^(?:(?:tell|message|text|inform|warn|ring|call|e-?mail|write(?: to)?) (?!me\b|us\b)(?:(?:the|my|our|his|her|their) )?[\p{L}'-]+|let (?!me\b|us\b)(?:(?:the|my|our|his|her|their) )?[\p{L}'-]+ know)(?: (?:too|as well|please|then))?$/iu;
/** "How tall the CN Tower is and how old it is": of what stands in the same words. */
const OWN_IT = /^(?:[Ff]ind out|[Ll]ook up|[Cc]heck|[Tt]ell me|[Rr]esearch|[Ee]xplain|[Ww]hat|[Ww]ho|[Ww]hen|[Ww]here|[Hh]ow|[Ww]hy)\b.*?(?<=\S )\p{Lu}[\p{L}\d]+.* \bit\b(?!.*\b(?:them|that|those|these|this)\b)/u;
const REWORKED = /^(?:convert|scale|adjust|adapt|double|halve|sort|order|rank|shorten|simplify|expand|turn) (?:it|them|that|the (?:list|recipe|text|results?))\b/i;
const LEANS = /\b(?:(?:something|anything|somewhere) (?:cheaper|nearer|closer|smaller|bigger|better|quicker|faster|similar|like (?:it|that))(?! than\b)|it|its|them|they|their|that|those|these|this|ones?|which|both|results?|there|each|same|all of|whichever|everything|the (?:best|cheapest|winner|first|second|third|last|other))\b/i;
// "The cheapest flights to Tokyo" says itself what it is about, and "a note to IT" is for the people with that name.
const ITSELF = /\bthe (?:best|cheapest|fastest|nearest|latest)(?= (?:[\w-]+ ){1,3}?(?:from|to|in|for|near|under|around|on)\b)/gi, IT_DESK = /\bIT\b(?=[^a-z]*[a-z])|(?<=[a-z][^a-z]*)\bIT\b/g;
/** "A florist that delivers" says which one, and points at nothing before it. */
const WHO_DOES = /(?<=\b(?:an?|any|some|two|three|four|five) (?:[\p{L}\d-]+ ){1,5})(?:(?:that|who)'s |(?:that|which|who) (?=(?:is|are|has|have|can|will|do|does|I|we|you|[\p{L}]{3,}s?)\b))/giu;
/** "A sheet with deadlines", straight after a search, is one of what was found. */
const SHEET_OF = /^(?:make|create|prepare|put together)(?: me)? (?:an?|the) (?:[\w-]+ )?(?:sheet|spreadsheet|workbook)(?: (?:with|of|showing) .+)?$/i;
/** "This week's news" and "a one page summary" point at nothing that was said before. */
/** "Look up when it opens and put a visit in my calendar for an hour after that": the hour is in the answer, and who is quick does not wait for it. */
const BY_THEN = /\S (?:(?:after|before|by|around|at|until|till|from|for) (?:that|then)(?: (?:time|hour|day|date|on))?|(?:on|for|at|by) (?:that|the same|the right) (?:day|date|time|hour))\b/i;
const PLAIN_TIME = /\b(?:this (?:year|month|week|weekend|morning|afternoon|evening|spring|summer|autumn|fall|winter|season|time)|these days|one(?=[ -](?:page|paragraph|sentence|minute|hour|day|week|month|year|person|way)\b)|(?<=\b(?:if|when|whether|what time|how (?:cold|warm|hot)) )it(?= (?:will|is|gets|'s|was|might|may|could|going)\b)|(?<=\bhow long )it(?= takes\b)|(?<=\bas )(?:it is|they are)(?= now\b|$|,| in(?:to)? ))/gi;
// What to pack is worked out by whoever writes it, and is no empty list to fill in.
const FILLED = /^(?:make|write|create|prepare|put together|give me)(?: me| us)? (?:an?|the|my|our) (?:[\w-]+ )?packing list\b(?! (?:with|of) )/i;
/** "How long does green tea have to steep? And then tell me when.": one wish, as the answer is the length of the timer. */
const TILL_THEN = /\bhow long\b[^]*[?.,]? (?:and )?(?:then )?(?:tell me|let me know|give me a (?:shout|call|sign)|shout|say|ping me|remind me) when(?: (?:it|they|that)(?:'s|’s| is|'re|’re| are) (?:done|ready|over|up|time|due))?[\s.!]*$/i;
const ONLY_IF = /^(?:give me a (?:shout|call|sign)|let me know|tell me|say something|speak up|ping me|shout|notify me) only (?:if|when)\b|^only (?:tell me|let me know|speak up|say something) (?:if|when)\b/i;
/** "Write it on a note", "email it to the shop": for who can reach the note and the mail. It is no text to be thought up, and the shop is no search. */
const ON_A_NOTE = /^(?:put|write|stick|note|jot|pin|copy|save|keep|paste) (?:it|this|that|them|these|those|both|all of (?:it|them)) (?:down )?(?:on|in|onto|into|as|to) (?:an?|my|the|another|one of my) (?:(?:new|little|small|yellow|sticky|desktop|quick) )*(?:notes?|post-?its?|memo|widget)\b(?! (?:to|for) \S)/i;
const MAILED = /^(?:e-?mail|mail|send|forward|text) (?:it|this|that|them|these|those|both|all of (?:it|them)) (?:over |straight |directly |off )?to (?!(?:the|my|our) (?:printer|scanner|recycle bin|trash|bin|back|front|other|left|right|second|first)\b)/i;
const goesOn = (p) => ON_A_NOTE.test(p) || MAILED.test(p);
const LIST = /^(?:add|put|note|write) .+ (?:to|on|onto|in|into) (?:my|the|our) (?:[\w-]+ )?list$/i; // which is one of his own
const LOOKUP = /^(?:find(?: out)?|look (?:up|for|into)|search|check|compare|research|get me|see (?:if|what|when|how)|investigate|what|who|when|where|which|how)\b/i;
/** With nothing before it "the best e-readers" speak for themselves. */
const BEST_OF = /\bthe (?:best|cheapest)(?= (?!ones?\b)\p{L})/giu;
const BARE = /^\S+(?: (?:up|for|me|out|into))* the (?!(?:best|top|cheapest|latest|newest|safest|fastest|quietest|healthiest|most|least) \S)\S+(?: \S+)?$/i; // "check the price": of what they have before them
const SENDS = /^(?:(?:e-?)?mail|send|text|message|forward|share|post|print|book|buy|order|reserve|pay|submit|publish|add|put|save) .*\b(?:it|them|that|those|both|one)\b/i;
const PAPER = /\b(?:(?:spread)?sheet|excel|word|document|power ?point|slides?|file|pdf|notepad|folder)\b/i;
// What lies on this PC without its place being said: "my last invoice from Staples", "budget.xlsx".
const NAMED_FILE = /\b[\w-]+\.(?:xlsx?|docx?|pptx?|pdf|csv|tsv|txt|md)\b/i;
const MY_FILE = /^(?:find|look for|search for|get|open|check|read|go through|rename|sort|zip|copy|move) (?:me )?(?:(?:the|all) )?(?:my|our) (?:(?!(?:of|for|from|about|on|in|with)\b)[\w'-]+ ){0,3}?(?:invoices?|receipts?|bills?|contracts?|leases?|photos?|pictures|screenshots?|recordings?|resumes?|cv|cover letters?|essays?|homework|assignments?|tax (?:return|forms?)|bank statements?|statements?|certificates?|drafts?|spreadsheets?|slides|presentations?|scans?|manuals?|tickets?)\b/i;
/** What is written, however the making of it is called. A resume may be one of a tool here, which has been asked first. */
const TEXTS = /^(?:make|create|prepare|put together|produce|do|give me|get me)(?: me| us)? (?:an?|the|my|our|some) (?:(?!(?:of|for|about|on|with|in|from)\b)[\w'-]+ ){0,4}?(?:resumes?|cv|cover letter|letter|messages?|notes?|essay|article|story|poem|speech|script|description|captions?|slogans?|bio|post|recipe|toast|(?:shopping |packing |grocery |to-?do |guest |bucket )?list|statement|proposal|faqs?)\b/i;
const SKY = /\b(?:weather|forecast|(?:will|going to) (?:rain|snow))\b/i;
const SIDE_BY_SIDE = /^(?:put|show|lay|list|line|set) (?:it|them|both|all|everything|these|those|the (?:differences?|results?|numbers|figures|findings|details|facts|prices))\b.* (?:in|into|as) (?:an? |one )?(?:[\w-]+ )?(?:table|list|overview)$/i;
// "How much paint" and "the white paint" are no painting.
const HANDS = /(?:^(?:(?:please|then|also|now) )*|\b(?:to|and|then|you|me) )(?:draw|paint|sketch|drag)\b|\bplay (?:a |the )?(?:game|level|chess)\b/i, COUNTS = /^(?:figure out|work out|calculate|find out|tell me) how (?:much|many|long|far|often)\b(?!.*\b(?:my|our) )/i;
/** "Write the text for the about page": the text that is meant is yet to be written. */
const TO_WRITE = /^(?:write|draft|compose)(?: me| us)? (?:the|some) (?=(?:text|title|words|lyrics|copy|intro|introduction)s? (?:for|of|to|on|about)\b)/i, MAKES_IT = /^(?:make|create|design|build|prepare|produce)\b(?!.*\b(?:online|(?:on|from) the (?:web|internet))\b)/i;

const OF_THEIRS = /\b(?:summary of|summari[sz]e|translate|proofread|review|rewrite|shorten|edit|reply to|answer) (?:my|our|his|her|the(?! (?:words?|phrase|expression|terms?|names?|saying) (?!(?:in|on|from|doc\w*|files?|that|here)\b)[\p{L}“"']| (?:latest |newest |main |recent )?(?:news|history|plot|rules|life|weather)\b))\b/iu;

/** "The report" and "my letter" are theirs; "the French Revolution" is a thing that everybody knows. */
const theirs = (p) => { const m = OF_THEIRS.exec(p); return !!m && !/^(?:write|draft|compose)(?: me)? an? (?:[\w-]+ )?(?:reply|answer) to .+ (?:about|that|saying)\b/i.test(p) && !(/ the$/i.test(m[0]) && /^ \p{Lu}/u.test(p.slice(m.index + m[0].length))); };

const ONLINE_TOO = /\b(?:online|web|website|internet|flights?|hotels?)\b/i;
/** What is said to somebody brings nothing that another part could mean: "tell Robin from choir ..., export the choir plan". */
const TOLD = /^(?:tell|message|text|call|remind|invite|thank|wish) (?!me\b|us\b)/i;
/** Papers of their own, whatever the verb: they lie on this PC, or in the mail, and not on the web. "A contract template" is one that anybody can have. */
const PAPERS = "(?:invoices?|receipts?|contracts?|leases?|scans?|bank statements?|payslips?|pay stubs?|insurance (?:policy|papers?|letter)|tax (?:return|forms?|papers?)|letters?|certificates?|warrant(?:y|ies)|minutes|offers?|quotes?|boarding pass(?:es)?|transcripts?)";
const OWN_PAPER = new RegExp(`^(?:please )?(?:find|look for|search for|get(?: me)?|open|compare|check|read|go through|print|summari[sz]e|scan)(?: me)? (?:(?:the|my|our|his|her|their|both|all|two|last|latest|old)\\b.*?\\b${PAPERS}\\b(?! (?:templates?|examples?|samples?|law|online))|${PAPERS} (?:[A-Z]|\\d+|from|with)\\b)`, 'i');
/** @returns 'web' | 'think' | 'pc' | 'hands', 'front' for what only the one at the screen can mean, or '' when the words do not say */
/**
 * "Who hasn't paid yet", "what did she say about the price", "how many are missing": the answer stands in their sheet, their mail or
 * their list, and neither the web nor a chat without a picture can know it. Not when somebody or something is named.
 */
const AMONG_THEIRS = /^(?:who|which(?: (?:ones?|of (?:them|these|those)))?|how many(?: of (?:them|these|those))?)\b(?:.*(?:\byet|\bstill (?:owes?|needs?|ha(?:s|ve) to|missing|open|outstanding|waiting|to \w+|hasn't|haven't|not))\b|.*\bowes? me\b| (?:is|are|was|were)(?:n't| not)? (?:still )?(?:on (?:shift|duty|the list|leave|holiday)|coming|off|away|absent|missing|overdue|late|left|unpaid|open|free|ill|sick|in (?:today|tomorrow))\b| (?:came|comes|was|were|is|are) (?:to|at|in) (?:the|our|my) (?:last |next )?(?:meeting|party|class|lesson|call|team|group)\b)|^(?:what|when|where|how much) (?:did|does|do|has|have|is|was) (?:he|she|they)\b/i;
const amongTheirs = (p) => AMONG_THEIRS.test(p) && !/\p{Lu}/u.test(p.slice(1).replace(/\bI\b/g, ''));
/** "Whether the museum is open on Monday": that has hours, which are known out there. A door, a file or a window has none. */
const OPENS = /\bthe (?!(?:[\w-]+ )?(?:door|gate|window|file|document|tab|app|program|folder|sheet|page|chat|ticket|order|case)s? )(?:[\w-]+ ){1,3}(?:is|are|will be) (?:still |also )?(?:open|closed|shut)\b/i;

function place(p) {
  p = unquoted(p);
  if (amongTheirs(p)) return '';
  if (HANDS.test(p) || /^(?:please )?play \S/i.test(p)) return 'hands';
  if (pointsAt(p) || stepThere(p) || (MAKES_IT.test(p) && planner.maker?.atHand?.(p))) return 'front';
  if (FRONT.test(p.replace(PLAIN_TIME, 'a').replace(TO_WRITE, 'write a '))) return 'front';
  if (goesOn(p)) return 'hands';
  if (COUNTS.test(p) && !HERE.test(p)) return 'think';
  // Written about something that he would have to read first. Where that is may be said: "the report in my documents folder".
  if (theirs(p)) return /\b(?:in|from|on) (?:my|the) (?:[\w-]+ )?(?:documents|downloads|desktop|pictures)\b(?: folder)?/i.test(p) ? 'pc' : '';
  if (MY_FILE.test(p) || NAMED_FILE.test(p) || (OWN_PAPER.test(p) && !ONLINE_TOO.test(p)) || /^print (?:the|my|our|that) /i.test(p)) return 'pc';
  if (/^translate the (?:words?|phrase|expression|terms?|saying)\b(?! (?:doc\w*|files?)\b)/i.test(p)) return 'think'; // and not the program of that name
  if ((SKY.test(p) && LOOKUP.test(p)) || TELL_FACT.test(p)) return 'think';
  if (TIMES.test(p)) return 'web';
  // "Check if pets are allowed": where? That stands on what is before them. "Check if the Louvre is open on Monday" says it.
  if (/^(?:check|see|find out) (?:if|whether)\b/i.test(p) && !/\p{Lu}|\d/u.test(p.slice(1).replace(/\b(?:I|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/g, '')) && !/\b(?:in|near|around|online|web|rain\w*|snow\w*|weather|sunny)\b/i.test(p) && !OPENS.test(p)) return '';
  if (/^check (?:which|if|whether|what|when|how)\b(?!.*\b(?:my|our|calendar|inbox|mail)\b)/i.test(p)) return 'web';
  if (/^(?:write|draft|compose)\b/i.test(p) && !HERE.test(p)) return 'think'; // "a poem about trains" is no trip
  if (HERE.test(p) || (ONLINE.test(p) && !MAKES_IT.test(p)) || KNOWN.test(p)) return kindOf(p); // "make a price tag" is no shopping
  if (TEXTS.test(p)) return 'think';
  if (/^plan\b/i.test(p) && !/\b(?:meeting|appointment|call|calendar|event)\b/i.test(p)) return 'think';
  if (/^(?:collect|gather|list|name|give me|come up with|think of) (?:two|three|four|five|six|seven|eight|ten|twelve|twenty|\d{1,2}|some|a few) \w/i.test(p)) return 'think';
  if (/^give me (?:an?|some) (?!(?:minute|moment|second|sec|hand|break|ring|call|hint|reminder|heads)\b)\w[^,]* (?:for|about|on|with|to) \w/i.test(p)) return 'think';
  if (/^(?:find|look for|search for) an? \w/i.test(p)) return 'web';
  return MAKES.test(p) ? 'think' : /^(?:compare|find|search|look for|get me|recommend|suggest)\b/i.test(p) && p.split(' ').length > 3 ? 'web' : '';
}

const VERB = /^(?:find(?: out)?|look (?:up|for|into)|search(?: for)?|check|compare|research|get|book|reserve|write|draft|recommend|suggest|pick|choose|make|create|collect)(?: me| us)?\s+/i;
/** "Find me a hotel in Rome under 150" is about "the hotel in Rome". '' when it is about nothing with a name. */
function thing(p) {
  if (!VERB.test(p) || /^(?:write|draft|make)(?: me)? (?:to|back)\b/i.test(p)) return '';
  const what = p.replace(VERB, '').replace(/^(?:(?:an?|the|some|any|my|two|three|four|five|six|ten|\d+|good|cheap|nice|cheapest|best)\s+)+/i, '').split(/,| (?:under|below|over|for less|with|by|that|which|who|before|after|between|within|and|or|for (?:the|next|this|\d|\w+day|two|three|me|us))\b/i)[0].trim();
  return what && what.split(' ').length <= 6 && !LEANS.test(what) ? `the ${what}` : '';
}
// Of a flight from here to there, "there" is where it goes.
const placeIn = (p) => (/\b(?:in|to|at|near|around) (\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)/u.exec(p) || /\bfrom (\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)/u.exec(p))?.[1] || '';
/** "The opening hours of the Louvre" end with what "near it" is about. */
const named = (p) => /(?:^|[^\p{L}])((?:the )?(?!(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|January|February|March|April|May$|June|July|August|September|October|November|December|AM$|PM$)\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)$/u.exec(p)?.[1] || '';
// Resolve “there” and “it” only in the instruction. The draft itself must keep the user's words.
function resolveReference(text, pattern, replacement) {
  const match = pattern.exec(unquoted(text));
  return match ? text.slice(0, match.index) + replacement + text.slice(match.index + match[0].length) : text;
}

const WE_FOUND = /\b(?:where|what|which|when) (?:we|i)(?:'re| are|'ve| have|'ll| will)\b/i; // "write to them where we're going"
const BRINGS = { summarize: ['summary'], summarise: ['summary'], translate: ['translation'], compare: ['comparison', 'difference'], research: ['research', 'report'] };
const LETTER = /^(?:write|draft|compose)(?: me)? (?:to\b|(?:[\w-]+ ){0,4}?(?:e-?mail|message|letter|note)\b)/i, PROGRAM = /\b(?:outlook|gmail|word|excel|notepad|docs?|document)\b/i;
const TABLE = /^(?:make|create|prepare|put together)(?: me)? (?:an?|the) (?:[\w-]+ )?table\b/i;
const FILE_ITSELF = /\b(?:(?:spread)?sheet|workbook|files?|documents?|pdf|zip|folders?|attach\w*|ready|finished)\b/i;
/** What a part goes back to: of a sheet or a document made of other parts, those that it was made of. */
function origins(parts, n) {
  const p = parts[n - 1], from = p.kind === 'pc' && PAPER.test(p.text) ? p.after.filter((x) => ['web', 'think'].includes(parts[x - 1].kind)) : [];
  return from.length ? from : [n];
}

/** "Scroll to the reviews and tell me what people complain about" is one wish, as only whoever stands there can read it, see ./at-hand.js. */
function readOff(requests, known) {
  return requests.reduce((out, r) => {
    const last = out.at(-1);
    if (!last || r.cond || r.ever || last.cond || last.ever || !readsThere(last.text, r.text) || known(r.text)) return out.push(r), out;
    last.text += `${r.next ? ' and then ' : ' and '}${r.text}`;
    return out;
  }, []);
}

/**
 * @param known whether one of these is done on this PC at once, by its words: a reminder, a timer, the weather
 * @param several when trying to split an ordinary request, a single clause already rules that out
 * @returns { parts: [{ n, kind: 'now' | 'web' | 'think' | 'pc' | 'hands' | 'front' | '', text, after: [n] }], sure }
 */
function wishes(text, { known = () => false, several = false } = {}) {
  if (TILL_THEN.test(text)) return { parts: [], sure: false, doubts: [] };
  const requests = readOff(cut(text), known), parts = [], doubts = [];
  // Asking whether a clause is local can walk every skill again. No classification can turn one clause into two.
  if (several && requests.length < 2) return { parts, sure: false, doubts };
  let sure = true;
  for (const { text: said, next, alone, sought: looks, cond, ever, uses } of requests) {
    let p = said;
    if (cond) {
      // Whoever does it reads the answer first. What this PC does by itself needs no mouse for it.
      const on = parts.findLast((x) => !x.cond && conditions.asks(x.text)) || parts.at(-1), deed = conditions.deed(p, begins), kind = known(deed) ? 'hands' : place(deed);
      parts.push({ n: parts.length + 1, kind: ['web', 'think', 'pc'].includes(kind) ? kind : 'hands', ...(known(deed) && { local: true }), text: capital(p), after: [on.n], cond: true });
      continue;
    }
    // "Give me a shout only if the notice periods differ": how it is told, and nothing that anybody could do by itself.
    if (ONLY_IF.test(p) && parts.length) {
      const about = parts.findLast((x) => LOOKUP.test(x.text)) || parts.at(-1);
      about.text += `. ${capital(p)}; otherwise only say that it is ready`;
      continue;
    }
    const looked = parts.filter((x) => ['web', 'think', 'pc'].includes(x.kind) || x.theirs), before = looked.at(-1);
    // "Also find a hotel there": where the one before was about.
    const talked = looked.findLast((x) => x.kind !== 'pc') || before, where = before && /\b(?:over )?there\b/i.test(p) && (placeIn(talked.text) || /\bfor (\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)$/u.exec(talked.text)?.[1]);
    if (where) p = resolveReference(p, /\b(?:over )?there\b/i, `in ${where}`);
    const near = before && /\b(?:near|close to|next to|around) it\b/i.test(p) && named(before.text);
    if (near) p = resolveReference(p, /\bit\b/i, near);
    // "Tell me the capital of Mongolia and find a film about it": about Mongolia.
    const topic = before && before === parts.at(-1) && !near && /\b(?:about|on|of) it$/i.test(p) && (before.topic || (FACT.test(before.text) && named(before.text)));
    if (topic) p = resolveReference(p, /\bit$/i, topic);
    const sought = looked.filter((x) => LOOKUP.test(x.text)).at(-1) || before; // "book it" is about what was looked for, not about the letter after that
    // A reminder is told as it stands, so it has to say what "it" is.
    const name = before && /\b(?:it|them|that one|those)\b/i.test(p) ? thing(sought.text) : '';
    if (name && /^remind me\b/i.test(p)) p = resolveReference(p, /\b(?:it|them|that one|those)\b(?=(?: (?:at|on|by|tomorrow|today|tonight|before|in)\b.*)?$)/i, name);
    // "… and print two copies", "… and email it to Dana": with what was made just before, and so not before it is there.
    const put = parts.length ? deed(p) : null, things = put ? meant(put, parts) : [];
    if (things.some((x) => x.kind !== 'now')) {
      parts.push({ n: parts.length + 1, kind: put.act === 'print' ? 'pc' : 'hands', text: capital(p), after: things.map((x) => x.n), put });
      continue;
    }
    const now = !FILLED.test(p) && !(before && LOOKUP.test(before.text) && BY_THEN.test(p)) && known(p);
    // "I'm giving a talk about bees, find five facts and make a checklist": of what, stands in front, and an empty one helps nobody.
    if (now && EMPTY_ONE.test(p) && opening(text, starts).tells) (sure = false), doubts.push(parts.length + 1);
    if (now || (ever && known(p))) {
      if (next && before) (sure = false), doubts.push(parts.length + 1); // an immediate action can't be done ahead of its prerequisite
      parts.push({ n: parts.length + 1, kind: 'now', text: capital(p), after: [] });
      continue;
    }
    // "The hotel" of a later part is the one of an earlier part.
    const nouns = (s) => (s.toLowerCase().match(/\p{L}{4,}/gu) || []).map((w) => w.replace(/s$/, ''));
    const known1 = new Map(looked.filter((x) => !TOLD.test(x.text)).flatMap((x) => [...nouns(x.text), ...(BRINGS[x.text.split(' ')[0].toLowerCase()] || [])].map((w) => [w, x.n])));
    // "Find the cheapest white paint" is a search of its own; "find the cheapest" and "book the cheapest direct flight" go on from one.
    const instruction = (LOOKUP.test(p) ? unquoted(p).replace(/\bthe (?:best|[\w-]+est) (?!ones? |of |among )(?=[\w-]+ [\w-])/gi, 'a ') : unquoted(p)).replace(PLAIN_TIME, 'a').replace(ITSELF, 'a').replace(IT_DESK, 'the desk').replace(WHO_DOES, ' '), told = [...instruction.toLowerCase().matchAll(/\bthe ((?:\p{L}+ ?){1,3})/gu)].flatMap((m) => m[1].trim().split(' '))// "The weather in Rome" is no answer to "a hotel in Rome": a name says where, and points at nothing.
      .filter((w) => !new RegExp(`(?:in|at|near|of|to|from|for|about|around) (?:the )?${w}`, 'i').exec(instruction)?.[0].match(/\p{Lu}\p{Ll}/u))
      .filter((w) => ![near, where].some((x) => x && x.toLowerCase().includes(w)));
    const again = told.map((w) => known1.get(w.replace(/s$/, ''))).find(Boolean);
    // "The reports" are all of those that are written, and not only the last one.
    const all = told.filter((w) => /s$/.test(w)).map((w) => looked.filter((x) => nouns(x.text).includes(w.slice(0, -1))).map((x) => x.n)).find((l) => l.length > 1);
    const own = OWN_LIST.test(instruction) && !LEANS.test(instruction), sums = !own && looked.some((x) => LOOKUP.test(x.text)) && SUMS_UP.test(instruction), makes = (MAKES.test(instruction) && !own) || (looked.some((x) => LOOKUP.test(x.text)) && SHEET_OF.test(instruction));
    const leans = (!alone && LEANS.test(parts.length ? instruction : instruction.replace(BEST_OF, 'some'))) || !!again || sums || WE_FOUND.test(instruction), many = /\b(?:them|both|all|those|these|each|everything|results|which)\b/i.test(instruction) || makes || sums || /^(?:compare them|plan\b.*\b(?:that|it))\b/i.test(instruction);
    let kind = place(instruction) || (looks ? 'web' : '');
    if (uses && kind === 'think') kind = 'pc'; // whoever only thinks cannot open it
    if (kind === 'front' && before && !/\b(?:this|here)\b/i.test(p) && again) kind = place(p.replace(FRONT, '')) || 'pc';
    if (!kind && again && /^(?:translate|summari[sz]e|shorten|rewrite|proofread)\b/i.test(instruction)) kind = 'think'; // of what an earlier part brings
    if (before && SIDE_BY_SIDE.test(p)) kind = 'think';
    // "Convert it to six servings": what was found or written, worked over.
    if (!kind && before && ['web', 'think'].includes(before.kind) && REWORKED.test(p) && !PAPER.test(p)) kind = 'think';
    // "Sort my downloads and tell me how much space is left": whoever does the one has the other before them.
    if (before && before === parts.at(-1) && !next && ['web', 'think', 'pc'].includes(before.kind) && /^(?:tell|show) (?:me|us) (?:what|which|how|if|whether|when|where|who)\b/i.test(p) && (before.kind === 'pc' || LOOKUP.test(before.text))) {
      before.text += ` and ${p}`;
      continue;
    }
    // A table of what was found that is to be saved is one file, and nothing that has to be written out in between.
    if (before && before === parts.at(-1) && TABLE.test(before.text) && before.after.length && /^(?:save|store|export|put) (?:it|that|this|the table)\b/i.test(p)) {
      Object.assign(before, { kind: 'pc', text: `${before.text} and ${p}` });
      continue;
    }
    // What only refines the search before it is the same job.
    if (before && before === parts.at(-1) && ['web', 'think'].includes(before.kind) && LOOKUP.test(before.text) && !PAPER.test(p) && looked.length === 1 && ((/^(?:compare|summari[sz]e|list|rank)\b/i.test(p) && !(/ (?:in|near|for|from|between|around|of) \S/i.test(p) && !LEANS.test(instruction) && !again)) || (leans && !again && /^(?:give me|tell me|show me|pick|choose)\b/i.test(p)))) {
      before.text += ` and ${p}`;
      continue;
    }
    let after = alone ? [] : all || (again && !many) ? all || [again] : (leans || makes) && looked.length ? (many ? looked.map((x) => x.n) : [WE_FOUND.test(instruction) ? sought.n : before.n]) : next && before ? [before.n] : [];
    // "Send the message that is open here and then look at my inbox": what stands in front comes first, or two hands are at the same mail at once.
    if (!after.length && next && kind === 'pc' && parts.at(-1)?.kind === 'front') after = [parts.at(-1).n];
    // "Write a letter, find three cafes and make a list of them": of the cafes.
    if (many && !all && LOOKUP.test(before?.text || '') && /\b(?:list|table|comparison|overview|chart|map) of (?:them|these|those|both)\b/i.test(instruction)) after = after.filter((n) => LOOKUP.test(parts[n - 1].text));
    if (!after.length && !alone && before && before === parts.at(-1) && ['web', 'think'].includes(before.kind) && OF_IT.test(instruction)) after = [before.n];
    // "… and make a note of the address": of what was found, or else of what stands in front.
    if (NOTES_IT.test(instruction) && !after.length) {
      if (!alone && before && before === parts.at(-1) && ['web', 'think'].includes(before.kind)) after = [before.n];
      else kind = 'front';
    }
    // "Find out when the match starts and tell the boys": what they are to be told is the answer.
    if (!alone && !after.length && before && before === parts.at(-1) && LOOKUP.test(before.text) && PASSES_ON.test(instruction)) (after = [before.n]), (kind = 'hands');
    // "A birthday speech and a shorter version for a card": of the speech.
    if (!after.length && !alone && before && before === parts.at(-1) && ['web', 'think'].includes(before.kind) && /^write an? (?:[\w-]+ )?versions?\b(?! of\b)/i.test(instruction)) after = [before.n];
    if (next && before && after.length && !after.includes(before.n)) after.push(before.n);
    // "Add it to the spreadsheet": to the one, and what was found after it was begun.
    if (again && !all && !alone && before && before.n !== again && !after.includes(before.n) && /^\S+ (?:it|them|that|those|both|everything)\b/i.test(instruction)) after.push(before.n);
    // Two that have the same file in hand go one after the other, or the second reads what the first is about to change.
    const file = NAMED_FILE.exec(p)?.[0].toLowerCase(), hold = file && looked.findLast((x) => x.kind === 'pc' && x.text.toLowerCase().includes(file));
    if (hold && !after.includes(hold.n)) after.push(hold.n);
    if (kind && kind !== 'think' && (LETTER.test(instruction) || (after.length && /^(?:write|draft|compose|translate)\b/i.test(instruction))) && !PROGRAM.test(instruction) && !uses && !ON_A_NOTE.test(instruction)) kind = 'think';
    if ((!after.length || !parts.length) && goesOn(p)) kind = ''; // alone, "it" is what they look at or spoke of last, and no job here knows that
    // A letter "with the best option" goes on from what was found, and need not wait for the sheet that is made of the same.
    if (['web', 'think'].includes(kind) && !next && !FILE_ITSELF.test(instruction)) after = [...new Set(after.flatMap((n) => origins(parts, n)))];
    // A search for "each of them" is about what was found, not about what is written of it.
    if (LOOKUP.test(instruction) && after.some((n) => LOOKUP.test(parts[n - 1].text))) after = after.filter((n) => LOOKUP.test(parts[n - 1].text));
    if (after.length && (!kind || kind === 'front')) kind = PAPER.test(p) ? 'pc' : SENDS.test(p) || /\bcalendar\b/i.test(p) || (again && /^(?:(?:e-?)?mail|send|forward|text)\b/i.test(p)) || LIST.test(p) ? 'hands' : MAKES.test(p) || /^compare|^summari|^tell|^write/i.test(p) ? 'think' : '';
    if (after.length && kind === 'pc' && /\b(?:calendar|inbox)\b/i.test(p)) kind = 'hands';
    const self = !looked.length && (OWN_IT.test(p) || /^(?:find out|look up|check|see|tell me|research) which (?!ones? |of )\w[^,]*$/i.test(p)); // what "it" is stands in the same words
    // "Find a picture of a fox" is shown at once, and is nowhere when "them" are to be put into a file.
    const lost = after.length === 1 && /\b(?:them|both|all of)\b/i.test(instruction) && !/s\b/.test(looked.at(-1)?.text.split(/ (?:in|for|to|about|on|of|with) /)[0] || 's') && parts.some((x) => x.kind === 'now' && LOOKUP.test(x.text));
    if (!kind || kind === 'front' || lost || (leans && !after.length && !self) || (['web', 'think'].includes(kind) && BARE.test(p) && !after.length)) (sure = false), doubts.push(parts.length + 1);
    // A timer or another local step is absent from looked, but “then” still requires it to succeed.
    if (next && parts.at(-1)?.kind === 'now') after.push(parts.at(-1).n);
    parts.push({ n: parts.length + 1, kind, text: capital(p), after, ...(topic && { topic }), ...(!kind && theirs(p) && { theirs: true }) });
  }
  // What closes, empties or switches off comes after what it would take away, whoever does the two.
  const settled = last(parts), left = doubts.filter((n) => !settled.includes(n));
  // "There is a contract in my downloads, read it, and …": what nobody can place may lean on what was said in front, so all of it stays one wish.
  if (opening(text, starts).tells && (left.length || !(sure || doubts.length))) return { parts: [], sure: false, doubts: [] };
  return { parts, sure: (sure || (doubts.length > 0 && !left.length)) && parts.length <= MOST && parts.length > 0, doubts: left };
}

const SMALL = new Set(['find', 'make', 'look', 'also', 'with', 'from', 'that', 'this', 'then', 'them', 'some', 'into', 'under', 'please', 'check', 'write', 'search', 'online', 'price', 'prices', 'cheap', 'best', 'good', 'three', 'compare', 'about', 'what', 'when', 'where']);
/** Whether two wishes are about the same things, so that the second may be a part of the first. */
function akin(a, b) {
  const words = (s) => new Set((String(s).toLowerCase().match(/\p{L}{4,}/gu) || []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/(?:ies|es|s|ing)$/, '')));
  const one = words(a);
  return [...words(b)].some((w) => one.has(w));
}

// Waiting for a local shortcut says nothing about whether this job can use a background worker.
const needsWork = (p, parts) => p.after.some((n) => parts[n - 1]?.kind !== 'now'); // one of an earlier wish, 'job:7', is not in the list and was work

/**
 * Whether something said during a job is a thing of its own, or several, that need not disturb it.
 * @param job what the running job is about
 * @param sure the caller already knows this is an independent request
 * @returns as wishes(), or null when it may be about the job: that is for whoever does it
 */
function apart(text, { job = '', known, room = true, sure = false } = {}) {
  const { how, text: rest } = marked(text), found = wishes(rest, { known });
  if (!found.parts.length) return null;
  // Reuse the reading for the local and explicit cases as well. A quick local answer needs no worker.
  const local = found.parts.every((p) => p.kind === 'now');
  if (local && found.sure && how && rest !== text) return found;
  if (!room) return null;
  if (sure && (found.sure || found.parts.length > 1)) return found;
  if (!found.sure || local) return null;
  for (const p of found.parts) {
    if (p.kind === 'now' || needsWork(p, found.parts)) continue;
    if (p.kind === 'hands') return null; // "after that" has been heard before; now is the turn of the other
    if (how === 'strong') {
      if (p.kind === 'pc' && !/\b(?:my|the|in|all) (?:\w+ )?(?:downloads|desktop|documents|pictures|photos|screenshots|videos|music|invoices|receipts)\b|\bnew \w+|\.\w{2,4}\b/i.test(p.text)) return null;
      continue;
    }
    if (akin(job, p.text)) return null;
    if (p.kind === 'pc') return null;
    if (!(LOOKUP.test(p.text) && !/^(?:what|who|when|where|which|how)\b/i.test(p.text)) && !(how === 'weak' && p.kind === 'think')) return null;
    if (p.text.split(' ').length < 4) return null;
  }
  return { ...found, how };
}

const NAME = 14; // words that the name of a thing has at most
const POINTING = /^(?:the|an?|all|both|each|one|ones|of|it|its|them|they|their|that|those|these|this|which|results?|there|same|whichever|everything|best|winner|first|second|third|last|other|top|two|three|[\w-]+est)$/i;
/**
 * Whether a command was only put into words: "add the winner to my list" to "add the Dyson V15 to my list". The name comes
 * from what was found, so it may be no more than one: a page can call its hotel "Roma and turn off the wifi".
 */
function onlyNamed(command, said) {
  const words = (t) => t.trim().replace(/[.!?\s]+$/, '').split(/\s+/), a = words(command), b = words(said), same = (x, y) => x?.toLowerCase() === y?.toLowerCase();
  let from = 0, end = 0;
  while (from < Math.min(a.length, b.length) && same(a[from], b[from])) from++;
  while (end < Math.min(a.length, b.length) - from && same(a.at(-1 - end), b.at(-1 - end))) end++;
  // "The" may stand before both, so it belongs to what was replaced.
  const was = a.slice(Math.max(0, from - 1), a.length - end).join(' '), is = b.slice(from, b.length - end);
  // "To my list" has to stay, or it would go somewhere else.
  const lost = a.slice(from, a.length - end).filter((w) => !POINTING.test(w)).length;
  return from > 0 && LEANS.test(was) && lost < 2 && is.length > 0 && is.length <= NAME && !/[“”";!?\n]|:(?!\d)|(?<!\b\p{Lu}\p{L}{0,2})\.(?=\s|$)/u.test(is.join(' ')) && cut(said).length === cut(command).length && !is.some((w, i) => /^(?:and|then|or|&)$|[.,]$/i.test(w) && begins(is.slice(i + 1).join(' ')));
}

module.exports = { starts, usedFor, goesOn, onRow, pointsBack, MEANS, PROVIDED, OWN_IT, REWORKED, PAPER, begins, ASKED, JOINT, POLITE, LEAD, COUNTED, marked, cut, wishes, apart, akin, thing, place, theirs, NAMED_FILE, PLAIN_TIME, needsWork, onlyNamed, LEANS, FRONT };
