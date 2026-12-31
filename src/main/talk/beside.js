'use strict';
// Small wishes that have nothing to do with the question Bob waits for a yes to. They are done at once and the question
// stays open. Only whole sentences of a few harmless kinds: everything else may be a correction, and goes to the job.

// Nothing but a length: "for 5 minutes and send it" is more than a timer.
const LONG = '(?=.*(?:second|minute|hour))(?:(?:\\d{1,3}|an?|and|half|quarter|of|couple|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|seconds?|minutes?|hours?)[ -])*(?:seconds?|minutes?|hours?|half)';
const WHEN = '(?: (?:now|right now|today|please))*';
const KINDS = [
  // what it is about, so that a question about the same thing keeps its corrections, and how it is said
  // A timer needs its length here, or he would ask for it while another question is open.
  [/\b(?:time|clock|date|day)\b/i, `(?:what time is it|what(?:'s| is) the (?:time|date)|what(?:'s| is) today's date|what day is it|(?:do you )?(?:know|have) the time)${WHEN}`],
  [/\b(?:timers?|minutes?|seconds?|hours?|alarm|remind\w*)\b/i, `(?:(?:set|start|make)(?: me)? (?:a |an |another )?(?:timer (?:for|of) ${LONG}|[\\w-]+[ -](?:second|minute|hour)s? timer)|how (?:long|much time) (?:is |do i have )?left(?: on (?:the|my) timer)?)${WHEN}`],
  [/\b(?:volume|sound|audio|music|song|video|mute\w*|loud\w*|quiet\w*)\b/i, `(?:(?:turn|put) (?:the |my )?(?:volume|sound) (?:up|down)(?: a (?:bit|little))?|turn (?:up|down) the (?:volume|sound)|(?:volume|sound) (?:up|down)|(?:set|turn|put) (?:the )?volume (?:up |down )?to \\d{1,3}(?: ?%| percent)?|(?:un)?mute(?: (?:the )?(?:sound|volume|pc|computer))?)${WHEN}`],
].map(([about, said]) => [about, new RegExp(`^${said}$`, 'i')]);
const SKY = /\b(?:weather|rain|snow|sun|temperature|forecast|umbrella|degrees|cold|hot|warm)(?:y|ing|er)?\b/i;

/** @param sky whether it is a question about the weather @returns whether it can be done while `question` stays open */
function beside(text, question, sky = false) {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|bob|please|can you|could you|tell me)[ ,]+)+/i, '').replace(/[ ,]+bob$/i, '');
  if (sky && SKY.test(t)) return t.length < 80 && !SKY.test(question);
  const kind = KINDS.find(([, said]) => said.test(t));
  return !!kind && !kind[0].test(question);
}

// "Who is it going to?", "okay, but how much is it?", "what does it say?"
const ASKS = /^(?:(?:yes|yeah|sure|okay|ok|well|wait|and|but|so|bob|sorry)[\s,.]+)*(?:who|whom|whose|what|which|where|when|why|how|is|are|does|do|did|will|was)\b/i;
const POINTS = /\b(?:it|its|that|this|they|them|these|those|which|subject|total|price|cost|address|recipient|message|mail|email|file|attachment)\b/i;
const words = (s) => new Set(String(s || '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu));

/** Whether they ask about what he waits for a yes to: with "it" or "that", or with a word of his own question. */
function asksAbout(text, question) {
  const t = String(text).trim().replace(/[‘’]/g, "'").slice(0, 200);
  if (!ASKS.test(t)) return false;
  const his = words(question);
  return POINTS.test(t) || [...words(t)].some((w) => his.has(w));
}

module.exports = { beside, asksAbout };
