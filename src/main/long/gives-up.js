'use strict';
// Whether what Bob is about to say means that he gives the job up. Said plainly that one thing stays open, in a report of what is
// done, is honesty and no giving up: "It is all in the basket. I could not see allergy information for the oats."
const STOPS = /\b(?:I|we)(?:'m| am| was)? (?:just |still |really |sadly )?(?:can't|cannot|could(?:n't| not)|was(?:n't| not) able|(?:not |un)able|stuck|got stuck|having trouble|had (?:no luck|trouble)|ran into)\b|^(?:sorry,? )?(?:can't|could(?:n't| not)|unable)\b|\b(?:it|that|the \w+(?: \w+)?|\w+) (?:did(?:n't| not) (?:work|open|load|let me)|won't (?:open|load|let me|work))\b|\bno luck\b/i;
/** Something he does not know, as against something he has not done. */
const UNKNOWN = /\b(?:can't|cannot|could(?:n't| not)|was(?:n't| not) able to|unable to) (?:(?:quite|really|actually|fully|yet|also) )?(?:see|tell|say|check|verify|confirm|know|be (?:sure|certain)|make out|judge|promise|rule out|find (?:out|any(?:thing)?|(?:an? |the )?(?:information|details?|mention|note|word|label|price|date|reason))|read (?:whether|if|what|how))\b/i;
/** What stands or is done: the sentence that makes it a report. */
const DONE = /\b(?:(?:is|are|it's|they're|that's) (?:all |now |both |already |ready |back )*(?:in|on|at|done|set|saved|sent|filled|ready|there|open|booked|added|entered|changed|finished|moved|sorted|renamed|off|up|under)|(?:I|I've|I have) (?:just |now |also )?(?:put|added|saved|sent|filled|set|changed|made|moved|booked|entered|written|wrote|opened|sorted|renamed|updated|removed|found|compared|copied|picked|took|taken|read)|everything (?:is|else)|here (?:is|are))\b/i;

const sentences = (text) => text.match(/[^.!?\n]+(?:[.](?=\S)[^.!?\n]*)*[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) || [];

/** @param text his last words, straight or curly */
function givesUp(text) {
  const t = String(text || '').replace(/[‘’]/g, "'");
  if (!STOPS.test(t)) return false;
  const all = sentences(t), stops = all.filter((s) => STOPS.test(s));
  // Across a full stop, as in "I. could not"? Then as it was.
  if (!stops.length) return true;
  const report = all.some((s) => DONE.test(s) && !STOPS.test(s)) || stops.some((s) => { const [first, ...rest] = s.split(/,? but |; /); return rest.length && DONE.test(first) && !STOPS.test(first); });
  return !report || !stops.every((s) => UNKNOWN.test(s));
}

module.exports = { givesUp, STOPS };
