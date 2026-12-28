'use strict';
// Which sentences are about the user's own photos, and what they ask for. "Pictures of whales" are pictures from the web
// (../refs); here "my" has to be said, or a wall of their photos has to be there.
const { tidy } = require('../language');
const { PICS } = require('./ask');

const MINE = '(?:my|our|mine)', LOOK = "(?:(?:please |now )?(?:show|find|get|bring(?: up)?|pull up|give|open|see|let(?:'s| me| us)? (?:see|look at)|look (?:for|up|at|through)|search(?: for)?|where (?:is|are)|where's|i(?:'d like| want| need) to see|i(?:'m| am) looking for|can i see|do i have|do we have|have i got|have you got|do you have|dig out|dig up|fetch|are there|is there|what|which)(?: me| us)?)";
const S = '(?:my |our |the |your )?photo search';
// About the files as such, a camera, or somebody else's: other parts have these.
const NOT = /\b(?:folders?|albums? cover|profile (?:photo|picture)|wallpaper|background|screen ?saver|app|camera|(?:my|the) phone|printer?|instagram|facebook|google photos|icloud|website|web|online|internet|drive|usb|stock|e-?mail(?:ed)?|sent me|send|attach|upload|print|resize|convert|compress|crop|rotate|edit|rename|move|back ?up|copy|deleted?|remove|scan|frame|slide ?show|motion|passport photo (?:for|size))\b/i;
const OWN = [
  new RegExp(`^${LOOK} (?:(?:all|any|some|every one|a few)(?: of)? )?(?:the )?${MINE} (?:[\\p{L}\\d'-]+ ){0,4}?${PICS}\\b`, 'iu'), // "show me my dog photos from Italy"
  new RegExp(`^(?:all (?:of )?)?${MINE} (?:[\\p{L}\\d'-]+ ){0,3}?${PICS}\\b(?=$| (?:of|from|with|without|in|at|where|that|taken|when|by|on|last|before|after|since|between)\\b)`, 'iu'), // "my photos of the lake"
  new RegExp(`\\b${PICS}\\b.*\\b(?:i|we)(?:'ve| have)? (?:took|taken|shot|made|snapped)\\b`, 'i'), // "the pictures I took in Rome"
  new RegExp(`^(?:what|which|how many|do i have|do we have|have i got|did i (?:take|make)|are there|find|show me|where are)(?: (?:any|some|all|the))? ${PICS} (?:(?:do|did|have) (?:i|we)\\b|(?:of|with|from|where) .*\\b(?:do|did|have) (?:i|we)\\b)`, 'i'), // "what photos do I have of red cars"
  new RegExp(`^(?:do i have|do we have|have i got|have we got|have you got|did i (?:take|make)|did we (?:take|make))(?: (?:any|some|a|the))? ${PICS}\\b(?=$| (?:of|from|with|without|in|at|where|when|on)\\b)`, 'i'),
  new RegExp(`^(?:${LOOK} )?(?:(?:the|some|a|all|any) )?${PICS} (?:of|with) (?:my|our)(?! (?:screen|desktop|window|display|monitor))\\b`, 'i'), // "pictures of my dog"
  new RegExp(`^(?:search|look|go) (?:in|through|among|for .{2,80} in) (?:all )?${MINE} ${PICS}\\b`, 'i'),
  new RegExp(`^(?:find(?: me| us)?|where(?: is|'s| are)|look for|show (?:me|us)|bring up|i(?:'m| am) looking for) (?:the|that|this|those) (?:one )?(?:photo|picture|pic|snapshot|selfie|shot)s? (?:of (?:my|our|me|us)\\b|with (?:my|our|me|us)\\b|where\\b|in which\\b|from (?:my|our)\\b)`, 'i'), // "find the photo where the kids jump into the lake"
  /^(?:find(?: me| us)?|where(?: is|'s| are)|look for|i(?:'m| am) looking for) (?:that|those) (?:one )?(?:photo|picture|pic|snapshot|shot)s? (?:of|with) \S/i, // "that picture of grandma": they have seen it before
  // "Photos from Italy", "pictures from last summer": from a place or a time are one's own; of a thing they may be anybody's.
  new RegExp(`^${LOOK} (?:(?:all|any|some)(?: of)? )?(?:the )?${PICS} (?:(?:taken|we took|i took) )?(?:from|in|at|between|before|after|since) (?:(?:last|this|yesterday|christmas|easter|new year|halloween|thanksgiving|spring|summer|autumn|fall|winter|january|february|march|april|may|june|july|august|september|october|november|december)\\b|(?:19|20)\\d\\d\\b)`, 'i'),
  new RegExp(`^${LOOK} (?:(?:all|any|some)(?: of)? )?(?:the )?${PICS} (?:taken )?from (?!(?:the|a|an|this|that|these|those|it|him|her|them|your|there|here|space|mars|nasa|wikipedia|pinterest)\\b)(?!.*\\b(?:war|movies?|films?|series|games?|news|article|book|history)\\b)[\\p{L}' -]{3,40}$`, 'iu'),
];
// With the wall in front of them, photos are their own photos.
const ANY = new RegExp(`^${LOOK} (?:(?:all|any|some)(?: of)? )?(?:the )?(?:[\\p{L}\\d'-]+ ){0,2}?${PICS}(?=$| (?:of|with|without|from|in|at|on|where|when|by|taken|before|after|since|between)\\b)`, 'iu');
const THROUGH = new RegExp(`^(?:search|look|go) (?:in|through|among) (?:all )?${MINE} ${PICS} for `, 'i'), FOR_IN = new RegExp(`^(?:search|look) for (.{2,80}?) in (?:all )?${MINE} ${PICS}$`, 'i');

