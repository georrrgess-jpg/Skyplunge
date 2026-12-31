'use strict';
// "Find me a cheap flight to Lisbon", said with a letter in front. What is wanted is out in the world, a price, a ticket, a shop or a
// service, and nothing on the screen has to do with it. The picture of the screen would be more than half of what goes to the model.
// asked.js knows wishes that name a site or a program; this knows those that leave it to him where to look. Whoever may
// mean something that is open says so in one way or another: "the", "this", "my", or what things in a window are called.

const SEEK = /^(?:(?:please|now|then|and) )*(find out|find|get|look for|look up|look on|search for|search|track down|hunt down|shop for|see if|see whether|see what|check|order|book|reserve|buy|compare|plan|put together|i need|i want|i'm looking for|i am looking for)\b\s*(.*)$/i;
const GO = /^(?:go to|visit|pay a visit to|head over to|head to|open|go on|look on|look at) (?:the )?(?:web ?sites?|sites?|web ?pages?|home ?pages?) (?:of|for) \S/i;
const GO_TO = /^(?:go to|visit|pay a visit to|head over to|head to|open|go on) (?:the |our |my )?(?!(?:the|our|my|their) )(?:[\w'-]+ ){1,4}(?:web ?site|home ?page)\b/i;

// The world has these, a window hardly ever.
const WORLD = /\b(?:prices?|costs?|cheap(?:er|est)?|afford\w*|euros?|dollars?|pounds?|bucks|for sale|second[- ]?hand|used|refurbished|on sale|discounts?|tickets?|flights?|flies|trains?|bus(?:es)?|ferr(?:y|ies)|hotels?|hostels?|b&bs?|apartments? (?:to|for) rent|restaurants?|caf[eé]s?|cinemas?|movies?|concerts?|museums?|theat(?:re|er)s?|zoo|shops?|stores?|supermarkets?|pharmac(?:y|ies)|dentists?|doctors?|plumbers?|electricians?|hairdressers?|barbers?|vets?|garages?|mechanics?|gyms?|opening hours|opens?|closes?|in stock|deliver(?:y|s|ed)?|parcels?|packages?|shipping|manual of|manual for|reviews?|recipes?|weather|forecast|near(?:est|by)?|around here|in town|table for|tonight|this (?:evening|weekend))\b/i;
// What is in windows, files and programs, or is made in them.
const INSIDE = /\b(?:typos?|mistakes?|errors?|bugs?|words?|synonyms?|sentences?|paragraphs?|lines?|headings?|titles?|sections?|chapters?|footnotes?|quotes?|cells?|rows?|columns?|formulas?|totals?|numbers?|figures?|files?|folders?|downloads?|documents?|docs?|pdfs?|spreadsheets?|sheets?|slides?|presentations?|photos?|pictures?|images?|screenshots?|icons?|logos?|fonts?|colou?rs?|e-?mails?|mails?|messages?|inbox|chats?|contacts?|threads?|attachments?|notes?|settings?|options?|menus?|buttons?|links?|tabs?|windows?|calendar|meetings?|appointments?|reminders?|events?|invit\w+|passwords?|accounts?|history|playlists?|songs?|code|lists?|tables?(?! for)|functions?|variables?|layers?|clips?|selection|clipboard|screen|page|form|field)\b/i;
const POINTS = /\b(?:these(?! days)|those|current(?:ly)?|selected|highlighted|shown|visible|above|below|next|previous|both|(?:the |that |this )?(?:\w+ )?ones?|open (?:page|tab|window)|on (?:my|the) screen|in front|draw|teach|point|circle|continue|finish|again)\b|\bthis\b(?! (?:evening|weekend|week|month|year|summer|winter|spring|autumn|fall|morning|afternoon|friday|saturday|sunday|monday|tuesday|wednesday|thursday))|\bhere\b/i;
const IT = /\b(?:it|them|him|her)\b/i;
const THEN = /\b(?:and|then|to) (?:put|insert|add|paste|type|write|fill|copy|enter|save|attach|send|reply|make|highlight|mark|replace|compare it|sort)\b/i; // something that is to be done with it, very likely in what is open
const MINE = /^(?:me |us )?(?:my|our)\b/i;
const BARE = /^(?:the|all the) [\w'-]+$/i; // "compare the prices": which ones he sees only on the screen
const ORDERLY = /^(?:them|the \w+|\w+) (?:by|from|in|alphabetically)\b|\balphabetic/i; // "order the rows by date"
const PUTS_OFF = /^(?:rid|back|out|up|down|off|on with|going|started|ready|it|to)\b/i; // "get rid of", "get back"

const plain = (text) => text.trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|so|well|um|uh),? )*(?:bob[,.!]? )?/i, '').replace(/^(?:please |(?:can|could|would|will) you (?:please |maybe |just )?|i(?:'d| would) like (?:you )?to |help me (?:to )?|let's )+/i, '').replace(/[.?!\s]+$/, '');
/** "Near here" and "around here" are places in the world. */
const placed = (text) => text.replace(/\b(?:near|around|close to|round) here\b/gi, 'nearby');
const BROWSER = /(?:chrome|edge|firefox|opera|brave|vivaldi|arc|browser)\W*$/i;

/**
 * @param front the title of the window in front  @param browser whether that is a browser, where known
 * @returns the kind of wish, one of a few words such as "book", or '' when the screen may matter
 */
function outward(request, { front = '', browser = BROWSER.test(front) } = {}) {
  const text = placed(plain(request));
  if (!text || text.length > 300) return '';
  const words = (s) => s.toLowerCase().match(/[\p{L}\d]{4,}/gu) || [], shown = new Set(words(front));
  const open = browser && words(text).some((w) => shown.has(w) || shown.has(w.replace(/e?s$/, ''))); // the page may be that very thing
  if (open || POINTS.test(text) || THEN.test(text)) return '';
  if ((GO.test(text) || GO_TO.test(text)) && !IT.test(text)) return 'go';
  const found = SEEK.exec(text);
  if (!found) return '';
  const verb = found[1].toLowerCase(), what = found[2], it = IT.test(what.replace(/,.*$/, '')); // "…, it is a Bosch" says more about what was just named
  if (!what || it || INSIDE.test(what) || MINE.test(what) || ORDERLY.test(what) || BARE.test(what) || PUTS_OFF.test(what)) return '';
  const world = WORLD.test(what), some = /^(?:me |us )?(?:an?|some|any|two|three|four|five|six|more|new|\d+)\b/i.test(what);
  // In a browser "the train times" may be those on the page.
  if (browser && !some && !/\p{Lu}/u.test(what)) return '';
  // And the page that is open is as likely as not the shop or the restaurant.
  if (/^(?:order|book|reserve|buy)$/.test(verb)) return browser ? '' : some || world || /\p{Lu}/u.test(what) ? verb : '';
  if (!world) return '';
  return /^i /.test(verb) || /^i'm/.test(verb) ? 'find' : verb;
}

// How often he asked for the picture at once after all, for each kind of wish, as a number between 0 and 1. Kept with the other habits.
const STEP = 0.25, MOST = 0.2, FADES = 0.9;
const key = (kind) => `see ${kind}`;

/** Whether he may go without the picture for such a wish. Where that went wrong lately, he takes it along for a while. */
const trusts = (kind, book = {}) => !((book[key(kind)] || 0) > MOST);

/** @param went how it went without: 'blind', 'looked' when he wanted to see the screen before anything else, or 'seen' when he had taken the picture along */
function learn(kind, went, book = {}) {
  const bad = book[key(kind)] || 0, now = went === 'seen' ? bad * FADES : bad + STEP * ((went === 'looked' ? 1 : 0) - bad);
  if (now > 0.01) book[key(kind)] = now;
  else delete book[key(kind)];
}

module.exports = { outward, trusts, learn };
