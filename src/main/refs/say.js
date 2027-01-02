'use strict';
// What people say when they want to see pictures of something, and what they say to the reference board once it is there.
// Only what is plain is taken: a picture of theirs, of something on the screen or in a file is not for here.
const { Opened } = require('../opening');
const { core } = require('../art/wish');

const VISUAL = '(?:visual |photo |picture |image |design |art |drawing |colou?r |style |pose )?';
const REF = `${VISUAL}(?:references?(?: (?:pictures?|photos?|images?|pics?|board|sheet|material|shots?))?|inspiration(?:al)?(?: (?:pictures?|photos?|images?|board))?|inspo|mood ?-?boards?)`;
const SHOW = "(?:(?:show|give|get|find|bring|pull|fetch|collect|gather|make|create|build|put together|do)(?: (?:me|us))?(?: up| together)?|i(?:'d like| want| need| would like|'m looking for| am looking for)(?: to see)?|we need|let me see|let's see|let's look at|look for|looking for|find)";
const SOME = '(?:(?:some|a few|a couple of|a|an|any|more|good|nice|great|beautiful|cool|real|actual|different|old|lots of|a bunch of|plenty of) )*';
const PLURAL = '(photos|photographs|pictures|pics|images|paintings|illustrations|drawings|sketches|engravings|artworks?|art)';
const DRAWN = /paint|illustrat|draw|sketch|engrav|\bart/;

