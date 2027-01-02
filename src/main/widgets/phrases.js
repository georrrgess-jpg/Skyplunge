'use strict';
// Understands what people say to the widgets on their screen, on this PC and in a blink.
// What it is not sure of it leaves alone. Then the model decides, who can fill them too.
const { clean } = require('../local');
const byName = require('./by-name');
const { readWhen, readSpan, spanIn, toNumber, NUMBER, cap } = require('../tasks/when');
const { asSaid } = require('../dictation/words');
const { readLook, COLOUR, FONT, fontOf, colourOf } = require('./look');
const { rx, rxi } = require('../patterns');
const { ANOTHER_TIME } = require('../sense/kind');
const { isShopping, which } = require('./shopping');
const { named: calledSo } = require('../talk/call-it');
const { amended, corrects } = require('./amended');
const { ordered } = require('../hand/words');

const BACK_MS = 300000; // and for this long what was taken off a list can be missed there
const FRESH_MS = 120000; // for this long "it" may be the widget they just talked about
const BARE_MS = 45000; // ...and "make it blue", which could be about a document, only for this long
const WRITING_MS = 12000; // with a document before them it soon means the document

// Programs that have lists of their own, and places a list may have to go.
const ELSEWHERE = /\b(?:in|on|to|into|onto|inside|using|with|via|from|through)\s+(?:my |the |our |an? |this |that )?(?:new )?(?:microsoft |google |ms )?(?:word|excel|powerpoint|outlook|onenote|notepad|notion|asana|jira|trello|todoist|to do|keep|docs?|sheets?|slides?|spreadsheet|document|e-?mail|mail|browser|chrome|edge|website|web ?page|page|file|table|calendar|slack|teams|evernote|obsidian|github|confluence|clickup|airtable|amazon|instacart|paint|canva|figma)\b/i;
const HERE = /,? (?:up )?(?:on|to|in|at) (?:(?:the |my )?(?:top |bottom |corner |side )?(?:of |on )?(?:the |my )?(?:screen|desktop)|(?:the |my )?widgets?)\b/i;
const NAMED = 'shopping|grocery|groceries|packing|reading|watch|wish|bucket|guest|gift|chores?|cleaning|moving|travel|holiday|vacation|morning|evening|bedtime|homework|study|project|launch|meeting|agenda|christmas|party|camping|gym|workout|supplies|errands?|weekend|today\'?s|daily|weekly|punch|onboarding|inventory|hardware|book|movie|playlist ideas|menu|meal|ingredients?';
const MAKE = '(?:make|create|start|give me|show me|put up|pull up|add|open(?: up)?|bring up|set up|begin|i need|i want|i\'d like|get me|new|build)';
const WIDGET = '(?:widgets?|cards?|panels?)';

const care = { now: 'now', soon: 'soon', certain: 'certain' };
const strip = (s) => s.replace(/^["“'‘]+|["”'’.,!]+$/g, '').trim();
// Speech has no commas. Of a row of things that everybody has to buy or pack, each word is one; anything else stays whole.
const GOODS = new Set('milk eggs bread butter cheese flour sugar salt pepper rice pasta tea coffee juice water beer wine yoghurt yogurt cream ham bacon chicken beef pork fish salmon tuna sausages mince apples bananas oranges lemons limes grapes strawberries blueberries tomatoes potatoes onions garlic carrots cucumber lettuce spinach broccoli peppers mushrooms avocado avocados cereal oats honey jam ketchup mayo mustard oil vinegar crisps chips biscuits cookies chocolate crackers nuts soap shampoo toothpaste toothbrush deodorant tissues bleach nappies diapers batteries candles socks shirts shorts trousers jeans jumper underwear pyjamas shoes sandals towel towels passport tickets charger sunscreen sunglasses hat camera pizza sushi tacos burgers curry pasta ramen salad'.split(' '));
// The first word says what sort: "chicken soup", "peanut butter", "milk chocolate" are one thing.
const SORT = /\b(?:(?:chicken|beef|fish|tomatoes|peanut|coffee|potatoes|garlic|tuna|rice|ham|beer|cream|nuts?|salt|vinegar|cheese|lemons?) (?:juice|oil|cream|cheese|soup|bread|cake|butter|sauce|rolls?|stock|pie|salad|water|vinegar|flour|milk|cookies|biscuits|chips|crisps|burgers|pasta|pizza|curry|crackers)|milk chocolate|(?:chocolate|butter|oats?) (?:milk|biscuits|cookies|cake|chicken|curry)|(?:pasta|pepper) (?:salad|sauce)|(?:beer|chocolate) batter)\b/i;
function apart(row) {
  const words = row.split(/\s+/);
  return words.length > 1 && words.length < 13 && words.every((w) => GOODS.has(w.toLowerCase())) && !SORT.test(row) ? words : [row];
}
/** "Milk, eggs and mac and cheese" are three things. */
// What is bought, cooked or called as one thing, with an "and" in it.
const ONE_THING = /\b(?:mac(?:aroni)? and cheese|salt and pepper|salt and vinegar|oil and vinegar|fish and chips|gin and tonics?|(?:vodka|rum) and \w+|bread and butter|bed and breakfast|pros and cons|rock and roll|peanut butter and (?:jelly|jam)|black and \w+(?: \w+)?|washing and ironing|surf and turf|cookies and cream|bits and (?:pieces|bobs)|arts and crafts|drag and drop|copy and paste|research and \w+|sweet and sour(?: \w+)?|ham and cheese|ham and eggs|bangers and mash|strawberries and cream|cheese and onion crisps|half and half|head and shoulders|nuts and bolts|pen and paper|wash and go|mum and dad|mom and dad|cup and saucer|hook and loop|(?:hansel and gretel|romeo and juliet))\b/gi;
function things(said) {
  const kept = [], back = (t) => t.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i]);
  // "Mac and cheese and dish soap" are two: what belongs together is held together first.
  const s = strip(said.replace(/^(?:and|also) /i, '')).replace(ONE_THING, (m, at, all) => /^bread and butter$/i.test(m) && /,/.test(all) ? m : `\u0001${kept.push(m) - 1}\u0002`);
  if (!s) return [];
  const parts = /[,;\n]/.test(s) ? s.split(/\s*[;\n]\s*|\s*,\s*(?:and\s+)?/i) : [s];
  // Only the last of a row may still hold an "and" of the row: "milk, eggs and bread". Without commas "a and b" are two when short.
  const last = parts.pop();
  const two = last.split(/\s+and\s+/i); // "milk, bread and butter" are three
  if (two.length === 2 && two.every((p) => p.split(' ').length < 6)) parts.push(...two);
  else if (two.length > 2 && !parts.length && two.every((p) => p.split(' ').length < 4)) parts.push(...two);
  else parts.push(last);
  return parts.map(back).flatMap(apart).map((p) => strip(p.replace(/^(?:some|a|an|the|then) (?=\w{3})/i, (m) => (/^some/i.test(m) ? '' : m)))).filter(Boolean).map((p) => cap(p));
}

/** Cuts a wish for its look off the end or the front: "... in blue", "a blue ..." @returns { rest, look } */
function lookIn(text) {
  let rest = text, look = {};
  const end = rxi`,? (?:(?:and )?(?:in|with|using|make it|that is|that's)) ((?:an? |the |my )?(?:(?:${COLOUR}|${FONT}|large|big|small|dark|light|see[- ]?through|transparent)\\b[^,]{0,40}?)(?:(?: and (?:in |with )?|,? (?:in|with|using) )(?:an? |the )?(?:${COLOUR}|${FONT}|large|big|small|dark|light)\\b[^,]{0,30})?)$`.exec(rest);
  const got = end && readLook(end[1]);
  if (got) [rest, look] = [rest.slice(0, end.index).trim(), got];
  const front = rxi`^(${MAKE}(?: me)?(?: up)? (?:an? |the |my |another )?(?:new )?)(${COLOUR}|big|large|small|dark|light|see[- ]?through) (?=\\w)`.exec(rest);
  // What goes onto a list keeps its colour: "add orange juice to my shopping list" is not an orange list with juice.
  const thing = front && /^add\b/i.test(front[1]) && /\b(?:to|on|onto) (?:the |my |our |a )?(?:[\p{L}-]+ ){0,3}list\b/iu.test(rest.slice(front[0].length));
  const c = front && !thing && readLook(front[2]);
  if (c) [rest, look] = [front[1] + rest.slice(front[0].length), { ...look, ...c }];
  // "... list in blue called Trip", "... note with a handwritten font that says ..."
  const mid = !c && !got && /^(.{0,60}?\b(?:(?:check ?-?)?list|note|sticky|card|widget|counter|tracker|countdown)) ((?:in|with|using) .{3,70}?),? ((?:called|named|titled|with|containing|including|that|saying|for|to) .+)$/i.exec(rest);
  const m = mid && readLook(mid[2]);
  if (m) [rest, look] = [`${mid[1]} ${mid[3]}`, m];
  return { rest, look };
}
const cutHere = (text) => ({ rest: text.replace(HERE, '').trim(), here: HERE.test(text) });

const STOP = new Set('the a an my your our this that widget widgets card cards checklist check list lists timer note notes sticky counter tracker one ones of for to it please'.split(' '));
const stem = (w) => w.replace(/(?:ies)$/, 'y').replace(/(?:es|s)$/, (e) => (w.length - e.length >= 3 ? '' : e));
const tokens = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w)).map(stem);

const KIND_WORDS = [
  ['list', /\b(?:checklist|check list|list|lists|checklists)\b/], ['stopwatch', /\bstop ?-?watch\b/], ['focus', /\b(?:focus|pomodoro)\b/], ['timer', /\btimers?\b/], ['countdown', /\bcount ?down\b/], ['note', /\b(?:notes?|sticky|stickies)\b/],
  ['habits', /\bhabits?\b/], ['counter', /\b(?:counter|tally|tracker|score ?(?:board|keeper|card))\b/], ['clock', /\b(?:clocks?|world clock)\b/], ['day', /\b(?:agenda|day)\b/], ['score', /\bscores?\b/], ['music', /\b(?:music|now playing|player)\b/], ['pick', /\b(?:dice|coin|decider|wheel)\b/],
  ['cards', /\b(?:(?:flash|study|cue|index|revision) ?-?cards?|deck(?: of cards)?)\b/], ['progress', /\bprogress(?: bar)?\b/], ['weather', /\b(?:weather|forecast)\b/], ['table', /\b(?:time ?table|table)\b/],
  ['clips', /\b(?:clipboard(?: (?:shelf|history))?|copied things)\b/], ['convert', /\b(?:(?:unit|currency) )?converter\b/], ['month', /\b(?:month )?calendar\b/], ['pc', /\b(?:pc|computer|system) (?:status|monitor|widget|card)\b/],
];
/** Kinds that nobody has in a program of theirs by the same word, so the only one up is meant even with a word that is not in its title. */
const PLAIN = new Set(['timer', 'cards', 'stopwatch', 'focus', 'countdown']), FOREIGN = /\b(?:apps?|applications?|programs?|windows?|tabs?|pages?|(?:web)?sites?|channels?|maps?|photos?|pictures?|images?|reports?|files?|folders?|documents?|videos?|icons?|spreadsheets?|slides?|emails?)\b/;
const kindIn = (s) => KIND_WORDS.find(([, re]) => re.test(s))?.[0] || '';

