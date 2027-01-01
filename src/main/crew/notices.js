'use strict';
// What somebody who thinks along would mention: the hour that is taken, the letter that is due tomorrow, the file that a
// mail speaks of and that is not there, the cheaper row in the list. Found on this PC, from what is known for certain.
const { clockText } = require('../tasks/when');
const { momentIn } = require('./moment');
const { amount } = require('../web/result');
const { serious } = require('../sense/care');
const { isQuestion } = require('../quick');

const MEETS = /\b(?:book|reserve|schedule|arrange|set up|make|plan|find|get|order|add|put|buy|organi[sz]e|fix)\b.{0,60}\b(?:appointment|meeting|call|table|dinner|lunch|breakfast|brunch|dentist|doctor|vet|haircut|hairdresser|barber|lesson|class|viewing|tour|ticket|tickets|flights?|train|bus|seat|slot|visit|drinks?|party|interview|check-?up|delivery|session|date|hotel|room|trip|weekend|groceries|pizzas?|food|takeaway|plumber|electrician|massage|court|pitch|babysitter|taxi|cab|ride|photographer|calendar)\b/i;
/** Somebody is told that they will be there. "Tell me what is on at seven" promises nothing. */
const PROMISES = /\b(?:tell(?! me\b)|let(?! me\b)|reply|answer|respond|write|e-?mail|text|message|say|confirm|accept|promise|agree|invite|ask(?! me\b)|suggest|propose|offer)\b/i;
const BEING_THERE = /\b(?:accept|i can|i could|i'll|i will|i'm|i am|we can|we'll|we are|we're|works?|fine|suits?|come|coming|meet|join|see (?:you|him|her|them)|be there|yes to|invite|good for (?:me|us)|available|free|the (?:team|family|kids|neighbou?rs))\b/i;
/** No wish to be anywhere: asked about, looked up, or only written down for then. */
const NOT_THERE = /^(?:what|when|who|which|is|are|do i|did|does|how|why|cancel|delete|remove|move)\b|\bremind me\b|\b(?:weather|forecast)\b/i;
const promises = (text) => !NOT_THERE.test(text.trim()) && (MEETS.test(text) || (PROMISES.test(text) && BEING_THERE.test(text)));

/** The time that a wish is about, when it is one at which they have to be somewhere, see moment.js. */
const timeOf = (text, now = Date.now()) => {
  const t = text.replace(/[‘’]/g, "'").replace(/^(?:(?:hey|ok|okay|please|bob|can you|could you|would you)[ ,]+)+/i, '');
  return promises(t) ? momentIn(t, now) : null;
};
/** The hour alone. @returns ms or 0 */
function hourOf(text, now = Date.now()) {
  const m = timeOf(text, now);
  return m?.clock ? m.from : 0;
}

const cut = (s, n = 60) => (String(s).length > n ? `${String(s).slice(0, n - 1).trim()}…` : String(s));
const clock = (ms) => clockText(new Date(ms).getHours() * 60 + new Date(ms).getMinutes());
const dayText = (ms, now) => {
  const n = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86400e3);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `on ${new Date(ms).toLocaleDateString('en-US', { weekday: 'long', ...(n > 6 ? { month: 'long', day: 'numeric' } : {}) })}`;
};
/** A birthday fills no day. Being away does, and so does whatever goes on over several. */
const AWAY = /\b(?:trip|away|vacation|holidays?|travel(?:ling|ing)?|flight|conference|retreat|leave|day off|out of (?:office|town)|visiting|festival|training|course|camp(?:ing)?|hospital|surgery)\b/i;
const NO_DAY = /\b(?:birthday|anniversary|name day|holiday\s*:|bank holiday|day of|week \d+|due|deadline|payday|rent|bin|bins|trash)\b/i;
const fills = (e, len = Math.round((e.end - e.start) / 86400e3)) => e.allDay && !NO_DAY.test(e.title || '') && (len > 1 || AWAY.test(e.title || ''));

/**
 * What stands against it in the calendar.
 * @param events around that time  @param when an hour in ms, or what timeOf has found
 * @param own the title of what they are about to do, which cannot stand against itself
 */
