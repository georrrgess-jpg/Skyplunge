'use strict';
// Which tool makes a thing, by the name of the thing. There is one table for all who ask: a wish that is plainly for one tool
// begins without a model (`sure` below), the model on the screen hears of the tools that make such things (../parts/craft.js),
// and a part of a larger wish finds its tool ("make a logo" between an essay and a beat).
//
// A tool's own `wants` still comes first: it knows more about its things than a name can tell. What is here is all that people
// call a thing by, so a new noun is a word in a list and no new rule.
const { plain, elsewhere, MAKE: DOING, NEED } = require('./picture/wishes');

/**
 * What one can ask for, each line with its maker. A name stands at the end of what is wished for: "a poster of a drum kit" is
 * a poster, and "a game poster" is one, too.
 *   to    the key of the tool; a tool that is not there is passed over
 *   names the thing, as people call it
 *   size  what it is made in when they have said nothing, for ./picture/wishes.js
 *   sure  'yes': its name is enough to begin, 'form': only when they say as what (a PDF, to print, two pages), as it may also be
 *         meant to be typed into what is open, 'said': the same, and without that nobody is told of it, 'no': the model hears of it and chooses. Or a function of { how, after, all }
 */
const ON_PAPER = /\b(?:pdf|docx?|word (?:file|document|doc)|as an? (?:document|file)|(?:to|can|for) (?:print|printing)|print(?:able|ed)|on paper|to (?:hand|give) out|hand ?outs?|to sign|(?:one|two|three|four|five|six|\d+)[- ]?(?:pages?|sides?|pager)|a[45]|letter ?head|designed|(?:nicely|well|properly) (?:laid out|set|designed|formatted)|good[- ]looking|professional(?:ly)?[- ](?:looking|designed))\b/;
const NOT_PAPER = /\b(?:study|style|bug|error|crash|expense|status|credit|weather|traffic|spam|abuse|pull|merge|github|jira|bank|excel|spreadsheet|sql|analytics)\b/;
const PRODUCTS = [
  { to: 'document', sure: 'yes', names: '(?:cvs?|c v|resumes?|résumés?|curriculum vitae|invoices?|(?:price|cost) (?:quotes?|estimates?)|cost estimates?|receipts?|letter ?heads?|cover letters?|covering letters?|letters? of (?:recommendation|motivation|reference)|reference letters?|hand ?outs?|fact ?sheets?|info ?sheets?|(?:information|data) sheets?|newsletters?|parish magazines?|club magazines?|brochures?|booklets?|(?:user|instruction|training|employee|staff|house|owner\'?s) (?:manuals?|guides?|hand ?books?)|hand ?books?|manuals?|business plans?|business proposals?|project proposals?|white ?papers?|case stud(?:y|ies)|annual reports?|recipe (?:books?|booklets?|collections?|sheets?)|cook ?books?|(?:concert|theat(?:er|re)|school|event|wedding|festival|conference|order of service) program(?:me)?s?|orders? of service|(?:flat ?share|house ?share|rental|lease|sub-?let|tenancy|lodger|loan|service|work|freelance|sales|purchase|babysitting|cleaning|roommate|partnership|confidentiality|non-?disclosure|consulting) (?:agreements?|contracts?)|agreements?|contracts?|ndas?|house rules|lesson plans?|sign[- ]?up sheets?|order forms?|registration forms?|consent forms?|permission slips?|feedback forms?|packing slips?|delivery notes?|wine lists?|one[- ]pagers?|meeting minutes|press releases?)' },
  { to: 'document', sure: 'form', names: '(?:reports?|letters?|proposals?|quotes?|quotations?|estimates?|guides?|instructions|agendas?|itinerar(?:y|ies)|programmes?|terms and conditions|polic(?:y|ies)|timetables?|price lists?|dossiers?|specifications?|menu cards?)' },
  { to: 'document', sure: 'said', names: '(?:programs?|work ?sheets?|check ?lists?|(?:project |action |marketing |training |care |lesson )?plans?|overviews?|summar(?:y|ies)|documents?|papers?|articles?|essays?|stor(?:y|ies)|recipes?|forms?|profiles?|biograph(?:y|ies)|reviews?|magazines?|briefs?|quiz(?:zes)?|tests?|exams?|lists?|tables?|schedules?)' },
  { to: 'picture', sure: 'yes', size: 'a4 landscape', names: '(?:wall|desk|advent|birthday|photo|family|perpetual|printable|(?:20\\d\\d )?year(?:ly)?) (?:calendars?|planners?)|calendars? page' },
  { to: 'picture', sure: ({ all }) => /\bprint|\bposters?\b|\bpdf\b|\bto hang\b|\bon paper\b|\bfridge\b|\bwall\b|\ba[345]\b|\b(?:write|fill) (?:in|on|out)\b/.test(all) || /\bcalendars? (?:page )?for (?:the (?:month|year) )?(?:of )?(?:january|february|march|april|may|june|july|august|september|october|november|december|20\d\d)(?: 20\d\d)?(?= |$)(?! (?:at|with (?:my|the) (?:meetings?|appointments?|events?)))/.test(all), size: 'a4', names: '(?:(?:weekly |monthly |daily |week |day |month |meal |family |habit |study |workout |training |cleaning |chores? |holiday |garden |budget |reading |revision |homework |exam )+(?:planners?|plans?|trackers?|charts?|calendars?|schedules?|sheets?)|planners?|rotas?|rosters?|habit trackers?|chore charts?|reward charts?|star charts?|height charts?|calendars?|bingo cards?|score ?cards?|family trees?)' },
  { to: 'picture', sure: 'yes', size: 'a4 landscape', names: '(?:(?:seating|table|sitting) (?:plans?|charts?|arrangements?)|seat plans?)' }, // for guests it hangs at the door
  { to: 'picture', sure: 'yes', size: 'a4', names: '(?:comics?(?: strips?| pages?| books?)?|(?:colou?ring|activity) (?:books?|pages?|sheets?|pictures?)|cut[- ]?outs?|paper dolls?|board games?|(?:raffle|concert|event|entry|party|drinks?) tickets?|(?:sticker|stamp) (?:sheets?|sets?|packs?)|sheets? of (?:stickers?|labels?|stamps?)|sets? of (?:stickers?|labels?|badges?)|gift tags?|name (?:tags?|badges?|plates?)|(?:table|place) (?:numbers?|cards?|names?)|bunting|wine labels?|jam (?:jar )?labels?|book ?plates?|trading cards?|playing cards?|treasure maps?|door hangers?|mood ?boards?|magazine covers?|zines?)' },
  { to: 'picture', sure: 'yes', size: 'square', names: '(?:(?:t[- ]?shirts?|tee ?shirts?|tees?|hoodies?|sweat ?shirts?|jerseys?|kits?|mugs?|tote ?bags?|caps?|badges?|patch(?:es)?|emblems?|crests?|coats? of arms|flags?|pennants?|stickers?|tattoos?|skateboards?|phone ?cases?|beer ?mats?)(?: (?:designs?|prints?|graphics?|logos?|motifs?))|t[- ]?shirts?|tee ?shirts?|hoodies?|sweat ?shirts?|mugs?|tote ?bags?|(?:club |team |school |scout )?(?:badges?|crests?|emblems?|pennants?|flags?)|coats? of arms|(?:club|team|football|soccer) (?:kits?|jerseys?))' },
  { to: 'picture', sure: ({ after }) => /^ (?:for|at|of) .*\b(?:part(?:y|ies)|dinners?|lunch|brunch|supper|barbecue|bbq|picnic|wedding|birthday|christmas|easter|thanksgiving|feast|buffet|banquet|(?:pop[- ]?up|food) \w+)\b/.test(after), size: 'a4', names: '(?:dinner |lunch |party |drinks |food |cocktail |tasting )?menus?' },
  { to: 'picture', sure: 'no', names: '(?:info ?graphics?|(?:floor|flat|apartment|house|garden) ?plans?|book ?covers?|illustrations?|web banners?|email (?:headers?|banners?)|signs?|labels?|bookmarks?|stationery|branding|brand kits?|style ?guides?)' },
  { to: 'program', sure: 'yes', names: '(?:(?:web |online |interactive |html )?dash ?boards?(?: page| app| site)?|(?:rsvp|landing|start|home|wedding|event|countdown|portfolio|product|sales|donation|sign[- ]?up|booking|contact|about|coming soon|invitation|download|pricing) (?:web ?)?(?:pages?|sites?)|(?:online|web|digital|interactive) (?:portfolios?|forms?|quiz(?:zes)?|calculators?|menus?|invitations?|polls?|surveys?|galler(?:y|ies)|timelines?|maps?|stor(?:y|ies)|cv|resumes?|converters?|games?|toys?)|(?:[\\w-]+ )?(?:calculators?|converters?|generators?|trackers?|planners?|quiz(?:zes)?|counters?|scoreboards?|soundboards?|simulators?|visuali[sz]ers?) (?:apps?|pages?|tools?|web ?sites?)|chrome extensions?|browser extensions?|quiz (?:games?|apps?))' },
  { to: 'program', sure: ({ after }) => /^ (?:where|on which|in which|that (?:lets|shows|counts|tells|asks|helps|converts|calculates|reminds|picks|tracks|lists|sorts|collects|plays|works|people)|(?:people|guests|visitors|customers|kids|students|members|i|we|you|they) can)\b/.test(after), names: '(?:pages?|sites?|web ?forms?|(?:small |little |simple )?(?:tools?|calculators?|converters?|trackers?|generators?|scoreboards?|counters?))' },
  { to: 'music', sure: ({ after }) => !/^ (?:from|of|out of) (?:this|that|the|my|a (?:song|video|file|clip|recording))\b/.test(after), names: '(?:ring ?tones?|(?:podcast|radio(?: show)?) (?:intros?|outros?|openers?|openings?|stings?)|notification sounds?|alarm (?:sounds?|tones?)|jingles?|intro (?:music|tunes?|themes?)|outro (?:music|tunes?)|theme (?:tunes?|songs?|music)|background (?:music|tracks?)|backing tracks?|(?:game|film|menu|hold|waiting|elevator|lift|lounge|study|sleep|party|christmas|wedding|dance|workout) music|soundtracks?|bass ?lines?|drum (?:beats?|loops?|patterns?|tracks?)|instrumentals?)' },
  { to: 'motion', sure: 'yes', names: '(?:(?:animated |short |explainer |motion |kinetic |typography |lyrics? |intro |outro |teaser |title |logo |text |promo |birthday |greeting |promotional |story |countdown )+(?:videos?|animations?|clips?|films?|graphics|sequences?|reveals?|stings?|intros?|outros?|gifs?)|explainers?|video (?:intros?|outros?)|(?:podcast|radio) (?:(?:intro|outro) )?(?:videos?|animations?)|(?:channel|youtube|twitch|stream|logo|title) (?:intros?|outros?|animations?|stings?|reveals?)|(?:bar )?chart races?|bar races?|gifs?|animated (?:gifs?|logos?|charts?|bar charts?(?: races?)?|posters?|invitations?|cards?|stories|story|banners?|infographics?|maps?|timelines?|slides?)|motion graphics)' },
  { to: 'blender', sure: 'no', names: '(?:3-?d (?:models?|scenes?|renders?|animations?|characters?|figures?|logos?|text|trees?|houses?)|low[- ]poly [\\w-]+|renders?|renderings?)' },
  { to: 'shape', sure: 'no', names: '(?:3-?d prints?|cookie cutters?|phone (?:stands?|holders?)|brackets?|enclosures?|key ?rings?|key ?chains?|figurines?|laser[- ]cut [\\w-]+)' },
  { to: 'circuit', sure: 'no', names: '(?:circuits?|breadboards?(?: layouts?)?|wiring (?:diagrams?|plans?)|schematics?)' },
  { to: 'slides', sure: 'no', names: '(?:slides?|slide ?shows?|(?:slide |pitch )decks?|presentations?|power ?points?|key ?notes?|photo ?shows?|(?:research|scientific|conference) posters?)' },
  { to: 'notebook', sure: 'no', names: '(?:jupyter notebooks?|data analys[ie]s|simulations?|heat ?maps?|histograms?|scatter ?plots?|box ?plots?|(?:charts?|graphs?|plots?) from (?:data|a csv))' },
];
const WORDS = PRODUCTS.map((p) => ({ ...p, re: new RegExp(`(?<![\\p{L}\\p{N}-])(?:${p.names})$`, 'u') }));

