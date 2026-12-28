'use strict';
// A question that is best answered with a picture, asked while he is at work: "show me how a volcano works", "draw a
// diagram of the water cycle". One small request brings a sentence and a few lines, and the board draws them here
// (drawing/sketch.js). It takes no hands, so the job goes on, and parts/threads.js puts the board where the job is not.
const { section } = require('../packs/drawing');
const { telling } = require('../goal');

const FORMS = '(?:diagram|flow ?chart|chart|graph|time ?line|mind ?map|infographic|org(?:ani[sz]ation)? chart|family tree|cycle|venn diagram|pyramid|overview|sketch|drawing)';
const HEY = "(?:(?:okay|ok|and|so|now|bob|please|quickly|can you|could you|would you|while you(?:'re| are) at it)[, ]+)*";
const WANTS = [
  new RegExp(`^${HEY}(?:draw|sketch|make|give|show|create)(?: me| us)? (?:an?|the) (?:[\\w-]+ ){0,3}${FORMS}\\b.{0,160}$`, 'i'),
  new RegExp(`^${HEY}(?:illustrate|visuali[sz]e|(?:draw|sketch) (?:out )?(?:how|what|why)) .{4,160}$`, 'i'),
  new RegExp(`^${HEY}show (?:me|us) (?:how|why) (?!to\\b|i\\b|you\\b|we\\b|do i\\b).{4,160}$`, 'i'),
  /^.{8,160}\b(?:with|as|in) an? (?:quick |simple |little )?(?:diagram|picture|drawing|sketch|chart|timeline)(?: please)?$/i,
];
// Into a document it is a wish for the job, and on the screen it is a mark there.
const ELSEWHERE = /\b(?:in|into|to|onto|on|under|below|above|around|beside) (?:the|my|this|that|it|here|word|excel|powerpoint|paint|page|there|your)\b|\b(?:this|these|those|here|there|it|them|you|your|my|our|selected|column|row|sheet|file|page|button|screen|slide)\b/i;

/** Whether this wants a picture that has nothing to do with the job. @param job its words */
function pictured(text, job = '') {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.?!\s]+$/, '');
  if (!WANTS.some((re) => re.test(t))) return false;
  const rest = t.replace(new RegExp(`^${HEY}`, 'i'), ''), known = new Set(telling(job));
  return !ELSEWHERE.test(rest) && !telling(rest).some((w) => !/^(?:draw|make|show|chart|creat|create|sketch)$/.test(w) && known.has(w));
}

const DRAWN = `You are Bob, an assistant on the user's PC. They ask for something that a picture shows best. First answer in one or two short plain sentences, read aloud, without saying that you draw. Then draw it, with 4 to 12 lines of a few words each; the board lays it out:
diagram KIND TITLE
| one line of it
Choose the kind that fits the thing itself. Only what is true; no numbers that you do not know.
${section}`;

/** What came back: { said, head, lines }, the last two empty when nothing was drawn. */
function read(reply) {
  const all = String(reply).replace(/^```.*$/gm, '').split('\n'), at = all.findIndex((l) => /^\s*diagram\s+\S/i.test(l));
  const flat = (l) => l.join(' ').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  if (at < 0) return { said: flat(all), head: '', lines: [] };
  const lines = [], after = [];
  for (const l of all.slice(at + 1)) (/^\s*\|/.test(l) ? lines : after).push(l);
  return { said: flat(all.slice(0, at)) || flat(after), head: all[at].trim().replace(/^diagram\s+/i, ''), lines: lines.map((l) => l.replace(/^\s*\| ?/, '').trimEnd()).filter(Boolean) };
}

module.exports = { pictured, read, DRAWN };
