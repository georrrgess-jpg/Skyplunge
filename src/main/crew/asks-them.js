'use strict';
// Questions about what he is making, while he is making it: "which of those is going to be ready first?", "is it going to have
// the date on it?", "how many bags are you looking at?". The small chat is told how the jobs stand and what was asked for, and
// says itself when it would have to see the screen. Only the words "on it" or "looking at" sent such a question to the large
// model with a picture of the screen, which shows nothing of work behind the windows.
const { straight } = require('../language');

const HI = /^(?:(?:so|and|ok(?:ay)?|hey|oh|bob|but|well|by the way|quick question|just|wait|hm+|u[hm]+)[\s,.:!]+)*/i;
const ASKS = /^(?:what|which|who|how|when|where|why|is|are|will|does|do|did|has|have|was|were|can|could|should|won't|isn't|aren't|doesn't|didn't)\b/i;
/** An order put as a question, and what is to be shown or looked at. */
const ORDER = /^(?:can|could|will|would) (?:you|we|i)\b|^(?:why don't you|how about|what about)\b/i;
/** What is in front of them, or anything else that only eyes can tell. */
const SCREEN = /\b(?:screen|window|tab|cursor|here|(?:this|that|the|my) (?:page|site|website|mail|email|message|button|error|file|folder|link|program|app))\b|\b(?:this|these)\b(?! (?:job|one of yours))/i;
const MAKING = /\b(?:going to|gonna|will|won't|be|being|have|has|having|include[sd]?|contain|say|look(?:ing)? (?:like|at|for|into)|mention|cover|need|use|using|you (?:put|add|use|take|write|make|making|doing|checking|comparing|writing|including)|finish(?:ed)?|ready|done)\b/i;
const OF_THEM = /\b(?:which|what|how many|any|one|either|both|all|none|each) of (?:those|these|them|the (?:two|three|four|jobs|others)|your jobs)\b/i, IT = /\b(?:it|they|them|that|those|both|you)\b/i;
const FIRST = /^(?:which|what|who)(?:'s| (?:one|job|of (?:those|these|them|the (?:two|three|four|jobs)|your jobs)))?(?: (?:do you think|of yours))?(?:(?: (?:is|are|will|'s))?(?: (?:going to|gonna|likely to|supposed to))?(?: (?:be|get|come))?)? (?:(?:ready|done|finished|there|over|finish(?:es)?|comes?|takes?) (?:first|soonest|earliest|the (?:longest|shortest)|longest|shortest|sooner)|(?:first|quickest|fastest|sooner))$/i;

/** @param jobs [{ title, text }] under way  @param named whether the sentence names one of them
 *  @returns 'first' | 'longest' | 'chat' or '' */
function asksThem(text, { jobs, named = false } = {}) {
  // "Which one is done first? I have to leave in ten minutes": why they ask is no part of the question, unless it asks for something as well.
  const t = straight(String(text || '')).trim().replace(HI, '').replace(/^([^?]{8,}\?)\s+(?:because |cause )?(?:i|we)(?:'m|'re|'ve|'ll)? (?!(?:want|need|would|'d|like) )[^?,;]{3,80}$/i, '$1').replace(/[.?!\s]+$/, '');
  if (!jobs.length || !ASKS.test(t) || ORDER.test(t) || t.length > 160 || /["“]/.test(t)) return '';
  if (jobs.length > 1 && FIRST.test(t)) return /\blongest\b/i.test(t) ? 'longest' : 'first';
  if (SCREEN.test(t)) return '';
  return (OF_THEM.test(t) && MAKING.test(t)) || ((named || IT.test(t)) && MAKING.test(t) && !/\b(?:i|we|my|our|he|she|his|her)\b/i.test(t)) ? 'chat' : '';
}

module.exports = { asksThem };