const BEFORE = /^(?:the|my|our|his|her|their|this|that|these|those|your|all|every|each|both)$/;
/** Where what it is ends and what it is about, for or on begins. */
const ENDS = / (?:for|till|until|to|in|on|about|with|without|from|comparing|between|starting|going|made|and|or|that|which|at|by|as|into|is|are|so|because|where|when|who|whose|if|not|than|i|you|we|they|people|guests|kids|children|visitors|customers|students|members|please|showing|saying|says|called|named|titled|based|using|like|shaped|out of|listing|explaining|describing|of(?! (?:service|arms|recommendation|motivation|reference|stickers?|labels?|badges?|stamps?)\b))(?= |$)/;
let begins = null;

/**
 * The thing that a sentence asks to be made, by its name alone.
 * @returns { thing, how: what stands before it, article, after, all, made: whether a word of making was said, entry: its line above or null }, or null when nothing is to be made
 */
function productOf(text) {
  const t = plain(text).replace(/ (?:number|page|slide) \d+$/, '');
  if (!t || t.length > 600) return null;
  begins ||= new RegExp(`^(?:(${DOING}|(?:write|type|set|model|render|compose|code|program(?:me)?|develop|animate|record|illustrate|draw|draft|turn out))|${NEED})(?: (?:me|us|myself|my \\w+|him|her|them|up))? (?:(an?|one|another|some|two|three|four|five|six|\\d+|a couple of|a few|several|my|our|the|his|her|their|this|that|these|those|your) )?(.+)$`, 'u');
  const [, verb = '', article = '', rest = ''] = begins.exec(t) || [];
  if (!rest) return null;
  const cut = ENDS.exec(` ${rest}`), head = (cut ? ` ${rest}`.slice(0, cut.index) : ` ${rest}`).trim(), after = cut ? ` ${rest}`.slice(cut.index) : '';
  if (!head || head.split(' ').length > 9) return null;
  // The longest name says the most: a floor plan is no plan of work.
  let entry = null, thing = head.split(' ').at(-1);
  for (const p of WORDS) { const [name] = p.re.exec(head) || []; if (name && (!entry || name.length > thing.length)) [entry, thing] = [p, name]; }
  const how = head.slice(0, head.length - thing.length).trim();
  return { thing, how, article, after, all: ` ${rest}`, made: !!verb, entry };
}