// Somebody's own things, what is on the screen, and what has just been said: not for a search in the open.
const OWN = /\b(?:my|mine|our|ours|your|yours|his|her|their|me|us|you|him|them|it|this|that|these|those|here|myself|yourself|what|whatever|someone|somebody|everything|anything else)\b/i;
const FROM = /\b(?:i|we) (?:took|take|made|have|had|saved|sent|got|shot|copied)\b|\b(?:from|on|in|at) (?:the |a )?(?:phone|camera|pc|computer|laptop|desktop|downloads?|folder|files?|album|gallery|screen|clipboard|chat|e-?mail|mail|google|bing|pinterest|instagram|facebook|reddit|flickr|unsplash|web ?site|browser|internet|web|drive|onedrive|icloud|whatsapp|last (?:week|month|night|year)|yesterday|today|this (?:week|morning))\b/i;
const NOW = /\b(?:today'?s?|tonight|yesterday'?s?|latest|live|current|breaking|this week'?s?|right now|recent)\b/i;
const THE_ONE = /\bthe (?:receipts?|invoices?|documents?|slides?|whiteboard|screen(?:shot)?|meeting|trip|party|wedding|kids?|family|error|package|parcel|team|event|holiday|vacation|dog|cat|baby|office|class|project|product|damage|flat|apartment|menu|notes?|page|website|window|file|email|chart|table|contract|lease|agreement|bill|letter|passport|licen[sc]e|car|house|other one|same)\b/i;
// "References for my essay" are books, "inspiration for a speech" is words.
const WRITTEN = /\b(?:essays?|papers?|thesis|dissertation|reports?|articles?|citations?|bibliograph\w*|jobs?|cv|resum[eé]s?|applications?|landlords?|apa|mla|harvard|homework|assignments?|literature|stud(?:y|ies)|research|claims?|code|apis?|functions?|cells?|formulas?|speech(?:es)?|poems?|songs?|lyrics|stor(?:y|ies)|names?|titles?|slogans?|captions?|headlines?|emails?|letters?|posts?|gifts?|presents?|work ?outs?|novels?|scripts?|jokes?|employers?|employment|managers?|teachers?)\b/i;
const VIEWS = /\b(?:architecture|buildings?|houses?|homes?|cottages?|cabins?|castles?|bridges?|posters?|logos?|designs?|kitchens?|bathrooms?|bedrooms?|living rooms?|rooms?|interiors?|gardens?|patios?|balcon(?:y|ies)|tattoos?|hair ?(?:styles?|cuts?)|furniture|lamps?|chairs?|fonts?|typography|lettering|paintings?|covers?|fashion|dresses|outfits?|costumes?|patterns?|mosaics?|murals?|graffiti|packaging|labels?|flowers?|cakes?|cars?|clothes|clothing|jewel\w+|pottery|ceramics|sculptures?|statues?|stained glass|windows of|doors?|staircases?|shop ?fronts?|signs|poses?|lighting)\b/i;
// What has no look that one could photograph.
const NO_LOOK = /\b(?:weather|forecast|schedule|calendar|agenda|day|week|month|year|future|plan|plans|budget|code|command|error|messages?|e-?mails?|essay|resum[eé]|cv|cover letter|report|market|economy|answer|result|success|life|love|data|file|format|syntax|score|traffic|formula|contract|invoice|password|url|link|web ?site|page|screen|app|program|settings?|menu|graph of|function|equation|good|typical|normal|perfect)\b/i;
const RUDE = /\b(?:nudes?|naked|nudity|topless|porn\w*|sex(?:y|ual\w*)?|erotic\w*|hentai|nsfw|xxx|fetish\w*|genitals?|penis\w*|vagina\w*|vulva\w*|boobs?|tits?|gore|gory|corpses?|beheading\w*|mutilat\w*|executions?|suicides?)\b/i;

const tidy = (s) => s.replace(/[“”"]/g, '').replace(/^(?:(?:really|very|kind of|sort of|maybe|just|like) )+/i, '').replace(/[\s,]+(?:please|thanks|if you can|for me|right now|now)$/i, '').replace(/\s+/g, ' ').trim();
const good = (s, { mine = false } = {}) => s && !/^(?:my|our|the|an?|some|your|new|another)$/i.test(s) && s.length < 90 && s.split(' ').length < 13 && !OWN.test(mine ? s.replace(/\b(?:my|our)\b/gi, '') : s) && !FROM.test(s) && !NOW.test(s) && !THE_ONE.test(s) && !RUDE.test(s) && !/\b(?:and (?:then |also )?(?:put|save|send|open|make|draw|tell|write|explain)|then)\b/i.test(s);

/** "…, only photos", "real photos of": what kind they want. */
function kindIn(s) {
  const m = /[\s,]+(?:but )?(?:(?:only|just) (?:real )?(photos|photographs|drawings|paintings|illustrations)|(photos|photographs|drawings|paintings|illustrations) only|(?:no|without) (photos|drawings|paintings|illustrations))$/i.exec(s);
  if (!m) return { rest: s, kind: '' };
  const drawn = DRAWN.test((m[1] || m[2] || m[3]).toLowerCase());
  return { rest: s.slice(0, m.index), kind: (m[3] ? !drawn : drawn) ? 'drawing' : 'photo' };
}

const FOR = new RegExp(`^(?:${SHOW} )?${SOME}(${REF}) (?:for|of|on|about|with|to (?:draw|paint|sketch|build|design|make|decorate|model))(?: how to (?:draw|paint))? (.+)$`, 'i');
const NAMED = new RegExp(`^(?:${SHOW} )?${SOME}(.+?) (${REF})$`, 'i');
const MANY = new RegExp(`^(?:(?:${SHOW}|can i see|show) )?${SOME}(?:${VISUAL}reference )?${PLURAL} (?:of|with|showing) (.+)$`, 'i');
const ONE = /^(?:show (?:me |us )?|let me see |find (?:me )?|can i see |i(?:'d like| want| would like) to see )(?:an? |some |the )?(?:real |good |nice |actual )?(photo|photograph|picture|pic|image) (?:of|showing) (.+)$/i;
const LIKE = /^(?:(?:so |and )?(?:show me |i(?:'d like| want| would like) to (?:see|know) |do you know |tell me |let me see )?what (?:does |do |did |would )?)(.+?) (?:actually |really )?looks? like(?: (?:in real life|in reality|up close|exactly|from the outside|from the inside))?$/i;
const SAMPLES = new RegExp(`^${SHOW} ${SOME}(?:examples|samples) of (.+)$`, 'i');
const LAST = /^(?:i(?:'m| am)? (?:want|need|think(?:ing)? of|look(?:ing)? for|plan(?:ning)?|design(?:ing)?|build(?:ing)?|draw(?:ing)?|paint(?:ing)?) |(?=something |an? ))(.{3,100}?)(?:[,.;:]| and| so)+ (?:please )?(?:show|find|get|give) me (?:some |a few )?(references?|reference pictures|pictures|photos|inspiration)$/i;

/**
 * Do they want to see pictures of something from the open collections?
 * @returns { subject, kind: 'photo' | 'drawing' | '', how: 'refs' | 'pictures' | 'look' } or null
 */
function wanted(text) {
  const raw = String(text), t = core(raw);
  if (!t || t.length > 180) return null;
  let m;
  // "Something cosy for my café, show me some references"
  if ((m = LAST.exec(t))) return wanted(`show me ${m[2]} ${/^(?:ref|insp)/i.test(m[2]) ? 'for' : 'of'} ${m[1]}`);
  if ((m = LIKE.exec(t))) {
    const subject = tidy(m[1]);
    // "What does she look like" and "what do good ones look like" need to know more than a word.
    if (!good(subject) || NO_LOOK.test(subject) || WRITTEN.test(subject) || /^(?:he|she|they|we|i|one|ones|people|things)\b/i.test(subject)) return null;
    return { subject, kind: '', how: 'look' };
  }
  if (/\?$/.test(raw.trim()) && !/^(?:(?:hey |ok(?:ay)? )?bob,? )?(?:please )?(?:can|could|would|will) (?:you|i)\b/i.test(raw.trim())) return null;
  if ((m = FOR.exec(t))) {
    const { rest, kind } = kindIn(m[2]), subject = tidy(rest), board = /mood|board|photo|picture|image|pics?|visual/i.test(m[1]);
    if (!good(subject, { mine: true }) || (WRITTEN.test(subject) && !board) || /^(?:me|us|someone|somebody|today|work|school)$/i.test(subject)) return null;
    return { subject, kind, how: 'refs' };
  }
  if ((m = SAMPLES.exec(t))) {
    const { rest, kind } = kindIn(m[1]), subject = tidy(rest);
    return good(subject) && VIEWS.test(subject) ? { subject, kind, how: 'refs' } : null;
  }
  if ((m = MANY.exec(t)) || (m = ONE.exec(t))) {
    const { rest, kind } = kindIn(m[2]), subject = tidy(rest), said = m[1].toLowerCase();
    // "Art of" and "drawings of" without a word for showing is a title, or something that he is to make.
    if (!good(subject) || (/^art(?:works?)?$/.test(said) && !new RegExp(`^${SHOW} `, 'i').test(t)) || /^(?:make|create|build|do|give|i need|i want (?!to see)|put together)\b/i.test(t) && DRAWN.test(said)) return null;
    if (/^(?:make|create|build|do)\b/i.test(t)) return null;
    return { subject, kind: kind || (DRAWN.test(said) ? 'drawing' : /^photo/.test(said) ? 'photo' : ''), how: 'pictures' };
  }
  if ((m = NAMED.exec(t)) && !/\b(?:in|to|with|for|of|the|cell|cross|circular|null|personal|job|character)$/i.test(m[1])) {
    const { kind } = kindIn(t), subject = tidy(m[1]), board = /mood|board|photo|picture|image|pics?|visual/i.test(m[2]);
    const asked = new RegExp(`^${SHOW} `, 'i').test(t);
    if (!good(subject, { mine: true }) || (WRITTEN.test(subject) && !board) || (!asked && !board) || subject.split(' ').length > 5) return null;
    return { subject, kind, how: 'refs' };
  }
  return null;
}

// ----------------------------------------------------------------- said to the board that is there ---
const WORDS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14 };
const NTH = '(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|\\d{1,2}(?:st|nd|rd|th))';
const NUM = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|\\d{1,2})';
const PIC = '(?:pictures?|photos?|photographs?|images?|pics?|drawings?|paintings?|references?|ones?|prints?|shots?)';
const PICKED = `(?:the (?:first|last) (?!one\\b)${NUM}(?: ${PIC})?|(?:the |that |this )?(?:last|big|large|biggest|main) (?:${PIC})|(?:the )?${NTH}(?: ${PIC})?(?:(?:,? and (?:the )?|, (?:the )?)${NTH}(?: ${PIC})?)*|(?:the )?(?:numbers?|no\\.?|pictures?|photos?|images?|references?) ${NUM}(?:(?:,? and |, )(?:number )?${NUM})*)`;
const IT = '(?:this|that|it)(?: (?:one|picture|photo|image|drawing|painting|reference))?';
const ALL = '(?:(?:all (?:of )?)?(?:these|them|those)|(?:all (?:of )?)?(?:the|these|those|my) (?:pinned )?(?:references|pictures|photos|images|drawings|paintings|ones|pinned ones|pins))(?: (?:pictures|photos|references|images|ones|here))?';
const ANY = `(?:${PICKED}|${IT}|${ALL})`;

/** Which of `count` pictures the words mean. @returns { list: [0, 2], all, it } or null */
function which(words, count = 14) {
  const t = String(words).toLowerCase().trim();
  if (new RegExp(`^${IT}$`).test(t)) return { list: [], it: true };
  if (new RegExp(`^${ALL}$`).test(t)) return { list: [], all: true, pins: /\bpin/.test(t) };
  if (!new RegExp(`^${PICKED}$`).test(t)) return null;
  if (/\b(?:big|large|biggest|main)\b/.test(t)) return { list: [0] };
  let m = new RegExp(`^the (first|last) (${NUM})\\b`).exec(t);
  if (m && !/^one$/.test(m[2])) {
    const n = Math.min(count, WORDS[m[2]] || Number(m[2]));
    return { list: Array.from({ length: n }, (_, i) => (m[1] === 'first' ? i : count - n + i)) };
  }
  if (/\blast\b/.test(t)) return { list: [count - 1] };
  const nth = t.match(new RegExp(`\\b${NTH}\\b`, 'g')), list = (nth || t.match(new RegExp(`\\b${NUM}\\b`, 'g')) || []).map((w) => (WORDS[w] || parseInt(w, 10)) - 1);
  return list.length ? { list: [...new Set(list)] } : null;
}

const only = (s) => `^(?:${s})$`;
const RE = (s) => new Opened(only(s), 'i');
const VIEW = '(?:bigger|larger|large|big|closer|up close|close up|full ?screen|in detail|again|on its own)';
const COMMANDS = [
  [RE('(?:close|hide|dismiss|put away) (?:it|this|that|them|these|those)|put (?:it|this|that|them|these|those) away|(?:i(?:\'m| am) )?(?:done|finished) with (?:it|this|that|them|these|those)'), () => ({ do: 'shut' })],
  [RE('undo(?: (?:it|this|that))?|(?:bring|put|get) (?:it|that|that one|them|those) back'), () => ({ do: 'undo' })],
  [RE('(?:next|the next (?:one|picture)|(?:show me )?the next(?: one)?)'), () => ({ do: 'step', by: 1 })],
  [RE('(?:previous|(?:show me )?the (?:previous|one before)(?: one| picture)?)'), () => ({ do: 'step', by: -1 })],
  [RE(`(?:go )?back(?: to (?:the |all |all the )?(?:board|references|pictures|others|overview))?|(?:show me )?all of them again|(?:make (?:it|that) )?small(?:er)? again|show (?:me )?the (?:whole )?board`), () => ({ do: 'back' })],
  [RE('(?:show me |show |find |get |give me )?(?:some |a few )?(?:more|others?|other ones|different ones|new ones|others instead|more pictures|more photos|more references|more of (?:them|these|those))|shuffle|refresh(?: the board| them)?|(?:show me )?something else'), () => ({ do: 'more' })],
  [RE(`(?:show me |show |find |get |give me |i want |look for )?(?:some |a few )?(?:more|others?|other ones|similar (?:ones|pictures|photos)|something|things|pictures|ones)(?: that are| that look)? (?:just |a lot |more )?(?:like|similar to|along the lines of) (${ANY})`), (m, w) => ({ do: 'like', of: w(m[1]) })],
  [RE('(?:show (?:me )?|i (?:only |just )?want |give me )?(?:only|just)(?: the)? (?:real )?(photos|photographs|pictures?|drawings?|paintings?|illustrations?|art|artworks?|sketches)|(photos|photographs|drawings|paintings|illustrations|art|artworks) only|(?:no|hide|without|remove|take away)(?: the| all the)? (photos|photographs|drawings|paintings|illustrations|sketches|artworks?)'), (m) => ({ do: 'only', kind: (DRAWN.test((m[1] || m[2] || m[3]).toLowerCase())) !== !!m[3] ? 'drawing' : 'photo' })],
  [RE('(?:show (?:me )?)?(?:both|everything|all kinds|photos and drawings|drawings and photos)(?: again)?'), () => ({ do: 'only', kind: '' })],
  [RE(`(?:put|move|make|have|bring) (${ANY}) (?:first|(?:to|at|on) the (?:front|top|beginning|start)|(?:the )?(?:big|biggest|large|main)(?: one| picture)?|in the big (?:spot|place|space))`), (m, w) => ({ do: 'lead', of: w(m[1]) })],
  [RE(`swap (${PICKED}|${IT}) (?:and|with|for) (${PICKED}|${IT})`), (m, w) => ({ do: 'swap', of: w(m[1]), to: w(m[2]) })],
  [RE('swap (?:the )?(?:numbers? )?(\\w+)(?: one)? and (?:the )?(?:number )?(\\w+)(?: one)?'), (m, w) => ({ do: 'swap', of: w(`the ${m[1]}`) || w(`number ${m[1]}`), to: w(`the ${m[2]}`) || w(`number ${m[2]}`) })],
  [RE(`(?:unpin|let go of|don't keep|do not keep) (${ANY})`), (m, w) => ({ do: 'pin', of: w(m[1]), on: false })],
  [RE(`(?:pin|keep|hold on to|i (?:really )?(?:like|love|want to keep)) (${ANY})`), (m, w) => ({ do: 'pin', of: w(m[1]), on: true })],
  [RE(`(?:remove|delete|take (?:away|out|off|down)|get rid of|lose|hide|drop|throw (?:away|out)|i don't (?:like|want|need)|not) (${ANY})|(?:take|throw) (${ANY}) (?:away|out|off|down)`), (m, w) => ({ do: 'drop', of: w(m[1] || m[2]) })],
  [RE(`(?:who (?:made|took|drew|painted|did|shot|created)|where (?:is|are|did|does)|whose (?:picture |photo |work )?(?:is|are)|(?:tell me )?(?:more )?about|what is|what's|who is|can i use) (${ANY})(?: (?:come )?from| by)?`), (m, w) => ({ do: 'who', of: w(m[1]) })],
  [RE(`(?:what(?:'s| is)|show me|who(?:'s| is)) the (?:licen[sc]e|author|artist|photographer|painter|credit|source)(?: (?:of|for) (${ANY}))?`), (m, w) => ({ do: 'who', of: m[1] ? w(m[1]) : { list: [], it: true } })],
  [RE(`(?:open|show me|go to) (?:the )?(?:page|web ?site|source|link|original)(?: (?:of|for|from) (${ANY}))?`), (m, w) => ({ do: 'page', of: m[1] ? w(m[1]) : { list: [], it: true } })],
  [RE(`(?:please )?(?:put|place|collect|gather|save|turn|export|copy|paste|make) (?:${ALL}|it all|the board|everything) ?(?:all )?(?:in|into|to|as|on) (?:a |an |one |my )?(?:new |single )?(?:word )?(document|doc|word|word file|page|file|pdf)|(?:make|create|write) (?:me )?a (?:word )?(document|doc) (?:of|from|with|out of) (?:${ALL}|the board)`), () => ({ do: 'document' })],
  [RE(`(?:save|keep|store|export|download) (?:the |this |my |these |all (?:the |of )?(?:the )?)?(?:whole |reference |mood ?)?(?:board|references|pictures|them|these|it all|mood ?-?board)(?: (?:as|to|in|for later).*)?`), () => ({ do: 'save' })],
  [RE(`(?:save|download|store) (${PICKED}|${IT})(?: (?:as|to|in) (?:my |a )?(?:pictures|picture|file|png|jpe?g|computer|pc))?`), (m, w) => ({ do: 'saveone', of: w(m[1]) })],
  [RE('(?:close|hide|put away|get rid of|dismiss|take away|clear) (?:the |this |my |these |all )?(?:reference |mood ?)?(?:board|references?|pictures|mood ?-?board|photos)|put (?:the board|the references|them|these) away|(?:i\'m )?done with (?:the |these )?(?:board|references|pictures)'), () => ({ do: 'close' })],
  [RE(`(?:make|build|create|show(?: me)?|give me|i want|do|turn) (?:me )?(?:an? )?(?:3-?d )?(?:hologram|holographic model|3-?d (?:model|version|view)) (?:of|from|like|out of|after) (${ANY})|(?:turn|make|build|show(?: me)?|put) (${ANY}) (?:into (?:an? )?(?:3-?d )?(?:hologram|3-?d model|model)|in 3-?d|as (?:an? )?(?:3-?d )?(?:hologram|model|3-?d model))`), (m, w) => ({ do: 'holo', of: w(m[1] || m[2]) })],
  [RE(`(?:(?:show me|open|enlarge|zoom (?:in )?(?:on|into)|blow up|let me see|look at|go to|let's see|take|pick|make) )?(${PICKED}|${IT}|${NUM})(?: ${VIEW})*(?: (?:please|a bit|again))?`), (m, w, t) => (/^(?:take|pick|make) /i.test(t) && !new RegExp(` ${VIEW}`, 'i').test(t) ? null : new RegExp(only(IT), 'i').test(t) || (/^(?:(?:show me|let me see|go to) )?(?:it|this|that)$/i.test(t)) ? null : { do: 'open', of: w(new RegExp(only(NUM), 'i').test(m[1]) ? `number ${m[1]}` : m[1]) })],
];

/** What is wanted of the board that is up. @param count how many pictures are on it @returns { do, of, ... } or null */
function about(text, count = 14) {
  const t = core(text).replace(/,/g, ' ,').replace(/\s+/g, ' ').replace(/ ,/g, ',');
  if (!t || t.length > 140 || (/\?$/.test(String(text).trim()) && /^(?:how|why|when|is|are|do|does)\b/i.test(t))) return null;
  for (const [re, make] of COMMANDS) {
    const m = re.exec(t);
    if (!m) continue;
    const found = make(m, (words) => which(words, count), t);
    if (found && (!('of' in found) || found.of) && (!('to' in found) || found.to)) return found;
  }
  return null;
}

const SPAN = new RegExp(`\\b(?:${PICKED}|${ALL.replace('(?:the|these|those|my)', '(?:the|these|those)')})(?!\\w)`, 'i');
/**
 * "Draw it like the second one", "paint something like these", "draw the third in pencil": a picture of the board as a pattern.
 * @returns { said: the same with "this picture" in the place of the picture, of } or null
 */
function pattern(text, count = 14) {
  const t = core(text), first = /^(?:draw|paint|sketch|trace|copy|redraw|repaint|make|create|design|generate|do|illustrate|use|give me|i want|recreate|turn|change)\b/i;
  if (!first.test(t) || t.length > 200) return null;
  let m = SPAN.exec(t), of = m && which(m[0].toLowerCase(), count);
  if (!of) {
    m = /\b(?:this|that) (?:one|picture|photo|image|drawing|painting|reference)\b|\b(?:like|style of|draw|paint|sketch|trace|redraw|use) (this|that|it)\b(?! (?:like|one|picture|photo|image|drawing|painting|reference))/i.exec(t);
    if (!m) return null;
    if (m[1]) m = { 0: m[1], index: m.index + m[0].length - m[1].length };
    of = { list: [], it: true };
  }
  return { said: `${t.slice(0, m.index)}this picture${t.slice(m.index + m[0].length)}`, of };
}

module.exports = { wanted, about, which, pattern, RUDE };
