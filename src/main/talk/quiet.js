'use strict';
// "Be quiet", "shh, the baby is asleep", "not so loud": about his voice, and no word against his work. He stops talking, and what goes
// on in the background goes on. When somebody sleeps, or he is too loud, he speaks softly from then on and tells no end of a job aloud.
const { straight } = require('../language');

const HEY = '(?:(?:no|wait|hey|okay|ok|please|just|bob|oh|ah|ugh|now|(?:can|could|will|would) you|you (?:can|should|need to))[\\s,.!]+)*';
const HUSH = '(?:(?:be |stay |keep )?(?:quiet|silent)|silence|hush|shush|sh+|shut up|zip it|pipe down)';
const SOFT = "(?:not (?:so |that |too )?loud(?:ly)?|(?:a bit )?less loudly|(?:just )?whisper(?: to me)?|keep (?:it|your voice|the noise) down|(?:talk|speak) (?:(?:more|a bit|a little|much|very) )*(?:quietly|softly|quieter|softer|low)|(?:you(?:'re| are) |that(?:'s| is) )(?:(?:much|way|a bit|far) )?too loud|(?:with a |use a )?(?:lower|softer|quieter) voice|lower your voice|don't (?:talk|speak|be) so loud|indoor voice)";
const SLEEPS = "(?:(?:(?:the|my|our|his|her) [\\w' -]{2,30}?|[\\w-]+|he|she|they|everyone|everybody|it)(?: is| are|'s|'re| has| have) (?:just |finally |still |already )*(?:asleep|sleeping|napping|fallen asleep|gone to (?:sleep|bed)|in bed|ill|sick)|(?:(?:the|my|our) [\\w -]{2,20}|he|she|they|[\\w-]+) (?:sleeps?|wants? to sleep|needs? to sleep))";
const WHY = `(?:(?:because |cause |cos |since |as )?(?:${SLEEPS}|i(?:'m| am) (?:on the (?:phone|line)|in (?:a|the) (?:meeting|call|library|lesson|class|cinema|theatre))|(?:i have|i've got) (?:a|visitors|guests|company)[^,.]{0,30}|(?:you(?:'ll| will)|or you(?:'ll| will)) wake [^,.]{2,30}|i (?:can't|cannot) (?:hear|think|concentrate)[^,.]{0,30}|people are (?:sleeping|working)|it's (?:late|night|the middle of the night)|at night|around here|for (?:a (?:moment|minute|while|bit)|now)))`;
const TAIL = '(?:please|now|right now|bob|thanks|thank you|will you|would you|for (?:a (?:moment|minute|while|bit)|now))';
const ALL = new RegExp(`^${HEY}(?:${HUSH}|${SOFT})(?:[\\s,.!;:–-]+(?:and )?(?:${HUSH}|${SOFT}|${TAIL}|${WHY}))*[\\s.!]*$`, 'i'), WHO = new RegExp(`^(${HEY}${WHY})[\\s,.!;:–-]+(?:so )?(.+)$`, 'i');
const SOFTLY = new RegExp(`(?<![\\w'])(?:${SOFT}|${SLEEPS}|you'll wake|at night|it's (?:late|night))`, 'i');

/** Alone it is the other way round from "more loud please", and that is about the sound of the PC. With a reason it is about him. */
const LESS = /^(?:please )?(?:a (?:bit|little) )?less loud(?: please)?$/i;

/** @returns { softer } when all of it is about how loud he is, or null */
function quieting(text) {
  const t = straight(String(text || '')).replace(/[.!?\s]+$/, '').trim(), turned = WHO.exec(t), s = turned && ALL.test(turned[2]) ? turned[2] : t;
  return t.length < 120 && ALL.test(s) && !LESS.test(t) ? { softer: SOFTLY.test(t) } : null;
}

module.exports = { quieting };