function taken(events, when, { length = 3600e3, now = Date.now(), loose = false } = {}) {
  const w = typeof when === 'object' ? when : { from: when, to: when + length, clock: true };
  const during = (e) => e.end > w.from && e.start < w.to;
  const timed = w.clock || w.part ? events.find((e) => e.busy !== false && !e.allDay && during(e)) : null;
  const day = w.loose || loose ? ` ${dayText((timed || w).start || w.from, now)}` : ' then';
  if (timed) return `By the way, you have “${cut(timed.title)}”${day}, from ${clock(timed.start)} to ${clock(timed.end)}.`;
  const away = events.find((e) => fills(e) && during(e));
  if (!away) return '';
  const last = away.end - 1, one = new Date(last).toDateString() === new Date(away.start).toDateString(), date = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return `By the way, your calendar says “${cut(away.title)}” ${one ? dayText(away.start, now) : `from ${date(away.start)} to ${date(last)}`}.`;
}

const SMALL = new Set('about after again also always and any are ask before both but can could day did does doing done down each every few find finish for from get give goes had has have her here him his how into its just know let like make more much need new not now off old one open our out over own per please put ready remind say see set she should some soon take than that the their them then there these they this those too today tomorrow try two use very want was way week were what when where which who why will with without work would you your'.split(' '));
const stem = (w) => w.replace(/(?:ing|es|s)$/, '');
const words = (text) => new Set((String(text).toLowerCase().replace(/[’']s\b/g, '').match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !SMALL.has(w)).map(stem));
/** What is done with it says little: "book the vet" is about the vet. */
const DEEDS = new Set('book call send buy pay write finish check email mail reply answer pick bring read sign order print fill clean return renew cancel plan prepare text message phone tell meet fix wash water feed collect submit post update review'.split(' ').map(stem));
/** Asked, told about, played or looked at for its own sake: nobody sets about the thing on the list with that. */
const NO_WISH = /^(?:(?:hey|ok|okay|so|and|please|bob|now|can you|could you|would you)[ ,]+)*(?:who|what|when|where|why|how|which|whose|is|are|was|were|do|does|did|has|have|am|will|would|should|play|tell|explain|describe|teach|quiz|sing|translate|define|watch|listen|draw|paint|imagine|compare|summari[sz]e|joke)\b/i;
/** A thing on their list that this wish is about and that is due within a day. @param tasks { title, at } */
function dueSoon(text, tasks, now = Date.now()) {
  if (/\b(?:remind|reminder|to-?do|my (?:list|tasks)|alarm|timer)\b/i.test(text)) return '';
  const plain = String(text).trim().replace(/[‘’]/g, "'");
  if (NO_WISH.test(plain) || serious(plain) || isQuestion(plain)) return '';
  const said = words(text);
  const hit = tasks.filter((t) => t.at > now && t.at - now < 86400e3).find((t) => {
    const all = [...words(t.title)], things = all.filter((w) => !DEEDS.has(w)), own = things.length ? things : all, same = own.filter((w) => said.has(w)).length;
    return same >= 2 || (same === 1 && own.length === 1);
  });
  if (!hit) return '';
  const day = new Date(hit.at).getDate() === new Date(now).getDate() ? 'today' : 'tomorrow';
  return `By the way, “${cut(hit.title)}” is on your list for ${day} at ${clock(hit.at)}.`;
}

const SPEAKS = /\b(?:(?:i(?:'ve| have)?|we(?:'ve| have)?) (?:attach(?:ed)?|enclosed?)|(?:is|are|find|see|please find|here(?:'s| is)) (?:the )?(?:\w+ )?(?:attached|enclosed)|see (?:the )?attachment|attached (?:is|are|you|please|to this)|in the attachment|(?:im|in den) anhang|anbei)\b/i;
/** @param written what he has written since the job began  @param question the one that is asked before it is sent */
const unattached = (question, written, attached) => (/\bsend\b/i.test(question) && !attached && SPEAKS.test(written.replace(/[‘’]/g, "'")) ? 'It speaks of an attachment, and I have not attached anything.' : '');

/** A list with one price that is plainly the lowest, when the sentence that was told names another row. */
function cheaper(show, line) {
  const { best, table } = show || {};
  if (best?.word !== 'Lowest' || !table) return '';
  const low = line.toLowerCase(), name = (r) => String(r.cells.find((c) => /[a-z]/i.test(c) && Number.isNaN(amount(c))) || r.cells[0] || '').trim(), row = table.rows[best.row], own = name(row);
  if (!own || low.includes(own.toLowerCase()) || !table.rows.some((r) => name(r) && low.includes(name(r).toLowerCase()))) return '';
  return `The cheapest of them is ${cut(own)}, at ${cut(row.cells[best.col], 30)}.`;
}

module.exports = { timeOf, hourOf, taken, dueSoon, unattached, cheaper };