/**
 * The tool that such a thing is for. @param has (key) => whether there is that tool
 * @returns { key, size, sure } or null
 */
function madeBy(text, has = () => true) {
  const p = productOf(text), { entry } = p || {};
  if (!entry && has('motion') && WHOLE[0][1].test(plain(text))) return { key: 'motion', size: '', sure: false, thing: 'video' };
  if (!entry || !has(entry.to)) return null;
  const { to: key, size = '' } = entry, said = String(text);
  const paper = ON_PAPER.test(p.all) || (/\bpdf\b/i.test(said));
  if (elsewhere(said, p.after)) return null; // in a program of theirs, on the screen, or with a second errand
  let sure = entry.sure === 'yes' || (/^(?:form|said)$/.test(entry.sure) && paper) || (typeof entry.sure === 'function' && !!entry.sure(p));
  // "Write a report" may be meant for what is open, "an error report" is none that is laid out; and "my CV" is there already.
  if (key === 'document' && NOT_PAPER.test(`${p.how} ${p.thing}`)) return null;
  if (key === 'document' && entry.sure === 'yes' && !p.made) sure = false;
  if (BEFORE.test(p.article) && !(p.made && /^(?:my|our|the)$/.test(p.article) && (p.how || /^ (?:for|about|with)\b/.test(p.after)))) sure = false;
  // More is needed than a name: what it is for or about, or what kind of one.
  if (sure && !p.after.replace(/\b(?:i|we|you|they|can|could|to|print|as|an?|the|in|for|me|us|pdf|word|file|document|on|paper|please|out|hand|that|with|and)\b/g, '').trim() && !p.how.replace(/\b(?:new|word|pdf|nice|simple|good|beautiful|small|big|short|quick|modern|professional|printable|proper|blank|empty|really|very|one|two|page|weekly|monthly|daily)\b/g, '').trim() && !/ /.test(p.thing)) sure = false;
  // "Do my invoice" is a task they have shown him; "do a seating plan for the wedding" is a new thing.
  if ((/^do\b/.test(plain(said)) && !(/^(?:an?|one|another|some|two|three)$/.test(p.article) && /^ for\b/.test(p.after))) || WHOLE.some(([to, re]) => to !== key && re.test(p.all))) sure = false;
  return entry.sure === 'said' && !sure ? null : { key, size, sure, thing: p.thing };
}