const NUMBER = { first: 1, '1st': 1, one: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3, fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5, sixth: 6, '6th': 6, six: 6, seventh: 7, '7th': 7, seven: 7, eighth: 8, '8th': 8, eight: 8, ninth: 9, '9th': 9, nine: 9, tenth: 10, '10th': 10, ten: 10, eleventh: 11, '11th': 11, eleven: 11, twelfth: 12, '12th': 12, twelve: 12, last: -1 };
const NTH = `(?:(?:the |that |photo |picture |number |no\\.? ?)*(${Object.keys(NUMBER).join('|')}|\\d{1,2})(?: (?:one|photo|picture|pic))?)`;
const THIS = `(?:this|that|it|the big one|(?:this|that) (?:one|photo|picture|pic))`;
const nth = (s) => NUMBER[s?.toLowerCase()] || Number(s) || 0;

const LIKE = new RegExp(`^(?:show(?: me)?|find(?: me)?|give me|get(?: me)?|i want|see|any|are there)? ?(?:some |any )?(?:more|others?|similar(?: ones| photos| pictures)?|${PICS})(?: ones| photos| pictures)? ?(?:like|similar to|to) (?:${THIS}|${NTH})$`, 'i');
const SIMILAR = /^(?:(?:show|find|get|give)(?: me)? |any )?(?:some |the )?(?:more )?similar (?:ones|photos|pictures)$|^more of (?:these|those|this|that)(?: kind)?$/i;
const SAME = new RegExp(`^(?:(?:which|are any|do any|are some|what)(?: ones)?(?: of (?:these|those|them|${MINE} ${PICS}))?|(?:show|find|get)(?: me)?(?: all)?)(?: ${PICS})?(?: (?:that|which))?(?: (?:are|look|is))?(?: of (?:these|those|them))? ?(?:nearly|almost|basically|pretty much|practically|about|virtually|more or less|exactly)? ?(?:the same|identical|doubles|duplicates?|duplicated|(?:there )?(?:twice|double)|(?:look )?alike)(?: (?:here|(?:among|in|of|from|on) (?:these|those|them|${MINE} ${PICS}|here|the wall)))?$`, 'i');
const ALL_SAME = new RegExp(`\\b${MINE} ${PICS}\\b`, 'i');
const BIN = /^(?:(?:yes[, ]+)?(?:please )?)?(?:put|move|throw|chuck|toss|sling|dump|send|get rid of|delete|bin|remove|clean up|clear out) (?:the |those |these |all (?:the |of the )?)?(?:doubles?|duplicates?|copies|extra ones|extras|others?|worse ones|rest)(?: (?:in|into|to|away)?(?: (?:the |my )?(?:recycle )?bin| (?:the )?trash)?)?$/i;
const ALBUM = new RegExp(`^(?:make|create|build|put together|save|turn|put)(?: me)? (?:an?(?: new)? album|(?:these|those|them|this|all of (?:these|those|them))(?: ${PICS})? (?:as|into|in) an?(?: new)? album)(?: (?:of|from|out of|with) ((?:all (?:of )?)?(?:these|those)(?: ${PICS})?|them|the (?:wall|results|selected ones)|.{3,90}?))?(?:,? (?:called|named|with the name|and (?:call|name) it) (.{1,60}))?$`, 'i');
const OPEN = new RegExp(`^(?:open|show(?: me)?|enlarge|zoom (?:in on|into)|make|look at|bring up|let me see) (?:${NTH}|${THIS})(?: (?:big(?:ger)?|larger?|full ?screen|in full))?$`, 'i');
const FOLDER = new RegExp(`^(?:where is|show|open|find)(?: me)? (?:${THIS}|${NTH})(?: in (?:its |the )?(?:folder|(?:file )?explorer)| saved| kept)$|^where(?:'s| is) (?:this|that) (?:one|photo|picture)?$`, 'i');
const MORE = /^(?:(?:show(?: me)?|give me|get|load|see) )?(?:the )?(?:(?:twelve |some |even )?more(?: photos| pictures| of them| results)?|next(?: twelve| ones| page| photos)?)$/i;
const BACK = /^(?:go )?back(?: (?:to|one)(?: (?:the )?(?:wall|step|search|last (?:search|wall)))?)?$|^(?:the )?(?:previous|last) (?:search|wall|ones|photos)$|^undo (?:that|the last (?:filter|search))$/i;
const AGAIN_ALL = /^(?:(?:show(?: me)? )?(?:everything|all of them)(?: again)?|(?:start over|clear (?:the )?(?:filters?|search|wall)|new search))$/i;
const WITH_PEOPLE = /^(?:(?:and |now |but )*(?:only |just )?(?:the ones |those |ones )?(?:with|including) people(?: again)?|people are (?:ok(?:ay)?|fine)(?: again)?)$/i;
const NO_PEOPLE = /^(?:(?:and|now|but|only|show(?: me)?|the|any|some) )*(?:ones? )?(?:without|with no|no) (?:any )?(?:people|persons?|anyone|anybody|faces)(?: (?:in|on) (?:them|it))?$/i;
const ORDER = /^(?:(?:and|now|but|show(?: me)?|put|sort(?: them)?(?: by)?|the) )*(newest|latest|most recent|oldest|earliest)(?: ones?)?(?: (?:first|on top|in front))$/i;
const TAKEN = new RegExp(`^(when|where)(?: was| did i| did we|'s| is)? (?:${THIS}|${NTH})(?: (?:one|photo|picture))? ?(?:taken|shot|made|take|from)$|^(when|where) (?:did (?:i|we)|was) (?:take|shoot|make) (?:${THIS}|${NTH})$`, 'i');
const ALSO = /^(?:add|put|include|take) (?:them|those|the (?:others|rest|doubles|four|\d+))(?: (?:in|into it|to it|to the album))?(?: (?:too|as well|also))?$/i;
// Kinds of pictures that one names with a single word, so that "only landscape" is about the wall and "only joking" is not.
const KIND = /^(?:the )?(?:landscapes?|portraits?|screen ?shots?|selfies?|animals?|dogs?|cats?|birds?|flowers?|food|beach(?:es)?|mountains?|snow|water|the sea|lakes?|forests?|cit(?:y|ies)|buildings?|churches|cars?|boats?|trees?|sunsets?|sunrises?|nature|kids|children|bab(?:y|ies)|famil(?:y|ies)|friends|parties|weddings?|food|black and white|indoors?|outdoors?|night|people|faces|spring|summer|autumn|fall|winter|christmas|easter)$/i;
const NOT_THERE = /^(?:English|German|Spanish|French|Italian|Dutch|Portuguese|Polish|Russian|Turkish|Chinese|Japanese|Korean|Arabic|Hindi|Swedish|Danish|Norwegian|Finnish|Greek|Czech|Latin|Word|Excel|PowerPoint|Outlook|Chrome|Edge|Firefox|Teams|Slack|Spotify|Notepad|Google|Docs|Sheets|Gmail|PDF|Bold|Italics?|Caps|Bob|Total|Fact|General|Short|God)\b/i;
const SPOT = /^(?:the )?\p{Lu}[\p{L}'’.-]*(?: (?:and |of |de |la |le |the )?\p{Lu}[\p{L}'’.-]*){0,3}$/u, YEAR = /^(?:(?:the )?(?:year )?(?:19|20)\d\d|(?:january|february|march|april|may|june|july|august|september|october|november|december)(?: (?:19|20)\d\d)?|(?:last|this) (?:year|spring|summer|autumn|fall|winter|month|week))$/i;
/** One short thing about a wall: a place, a year or a kind. @returns the sentence for ./ask.js, or '' */
function short(t, seen) {
  const s = t.replace(/^(?:(?:and|now|but|then|so)[ ,]+)+/i, '');
  const what = /^(?:only|just) (?:the )?(.{2,40})$/i.exec(s)?.[1] || /^(.{2,40}?) (?:only|alone)$/i.exec(s)?.[1] || /^(?:what|how) about (?:the )?(.{2,40})$/i.exec(s)?.[1] || /^((?:in|from|near) .{2,40})$/i.exec(s)?.[1];
  if (what) {
    const bare = what.replace(/^(?:in|from|near) /i, ''), own = what !== bare;
    if (NOT_THERE.test(bare)) return '';
    if (SPOT.test(bare) || YEAR.test(bare)) return own ? what : `from ${bare}`;
    if (KIND.test(bare) && !own) return `only ${bare}`;
    return '';
  }
  const has = /^(?:show me |only |just )?(the ones |those |ones )?with ((?!(?:you|this|that|it|me|him|her|them|us|pleasure|your|my help|all due)\b)(?:an? |some |the |lots of )?[\p{L}-]+(?: [\p{L}-]+){0,3})$/iu.exec(s);
  return has && (has[1] || (seen && has[2].split(' ').length < 4)) ? `with ${has[2]}` : '';
}
// One thing more about the wall that is there: "only from Italy", "without people", "and last summer", "just the ones with a dog"
const MORE_ABOUT = /^(?:(?:and|now|but|ok(?:ay)?|then|please|show(?: me)?|give me|only|just|keep|i (?:only )?(?:want|mean)(?:t)?|the|those|these|ones?|photos?|pictures?|with it|again)[ ,]+)*(?:from|taken|in|at|near|during|without|with(?! (?:you|this|that|it)\b)|with no|no|not|before|after|since|between|last|on|of|where|by|excluding|except|by night|at night)\b.{1,90}$/i;
const JUST = /^(?:(?:and |now |but |ok(?:ay)? )*)(?:only|just|not)\b/i;
const DAY = /^(?:(?:and|now|but|only|just)\s+)+(?:.{0,12}\b(?:19|20)\d\d|.{0,8}(?:spring|summer|autumn|fall|winter|christmas|easter|yesterday|last \w+))$/i;
// Orders that begin like one of those and are something else.
const OTHER = /\b(?:volume|brightness|music|song|timer|alarm|minutes?|seconds|an? second|\d+ second|hours?|window|tab|screen|mouse|cursor|text|email|mail|calendar|remind|weather|play|type|write|call|google|the web|youtube|paragraph|sentence|slide|page \d|left|right|top|bottom|the middle|charge|sugar|milk|sound|voice|speak|talk|slower|faster|louder|looking|asking|my help|your help)\b/i;

