'use strict';
// "What time is The Paper Lighthouse on tomorrow at the Aurora", with the page of the Aurora cinema in front: the answer stands on
// that page, and whoever answers from knowledge alone can only guess. The name of the window is compared here, on this PC, and
// is not sent along. What is looked up as well from knowledge ("who was Aurora") stays a question for the quick lane.
const { straight } = require('../language');

// Words of so many pages that they say nothing about one.
const COMMON = new Set(`google chrome edge firefox mozilla microsoft opera brave safari word excel powerpoint outlook notepad page pages home homepage welcome official website site search results news online free best with from your about this that these those what when where which there their have untitled document documents docs sheet sheets file files folder tab inbox mail gmail account sign login log wikipedia wiki youtube video videos watch facebook reddit amazon shop store blog article guide help support contact read more today tomorrow tonight time times week month year list menu programme program schedule price prices cost open close letter report notes draft copy final version profile personal work private incognito inprivate`.split(' '));
// What one page knows of its thing and nobody else does.
const ON_IT = /\b(?:what time|when|how (?:much|many|long|late|early|far)|what day|which day|price|prices|cost|costs|open(?:s|ing)?|clos(?:e|es|ing)|is there|are there|any (?:\w+ )?(?:left|seats|tickets|tables|rooms)|left|available|address|phone number|number|playing|showing|on (?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|deadline|due|deliver\w*|in stock)\b/i;
const KNOWN = /^(?:(?:so|and|okay|ok|hey|bob|um+)[\s,]+)*(?:what time is it|what(?:'s| is) the (?:time|weather|temperature)|what day is it|will it (?:rain|snow)|who (?:was|is|were|wrote|made|invented)|what (?:is|are|was|were|does) .{2,60}(?:mean|stand for)?$|why |when was .* (?:born|built|founded|made|written|invented)|how (?:do|does|did) )/i;
const words = (t) => (straight(t).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).map((w) => w.replace(/(?<=\w{4})s$/, '')).filter((w) => !COMMON.has(w) && !COMMON.has(`${w}s`) && !/^\d+$/.test(w));

/** @returns whether the question is about the very thing whose page or file is in front */
function aboutFront(text, title = '') {
  const t = straight(text).replace(/[.?!\s]+$/, ''), there = new Set(words(title));
  if (!there.size || / - Wikipedia\b/i.test(title) || t.length > 240) return false;
  const both = [...new Set(words(t))].filter((w) => there.has(w));
  if (!both.length) return false;
  // One word is enough where it is a name, or nearly all that the window is called.
  const named = both.some((w) => new RegExp(`(?<=\\S\\s)\\p{Lu}${w.slice(1).replace(/[^\p{L}\p{N}]/gu, '')}`, 'u').test(t)) || both.length >= 2 || there.size === 1;
  return named && ON_IT.test(t) && !(KNOWN.test(t) && !/\bwhat (?:is|are|was|were) the (?:\w+ )?(?:price|address|number|phone number|deadline|opening)\b/i.test(t));
}

module.exports = { aboutFront };
