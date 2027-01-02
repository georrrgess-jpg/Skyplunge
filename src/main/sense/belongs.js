'use strict';
// "The party is off." Then the drinks need not be collected, and the sausages not be bought. Here stands which sentences say that
// something planned will not be, and what on their lists is for it. Only what names it counts: a guess would delete too much.

const { asksOf } = require('./told');

const THE = "(?:the |our |my |this |that )?", DAY = "(?: (?:on |this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day| (?:today|tonight|tomorrow|this (?:week|weekend|afternoon|evening)))?";
const OFF = '(?:off|cancell?ed|called off|not (?:happening|taking place|on)(?: any ?more)?|been (?:cancell?ed|called off|dropped|scrapped))';
const SAYS = [
  new RegExp(`^${THE}(.{3,50}?)${DAY}(?:(?:'s| is| are| was| were| has| have| got)(?: now| all)? ${OFF}|(?: isn't| is not| won't be| will not be) (?:happening|taking place|on)(?: any ?more)?)(?: now| then)?${DAY}$`, 'i'),
  new RegExp(`^(?:we|i)(?:'ve| have|'re| are|'m| am)?(?: just)? (?:cancell?ed|called off|calling off|cancell?ing|(?:had|have|need|decided) to (?:cancel|call off)|not (?:having|doing|holding)|(?:won't|will not|aren't|can't) (?:have|be having|having|hold)) ${THE}(.{3,50}?)${DAY}(?: after all| any ?more)?$`, 'i'),
  new RegExp(`^there (?:won't|will not|isn't|is not) (?:be |going to be )?(?:a |any )(.{3,50}?)${DAY}$`, 'i'),
];
const ORDER = new RegExp(`^(?:please )?(?:cancel|delete|remove|scrap|drop|call off|take out) ${THE}(.{3,50}?)${DAY}(?: from (?:my |the )?calendar)?$`, 'i');
/** Words that name no single thing: two meetings have nothing to do with each other. */
const ANY = new Set('meeting appointment call event lesson class session date visit trip day time dinner lunch breakfast coffee drinks talk thing plan work job with for the and from our my your his her their at in on of a an to video phone online weekly monthly birthday'.split(' '));

const words = (s) => (String(s).toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}]+/gu) || []).map((w) => (w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/(?<!s)s$/, '') : w));
const clean = (s) => String(s || '').trim().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.!?,\s]+$/, '');

/** @returns { name, told } (told: they only said so, and gave no order) or null */
function calledOff(text) {
  const t = clean(text).replace(/^(?:(?:hey |ok(?:ay)? )?bob[, ]+|please )+/i, '');
  if (!t || t.length > 200 || asksOf(text).some((q) => /\?\s*$/.test(q))) return null;
  const order = ORDER.exec(t);
  if (order) return { name: order[1], told: false };
  const last = clean(t.split(/(?<=[.!])\s+|\s[-–]\s/).at(-1)).replace(/^(?:(?:so|and|but|well|sadly|unfortunately|sorry|okay|ok|then|i'm afraid|it looks like|looks like)[, ]+)+/i, '');
  // "The picnic is cancelled, it is going to rain": the reason may stand behind it, or before.
  for (const part of [...last.split(/, (?:and |so |but |because |as )?| because | as | so /), last]) for (const re of SAYS) { const m = re.exec(part.trim()); if (m) return { name: m[1], told: true }; }
  return null;
}

/** The one event that is meant, or null. @param events { id, title, start, repeat } to come */
function eventOf(name, events) {
  const want = words(name).filter((w) => !['the', 'our', 'my', 'a', 'an', 'with', 'of'].includes(w));
  if (!want.length) return null;
  const all = events.filter((e) => { const has = words(e.title); return want.every((w) => has.includes(w)); });
  return all.length === 1 ? all[0] : null;
}

/** What is for it: names it in full, or has its one own word, as long as no other event has that as well. @param text of a reminder or a thing on a list */
function isFor(text, event, events) {
  const has = words(text), title = words(event.title), own = title.filter((w) => w.length > 2 && !ANY.has(w));
  if (title.length > 1 && title.every((w) => has.includes(w))) return true;
  const shared = own.filter((w) => has.includes(w) && !events.some((e) => e.id !== event.id && words(e.title).includes(w)));
  if (!shared.length) return false;
  const [w] = shared, t = clean(text).toLowerCase();
  // "For the party", "party: sausages", "the party drinks": but "water the garden" has nothing to do with a garden party.
  const noun = own.at(-1);
  return shared.length > 1 || (w === noun && new RegExp(`\\b(?:for|to|at|about|before) (?:the |our |my )?(?:[\\p{L}]+ )?${w}|^${w}\\w*:|\\bthe ${w}\\w* \\p{L}+|^${w}\\w* \\p{L}+$`, 'iu').test(t));
}

module.exports = { calledOff, eventOf, isFor };