const PAGE = new RegExp(`^(?:(?:open|show(?: me)?|go to|bring up|let me see) )?(?:(?:the )?(?:page |the page )?(?:called )?["“]?(?:${MINE}|your) photos["”]?|(?:the |your )?(?:photo (?:search|wall)|wall of photos|photos page))(?: page)?$`, 'i');
const GO = new RegExp(`^(?:go|look|work) through (?:all )?${MINE} ${PICS}(?: now| please)*$|^(?:index|scan|check) (?:all )?${MINE} ${PICS}(?: now| for new ones)?$|^(?:look for|find) new ${PICS}$`, 'i');
const STOP = new RegExp(`^(?:stop|pause) (?:going|looking|working)(?: through)?(?: ${MINE} ${PICS})$|^(?:stop|pause) (?:the )?(?:photo (?:scan|search|indexing))$`, 'i');
const FAR = new RegExp(`^how (?:far|many)(?: (?:are you|have you got(?:ten)?|did you get))?(?: (?:with|through))? ${MINE} ${PICS}$|^how many (?:of ${MINE} )?${PICS} (?:do i have|have i got|have you (?:seen|looked at|gone through)|are (?:left|there))$|^(?:have you|are you) (?:gone|been|done|finished|ready)(?: going)?(?: (?:with|through))? ${MINE} ${PICS}(?: yet)?$`, 'i');
const ON = new RegExp(`^(?:turn|switch) on ${S}$|^(?:turn|switch) ${S} on$|^(?:start|enable|activate|set up|use) ${S}$`, 'i'), DROP = new RegExp(`^(?:delete|forget|erase|wipe) (?:everything|all|what)(?: that)? (?:you (?:know|have|keep|kept|saved|noted|remember) (?:about|of|on|from) ${MINE} ${PICS})$|^(?:delete|erase|wipe) ${S}(?: data)?$`, 'i');
const OFF = /^(?:turn|switch) (?:off )?(?:the |your )?(photo search|face (?:groups|recognition))(?: off)?$|^(?:stop|don't|do not) (?:look(?:ing)?|search(?:ing)?|go(?:ing)?) (?:at|through|in) (?:all )?my (?:photos|pictures)$|^(?:stop|don't|do not) (group)(?:ing)? (?:my )?(?:photos|pictures|people) by (?:their )?(?:face|faces|person)$/i;
const FACES_DROP = /^(?:delete|forget|erase|wipe) (?:all )?(?:the |my )?(?:face groups?|faces|(?:names and faces|faces and names)|people in my (?:photos|pictures))$/i;
const PEOPLE = /^(?:show(?: me)?|open|who (?:is|are)) (?:the )?(?:people|faces|face groups) (?:in|on|of) my (?:photos|pictures)$|^(?:show(?: me)?|open) (?:the |my )?face groups$/i;

