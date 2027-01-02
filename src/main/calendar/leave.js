'use strict';
// Whether a change of an appointment is what they have said themselves. What only stands on this PC can be taken back, so a new
// event goes in without a question. One of their own that is moved, called something else or loses its notes is asked about,
// unless their words named that change: what a page or a mail says about it is no leave.
const { split } = require('../memory/words');

const CHANGES = /\b(?:mov(?:e|ed|ing)|resched\w+|chang(?:e|ed|ing)|renam\w+|re-?title|push(?:ed)?|shift(?:ed)?|put|make|set|call|postpon\w+|bring|brought|bumped?|swap|add|note|update|correct|fix|instead|earlier|later|now (?:at|on)|is (?:at|on|now)|not (?:at|on))\b/i;
const TIME = /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|o'?clock|h|uhr)?\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midday|midnight|half|quarter|hours?|minutes?|earlier|later|today|tonight|tomorrow|morning|afternoon|evening|week|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
const IT = /\b(?:it|that|this|the (?:appointment|meeting|event|one|call)|my (?:appointment|meeting|call)|them|both|all|every\w*|each)\b/i;
const bare = (s) => split(String(s || '').toLowerCase()).filter((w) => w.length > 2);

/** @param wish all that they have said for this job  @param old the event  @param what { when, title, place, notes, invite } */
function said(wish, old, { when, title, place, notes } = {}) {
  const text = String(wish || '').replace(/[‘’]/g, "'"), heard = new Set(bare(text)), known = (s) => { const w = bare(s); return !w.length || w.filter((x) => heard.has(x)).length * 2 >= w.length; };
  if (!CHANGES.test(text) || !(IT.test(text) || bare(old.title).some((w) => heard.has(w)))) return false;
  return (!when || TIME.test(text)) && (!title || known(title)) && (!place || known(place)) && (!notes || known(notes));
}

module.exports = { said };
