'use strict';
// What somebody who thinks along would mention: the hour that is taken, the letter that is due tomorrow, the file that a
// mail speaks of and that is not there, the cheaper row in the list. Found on this PC, from what is known for certain.
const { pull, settle, clockText } = require('../tasks/when');
const { amount } = require('../web/result');

const MEETS = /\b(?:book|reserve|schedule|arrange|set up|make|plan|find|get|order)\b.{0,60}\b(?:appointment|meeting|call|table|dinner|lunch|breakfast|dentist|doctor|haircut|barber|lesson|class|viewing|tour|ticket|tickets|flight|train|seat|slot|visit)\b/i;
const CLOCK = /\b(?:at (?:noon|midnight|\d{1,2}(?::\d\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|\d{1,2}(?::\d\d)? ?(?:am|pm|a\.m\.|p\.m\.))/i;
/** The hour that a wish is about, when it is one at which they have to be somewhere. @returns ms or 0 */
function hourOf(text, now = Date.now()) {
  if (!MEETS.test(text) || !CLOCK.test(text)) return 0;
  // The time may stand in the middle, so the words after it are taken away one by one.
  const words = text.replace(/[.!?]+$/, '').split(/\s+/);
  for (let n = words.length; n > 2; n--) {
    const { found, spec } = pull(words.slice(0, n).join(' '), { now, ends: 'back' });
    const { when } = found && spec.clock ? settle(spec, { now }) : {};
    if (when?.type === 'once' && when.times?.length === 1) return new Date(`${when.day}T00:00:00`).setMinutes(when.times[0]);
  }
  return 0;
}

const cut = (s, n = 60) => (String(s).length > n ? `${String(s).slice(0, n - 1).trim()}…` : String(s));
const clock = (ms) => clockText(new Date(ms).getHours() * 60 + new Date(ms).getMinutes());
/** @param events of the calendar around that hour */
function taken(events, at, { length = 3600e3 } = {}) {
  const hit = events.find((e) => e.busy && !e.allDay && e.end > at && e.start < at + length);
  return hit ? `By the way, you have “${cut(hit.title)}” then, from ${clock(hit.start)} to ${clock(hit.end)}.` : '';
}

const SMALL = new Set('about after again also always before could every find finish from have into just know make more need open please remind should some that their them then there these they this those today tomorrow want what when where which with without work would write your'.split(' '));
const words = (text) => new Set((String(text).toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/(?:ing|es|s)$/, '')));
/** A thing on their list that this wish is about and that is due within a day. @param tasks { title, at } */
function dueSoon(text, tasks, now = Date.now()) {
  const said = words(text);
  if (/\b(?:remind|reminder|to-?do|my (?:list|tasks))\b/i.test(text)) return '';
  const hit = tasks.filter((t) => t.at > now && t.at - now < 86400e3).find((t) => {
    const own = [...words(t.title)], same = own.filter((w) => said.has(w)).length;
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

module.exports = { hourOf, taken, dueSoon, unattached, cheaper };