/**
 * The widgets that "the shopping list", "it" or "all my widgets" stand for.
 * @param c { items: all widgets, shown, recent: { id, at }, now }
 * @returns ids, or null when it is not clear
 */
function refer(said, c, { put = false, kinds = null } = {}) {
  const r = strip(said.toLowerCase());
  const pool = (put ? c.items : c.shown).filter((w) => !kinds || kinds.includes(w.kind));
  if (rx`^(?:(?:all|every|each)(?: of)? ?(?:(?:my|the|your|those|these) ?)?(?:(?:open )?${WIDGET})?|everything on (?:my|the) screen|(?:my|the|your|these|those) (?:widgets|cards))$`.test(r)) return pool.length ? pool.map((w) => w.id) : null;
  const last = c.recent && c.now - c.recent.at < FRESH_MS && pool.find((w) => w.id === c.recent.id);
  if (/^(?:it|that|this|that one|this one|(?:the|that|this) (?:widget|card))$/.test(r)) return last ? [last.id] : /widget|card/.test(r) && pool.length === 1 ? [pool[0].id] : null;
  const called = pool.filter((w) => w.title.toLowerCase() === r.replace(/^(?:the|my|our|that|this) /, ''));
  if (called.length === 1) return [called[0].id];
  if ((!kinds || kinds.includes('list')) && isShopping(r)) {
    const shop = which(pool, r);
    if (shop) return [shop.id];
  }
  const kind = kindIn(r), want = tokens(r.replace(KIND_WORDS.find(([k]) => k === kind)?.[1] || /$^/, ' '));
  const fit = pool.filter((w) => !kind || w.kind === kind || (kind === 'list' && w.kind === 'habits' && /habit/.test(r)));
  if (!want.length) {
    if (!kind) return null;
    return fit.length === 1 ? [fit[0].id] : fit.some((w) => w.id === last?.id) ? [last.id] : fit.length && /s$/.test(r) && /timers|lists|notes|clocks/.test(r) ? fit.map((w) => w.id) : null;
  }
  const hits = fit.filter((w) => want.every((t) => tokens(w.title).includes(t) || (w.kind === 'clock' && w.data.zones.some((z) => tokens(z.name).includes(t)))));
  // A bare word needs the kind beside it or to be the whole name: "close groceries".
  const sure = kind ? hits : hits.filter((w) => tokens(w.title).length === want.length);
  return sure.length === 1 ? [sure[0].id] : sure.some((w) => w.id === last?.id) ? [last.id] : null;
}

/** All that "the timer" or "the biology flashcards" may stand for, for those who can ask which one. @returns ids */
function named(said, c) {
  const r = strip(said.toLowerCase()), one = refer(said, c);
  if (one?.length === 1) return one;
  const kind = kindIn(r);
  if (!kind || FOREIGN.test(r)) return [];
  const all = c.shown.filter((w) => w.kind === kind), want = tokens(r.replace(KIND_WORDS.find(([k]) => k === kind)[1], ' ').replace(/\b(?:about|on|with|called|named|for|widget|card|bar|little|big|small)\b/g, ' '));
  if (!want.length) return all.map((w) => w.id);
  const hits = all.filter((w) => want.every((t) => tokens(w.title).includes(t)));
  return (hits.length ? hits : all.length === 1 && PLAIN.has(kind) ? all : []).map((w) => w.id);
}

/** The entries of the lists on the screen that a few words name. @returns { id, items } or null */
function entry(said, c, { done = false, sure = false } = {}) {
  const want = tokens(said);
  if (!want.length) return null;
  const lists = c.shown.filter((w) => w.kind === 'list');
  const first = c.recent && lists.find((w) => w.id === c.recent.id);
  const found = [];
  for (const w of first ? [first, ...lists.filter((x) => x !== first)] : lists) {
    for (const i of w.data.items) {
      if (!!i.done !== done) continue;
      const have = tokens(i.text), all = want.every((t) => have.includes(t));
      if (all && (have.length === want.length || (!sure && want.length / have.length >= 0.34))) found.push({ id: w.id, items: [i.id], whole: have.length === want.length });
    }
  }
  const whole = found.filter((f) => f.whole);
  return whole.length ? whole[0] : found.length === 1 ? found[0] : null;
}

const zoneWords = { utc: 'UTC', gmt: 'UTC', eastern: 'America/New_York', pacific: 'America/Los_Angeles', central: 'America/Chicago', mountain: 'America/Denver' };

/**
 * What the sentence wants done with the widgets, or null when it is about something else.
 * @param c { items, shown, recent, now, h24, monthFirst, running, front: 'writing' when a document is before them, zoneOf(name) }
 */
function understand(raw, c) {
  const text = clean(String(raw).replace(/[‘’]/g, "'")).replace(/[“”]/g, '"');
  if (!text || text.length > 600) return null;
  for (const read of [meeting, setup, called, tickOff, stopwatch, counting, sticky, picks, clocks, habits, days, countdown, shelf, list, looks, screens]) {
    const got = read(text, c);
    if (got) return { care: care.certain, ...got };
  }
  return null;
}

/** What stands in their notes, more for one of them, and entries of a list by their place. See by-name.js. */
function called(text, c) {
  const back = c.off && c.now - c.off.at < BACK_MS && c.shown.some((w) => w.id === c.off.id) && byName.stays(text, c.off);
  if (back) return { act: 'put', id: c.off.id, texts: back };
  const lists = c.shown.filter((w) => w.kind === 'list'), last = lists.find((w) => w.id === c.recent?.id && c.now - c.recent.at < FRESH_MS) || (lists.length === 1 ? lists[0] : null);
  const place = byName.byPlace(text, {
    fresh: !!last && last.id === c.recent?.id && c.now - c.recent.at < BARE_MS,
    list: (said) => { const ids = said ? refer(said, c, { kinds: ['list'] }) : null; return said ? ids?.length === 1 && lists.find((w) => w.id === ids[0]) : last; },
    entry: (said, w) => entry(said, { ...c, shown: [w] })?.items[0] || null,
  });
  const said = c.recent && c.now - c.recent.at < FRESH_MS && c.items.find((w) => w.id === c.recent.id && w.kind === 'note');
  return place || byName.reads(text.replace(/^how (?:does|do) (the|my) (.{2,40}?) (?:one|note) (?:go|read|look)(?: (?:now|again))*[?.!\s]*$/i, 'what does $1 $2 note say'), c.items) || (c.running ? null : byName.joins(text, c.items, said) || byName.addsTo(text, c.items));
}

