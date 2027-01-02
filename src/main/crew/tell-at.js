'use strict';
// "Tell me tonight at eight how much space it freed", "find out who won and tell me when I'm back": the work is for now and the
// telling for later. So the time is no part of the job; the result is kept, and told then, by a reminder that holds it, which
// also survives that Bob is closed meanwhile.
//
// Only a time that stands right behind "tell me", or in front of it, is one for the telling: "tell me how the weather is at
// eight" asks about eight o'clock.
const { pull, settle, repeats, whenText, inline, nextAfter } = require('../tasks/when');

const TELL = /^((?:(?:and|but|so|then|just|please|only)[, ]+)*(?:tell|let|read|show|give|call|report to|inform|notify) (?:me|us)(?: know)?),?\s+(.+)$/i, TAIL = /(?:,| and|,? and|,? but|\.)\s+(?:(?:then|just|please|only) )*(?=(?:tell|let|read|show|give|call|inform|notify) (?:me|us)\b)/gi;
/** What of a job there is to tell. "Tell me at eight to call Mum" and "that dinner is ready" are reminders and no results. */
const CONTENT = /^(?:about|what(?:ever)?|how|which|whether|if|who|where|why|the|it|them|your|all|everything|a (?:short|quick|brief) (?:version|summary)|only|whose)\b/i;
const CLOCKED = new Set(['once', 'at', 'back']);

const rule = (spec, now) => { const w = settle(spec, { now }).when; return w && CLOCKED.has(w.type) && !repeats(w) && (w.type === 'back' || nextAfter(w, now) > now + 60e3) ? w : null; };
function one(text, now) {
  const m = TELL.exec(text.trim());
  if (m) {
    const front = pull(m[2], { ends: 'front', now });
    if (front.found && (CONTENT.test(front.rest) || !front.rest)) { const when = rule(front.spec, now); return when && { when, text: `${m[1]} ${front.rest || 'what came of it'}` }; }
    // "Tell me the result tonight": nothing in "the result" happens tonight.
    const back = pull(m[2], { ends: 'back', now });
    if (back.found && /^(?:about )?(?:it|them|(?:the |all the )?(?:results?|outcome|findings|summary|rest|answer)|what (?:you(?:'ve| have)? (?:found|got|find|have)|came of it|it (?:says|was))|how (?:it|that) went|the short version)$/i.test(back.rest.replace(/[‘’]/g, "'"))) { const when = rule(back.spec, now); return when && { when, text: `${m[1]} ${back.rest}` }; }
    return null;
  }
  const front = pull(text, { ends: 'front', now });
  if (front.found && TELL.test(front.rest) && CONTENT.test(TELL.exec(front.rest)[2])) { const when = rule(front.spec, now); return when && { when, text: front.rest }; }
  return null;
}
/**
 * @param text a job, alone or with the telling at its end
 * @returns { when: a rule of ../tasks/when.js, text: without the time } or null when nothing is to be told later
 */
function tellAt(text, now = Date.now()) {
  const t = String(text), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (t.length > 1500 || !/\b(?:me|us)\b/i.test(t)) return null;
  const whole = one(t, now);
  if (whole) return { ...whole, text: cap(whole.text) };
  const cuts = [...t.matchAll(TAIL)].map((m) => m.index + m[0].length);
  for (const at of cuts.reverse()) { const last = one(t.slice(at), now); if (last) return { when: last.when, text: t.slice(0, at) + last.text }; }
  return null;
}
/** "I'll tell you today at 8 PM." */
const promise = (when, now, h12 = true) => (when.type === 'back' ? 'I’ll tell you when you’re back.' : `I’ll tell you ${inline(whenText(when, { now, h12 }))}.`);

module.exports = { tellAt, promise };