/** Said of the screen, of the day or of files: whoever asks for one of these wants no maker, and the model is not told of any. */
const ORDINARY = /(?:^| )(?:folders?|director(?:y|ies)|files?|copy|copies|back ?ups?|duplicates?|short ?cuts?|bookmarks?|tabs?|windows?|desktops?|accounts?|passwords?|profile|logins?|playlists?|reminders?|timers?|alarms?|stop ?watch|count ?downs?|events?|appointments?|meetings?|calls?|phone calls?|video calls?|entry|entries|notes?|sticky notes?|lists?|to-?do lists?|shopping lists?|tasks?|reservations?|bookings?|payments?|purchases?|orders?|deposits?|donations?|decisions?|choices?|mistakes?|differences?|sense|sure|changes?|screen ?shots?|recordings?|widgets?|groups?|channels?|servers?|repo(?:sitory|sitories)?|branch(?:es)?|commits?|pull requests?|issues?|tickets?|rules?|filters?|labels?|columns?|rows?|cells?|tables?|spread ?sheets?|sheets?|formulas?|macros?|e-?mails?|mails?|messages?|texts?|repl(?:y|ies)|comments?|posts?|tweets?|contacts?|connections?|network|space|room|backup|noise|sound|coffee|tea|dinner|lunch|breakfast|toast|cake|food|friends?|money|progress|way|point|wish|guess|joke|suggestions?|ideas?|questions?|answers?|plan|sentence|paragraph|word|heading|title|line|break|fuss|difference|bit|lot|thing|things|something|anything|it|that|this|them|one|ones|bigger|smaller|version|sum|total|average|search|purchase|time ?lines?|interactive models?|models?|diagrams?|flow ?charts?|charts?|graphs?|mind ?maps?|drawings?|sketch(?:es)?|paintings?|pictures?|holograms?|study guides?|flash ?cards?|poems?|essays?|jokes?|haikus?|help|book|hotel|flight|table for \w+|new|more|less)$/;
/** A thing is to be made whose name no table knows: then the model hears in one line what there is. */
/** @param named also one whose name is known, when nobody takes it as it was said: "a flat plan" is no plan for the week */
function unknown(text, { named = false } = {}) {
  const p = productOf(text);
  if (!p || (p.entry && !named) || !p.made || !/^(?:an?|one|another|some|two|three|four|five|six|\d+|a few|several)$/.test(p.article)) return false;
  if (/^(?:put|do|write|type|set|record|draw)\b/.test(plain(text)) || elsewhere(text, p.after)) return false;
  return !/\b(?:timers?|clocks?|to-?do|templates?|tutorials?|counter|meter|picker|bar|bench|wallpapers?|backgrounds?)\b/.test(`${p.how} ${p.thing}`) && !ORDINARY.test(`${p.how} ${p.thing}`.trim()) && !/^\d+$/.test(p.thing);
}