/** With a meeting open, "note that ...", "we agreed ..." and "action item for Dana: ..." are for its own notes and list, and not for his memory. */
const TAKEN_DOWN = /^(?:(?:please |also |and )*(?:(?:note|write|jot|take)(?: (?:this|that|it))? down(?: that)?|note(?: that)?|(?:minute|record) that|(?:take|make|add) a note(?: that)?|(?:for|add (?:to|this to)|put in) the (?:notes|minutes|record)(?: that)?)(?:\s*[:,]\s*|\s+))(?!(?:it|this|that|down)$|.*\b(?:from|of|on) (?:this|that|the|my) (?:page|screen|document|file|e-?mail|site|video|chat)\b)(\S.{2,300})$/i;
const SETTLED = /^(?:(?:so|okay|ok|right|and),? )*((?:we(?:'ve| have)? (?:all )?(?:agreed|decided|settled)|(?:it (?:is|was)|that's) (?:agreed|decided)|(?:the )?(?:decision|agreement)(?: is|:)?)\b.{4,300})$/i;
const TO_DO = /^(?:(?:please |also |and )*(?:add |note |new |put down )?(?:an? |the |another )?(?:action (?:item|point)(?: for ([\p{L}'-]+(?: and [\p{L}'-]+)?))?(?:\s*[:,]| is\b)?|(?:action|follow[ -]?up|next step)(?: for ([\p{L}'-]+))?(?:\s*:| is\b)))\s+(?:that |to )?(\S.{2,200})$/iu;
const FOLLOW = /^follow[ -]?up (?:with|on) \S.{2,200}$/i;
function meeting(text, c) {
  const at = (key) => c.shown.find((w) => w.key === `meeting-${key}`), notes = at('notes'), actions = at('actions');
  let m = actions && TO_DO.exec(text);
  const who = m && (m[1] || m[2]), what = m ? m[3] : actions && FOLLOW.test(text) ? text : '';
  if (what) return { act: 'put', id: actions.id, texts: [cap(who ? `${cap(who)}: ${what}` : what)], care: care.certain };
  m = notes && (TAKEN_DOWN.exec(text) || SETTLED.exec(text));
  return m ? { act: 'jot', id: notes.id, text: cap(m[1]), whole: true } : null;
}

// --------------------------------------------------------------- five daily things ---
function setup(text, c) {
  let m;
  if (/^(?:(?:let's |please )?(?:start|begin|set up|kick off|open|plan|show me) my (?:day|morning|work ?day)|(?:run|start|do) (?:my|the) morning (?:routine|briefing|brief|setup)|(?:my )?morning (?:briefing|brief|routine|setup)|brief me(?: on my day)?|what(?:'s| is) my day look(?:ing)? like)$/i.test(text)) return { act: 'setup', which: 'morning' };
  m = /^(?:(?:start|begin|open|set up|run|kick off) (?:an? |the |my )?(?:(.{2,40}?) )?meeting(?: mode| board)?|meeting mode)(?:,? (?:for|of|with|called|about) (.+))?$/i.exec(text);
  // "Set up a meeting with John" is for the calendar, "start a meeting with John" is about to happen.
  if (m && !(/^set up\b/i.test(text) && / with /i.test(text)) && !ELSEWHERE.test(text) && !/\b(?:zoom|teams|google|meet|webex|recording|online|video)\b/i.test(text)) {
    const span = m[2] && spanIn(m[2]);
    const about = strip((span ? m[2].toLowerCase().replace(span.said, ' ') : m[2] || '').replace(/\s+/g, ' ').trim().replace(/^(?:(?:for|about|with|called|and) )+|(?: (?:for|about|with|and|of))+$/gi, ''));
    const name = m[1] && spanIn(m[1]) ? '' : m[1] || '';
    const long = span || (m[1] && spanIn(m[1]));
    return { act: 'setup', which: 'meeting', ms: long?.ms || 0, title: cap(strip(name || about)) };
  }
  if (/^(?:wrap up|end|finish|close|stop|conclude) (?:the |my |this )?meeting(?: mode| board)?$/i.test(text) && c.shown.some((w) => /^meeting/.test(w.key))) return { act: 'setup', which: 'meeting-end' };
  m = /^(?:help me (?:to )?(?:focus|concentrate)|(?:start|begin|set up|give me|do|let's do|i need)(?: an?| my| the)?(?: new)? (?:(.{2,30}?) )?(?:focus (?:session|time|timer|block|mode)|pomodoro(?: timer| session)?|deep work(?: session)?|work sprint)|(?:focus|pomodoro|focus mode)(?: time| session)?|(?:it's )?time to focus)(?:,? (?:on|for|to|with|of|about) (.+))?$/i.exec(text);
  if (m && !ANOTHER_TIME.test(text)) {
    const said = [m[1], m[2]].filter(Boolean).join(' '), span = spanIn(said);
    const goal = strip((span ? said.toLowerCase().replace(span.said, ' ') : said).replace(/\s+/g, ' ').trim().replace(/^(?: ?(?:for|on|to|of|and|with|a|an|new|quick|long|short)\b)+/gi, '').replace(/(?: (?:for|on|of|and|about))+$/gi, ''));
    if (goal.length < 80 && !(span && span.ms > 4 * 3600e3)) return { act: 'setup', which: 'focus', ms: span?.ms || 0, goal: goal ? cap(goal) : '' };
  }
  if (/^(?:(?:stop|end|finish|quit|leave) (?:the |my |this )?(?:focus|focusing|pomodoro|deep work)(?: session| time| mode| timer)?|stop focusing)$/i.test(text) && c.shown.some((w) => w.kind === 'focus')) return { act: 'focus', how: 'end', care: care.now };
  if (/^(?:pause|hold) (?:the |my )?(?:focus|pomodoro)(?: session| time| timer)?$/i.test(text) && c.shown.some((w) => w.kind === 'focus')) return { act: 'focus', how: 'pause', care: care.now };
  if (/^(?:resume|continue|carry on with|unpause) (?:the |my )?(?:focus|pomodoro)(?: session| time| timer)?$/i.test(text) && c.shown.some((w) => w.kind === 'focus')) return { act: 'focus', how: 'resume', care: care.now };
  // "How many more?" from the mat, two metres away: only while rounds are running, and bare only for sport.
  m = /^(?:(?:so|and|okay|ok|now) )?(?:how many (?:more|(?:more )?(?:rounds?|sets?|sprints?|pomodoros?)(?: (?:more|left))?|(?:are )?left|to go)(?: (?:are (?:there|left)|(?:do i|have i) (?:have|got)|(?:there )?to go|left|to do))*(?: left| to go)?|(?:what|which) round (?:is (?:it|this|that)|am i (?:on|in|at)|are we (?:on|in|at)))(?: now)?$/i.exec(text);
  if (m && c.shown.some((w) => w.kind === 'focus' && w.data?.phase !== 'done' && (w.data?.ends || w.data?.left) && (w.data.mode || /round|set|sprint|pomodoro/i.test(text)))) return { act: 'focus', how: 'left', care: care.now };
  if (/^(?:skip|end|take) (?:the |my |this |a )?break$|^(?:start|take) (?:the |my |a )?break(?: now)?$/i.test(text) && c.shown.some((w) => w.kind === 'focus')) return { act: 'focus', how: 'skip', care: care.now };
  if (/^(?:(?:let's )?(?:start|begin|go into|enter|turn on)? ?cooking mode|(?:i'm|i am|let's start|start) cooking|(?:let's )?cook)$/i.test(text)) return { act: 'setup', which: 'cook' };
  if (/^(?:(?:let's |please )?(?:wrap up|finish|end|close out|close) my (?:day|work ?day)|(?:run |do |start )?(?:my |the )?(?:shutdown|end[- ]of[- ](?:the[- ])?day|evening) (?:routine|ritual|review|wrap-?up)|i'm done (?:for the day|working|with work(?: for today)?)|call it a day|let's call it a day)$/i.test(text)) return { act: 'setup', which: 'evening' };
  return null;
}

// ------------------------------------- the shelf, the converter, the PC, the month, the places ---
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const GIVE = '(?:(?:can i (?:have|get|see)|give me|show(?: me)?|open|put|add|make(?: me)?|create|bring up|pull up|get me|i (?:want|need)|keep) )', ON = '(?: (?:up )?(?:on|to) (?:the|my) (?:screen|desktop))?', AS = '(?: (?:widget|card))?';
const SHELF = new RegExp(`^${GIVE}?(?:the |my |a )?(?:clipboard(?: (?:shelf|history|manager|list))?|copied (?:things|stuff|items|texts?)|copy history)(?:${AS}${ON})$`, 'i');
const CONVERT = new RegExp(`^${GIVE}?(?:the |a |an |my )?(?:(.{3,40}?) )?converter${AS}(?: (?:for|from|of) (.{2,60}?))?${ON}$`, 'i');
const PC = new RegExp(`^${GIVE}(?:the |my |a )?(?:(?:pc|computer|system|laptop|performance|cpu|battery|memory|ram) (?:status|monitor|stats|usage|health|widget|card|info)|(?:pc|system|cpu|battery|performance)${AS})${ON}$`, 'i');
const MONTH = new RegExp(`^${GIVE}(?:the |a |my )?(?:(?:month|monthly) calendar|calendar(?: (?:widget|card))?(?: (?:of|for) (?:the |this )?month)?)(?: (?:for|of) (?:next month|(${MONTHS.join('|')})(?: (\\d{4}))?))?${ON}$`, 'i');
function shelf(text, c) {
  let m;
  const onScreen = /\b(?:widget|card|screen|desktop)\b/i.test(text);
  if (SHELF.test(text) && (onScreen || /\b(?:shelf|manager|copied|copy)\b/i.test(text)) || /^(?:what (?:did|have) i (?:just |last )?cop(?:y|ied)(?: (?:before|earlier|lately|recently|before that|today))+|(?:show me |what are )?the (?:last )?things i(?:'ve| have)? copied(?: lately| recently| today)?)$/i.test(text)) return { act: 'clips' };
  m = CONVERT.exec(text);
  if (m) {
    const said = [m[1], m[2]].filter(Boolean).join(' ').replace(/^(?:unit|units)$/i, '').trim(), two = /^(.+?) (?:to|and|into|or|in) (.+)$/i.exec(said);
    const units = !said ? null : two ? c.pair?.(two[1], two[2]) : /^(?:currency|money|exchange(?: rate)?)$/i.test(said) ? c.pair?.('euros', 'dollars') : c.pair?.(said);
    if (!said || units) return { act: 'convert', units };
    return { length: 1, distance: 1, weight: 1, temperature: 1, volume: 1, speed: 1, area: 1 }[said.toLowerCase()] ? { act: 'convert', units: c.pair?.(...{ length: ['meters', 'feet'], distance: ['miles', 'kilometers'], weight: ['kilograms', 'lbs'], temperature: ['celsius', 'fahrenheit'], volume: ['liters', 'gallons'], speed: ['mph', 'km/h'], area: ['square meters', 'square feet'] }[said.toLowerCase()]) } : null;
  }
  if (PC.test(text) && onScreen || /^(?:show|put|keep) (?:me )?how my (?:pc|computer|laptop|system) is doing on (?:my|the) (?:screen|desktop)$/i.test(text)) return { act: 'pc' };
  m = MONTH.exec(text);
  if (m && (onScreen || m[1] || /\bmonth/i.test(text))) {
    const d = new Date(c.now);
    if (/next month/i.test(text)) d.setDate(1), d.setMonth(d.getMonth() + 1);
    else if (m[1]) {
      const n = MONTHS.indexOf(m[1].toLowerCase());
      d.setDate(1), d.setFullYear(m[2] ? Number(m[2]) : n < d.getMonth() - 2 ? d.getFullYear() + 1 : d.getFullYear()), d.setMonth(n);
    } else return { act: 'month' };
    return { act: 'month', at: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
  }
  if (!c.shown.length) return null;
  m = /^(?:line up|tidy(?: up)?|arrange|rearrange|align|organi[sz]e|clean up|sort|straighten(?: out| up)?|stack) (?:all )?(?:of )?(?:my |the |your |these )?(?:widgets|cards)(?: up)?(?: (?:on|to|along) (?:the |my )?(left|right)(?: side| edge)?)?$/i.exec(text);
  if (m) return { act: 'arrange', side: m[1]?.toLowerCase() || '', care: care.now };
  m = /^(?:move|put|send|bring|take|show|shift) (.+?) (?:over |back )?(?:to|on|onto|on to) (.+)$/i.exec(text);
  const to = m && c.monitorIn?.(m[2]);
  if (to) {
    const ids = refer(m[1], c);
    // "It" may be the window in front.
    if (ids && (!/^(?:it|this|that)$/i.test(m[1]) || (c.recent && c.now - c.recent.at < 15000))) return { act: 'monitor', ids, to };
  }
  return null;
}

// ------------------------------------------------------------------------ ticking ---
const LIST_NAME = "(?: (?:off|from|on|in|out of|to)(?: of)? (?:the|my|that|this) ((?:[\\w' ]+ )?(?:check ?list|list)|(?:[\\w']+ )?one))?", THERE = '(?: (?:there|it|that one))?';
const TRADES = [
  [new RegExp(`^(tick|check|cross|strike|scratch|mark|take|drop|remove|delete|get rid of) (?:off )?(?:the )?(.+?)(?: off| out)?${LIST_NAME}(?:,? and|,)(?: then)? (?:put|add|write) (?:on )?(.+?)(?: on)?${THERE}${LIST_NAME}( instead)?$`, 'i'), (m) => ({ how: m[1], off: m[2], on: m[4], list: m[3] || m[5], sure: !!m[6] || / off\b/i.test(m[0]) })],
  [new RegExp(`^()(?:put|add|write|get|buy) (?:down )?(.+?)(?: on)?${THERE}${LIST_NAME} (?:instead of|in place of|rather than|and not) (?:the )?(.+?)${LIST_NAME}$`, 'i'), (m) => ({ how: 'drop', off: m[4], on: m[2], list: m[3] || m[5], sure: true })],
];
/**
 * “Cross milk and eggs off and put oat milk on instead”, “put oat milk on instead of milk”: no list is named, and it is the only one on
 * which all of that stands. With a second one like it, or when one of them stands nowhere, it is left to whoever can ask.
 */
function traded(text, c) {
  for (const [re, parts] of TRADES) {
    const m = re.exec(text), got = m && parts(m);
    if (!got || !got.sure || ordered(got.on) || /\b(?:instead|in the|for the)\b/i.test(got.on)) continue;
    const named = got.list && !/^(?:check ?list|list)$/i.test(got.list) ? refer(got.list, c, { kinds: ['list'] }) : null;
    if (got.list && !/^(?:check ?list|list)$/i.test(got.list) && named?.length !== 1) return null;
    const off = things(got.off), exact = (said, w) => { const want = tokens(said); return want.length && w.data.items.find((i) => !i.done && tokens(i.text).length === want.length && want.every((t) => tokens(i.text).includes(t))); };
    const fit = c.items.filter((w) => w.kind === 'list' && (!named || named[0] === w.id) && off.length && off.every((x) => exact(x, w)));
    if (fit.length !== 1) continue;
    return { act: 'trade', id: fit[0].id, items: off.map((x) => exact(x, fit[0]).id), texts: things(got.on), tick: /^(?:tick|check|cross|strike|scratch|mark)/i.test(got.how), whole: true, care: care.certain };
  }
  return null;
}

function tickOff(text, c) {
  const both = traded(text, c);
  if (both) return both;
  const lists = c.shown.filter((w) => w.kind === 'list');
  if (!lists.length) return null;
  text = text.replace(/,? (?:already|again|now)$/i, ''); // "I got the milk already", "take the apples off again"
  const from = '(?: (?:off|from|on|in) (?:of )?(?:the|my|that|this) ((?:[\\w\' ]+ )?(?:check ?list|list)))?';
  let m;
  const one = c.recent && lists.find((w) => w.id === c.recent.id) || (lists.length === 1 ? lists[0] : null);
  if (one && /^(?:(?:check|tick|cross|mark) (?:off )?(?:everything|(?:them |it )?all|all of (?:them|it))(?: off)?(?: as| to)?(?: done| complete| completed)?(?: (?:on|off) the list)?|(?:that's |i'm |we're )?all done|everything(?:'s| is) done)$/i.test(text) && !/^(?:that's )?all done$/i.test(text)) return { act: 'all', id: one.id, done: true };
  m = /^(?:check|tick|cross|mark) (?:off )?(?:everything|all)(?: off)? (?:on|off|in|from) ((?:the|my|that|this) (?:[\w' ]+ )?(?:check ?list|list))(?: off| as done| done)?$/i.exec(text);
  if (m) {
    const ids = refer(m[1], c, { kinds: ['list'] });
    return ids?.length === 1 ? { act: 'all', id: ids[0], done: true } : null;
  }
  if (one && /^(?:(?:un-?check|un-?tick|clear|reset) (?:everything|(?:them )?all|all of (?:them|it)|(?:all )?(?:the )?(?:ticks|checks|check ?marks|boxes))|(?:reset|restart|start over(?: with)?) (?:the|my|that|this) (?:[\w' ]+ )?(?:check ?list|list)|start (?:the|my|that|this) (?:[\w' ]+ )?(?:check ?list|list) over)$/i.test(text)) {
    const ref = /\b((?:[\w']+ )?(?:check ?list|list))\b/i.exec(text)?.[1];
    const ids = ref && refer(ref, c, { kinds: ['list'] });
    return { act: 'all', id: ids?.[0] || one.id, done: false };
  }
  m = new RegExp(`^(?:un-?check|un-?tick) (.+?)${from}$`, 'i').exec(text) || new RegExp(`^mark (.+?) (?:as )?(?:not done|undone|not finished|unfinished)$`, 'i').exec(text);
  if (m) {
    const e = entry(m[1], c, { done: true });
    return e && { act: 'tick', ...e, done: false, care: care.now };
  }
  m = new RegExp(`^(?:check|tick|cross|strike|scratch|mark) off (.+?)${from}$`, 'i').exec(text) || new RegExp(`^(?:check|tick|cross|strike|scratch|mark) (.+?) off${from}$`, 'i').exec(text)
    || /^(?:mark|set|check) (.+?) (?:as |to |is )?(?:done|complete|completed|finished|bought|packed)$/i.exec(text) || /^(?:i(?:'ve| have)? |we(?:'ve| have)? )?(?:got|bought|packed|finished|did|done with|have got) (?:the |my |some )?(.+)$/i.exec(text) || /^(?:the )?(.+?) (?:is|are) (?:done|finished|complete|packed|in the bag)$/i.exec(text)
    || /^(?:tick|check) (.+)$/i.exec(text);
  if (m) {
    const strict = !/\boff\b/i.test(text); // "I got the email" may only be about the list when it stands there
    const several = m[1].split(/\s*,\s*(?:and )?|\s+and\s+/i).map((s) => entry(s, c, { sure: strict }));
    if (several.length > 1 && several.every(Boolean) && new Set(several.map((e) => e.id)).size === 1) return { act: 'tick', id: several[0].id, items: several.flatMap((e) => e.items), done: true, care: care.certain };
    const e = entry(m[1], c, { sure: strict });
    return e && { act: 'tick', id: e.id, items: e.items, done: true, care: care.soon };
  }
  m = /^(?:remove|delete|take|cross out|drop|get rid of) (.+?)(?: (?:off|from|out of) (?:of )?(?:the|my|that|this) (?:[\w' ]+ )?(?:check ?list|list)| off)?$/i.exec(text);
  if (m && / list$| checklist$| off$/i.test(text)) {
    const e = entry(m[1], c) || entry(m[1], c, { done: true });
    if (e) return { act: 'drop', id: e.id, items: e.items };
  }
  m = /^(?:move|put) (.+?) (?:to|at) (?:the )?(top|start|beginning|bottom|end)(?: of (?:the|my) (?:[\w' ]+ )?(?:check ?list|list))?$/i.exec(text);
  if (m) {
    const e = entry(m[1], c, { sure: true });
    if (e) return { act: 'move', id: e.id, item: e.items[0], top: /top|start|beg/i.test(m[2]) };
  }
  m = /^(?:change|rename|edit) (.+?) (?:on (?:the|my) (?:[\w' ]+ )?list )?(?:to|into) (.+?)(?: (?:on|in) ((?:the|my|our) (?:[\w'-]+ ){0,3}(?:check ?list|list)))?$/i.exec(text);
  if (m) {
    const e = entry(m[1], c, { sure: true }), on = m[3] && !/^\S+ (?:check ?)?list$/i.test(m[3]) ? refer(m[3], c, { kinds: ['list'] }) : null;
    if (e && m[3] && !/^\S+ (?:check ?)?list$/i.test(m[3]) && !on?.includes(e.id)) return null; // on another list than the one that has it
    if (e) return { act: 'word', id: e.id, item: e.items[0], text: cap(strip(m[2])) };
  }
  if (one && /^(?:what(?:'s| is|'re| are) (?:still )?(?:left|missing|next|open|remaining)(?: (?:on|to do on|from) (?:the|my) (?:[\w' ]+ )?(?:check ?list|list))?|how (?:many|much)(?: (?!time|money|battery|space|storage)\w+)? (?:are |is )?(?:left|to go|remaining)(?: on (?:the|my) (?:[\w' ]+ )?(?:check ?list|list))?|read (?:me )?(?:out )?(?:the|my) (?:[\w' ]+ )?(?:check ?list|list)(?: (?:to me|out|aloud))?|what(?:'s| is) on (?:(?:the|my) (?:[\w' ]+ )?check ?list|(?:the|my) [\w' ]+ list))$/i.test(text)) {
    const ref = /\b(?:the|my) ((?:[\w']+ )*(?:check ?list|list))\b/i.exec(text)?.[1], ids = ref && refer(ref, c, { kinds: ['list'] });
    if (ref && !ids && tokens(ref).length) return null;
    // "What's next?" alone may be about the talk, and only means the list that is being gone through.
    if (!ref && !(c.recent?.id === one.id && c.now - c.recent.at < FRESH_MS)) return null;
    return { act: 'left', id: ids?.[0] || one.id, care: care.soon };
  }
  // The whole list, when it is certain which: all of it comes back with "undo that".
  m = /^(?:clear|empty|wipe|erase|start over with|(?:take|delete|remove|clear) everything (?:off|on|from)) (?:the |my )((?:[\w' ]+ )?(?:check ?)?list)$/i.exec(text);
  if (m) {
    const ids = refer(m[1], c, { kinds: ['list'] });
    if (ids?.length === 1) return { act: 'empty', id: ids[0] };
  }
  if (/^(?:clear|remove|delete|hide) (?:the |my |all (?:the )?)?(?:finished|completed|done|ticked|checked)(?: off)?(?: (?:items|things|ones|stuff|entries))?(?: (?:from|on|off) (?:the|my) (?:[\w' ]+ )?(?:check ?list|list))?$/i.test(text) && one && c.recent?.id === one.id) return { act: 'sweep', id: one.id };
  return null;
}

// ---------------------------------------------------------------------- stopwatch ---
function stopwatch(text, c) {
  const w = c.items.find((x) => x.kind === 'stopwatch' && x.open), W = '(?:stop ?-?watch)';
  if (new RegExp(`^(?:(?:start|open|show(?: me)?|give me|begin|run|launch|put(?: up)?|i need|new|set|create|make)(?: up)?(?: an?| the| my| another)? (?:new )?${W}|${W}|time me|start timing(?: me)?|(?:start )?tim(?:e|ing) this)(?: (?:now|please|on (?:the|my) screen))?$`, 'i').test(text)) {
    return { act: 'watch', how: /^(?:open|show|give|put)/i.test(text) ? 'show' : 'start', care: care.now };
  }
  if (!w) return null;
  const about = c.recent?.id === w.id && c.now - c.recent.at < 30 * 60e3;
  if (new RegExp(`^(?:stop|pause|halt|hold|freeze) (?:the |my )?(?:${W}|timing(?: me)?)$`, 'i').test(text)) return { act: 'watch', how: 'stop', care: care.now };
  if (new RegExp(`^(?:resume|continue|restart|unpause) (?:the |my )?(?:${W}|timing(?: me)?)$`, 'i').test(text)) return { act: 'watch', how: /restart/i.test(text) ? 'again' : 'start', care: care.now };
  if (new RegExp(`^(?:reset|clear|zero) (?:the |my )?${W}(?: to zero)?$`, 'i').test(text)) return { act: 'watch', how: 'zero', care: care.now };
  if (w.data.from && /^(?:(?:take a |mark (?:a |the )?|new |next |that's a )?(?:lap|split)(?: time)?|lap(?: \w+)?)$/i.test(text)) return { act: 'watch', how: 'lap', care: care.now };
  if (new RegExp(`^(?:how long (?:has it been|have i been going|was that|did (?:that|it) take)|(?:what(?:'s| is| does)|how(?:'s| is)) (?:the )?${W}(?: (?:at|say|on|say now))?|what(?:'s| is) (?:the|my) (?:lap |split )?time)$`, 'i').test(text) && (about || new RegExp(W, 'i').test(text))) return { act: 'watch', how: 'tell', care: care.now };
  return null;
}

// ----------------------------------------------------------------------- counting ---
const amount = (s) => (s ? (/^(?:an?|another|one more|one)$/i.test(s) ? 1 : toNumber(s)) : 1);
function counting(text, c) {
  let m;
  const N = `(?:${NUMBER}|an?|another|one more)`;
  m = /^(?:keep (?:the )?score|start (?:a )?score ?(?:board|keeper|card)|(?:make|show|open|give me|put up|set up)(?: me)? (?:a |the )?(?:score ?(?:board|keeper|card)))(?: (?:for|between|with) (.+?))?(?: (?:on (?:the|my) screen|please))?$/i.exec(text);
  if (m) {
    const names = m[1] ? m[1].split(/\s*,\s*(?:and )?|\s+(?:and|versus|vs\.?|against)\s+/i).map(strip).filter(Boolean).map((n) => cap(n)) : [];
    if (names.some((n) => n.split(' ').length > 3) || names.length > 8) return null;
    if (names.length === 1 && /\b(?:game|match|us|me)\b/i.test(names[0])) names.length = 0;
    return { act: 'counter', title: 'Score', rows: names.length > 1 ? names : ['Us', 'Them'] };
  }
  const rows = c.items.filter((w) => w.kind === 'counter' && w.open);
  m = new RegExp(`^(?:(${N}) )?(?:more )?points? (?:for|to) (.+)$`, 'i').exec(text) || new RegExp(`^(?:give |add )?(.+?)?(?: scored| scores| gets| got| another| wins)(?: (${N}))?(?: (?:points?|goals?|rounds?))?$`, 'i').exec(text);
  if (m && rows.length) {
    const [by, who] = /points? (?:for|to)/i.test(text) ? [m[1], m[2]] : [m[2], m[1]];
    const name = strip(who || '').toLowerCase().replace(/^(?:the|team) /, '');
    for (const w of rows) {
      const i = w.data.rows.findIndex((r) => r.name && r.name.toLowerCase().replace(/^(?:the|team) /, '') === name);
      if (i >= 0) return { act: 'count', id: w.id, row: i, by: amount(by), care: care.soon };
    }
  }
  if (/^(?:add|make|start|show|open|put up|set up|create|give me|i want|i need|track)(?: me)?(?: an?| my| the)?(?: daily)? ?water(?: (?:tracker|counter|intake|reminder counter))(?: .*)?$|^(?:track|count) my water(?: intake)?$/i.test(text)) {
    const goal = Number(/\b(\d+)\b/.exec(text)?.[1]) || 8;
    return { act: 'counter', title: 'Water', rows: [''], goal, unit: 'glasses', daily: true, look: { colour: '#3fd3f2' }, key: 'water' };
  }
  m = new RegExp(`^(?:i (?:just )?(?:drank|had|finished)|log|add) (${N}) (?:more )?(?:glass(?:es)?|cups?|bottles?)(?: of water)?$`, 'i').exec(text);
  const water = rows.find((w) => w.key === 'water' || /water/i.test(w.title));
  if (m && water) return { act: 'count', id: water.id, row: 0, by: amount(m[1]), care: care.now };
  m = rxi`^${MAKE}(?: me)?(?: an?| another| the)? (?:new )?(?:(.{2,30}?) )?(?:counter|tally(?: counter)?)(?: (?:for|called|named|of|to count) (?:my |the )?(.{2,40}))?$`.exec(cutHere(text).rest) || /^count (?:my|the) (.{2,30})(?: for me| with me)?$/i.exec(text);
  if (m && !ELSEWHERE.test(text) && !/\b(?:words?|characters?|rows?|cells?|files?|pages?|step|word|letters?|calories|money)\b/i.test(m[1] || m[2] || '')) return { act: 'counter', title: cap(strip(m[2] || m[1] || 'Counter')), rows: [''] };
  if (!rows.length) return null;
  const last = (c.recent && rows.find((w) => w.id === c.recent.id && c.now - c.recent.at < 30 * 60e3)) || (rows.length === 1 && rows[0].data.rows.length === 1 && rows[0].key !== 'water' ? rows[0] : null);
  m = new RegExp(`^(?:(?:count |add |plus |and )(${N})(?: more)?|(another(?: one)?|one more|plus one|count(?: it)? up|increment(?: it)?)|(?:minus |subtract |take (?:away |off )?|remove )(${N})(?: (?:off|away))?|(minus one|count down one|one less|one fewer))$`, 'i').exec(text);
  if (m && last?.data.rows.length === 1) return { act: 'count', id: last.id, row: 0, by: m[3] || m[4] ? -amount(m[3]) : amount(m[1]), care: care.now };
  m = new RegExp(`^(?:add|count|plus) (${N}) (?:more )?(?:to|on|for) (?:the |my )?(.+?)(?: counter| tally)?$`, 'i').exec(text);
  if (m) {
    const w = rows.find((x) => tokens(x.title).join(' ') === tokens(m[2]).join(' ')), all = !w && rows.flatMap((x) => x.data.rows.map((r, row) => ({ x, r, row }))).find(({ r }) => r.name && r.name.toLowerCase() === m[2].toLowerCase());
    if (w?.data.rows.length === 1) return { act: 'count', id: w.id, row: 0, by: amount(m[1]), care: care.soon };
    if (all) return { act: 'count', id: all.x.id, row: all.row, by: amount(m[1]), care: care.soon };
  }
  m = /^(?:reset|clear|zero) (?:the |my )?(.*?) ?(?:counter|tally|scores?|score ?board|tracker)(?: to zero)?$/i.exec(text);
  if (m) {
    const w = m[1] ? rows.find((x) => tokens(x.title).join() === tokens(m[1]).join()) : last || (rows.length === 1 ? rows[0] : null);
    if (w) return { act: 'zero', id: w.id };
  }
  return null;
}

// ----------------------------------------------------------------- notes and choices ---
/** What joins a note to its words. Each is a whole word, or "tomorrow" would lose its "to"; behind a colon all of it is theirs. */
const JOINS = '(?:\\s*:\\s*|,?\\s+(?:that\\s+)?(?:(?:saying|says?|reading|reads|with(?: the text)?|about|to|for|called)\\b\\s*[:,]?\\s*|-\\s*)?)';
function sticky(text, c) {
  if (/^(?:open|start|launch|run|close|quit)(?: up)? (?:my |the )?sticky ?notes?(?: app)?$/i.test(text)) return null; // a program of Windows
  // "Note: call the plumber". Behind the colon everything is theirs, also a colour, a day or an order.
  const down = /^(?:(?:please )?(?:(?:make|take|write|add|jot|put|leave)(?: me)?(?: down)? )?(?:an? |another )?(?:quick |little |short |new )*note(?: to (?:self|myself))?|(?:write|jot|note)(?: (?:this|that|it))? down)(?:,? (?:word for word|exactly(?: as i say it)?|verbatim|as i say it))?\s*:\s*(\S.{1,300})$/i.exec(text);
  // "Make a note called Garden: cut the hedge, order soil": the name is what it is asked for by afterwards, and no part of the text.
  const own = /^(?:(?:please )?(?:make|take|write|add|put|start|create)(?: me)?(?: down)? )?(?:an? |another )?(?:quick |little |short |new )*note,? (?:called|named|titled|with the (?:title|name)) ["“]?([^:"”]{2,40}?)["”]?\s*(?::|,? (?:that (?:says|reads)|saying|which says|with the text)\b:?)\s*(\S.{1,300})$/i.exec(text);
  if (own && !c.running) return { act: 'note', title: cap(strip(own[1])), text: cap(asSaid(own[2].trim())), look: {}, whole: true };
  if (down && !c.running) return { act: 'note', text: cap(asSaid(down[1].trim())), look: {}, whole: true };
  const { rest, look } = lookIn(text);
  const S = '(?:sticky(?: note)?|post-?it(?: note)?|note (?:widget|card))';
  let m = new RegExp(`^(?:${MAKE}(?: me)?|put|stick|write|leave(?: me)?|pin|place|save)?(?: up| down)?(?: an?| another| the)? ?(?:new |little |quick )?${S}(?: (?:on|to) (?:the|my) (?:screen|desktop))?(?:${JOINS}(.+))?$`, 'i').exec(rest)
    || new RegExp(`^(?:put|stick|write|leave(?: me)?|pin|place) (?:up |down )?an? (?:new |little |quick )?note (?:on|to) (?:the|my) (?:screen|desktop)(?:${JOINS}(.+))?$`, 'i').exec(rest);
  if (m && !ELSEWHERE.test(rest.slice(0, rest.length - (m[1] || '').length))) {
    const said = strip((m[1] || '').replace(/^on (?:the|my) screen ?/i, ''));
    return { act: 'note', text: /^(?:on|to|for me|please)$/i.test(said) ? '' : cap(said), look, whole: /(?::|\b(?:saying|says?|reading|reads))\s*$/i.test(rest.slice(0, rest.length - (m[1] || '').length)) };
  }
  m = /^(?:put|stick|pin|show) (?:"(.+)"|(.{3,200}?)) (?:up )?(?:on|to) (?:the|my) (?:screen|desktop) as a (?:sticky )?note$/i.exec(rest);
  if (m) return { act: 'note', text: cap(m[1] || m[2]), look };
  const last = c.recent && c.now - c.recent.at < FRESH_MS && c.shown.find((w) => w.id === c.recent.id && w.kind === 'note');
  const only = last || (c.shown.filter((w) => w.kind === 'note').length === 1 && c.shown.find((w) => w.kind === 'note'));
  // "Read it back to me", right after a note was written, and "read me my latest note" at any time.
  const BACK = '(?: (?:back|out|out loud|aloud|to me|again|now|please))*';
  const newest = new RegExp(`^(?:(?:please |can you |could you )*(?:read|tell|show)(?: me)?(?: out)? (?:my|the) (?:last|latest|newest|most recent) note|what(?:'s| is| does| did) (?:my|the) (?:last|latest|newest|most recent) note(?: say)?)${BACK}$`, 'i').test(text)
    ? c.items.filter((w) => w.kind === 'note' && w.data?.text).at(-1) // they stand in the order in which they were made
    : last && last.data?.text && new RegExp(`^(?:please |can you |could you )*(?:read|say) (?:it|that|this|(?:the|my|that) note)${BACK}$|^what does (?:it|that|the note|my note) say(?: now)?$`, 'i').test(text) ? last : null;
  if (newest) return { act: 'say', id: newest.id, care: care.now };
  // An empty note that has just come up waits for its words.
  m = last && !last.data?.text && c.now - c.recent.at < BARE_MS && /^(?:write|put|say|type)(?: down)? (?!(?:it|this|that|these|an?|the) ?(?:$|letter|email|essay|story|poem|in|on|to))(.{2,120})$/i.exec(rest);
  if (m) return { act: 'jot', id: last.id, text: cap(strip(m[1])) };
  m = /^(?:add|write|append|note) (.+) (?:to|on|onto|in) (?:the|my|that) (?:(?:sticky|meeting) )?(?:notes?|sticky)$/i.exec(rest) || /^(?:add|write|append) (?:to|on) (?:the|my|that) (?:sticky |meeting )?(?:notes?)[:,]? (.+)$/i.exec(rest);
  if (m && only) return { act: 'jot', id: only.id, text: cap(strip(m[1])) };
  m = /^(?:change|update|edit|rewrite|replace) (?:the|my|that|this) (?:sticky )?note(?: to say| so (?:that )?it says| to| with|:) (?!(?:be|the|a|an|blue|red|yellow|green|pink|bigger|smaller)\b)(\S.{1,300})$/i.exec(text);
  if (m && only) return { act: 'jot', id: only.id, text: cap(strip(m[1])), anew: true, whole: true };
  return null;
}

function picks(text) {
  let m;
  if (/^(?:flip|toss|throw) (?:me )?a coin(?: for me)?$|^(?:heads or tails|coin (?:flip|toss))$/i.test(text)) return { act: 'pick', mode: 'coin', care: care.now };
  m = rxi`^(?:roll|throw) (?:me )?(?:(${NUMBER}|an?|the|some|a couple of|a pair of) )?(?:die|dice|dices)(?: for me)?$`.exec(text);
  if (m) return { act: 'pick', mode: 'dice', n: /pair|couple/i.test(m[1] || '') ? 2 : /^(?:the|some)$/i.test(m[1] || 'the') ? 1 : Math.min(6, Math.max(1, amount(m[1]))), care: care.soon };
  m = /^(?:roll|throw) (?:an? )?(\d)? ?d ?(\d{1,3})$/i.exec(text);
  if (m) return { act: 'pick', mode: 'dice', n: Math.min(6, Number(m[1] || 1)), sides: Math.max(2, Math.min(100, Number(m[2]))), care: care.soon };
  m = /^(?:(?:spin|make) (?:a |the )?wheel (?:with|for|of|between)|pick (?:one|a random one|randomly|at random)(?: (?:of|from|between|for me))?[:,]?|randomly (?:pick|choose)(?: (?:one|between|from|of))?[:,]?|decide between|(?:pick|choose) (?:for me )?between|choose for me[:,]?|draw (?:a )?(?:name|straws?) (?:from|between|for)[:,]?) (.+)$/i.exec(text);
  if (m) {
    const hues = /^(?:(?:red|blue|green|yellow|orange|purple|pink|black|white|brown|grey|gray)(?: |$)){2,}$/i; // "red blue and green"
    const options = m[1].split(/\s*,\s*(?:(?:and|or) )?|\s+(?:and|or)\s+/i).flatMap((x) => (hues.test(x) ? x.split(' ') : apart(x))).map(strip).filter(Boolean);
    // "Pick one of these laptops" needs eyes.
    if (options.length < 2 || options.length > 24 || options.some((o) => o.split(' ').length > 5 || /^(?:these|those|them|this|that|the (?:first|second|two|three))\b/i.test(o))) return null;
    return { act: 'pick', mode: 'choice', options: options.map((o) => cap(o)) };
  }
  return null;
}

function clocks(text, c) {
  const m = rxi`^(?:${MAKE}|show|put)(?: me)?(?: up)?(?: an?| the| another)? (?:world |digital |big |small |live )?clocks?(?: (?:widget|card))?(?: (?:for|of|in|with|showing) (.+?))?(?: (?:on|to) (?:the|my) screen)?$`.exec(text) || /^(?:show|put|keep|pin)(?: me)?(?: up)? the time (?:in|for) (.+?) (?:up )?on (?:the|my) (?:screen|desktop)$/i.exec(text)
    || /^(?:show|put|keep|pin)(?: me)?(?: up)? the times? in (.+(?:,| and ).+)$/i.exec(text); // for one city a sentence is enough
  if (!m || /\b(?:app|settings)\b/i.test(text)) return null;
  if (!m[1]) return { act: 'clock', zones: [{ name: '', zone: '' }] };
  const zones = m[1].split(/\s*,\s*(?:and )?|\s+and\s+/i).map(strip).map((n) => ({ name: n.replace(/\b\p{L}/gu, (l) => l.toUpperCase()), zone: zoneWords[n.toLowerCase()] || c.zoneOf?.(n) || '' }));
  return zones.length <= 6 && zones.every((z) => z.zone) ? { act: 'clock', zones } : null;
}

function habits(text, c) {
  let m = rxi`^(?:${MAKE}|track)(?: me)?(?: an?| my| the| another)? (?:new |daily |weekly )?habits?(?: ?-?(?:tracker|tracking|list|chart|widget|card))?(?:,? (?:with|for|of|to track|tracking|like|:) (.+))?$`.exec(cutHere(text).rest) || /^track (?:my|these) (?:daily )?habits?[:,]? ?(.*)$/i.exec(text);
  if (m && !ELSEWHERE.test(text)) return { act: 'habits', rows: m[1] ? things(m[1]) : [] };
  const w = c.items.find((x) => x.kind === 'habits' && x.open);
  if (!w) return null;
  const find = (s) => w.data.rows.find((r) => tokens(r.name).join(' ') === tokens(s).join(' ') || (tokens(s).length && tokens(s).every((t) => tokens(r.name).includes(t))));
  m = /^(?:i (?:just )?(?:did|done|finished|completed)|(?:mark|log|check|tick)(?: off)?) (?:my |the )?(.+?)(?: (?:for )?today| (?:as )?done| off)*$/i.exec(text);
  const row = m && find(m[1]);
  if (row) return { act: 'habit', id: w.id, row: row.id, care: care.soon };
  m = /^add (.+?) (?:to|as) (?:my |the |a )?(?:new )?habits?(?: tracker| list)?$/i.exec(text);
  return m ? { act: 'habits', id: w.id, rows: things(m[1]) } : null;
}

const days = (text) => (/^(?:show|put|pin|open|keep)(?: me)?(?: up)? (?:my|today's) (?:day|agenda|schedule|calendar for today)(?: (?:up )?(?:on|to) (?:the|my) screen)$|^(?:open|add|show(?: me)?|put up) (?:a |the |my )?(?:today|agenda|day) (?:widget|card)$/i.test(text) ? { act: 'day' } : null);

// ---------------------------------------------------------------------- counting down ---
const FEASTS = { christmas: [12, 25], 'christmas day': [12, 25], 'christmas eve': [12, 24], 'new year': [1, 1], "new year's": [1, 1], "new year's day": [1, 1], 'new years': [1, 1], "new year's eve": [12, 31], halloween: [10, 31], "valentine's day": [2, 14], "st patrick's day": [3, 17], 'independence day': [7, 4], 'the fourth of july': [7, 4], 'fourth of july': [7, 4] };
function feast(said, now) {
  const f = FEASTS[said.toLowerCase().replace(/^the (?!fourth)/, '')];
  if (!f) return 0;
  const d = new Date(now), at = (y) => new Date(y, f[0] - 1, f[1]).getTime();
  return at(d.getFullYear()) > now ? at(d.getFullYear()) : at(d.getFullYear() + 1);
}
function countdown(text, c) {
  const { rest, look } = lookIn(text);
  const m = /^(?:(?:start|make|create|show|give me|set|put up|add|open)(?: me)?(?: an?| the)? (?:new )?count ?down(?: (?:widget|card|clock|timer))?|count down(?: the (?:days|time|hours))?|countdown) (?:to|until|till|for|til) (?:the |my )?(.+?)(?: on (?:the|my) screen)?$/i.exec(rest);
  if (!m) return null;
  const said = strip(m[1]);
  if (readSpan(said)) return null; // so many minutes: that is a timer
  const day = feast(said, c.now);
  if (day) return { act: 'countdown', at: day, whole: true, title: cap(said), look };
  // "To my trip on June 5th", "to the launch on Friday at 3"
  const cut = /^(.+?),? (?:on|at|which is on|in) (.+)$/i.exec(said);
  for (const [name, when] of [['', said], ...(cut ? [[cut[1], `${/ at /i.test(rest.slice(-cut[2].length - 5)) && !/\d/.test(cut[2]) ? '' : ''}${cut[2]}`], [cut[1], `at ${cut[2]}`]] : [])]) {
    const got = readWhen(when, { now: c.now, h24: c.h24, monthFirst: c.monthFirst });
    if (got.unsure || !got.when) continue;
    const at = got.when.type === 'at' ? got.when.at : got.when.type === 'once' ? dayAt(got.when) : 0;
    if (!at || at <= c.now) continue;
    const whole = got.when.type === 'once' && !/\d ?(?:am|pm|a\.m|p\.m|o'clock)|:\d\d|\bat \d|noon|midnight/i.test(when);
    let day = whole ? new Date(at).setHours(0, 0, 0, 0) : at;
    // A day that is today has begun already: with a month and no year it is next year's, as with Christmas on Christmas Day.
    if (day <= c.now) {
      if (!/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|\d\/\d/i.test(when) || /\b\d{4}\b/.test(when)) continue;
      day = new Date(day).setFullYear(new Date(day).getFullYear() + 1);
    }
    return { act: 'countdown', at: day, whole, title: cap(name || said), look };
  }
  return null;
}
const dayAt = ({ day, times }) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, times?.[0] || 0).getTime();
};

// ----------------------------------------------------------------------- checklists ---
// Who comes along, and what each entry is to have beside it: neither is an entry of a list that was made "for" something.
const PEOPLE = /\b(?:people|persons?|adults?|kids?|child(?:ren)?|toddlers?|bab(?:y|ies)|teenagers?|guests?|friends?|famil(?:y|ies)|colleagues?|parents?|mum|mom|dad|grand\w+|brothers?|sisters?|cousins?|wife|husband|partner|girlfriend|boyfriend|sons?|daughters?|class|team|dogs?|cats?|(?:a|an|the|my) (?:bank|company|school|doctor|client|boss))\b/i;
const BESIDE = /\b(?:names?|numbers?|prices?|costs?|dates?|times?|deadlines?|addresses|places?|amounts?|quantit(?:y|ies)|columns?|(?:tick|check) ?boxes|boxes (?:to|for)|for each|each|per)\b/i;
/** "Tent, stove and matches" is a row of things; "two kids", "a baby", "names and phone numbers", "Tom and Lisa" are not. */
function rowOfThings(said, name = '') {
  const all = things(said) || [];
  return all.length > 1 && !BESIDE.test(said) && !PEOPLE.test(said) && (/guest/i.test(name) || !said.split(/,| and /).every((t) => /^\s*\p{Lu}/u.test(t) || !t.trim()));
}
/** More for a list that is there. What they take back in the same breath does not get onto it; when that is not clear, it is for the model. */
const put = (id, said) => {
  if (/ (?:on|instead)(?: too| as well| also| please)?[.!\s]*$/i.test(said)) return null; // “put tea on”, “tea instead”: a half sentence, and no thing that is called “tea on”
  const texts = amended(said, things);
  return texts && { act: 'put', id, texts };
};
/** “Add bread and butter to my shopping list, oh no leave out the butter”: the second thought comes behind the name of the list. */
const LATER = /^(?:(?:and|also|please) )*((?:add|put|write) .+?) ((?:to|on|onto|in) (?:the|my|our) (?:[\w'-]+ ){0,4}?(?:check ?list|list))[,;. ]+((?:(?:oh|and|but|um+|uh+),? )?(?:no|nope|wait|actually|sorry|scratch|scrap|forget|not|hang on|hold on|never ?mind|leave out|skip|drop|don't)\b.+)$/i;
/** @returns the same sentence with the second thought before the name of the list, when it surely is one about the things of it; else '' */
function takenBack(text) {
  const m = LATER.exec(text), said = m && `${m[1].replace(/^\S+ /, '')}, ${m[3].replace(/[.!\s]+$/, '')}`, texts = said && corrects(said) ? amended(said, things) : null;
  return texts && !texts.some((x) => ordered(x)) ? `${/^\S+/.exec(m[1])[0]} ${said} ${m[2]}` : '';
}
/** "The stuff for a lasagne", "whatever we need for pancakes": what that is has to be worked out, and is nothing to be written down like that. */
const TO_WORK_OUT = /^(?:all |all of )?(?:(?:the|some) )?(?:stuff|ingredients|things|bits(?: and (?:bobs|pieces))?|makings|everything|what(?:ever)?)(?: that)?(?: (?:i|we|you|i'll|we'll|you'll|one)(?: (?:will|would|might|may))?)?(?: needs?)? (?:for|to (?:make|cook|bake)) \S/i;
function list(text, c) {
  const later = takenBack(text);
  if (later) { const all = list(later, c); return all && { ...all, whole: true }; } // not clear what goes on it: nobody's here, and no quick way that fails aloud
  const looked = lookIn(text);
  // "Put the bread back on the list": "back" says that it has been there, and is no part of its name.
  const { rest, here } = cutHere(looked.rest.replace(/\bto do (?=(?:check ?)?list\b)/gi, 'to-do ').replace(/^((?:put|add|stick) .+?) back (?=(?:on|onto|to|in) (?:the|my|our) (?:[\w'-]+ ){0,4}list$)/i, '$1 '));
  let m;
  // --- more on one that is there ---
  m = /^(?:add|put|write|throw|stick|also add|and add|and)(?: down)?,? (.+?),? (?:to|on|onto|in) (?:the|my|that|this|our) ((?:[\w'-]+ ){0,4}?)(check ?list|list)$/i.exec(rest) || /^(?:add|put) (?:to|on) (?:the|my|that|our) ((?:[\w'-]+ ){0,4}?)(check ?list|list)[:,]? (.+)$/i.exec(rest);
  if (m) {
    const late = /^(?:add|put) (?:to|on) /i.test(rest) && m[3] && !/^(?:check ?list|list)$/i.test(m[3]);
    const [said, name, noun] = late ? [m[3], m[1], m[2]] : [m[1], m[2], m[3]];
    const what = strip(name).replace(/^(?:to-?do|to do|task|reminders?)$/i, '');
    if (/\b(?:this|these|those|it|them|here|that one)\b/i.test(said) || /^(?:an? |the |another )?(?:new |empty |blank )?(?:column|row|tab|section|table|header|checkbox|bullet|line|link|image|title|cell|filter|label)\b/i.test(said)) return null;
    if (TO_WORK_OUT.test(said)) return null;
    const ids = refer(`${what} ${noun}`, c, { put: true, kinds: ['list'] });
    if (ids?.length === 1 && (what || /check/i.test(noun) || c.shown.some((w) => w.id === ids[0] && (c.recent?.id === w.id || c.shown.filter((x) => x.kind === 'list').length === 1)))) {
      if (!what && /^(?:my|our)$/i.test(/\b(the|my|that|this|our) (?:check ?)?list$/i.exec(rest)?.[1] || '') && !/check/i.test(noun) && c.recent?.id !== ids[0]) return null; // "my list" is the one with the tasks
      if (/^to-?do|^task|^to do|^reminder/i.test(name.trim())) return null;
      return put(ids[0], said);
    }
    if (ids || !what || !rxi`^(?:${NAMED})$`.test(what)) return null;
    const texts = amended(said, things);
    return texts && { act: 'list', title: `${cap(what)} list`, texts };
  }
  // "To the agenda", "to the action items": a list that is called just that
  m = /^(?:add|put|write) (.+?),? (?:to|on|onto|in|under) (?:the|my|our) (.{3,40})$/i.exec(rest);
  if (m && !/\b(?:this|these|those|it|them)\b/i.test(m[1])) {
    const ids = TO_WORK_OUT.test(m[1]) ? null : refer(m[2], c, { put: true, kinds: ['list'] });
    if (ids?.length === 1 && c.shown.some((w) => w.id === ids[0])) return put(ids[0], m[1]);
  }
  // "Add milk" straight after the list came up
  const last = c.recent && c.now - c.recent.at < FRESH_MS && c.shown.find((w) => w.id === c.recent.id && w.kind === 'list');
  if (last && c.now - c.recent.at < BARE_MS) {
    if (/^what(?:'s| is) on (?:it|there|the list)(?: now| again)?$/i.test(rest)) return { act: 'left', id: last.id, care: care.now };
    if (/^(?:read (?:it|that|the list|them)(?: out| back| to me| out loud)*)(?: now| again)?$/i.test(rest)) return { act: 'read', id: last.id, care: care.now };
    m = /^(?:put|stick|add) (?!(?:it|this|that|them)\b)(.{2,60}) (?:on|to) (?:it|there)(?:,? (?:as well|too|also))?$/i.exec(rest);
    if (m) return put(last.id, m[1]);
    m = /^(?:remove|delete|scrap|drop|take out) (?:the )?(.+)$/i.exec(rest);
    const e = m && entry(m[1], { ...c, shown: [last] }, { sure: true });
    if (e) return { act: 'drop', id: e.id, items: e.items };
  }
  // "No, leave that one out", "and skip the milk": off again, and never one more thing on it.
  m = last && /^(?:(?:and|no|oh|wait|actually|hm+|but|sorry)[\s,]+)*(?:leave|skip|drop|scratch|strike|not|take|forget|omit) (.+?)(?: (?:out|off)(?: (?:again|then|of it))?| after all| again)?(?:,? please)?$/i.exec(rest);
  if (m && (/^(?:that|this|it|the last)(?: (?:last )?one)?$/i.test(m[1]) ? /\b(?:out|off|skip|scratch|strike|forget|omit|drop)\b/i.test(rest) : true)) {
    if (/^(?:that|this|it|the last)(?: (?:last )?one)?$/i.test(m[1])) return last.data.items.length ? { act: 'drop', id: last.id, items: [last.data.items.at(-1).id] } : null;
    const e = entry(m[1].replace(/^(?:the|my) /i, ''), { ...c, shown: [last] }, { sure: true });
    if (e) return { act: 'drop', id: e.id, items: e.items };
  }
  if (last && /^(?:(?:and|also|no|oh)[\s,]+)*(?:leave|skip|drop|scratch|strike|forget|omit|don't|do not|never mind|stop|wait)\b/i.test(rest)) return null;
  m = last && /^(?:(?:and |also |then )?add|(?:and |also )?put|and|also|(?:oh )?and) (?!then\b)(.{2,120})$/i.exec(rest);
  if (m && !/\b(?:to|on|into|in|at|as) (?:the|my|a|an|this|that)\b|\b(?:tasks?|to-?dos?|timer|note|reminder|event|column|row|slide|page|minutes?|hours?|it|them|this|that)\b/i.test(m[1]) && (/^(?:and |also |then )?add /i.test(rest) || m[1].split(' ').length < 4) && (c.front !== 'writing' || (c.now - c.recent.at < BARE_MS && things(m[1]).every((x) => x.split(' ').some((w) => GOODS.has(w.toLowerCase())))))) return put(last.id, m[1]);

  // --- a new one ---
  const kind = `((?:(?!(?:an?|the|my|of|for|to(?!-))\\b)[\\w'-]+ ){0,3}?)(check ?-?list|list)`;
  m = new RegExp(`^(?:${MAKE}|write|put)(?: me| us)?(?: up| together| down)?(?: an?| my| the| another| our)? (?:new |quick |simple |empty |blank |little |daily )*${kind}(?: (?:widget|card))?(?:,? (.+))?$`, 'i').exec(rest);
  const known = m && rxi`^(?:my )?(?:${NAMED})$`.test(strip(m[1]));
  if (!m || ELSEWHERE.test(rest) || (c.running && !known && !/check|\blist on\b/i.test(text) && !here)) return null;
  let [, name, noun, tail = ''] = m;
  name = strip(name);
  const daily = /\b(?:daily|every ?day)\b/i.test(rest) || /^(?:morning|evening|bedtime|daily)$/i.test(name);
  // Their to-do list is the one with the reminders. "For today" makes it one to look at.
  const today = /^(?:to-?do|to do|task)$/i.test(name) && /^for (?:today|the day)\b(?:[:,]? (?:with|containing|including|that has)? ?(.+))?$/i.exec(tail);
  if (today) return { act: 'list', key: 'today', title: 'Today’s list', texts: today[1] ? amended(today[1], things) || [] : [], look: looked.look, exact: true };
  if (/^(?:to-?do|to do|task|reminders?|contact|mailing|e-?mail|price|play|bullet|numbered|ordered|drop-?down|black|white|block)$/i.test(name)) return null;
  // "A list of books to read" has a name and is for them to fill; "of good books to read" is asked of him.
  const theirs = !name && /^of (?!(?:the|some|good|best|great|top|popular|cheap|new|\d+)\b)[\w'-]+ to (?:read|watch|visit|see|try|pack|buy|play|listen to|call|do)$/i.test(tail);
  if (!(/check/i.test(noun) || known || here || theirs)) return null;
  if (/^(?:open|show|bring up|pull up)/i.test(rest) && !tail) {
    const ids = refer(`${name} ${noun}`, c, { put: true, kinds: ['list'] });
    if (ids) return { act: 'show', ids };
    if (/^(?:open|show)/i.test(rest) && !/check/i.test(noun) && !here) return null;
  }
  const texts = [];
  tail = tail.replace(/^(?:for me|please)\b,? ?/i, '');
  if (tail) {
    const called = /^(?:called|named|titled|with the (?:name|title)) (.+?)(?:(?:,? (?:with|containing|that has|and put|and add|including)|:) (.+))?$/i.exec(tail);
    const items = /^(?:with(?: the)?(?: (?:items?|things?|entries|following))?|containing|including|that (?:has|says|includes)|of|:|-|and (?:add|put)(?: on(?: it)?)?)[:,]? (.+)$/i.exec(tail);
    const forIt = /^(?:for|about) (.+?)(?:(?:,? (?:with|containing|that has|including)|:) (.+))$/i.exec(tail);
    // "For a week of skiing with two kids": that says what for, and is nothing to put down. Only a row of things is one.
    if (forIt && / with$/i.test(tail.slice(0, tail.length - forIt[2].length).trim()) && !rowOfThings(forIt[2], name)) return null;
    if (forIt) forIt[1] = forIt[1].replace(/^(?:an?|the) (?=\S)/i, '');
    if (called) [name, tail] = [called[1], called[2] || ''];
    else if (forIt) [name, tail] = [forIt[1], forIt[2]];
    else if (items && !/^of\b/i.test(tail)) tail = items[1];
    else if (theirs) [name, tail] = [tail.slice(3), ''];
    else return null; // "for a beach trip", "of the best laptops": what belongs on it takes the model
    if (tail) {
      // "With everything I need", "with ten ideas": his to think up
      if (/\b(?:everything|anything|whatever|things (?:i|we)|ideas?|suggestions?|steps?|usual|common|typical|important|all the|what (?:i|we)|from|based|this|these|that|those|my last)\b/i.test(tail)) return null;
      texts.push(...(amended(tail, things) || []));
      if (!texts.length || texts.length > 60 || texts.some((t) => t.split(' ').length > 14)) return null;
    }
  }
  const title = name ? (known && !/list$/i.test(name) ? `${cap(name.replace(/^my /i, ''))} list` : cap(name)) : '';
  return { act: 'list', title, texts, daily, look: looked.look, exact: !!name };
}

// ------------------------------------------------------------- how they look and where ---
const SPOT = /^(?:move|put|drag|place|bring|send|stick|pin) (.+?) (?:to|in|on|into|at|over to) (?:the )?(?:(top|bottom|upper|lower|middle|cent(?:er|re))[- ]?)?(?:(left|right|middle|cent(?:er|re)|top|bottom)(?:[- ]hand)?)?(?: side| corner| edge)?(?: of (?:the|my) screen)?$/i;
function looks(text, c) {
  if (!c.items.length) return null;
  let m;
  const bare = c.recent && c.now - c.recent.at < (c.front === 'writing' ? WRITING_MS : BARE_MS) && c.shown.some((w) => w.id === c.recent.id) ? [c.recent.id] : null;
  const about = (ref, patch) => {
    if (!patch) return null;
    const ids = /^(?:it|this|that)$/i.test(ref) ? bare : refer(ref, c);
    return ids && { act: 'look', ids, look: patch, all: ids.length > 1 };
  };
  m = /^(?:make|turn|paint|colou?r|set|change|switch) (.+?)(?:'s)? (?:to |into |look )?((?:in |with |using )?(?:an? |the )?\S.*)$/i.exec(text);
  if (m) {
    // The name of the widget may be one word or several, so the look is tried from the longest end on.
    const words = text.replace(/^\S+ /, '').split(' ');
    for (let i = 1; i < words.length; i++) {
      const got = about(words.slice(0, i).join(' ').replace(/'s$/, ''), readLook(words.slice(i).join(' ').replace(/^(?:to|into|look) /i, '')));
      if (got) return got;
    }
  }
  m = /^(?:change|set|switch|make|turn) (?:the )?(colou?r|font|typeface|text|letters|size|background)s? (?:of|on|in|for) (.+?) (?:to|into) (.+)$/i.exec(text) || /^(?:change|set|switch|make|turn) (.+?)(?:'s)? (colou?r|font|typeface|text|letters|size|background) (?:to|into)? ?(.+)$/i.exec(text);
  if (m) {
    const [what, ref] = /^(?:colou?r|font|typeface|text|letters|size|background)$/i.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
    const got = about(ref, part(what, m[3]));
    if (got) return got;
  }
  m = bare && /^(?:change|set|switch|make|turn) the (colou?r|font|typeface|text|letters|size|background) (?:to |into )?(.+)$/i.exec(text);
  if (m) {
    const patch = part(m[1], m[2]);
    if (patch) return { act: 'look', ids: bare, look: patch };
  }
  m = /^(?:use|try|give (?:it|(.+?))) (.+?)(?: (?:on|for) (.+))?$/i.exec(text);
  if (m) {
    const patch = readLook(m[2]), ref = m[3] || m[1];
    if (patch && !(ref ? false : c.front === 'writing')) return about(ref || 'it', patch);
  }
  m = SPOT.exec(text);
  if (m && (m[2] || m[3])) {
    const ids = /^(?:it|this|that)$/i.test(m[1]) ? bare : refer(m[1], c);
    const mid = (s) => /^(?:mid|cent)/i.test(s || '');
    let [v, h] = [m[2] || '', m[3] || ''];
    if (/^(?:top|bottom)$/i.test(h)) [v, h] = [h, ''];
    v = /upper|top/i.test(v) ? 'top' : /lower|bottom/i.test(v) ? 'bottom' : mid(v) || (!v && mid(h)) ? 'middle' : 'top';
    h = mid(h) || (!h && (mid(m[2]) || /top|bottom/i.test(m[2] || m[3]))) ? 'middle' : h.toLowerCase();
    if (ids) return { act: 'place', ids, corner: `${v} ${h || 'right'}` };
  }
  m = /^(?:call|name|rename) (.+?) (?:to |as )?(.+)$/i.exec(text);
  // "Rename this file to draft", "call it a day": no name for a card.
  if (m && !(/^\w+ (?:it|this|that)\b(?! (?:list|note|card|timer|one)\b)/i.test(text) && !calledSo(text)?.title)) {
    const words = text.replace(/^\S+ /, '').split(' ');
    // The cut at "to" or "as" is tried first: "rename the shopping list to Groceries" is not "List to Groceries".
    const cuts = words.map((_, i) => i).slice(1), marked = (i) => /^(?:to|as)$/i.test(words[i]);
    for (const i of [...cuts.filter(marked), ...cuts.filter((i) => !marked(i))]) {
      const ref = words.slice(0, i).join(' '), ids = /^(?:it|this|that)$/i.test(ref) ? (/^call/i.test(text) ? null : bare) : refer(ref, c);
      const title = strip(words.slice(i).join(' ').replace(/^(?:to|as) /i, ''));
      if (ids?.length === 1 && title && title.length < 60) return { act: 'name', id: ids[0], title: cap(title) };
    }
  }
  return null;
}
function part(what, value) {
  if (/colou?r/i.test(what)) return ((x) => (x === null ? null : { colour: x }))(colourOf(value));
  if (/font|typeface/i.test(what)) return ((x) => (x === null ? null : { font: x }))(fontOf(value));
  if (/background/i.test(what)) return readLook(`${value} background`) || readLook(value);
  return readLook(value) || readLook(`${value} font`);
}

// --------------------------------------------------------------- bringing up, putting away ---
function screens(text, c) {
  if (c.undoable && /^(?:undo(?: (?:that|it|this))?|take (?:that|it) back|put (?:it|that|them) back)$/i.test(text)) return { act: 'undo', care: care.now };
  if (/^(?:bring (?:it|that|them) back|restore (?:it|that))$/i.test(text) && c.gone) return { act: 'restore', care: care.now };
  if (!c.shown.length && /^(?:hide|put away|get rid of|clear|remove|close)(?: all)?(?: of)? (?:my |the |your )?widgets(?: away| for now| (?:off|from) (?:my|the) screen)?$/i.test(text)) return { act: 'noneUp', care: care.now };
  if (!c.items.length) return /^(?:open|show(?: me)?)(?: my| the| all)*? widgets?(?: (?:page|gallery|library))?$/i.test(text) ? { act: 'gallery' } : null;
  let m;
  if (/^(?:open|show(?: me)?|see) (?:the |your |all )?(?:widgets? (?:page|gallery|library|settings)|widgets i can (?:have|add))$|^what widgets (?:do you have|are there|can (?:i|you) (?:have|make|add))$/i.test(text)) return { act: 'gallery' };
  if (/^(?:show|bring back|unhide|open)(?: me)?(?: all)?(?: of)? (?:my |the )?(?:widgets|cards)(?: again| back)?$/i.test(text)) return { act: 'showAll', care: care.now };
  if (/^(?:hide|put away|tuck away|minimi[sz]e|get rid of|clear)(?: all)?(?: of)? (?:my |the |your )?(?:widgets|cards)(?: away| for now| (?:off|from) (?:my|the) screen)?$/i.test(text)) return { act: 'hideAll', care: care.now };
  m = /^(?:close|remove|delete|dismiss|get rid of|take down|take away|clear away|hide|put away) (.+?)(?: (?:off|from) (?:the|my) screen| for now| away)?$/i.exec(text);
  if (m) {
    const ids = refer(m[1], c);
    if (!ids) return null;
    // "Close it" is about the window in front, unless the widget came up this moment.
    if (/^(?:it|this|that)$/i.test(m[1]) && !(c.recent && c.now - c.recent.at < 15000)) return null;
    // "Cancel the pasta timer" is the business of the tasks, who own it.
    if (ids.every((id) => c.items.find((w) => w.id === id)?.kind === 'timer')) return null;
    return { act: /^(?:delete|remove|get rid)/i.test(text) ? 'remove' : 'close', ids, care: ids.length > 1 ? care.certain : care.soon };
  }
  m = /^(?:show(?: me)?|open|bring(?: up| back)?|pull up|where(?:'s| is| are|'re)|get|put) (?:back )?(?:the |my |our |those |that )?(.+?)(?: again| back)?(?: up)?(?: on (?:the|my) screen)?$/i.exec(text);
  if (m) {
    const ids = refer(m[1], { ...c }, { put: true });
    if (ids?.length === 1 && (!/^(?:bring|get|put) /i.test(text) || /^\S+ (?:up|back)\b|\b(?:back|again|up)\b/i.test(text)) && kindIn(m[1].toLowerCase()) && !/^(?:timers?|score|music|day|agenda|calendar)$/i.test(m[1])) return { act: 'show', ids };
  }
  m = /^(?:fold|collapse|shrink|minimi[sz]e|roll up) (.+)$/i.exec(text) || /^(?:unfold|expand|roll out) (.+)$/i.exec(text);
  if (m) {
    const ids = refer(m[1], c);
    return ids && { act: 'fold', ids, on: !/^(?:unfold|expand|roll out)/i.test(text) };
  }
  return null;
}

/** Words that may well be about the widgets, though it is not clear how: the model then hears what is there. */
const mentions = (text) => /\b(?:check ?-?lists?|widgets?|stop ?-?watch|sticky|stickies|on (?:my|the) screen|tracker|counter|habits?|(?:shopping|grocery|packing|the|this|that|my) list|cook|recipe|agenda|countdown|converter)\b/i.test(text);

/** What they answer when he asks what should go on a list: "milk, eggs and bread". Null when it is something else. */
function answers(raw) {
  const text = clean(String(raw).replace(/[‘’]/g, "'")).replace(/^(?:um+|uh+|well|okay|ok|let'?s see|maybe|just|add|put|i (?:need|want|have) (?:to )?|we need(?: to)?|that would be|there(?:'s| is))\b,? ?/i, '');
  if (!text || text.length > 400 || /[?]$|^(?:what|who|whom|whose|how|why|when|where|which|is|are|does|do you|can you|could you|tell me|show me|stop|cancel|never ?mind|nothing|no|yes|yeah|yep|sure|thanks|thank you|forget it|i don'?t know|not sure|hold on|wait)\b/i.test(text)) return null;
  const list = amended(text, things);
  return list?.length && list.every((t) => t.split(' ').length < 12) ? list : null;
}

module.exports = { TO_WORK_OUT, understand, answers, refer, named, entry, things, takenBack, mentions, tokens, FRESH_MS };
