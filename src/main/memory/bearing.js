'use strict';
// Which wishes are to be fitted to the user as a whole. "Which office chair should I buy" shares no word with "I have a bad
// back", and no list of topics ever will name them all. For a wish to plan, to choose, to buy or to write to somebody, what is
// known goes along together, and the model sees what matters. "Close the window" gets nothing, as before.
const { isDelicate } = require('./secrets');
const { ON_PC } = require('../sense/advice');

const ALL = 900; // letters: with a normal memory that is everything, about 230 tokens, once in a conversation

const THING = '(?!(?:it|that|this|these|those|them|the|my|our|one|out|up|in|by|to|for)\\b)';
const WEIGHTY = new RegExp([
  'plan(?!\\w)(?! (?:view|b|is|was)\\b)', 'recommend\\w*', 'suggest\\w*', 'advi[cs]e', 'ideas? for', 'which\\b.{0,60}\\b(?:should|shall|would (?:you|suit|fit)|suits?|fits? (?:me|us)|is (?:best|better|right)|to (?:buy|get|take|choose|pick|read|watch))', '(?:what|where|when|how) (?:else )?(?:can|could|should|shall|do) (?:i|we) (?:give|get|cook|bake|make|eat|wear|pack|bring|do (?:with|for|about|on|this|tonight|tomorrow|next)|go|read|watch|learn|study|start|stay|celebrate)', 'should (?:i|we|my|our)\\b(?! (?:click|press|type|select|drag|scroll|tap|close|save)\\b)', 'is it worth',
  'help me (?:with|choose|decide|pick|prepare|plan|find|get ready|write)', 'prepare (?:me|us|for|my|our)', '(?:buy|order|get me|get us|shop for) ' + THING + '[\\p{L}\\d]', '(?:book|reserve) (?:me |us )?(?:a|an|some|two|three|four)\\b', 'find (?:me |us )?(?:a|an|some|good|nice|cheap|something|somewhere|places?|\\w+ (?:recipes?|ideas?|restaurants?|hotels?|gifts?))\\b(?! (?:file|folder|document|way|cell|word|setting|button)\\b)', 'look for ' + THING + '[\\p{L}\\d]',
  '(?:cook|bake|(?:a|the) menu|menus? for|recipes?|dinners?|meals?|groceries|shopping list|snacks?|catering)', '(?:workout|training|study|diet|exercise|travel|savings?|revision) (?:plan|program|schedule|routine)', '(?:gifts?|presents?) (?:for|idea)', '(?:i|we) (?:need|want|am looking for|are looking for|would like) (?:a|an|some|to (?:buy|learn|start|join|get|go|try|lose|save|eat|move|change)) (?!(?:new )?(?:tab|window|folder|file|line|row|column)\\b)[\\p{L}\\d]', '(?:good|best|nice|great|cheap|cheapest|right) (?:\\w+ ){0,3}(?:for (?:me|us|my|our|a|an|the|to(?:night|day|morrow)|kids|beginners)|near (?:me|here|us)|under)\\b', '(?:organi[sz]e|throw|host) (?:a|an|my|our)\\b', 'compare (?!(?:the|these|those|both) (?:\\w+ )?(?:files?|documents?|versions?|sheets?|columns?|texts?|pages?)\\b)', '(?:morning|evening|bedtime|daily|weekly|cleaning|skin ?care) routine', 'sign (?:me|us) up', 'ideas', '(?:my|our) (?:flat|apartment|house|home|garden|kitchen|bedroom|family|anniversary|wedding|birthday|trip|holiday|kids?|children|son|daughter|wife|husband|partner|parents)', 'what (?:do|will) (?:i|we) need (?:for|to)', 'flowers', '(?:closest|nearest) to (?:me|us)', 'name (?:me )?(?:a few|some|three|five|ten)', '(?:i.m|we.re) looking for',
  '(?:cheap(?:est)?|fastest|earliest|latest|best|good|(?:what|how much) (?:is|are|does|do|would|for)|price of|prices? for|find|search for|look for|any)\\b.{0,30}\\b(?:flights?|trains?|ferr(?:y|ies)|coach|hotels?|hostels?|apartments?|holiday homes?|rental cars?|car hire|tickets?)', '(?:flights?|trains?|hotels?|tickets?) (?:to|from|in|for) [\\p{L}]+',
  'go away|holidays?|vacation|weekend (?:in|away|trip)|road trip|day trip|itinerary|packing list',
  '(?:write|draft|compose|proofread|improve|polish|update|make)\\b.{0,30}\\b(?:letters?|cv|resume|résumé|bio|application|speech|toast|invitations?|about me|profile|statement|complaint)', '(?:make|create|design|draw|build)\\b.{0,20}\\b(?:charts?|graphs?|poster|room|garden|budget)', 'how (?:do|can|should) (?:i|we) (?:get to|learn|save|start|improve)', '(?:set up|schedule|arrange) (?:a|an) (?:call|meeting|appointment|viewing|visit)', 'things to do',
].map((s) => `(?<![\\p{L}'])${s.includes('|') && !s.startsWith('(') ? `(?:${s})` : s}`).join('|'), 'iu');
/** They sound the same and are deeds on what is in front of them. */
const MERE = /^(?:(?:please|bob|now|and|can you|could you)[, ]+)*(?:open|close|click|scroll|go|switch|turn|rename|save|print|copy|paste|delete|undo|sort|find (?:the|my|that|this|where)|make (?:it|this|that|the (?:title|text|font|window)))\b(?![^]*\band (?:write|plan|book|order|find|buy)\b)/i;