const WHOLE = [
  ['motion', /^(?:turn|make|convert) (?:my|the|our|this) (?:[\w-]+ )?(?:presentation|slides|deck|slide ?show|poster|flyer|logo) into an? (?:[\w-]+ )?(?:video|film|movie|animation|clip|gif)\b/],
  ['blender', /\bin blender\b/], ['circuit', /^(?:make|build|design|wire(?: up)?|create) .*\b(?:arduino|esp32|raspberry pi pico)\b/], ['shape', /^3-?d[- ]?print (?:an?|the|some|two)\b/],
  ['music', /^set (?:it|them|that|this|the [\w-]+) to music\b/], ['audio', /^(?:cut|clean up|edit|master|trim) (?:my|the|our|this) (?:[\w-]+ ){0,2}(?:recording|podcast|voice memo|interview|episode)\b/],
  // A chart is drawn from rows that are there; without any it would be made up.
  ['notebook', /^(?:make|create|draw|plot)(?: me)? (?:an? |the )?(?:[\w-]+ )?(?:charts?|graphs?|plots?) (?:of|from|with|about) (?:it|them|their|that|this|those|the (?:data|numbers|results?|prices|findings|figures))\b/],
];

// For a part of a larger wish. A tool's own `wants` is careful, as a yes begins work without a question: "make a logo" alone may be
// meant in many ways. Between an essay and a beat "a logo for the band" is plainly a thing to be made, so there the name is enough.
const NAMES = {
  slides: /\b(?:slides?|slide ?shows?|(?:slide |pitch )?decks?|presentations?|power ?points?)$/,
  picture: /\b(?:posters?|flyers?|logos?|banners?|(?:(?:book|album|front|title) )?covers?|cover (?:pictures?|images?|art)|thumbnails?|invitations?|business cards?|labels?|infographics?)$/,
  music: /\b(?:beats?|songs?|tracks?|melod(?:y|ies)|jingles?|loops?|soundtracks?|tunes?|bass ?lines?|theme songs?|background music)$/,
  blender: /\b(?:3-?d (?:models?|scenes?|renders?|animations?|characters?|figures?))$/,
  circuit: /\b(?:circuits?|breadboards?(?: layouts?)?|wiring diagrams?)$/,
  program: /\b(?:web ?sites?|web ?pages?|landing pages?|web apps?|browser games?|(?:python|bash|node|power ?shell) scripts?)$/,
};
const MAKE = /^(?:please )?(?:make|create|build|design|write|draft|compose|produce|develop|generate|prepare|come up with|put together|render|animate|draw|record|code|model|do)(?: me| us)? (?:(?:an?|the|some|one|two|three|my|our|another) )?/;
// Everything of one place that is named in a row is one thing: a tree, a rock and a campfire are a scene.
const SCENES = new Set(['blender', 'shape', 'circuit']);

/** @returns the key of the tool, or '' */
function partOf(text, has) {
  const t = String(text).trim().toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, ''), whole = WHOLE.find(([, re]) => re.test(t));
  if (whole) return whole[0];
  if (!MAKE.test(t)) return '';
  const own = madeBy(text, has), head = t.replace(MAKE, '').split(/ (?:about|on|of|for|with|in|from|that|which|to|at|under|as|using|based|like|where|showing|called|named|out of|made)\b|[,:(]/)[0].trim();
  return Object.keys(NAMES).find((k) => NAMES[k].test(head)) || (own?.sure ? own.key : '');
}

module.exports = { partOf, SCENES, productOf, madeBy, unknown, ON_PAPER };