/**
 * @param about { wall: whether a wall is there and lately used, seen: whether the page is in front of them, same: whether doubles are on it, left: whether an album has just been made without the doubles, names: [names of people] }
 * @returns { act, … } or null. `weak`: only when photo search is switched on
 */
function command(text, { wall = false, seen = false, same = false, left = false, names = [], on = true } = {}) {
  const t = tidy(String(text).replace(/\bjust\b/gi, 'only')).replace(/[‘’]/g, "'").replace(/^(?:(?:ok(?:ay)?|great|nice|cool|thanks|thank you|yes|perfect)[,. ]+)+(?=\S+ \S)/i, '').replace(/[.!?\s]+$/, '').replace(/,? (?:please|thanks|thank you|now please)$/i, '');
  if (!t || t.length > 200 || /^(?:not|only|just) (?:now|yet|really|sure|today|here|that|it|like that|bad|a (?:moment|minute|sec(?:ond)?)|kidding|asking|curious|wondering)$/i.test(t) || /\bfrom now on\b/i.test(t) || new RegExp(`^${MINE} (?:photo|picture|pic|image)$`, 'i').test(t)) return null;
  if (ON.test(t)) return { act: 'on' };
  const off = /\b(?:off|stop|don't|do not)\b/i.test(t) && OFF.exec(t);
  if (off) return { act: /^face/i.test(off[1] || '') || off[2] ? 'offFaces' : 'off' };
  if (DROP.test(t)) return { act: 'clear' };
  if (FACES_DROP.test(t)) return { act: 'clearFaces' };
  if (PAGE.test(t)) return { act: 'page' };
  if (PEOPLE.test(t)) return { act: 'people' };
  if (GO.test(t)) return { act: 'go' };
  if (STOP.test(t)) return { act: 'stop' };
  if (FAR.test(t)) return { act: 'far' };
  let m;
  if (SAME.test(t) && (wall || ALL_SAME.test(t)) && !/\bfiles?\b/i.test(t)) return { act: 'same', all: ALL_SAME.test(t) };
  if ((m = ALBUM.exec(t))) {
    const of = m[1] || '', these = !of || new RegExp(`^(?:(?:all (?:of )?)?(?:these|those)(?: ${PICS})?|them|the (?:wall|results|selected ones))$`, 'i').test(of);
    if (these ? wall : isOwn(of) || new RegExp(`^${MINE} `, 'i').test(of)) return { act: 'album', name: clean(m[2]), ...(!these && { find: of }) };
    if (these) return null;
  }
  if (wall) {
    if (same && BIN.test(t)) return { act: 'bin' };
    if ((m = LIKE.exec(t))) return { act: 'like', n: nth(m[1]) };
    if (SIMILAR.test(t)) return { act: 'like', n: 0 };
    if ((m = FOLDER.exec(t))) return { act: 'folder', n: nth(m[1]) };
    if (MORE.test(t)) return { act: 'more' };
    if (BACK.test(t)) return { act: 'back' };
    if (AGAIN_ALL.test(t)) return { act: 'afresh' };
    if (WITH_PEOPLE.test(t)) return { act: 'narrow', said: 'people are fine', people: /^people/i.test(t) ? '' : 'some' };
    if (NO_PEOPLE.test(t)) return { act: 'narrow', said: 'without people' };
    if ((m = ORDER.exec(t))) return { act: 'narrow', said: `${m[1]} first` };
    if ((m = TAKEN.exec(t))) return { act: 'taken', what: (m[1] || m[3]).toLowerCase(), n: nth(m[2] || m[4]) };
    if (left && ALSO.test(t)) return { act: 'also' };
    if ((m = OPEN.exec(t)) && !OTHER.test(t)) return { act: 'open', n: nth(m[1]) };
  }
  if ((m = FOR_IN.exec(t))) return { act: 'find', said: m[1] };
  if (THROUGH.test(t)) return { act: 'find', said: t.replace(THROUGH, '') };
  if (isOwn(t) || (seen && ANY.test(t) && !NOT.test(t))) return { act: 'find', said: t };
  // Somebody with a name of theirs: "photos of Anna"
  if (names.length && new RegExp(`\\b${PICS}\\b|^show me `, 'i').test(t) && names.some((n) => new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'iu').test(t)) && !NOT.test(t) && !/\b(?:email|mail|message|call|text|calendar|birthday)\b/i.test(t)) return { act: 'find', said: t };
  const more = wall && !OTHER.test(t) && short(t, seen);
  if (more) return { act: 'narrow', said: more };
  if (wall && !OTHER.test(t) && (JUST.test(t) ? MORE_ABOUT.test(t) || DAY.test(t) || /^(?:and |now )?(?:only|just) (?:the )?(?:ones?|photos|pictures|those)\b/i.test(t) : /^(?:and |now |but )*(?:without|with no|from|taken)\b/i.test(t) || (/^(?:and|now|but) /i.test(t) && MORE_ABOUT.test(t)) || DAY.test(t))) return { act: 'narrow', said: t };
  return null;
  function isOwn(s) {
    return on && !NOT.test(s) && OWN.some((re) => re.test(s)) && !(/^(?:what|which)\b/i.test(s) && /\b(?:is|are) (?:my|our)\b.*\b(?:size|big|format|called)\b/i.test(s));
  }
}
const clean = (s) => (s || '').replace(/^["“'‘]|["”'’]$/g, '').trim();

module.exports = { command, nth };