// And what is left once everything that lives on a PC is taken away: "pick a paint colour for the hallway".
const OF_LIFE = /^(?:(?:please|bob|now|and|so|can you|could you|i need to|i want to|let's|help me)[, ]+)*(?:pick|choose|decide on|sort out|settle on|work out|figure out|think of|think about|put together|come up with|write|get|find|look for|organi[sz]e|arrange|where to|i'm thinking (?:about|of)|i am thinking (?:about|of)|we're thinking (?:about|of))\s+(?!(?:it|that|this|these|those|them|rid of|and replace|the (?:\w+ )?(?:one|first|last|second|third|next))\b)/i;
const MADE_UP = /\b(?:poem|story|haiku|limerick|joke|riddle|song|lyrics|novel|word|number|letter [a-z]|capital|hello)\b/i;

/** @returns whether what is known of the user as a whole may change what a good result is */
const weighty = (text) => {
  const t = String(text).replace(/[‘’]/g, "'").trim();
  return !MERE.test(t) && (WEIGHTY.test(t) || (OF_LIFE.test(t) && !ON_PC.test(t) && !MADE_UP.test(t)));
};

// With more than goes along, these come before the rest: they matter in nearly every plan.
const STANDING = /\b(?:vegan|vegetarian|pescatarian|gluten|dairy|lactose|halal|kosher|don.t (?:eat|drink|drive|fly|like)|do not (?:eat|drink|drive|fly)|can.t|cannot|bad (?:back|knees?|shoulder|hip)|wheelchair|colou?r.?blind|budget|saving|live|work as|i.m an?|i am an?|study|wife|husband|partner|girlfriend|boyfriend|kids?|children|son|daughter|dog|cat|exam|deadline|wedding|shifts?|lift|elevator|(?:first|native) language|mornings?|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d)\b/i;

const FOOD = /\b(?:cook\w*|bak(?:e|ing)|menus?|recipes?|snacks?|dinners?|lunch(?:es)?|breakfast|brunch|meals?|food|eat|party|parties|picnic|cater\w*|restaurants?|groceries|cake|guests?|shopping list)\b/i;
const FOR_FOOD = /\ballerg|\bdiabet|\bintoleran|\bcoeliac|\bceliac/i;
/** What is private goes only where it is about that: an allergy to the kitchen, and nowhere else by itself. */
const mayGo = (fact, text) => !isDelicate(fact) || (FOR_FOOD.test(fact) && FOOD.test(text));

/** Who somebody is matters where they are named, and then the words alone find it. */
const ONLY_NAMES = /^\S+(?: \S+)? is (?:my|our) (?:[\w-]+ )?(?:manager|boss|supervisor|colleague|coworker|assistant|landlord|landlady|accountant|lawyer|teacher|professor|neighbou?r)$|^(?:my|our) (?:manager|boss|supervisor|colleague|coworker|assistant|landlord|landlady|accountant|lawyer|teacher|professor|neighbou?r)(?:.s name)? is (?:called )?\S+(?: \S+)?$/i;

module.exports = { ALL, onlyNames: (fact) => ONLY_NAMES.test(fact), weighty, mayGo, standing: (fact) => STANDING.test(fact.replace(/[‘’]/g, "'")) };
