'use strict';
// Whether somebody who would take a sentence has heard all of it. "Quiz me on these notes, one question at a time, and don't
// tell me the answers": the one for quizzes knows the first words, and the rest would be lost without anybody noticing it.
//
// How it is found out, at one place for every skill: the words that carry a part of the wish are made meaningless, one part
// after the other, and he is asked again. Whoever takes the sentence all the same has not read that part. Nobody has to say
// what he understands, so a skill that is added tomorrow is held to it as well.
const { wish, telling, root } = require('./wish');

const NONSENSE = 'zorply';
/** One plain thing, without a condition, a limit or a change of mind: there is nothing that could be lost. */
const simple = (w) => w.hint || !w.parts.length || w.parts.length < 2 && !w.keep.length && !w.turned && !w.parts.some((p) => p.not.length || p.when.length || p.under);

/** The text with a part of it made meaningless; null when the part has no words of its own. */
function without(text, part) {
  const gone = new Set(telling(part));
  if (!gone.size) return null;
  let some = 0;
  const now = text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’.:%#+-]*/gu, (w) => (gone.has(root(w.toLowerCase().replace(/[.:-]+$/, ''))) ? (some++, NONSENSE) : w));
  return some ? now : null;
}

// A skill that hands on what it does not read itself says so with `heeds`, so that nothing counts as lost with it:
//   'words'   it takes the sentence down as it was said, slips and all: dictation, "when I say X I mean Y"
//   'all'     it takes the whole wish with all its parts: a task, a rule, the helpers
//   'limits'  it does one thing and heeds how that is to be done, but nothing else that was asked for beside it
// Without it the skill has to have understood every part.

/** The text with the whole part in one lump of nonsense: "make one on zorply" is still a wish for somebody who takes any subject, "zorply" is none. */
function cut(text, part) {
  const plain = text.replace(/[‘’]/g, "'"), at = plain.toLowerCase().indexOf(part.toLowerCase());
  return at < 0 ? null : `${text.slice(0, at)}${NONSENSE} ${NONSENSE}${text.slice(at + part.length)}`;
}

/**
 * What of a sentence goes unheard with somebody who would take it.
 * @param takes (text) whether he takes it  @param hands how much he hands on without reading it: its `heeds`
 * @returns the parts and limits he has not read, in their words
 */
function unheard(text, takes, hands = '') {
  const w = wish(text);
  if (hands === 'all' || simple(w)) return [];
  const limits = hands === 'limits' ? [] : [...w.parts.flatMap((p) => [...p.not, ...p.when]), ...w.keep], parts = w.parts.length > 1 ? w.parts.map((p) => p.text).filter((p) => !REPORT.test(p)).filter((p) => hands !== 'limits' || !takes(p)) : []; // "more formal and remove the emojis": both are his
  return [...parts, ...limits].filter((p) => { const t = without(text, p), gone = !hands && t && cut(text, p); return t && takes(t) && (!gone || takes(gone)) && !(limits.includes(p) && read(text, p, takes)); });
}

/** "But don't start it yet" was read when without it something else comes of the sentence, and its words are not merely handed on. */
function read(text, part, takes) {
  const plain = text.replace(/[‘’]/g, "'"), at = plain.toLowerCase().indexOf(part.toLowerCase());
  if (at < 0) return false;
  const [whole, less] = [text, `${text.slice(0, at)}${text.slice(at + part.length)}`.replace(/[\s,]+(?:but|and)?\s*$/i, '')].map((t) => { const x = takes(t); try { return x && typeof x === 'object' ? JSON.stringify(x) : ''; } catch { return ''; } });
  const words = telling(part);
  return !!whole && !!less && whole !== less && !telling(whole.replace(/[^\p{L}\p{N}'’]+/gu, ' ')).some((w) => words.includes(w));
}

/** "When I say go, I mean start" gives a word its meaning, and takes nothing back. */
const NAMES = /^(?:when(?:ever)?|if) (?:i|we) (?:say|write|type|call|ask|mention|talk)\b.*\bmean\b/i;
/** "… and then tell me": he says so anyway, whoever does it. */
const REPORT = /^(?:and |then )*(?:tell me|let me know|say so)(?: (?:when|once) (?:it's|it is|you're|that's|you are) (?:done|finished|ready))?$/i;
/** They changed their mind in it, and it still says both: "at four, or no, quarter past five". */
const torn = (text) => { const w = wish(text); return !NAMES.test(text.trim()) && w.turned && w.parts.length > 0; };

/** What a skill is told when it is only asked again with other words: nobody has said those, so nothing that it waits for or remembers may change by them. */
const again = ({ spoken, ...about } = {}) => ({ ...about, practice: true });
/** Some take nothing at all while it is only practice. That is no sign of having read it, so they are asked as if it were said. */
function asker(skill, text, about) {
  const info = skill.match(text, again(about)) ? again(about) : about;
  return (t) => skill.match(t, info);
}

/** Whether the skill that has found something in a sentence may have it. Those that are about his own things on the screen know what they hear. */
const heard = (skill, text, about, found) => skill.own === true || skill.all === true || found?.whole === true || (found?.all && !skill.heeds) || skill.heeds === 'words' || (!torn(text) && !unheard(text, asker(skill, text, about), skill.heeds).length);
/** The same for what answers before all of them: one that says whether a sentence is his. “Yes to the hotel, no to the day trip” takes nothing back when whoever has asked has read all of it. */
const all = (text, match) => { const found = match(text); return found && (found.whole === true || (!torn(text) && !unheard(text, match).length)) ? found : null; };

/**
 * The wish as things that are each understood here: in their order, without what was taken back. Only when nothing hangs on
 * a condition or a limit, and it is plain what they ended up with.
 * @param known (text) the words in which it is understood, or nothing  @returns the texts, or null
 */
function here(text, known) {
  const w = wish(text);
  if (w.hint || w.unsure || w.pending || w.keep.length || w.context.length || (w.parts.length < 2 && !w.turned)) return null;
  if (!w.parts.length || w.parts.some((p) => p.not.length || p.when.length || p.under)) return null;
  if (w.turned && !w.off.length && w.parts.length < 2) return null; // "Google? No, Bing.": they changed their mind, and nothing was found that they took back
  const texts = w.parts.map((p) => known(p.text));
  return texts.every(Boolean) ? texts : null;
}

/** Things to do, and not only a question: nobody who can only talk may have it. */
const does = (text) => { const { parts } = wish(text); return !/^what (?:does|do|did|would) .+ (?:mean|stand for)[?.!\s]*$/i.test(text) && parts.length > 1 && parts.some((p) => !p.question && !p.hint && !p.loose && !/^(?:tell|explain|say|give|show|describe|compare)\b/i.test(p.text)); };

module.exports = { unheard, heard, all, here, torn, does, simple, without };
