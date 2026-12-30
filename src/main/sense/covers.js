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

<<<<<<< HEAD
/**
 * Who hands on every word, so that nothing can be lost with him although he does not read it himself: 'all' takes what is
 * asked for as a whole, with all its parts (a task, a rule, the helpers, what is typed as it was said); 'limits' does one thing
 * and heeds how it is to be done, but nothing else that was asked for beside it. A skill can also say it itself: `hands: 'all'`.
 */
const HANDS_ON = { tasks: 'all', rules: 'all', crew: 'all', dictation: 'all', text: 'limits', visual: 'limits', art: 'limits', studio: 'limits', memory: 'limits' };
=======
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
>>>>>>> origin/claude/bob90-meaning

/**
 * What of a sentence goes unheard with somebody who would take it.
 * @param takes (text) whether he takes it  @param hands how much he hands on without reading it: its `heeds`
 * @returns the parts and limits he has not read, in their words
 */
function unheard(text, takes, hands = '') {
  const w = wish(text);
  if (hands === 'all' || simple(w)) return [];
  const limits = hands === 'limits' ? [] : [...w.parts.flatMap((p) => [...p.not, ...p.when]), ...w.keep], parts = w.parts.length > 1 ? w.parts.map((p) => p.text) : [];
  return [...parts, ...limits].filter((p) => { const t = without(text, p), gone = t && cut(text, p); return t && takes(t) && (!gone || takes(gone)); });
}

/** They changed their mind in it, and it still says both: "at four, or no, quarter past five". */
const torn = (text) => { const w = wish(text); return w.turned && w.parts.length > 0; };

/** Whether the skill that has found something in a sentence may have it. Those that are about his own things on the screen know what they hear. */
<<<<<<< HEAD
const heard = (skill, text, about) => skill.own || skill.all || skill.part === 'dictation' || (!torn(text) && !unheard(text, (t) => skill.match(t, about), skill.hands || HANDS_ON[skill.part]).length);
=======
const heard = (skill, text, about, found) => skill.own || skill.all || (found?.all && !skill.heeds) || skill.heeds === 'words' || (!torn(text) && !unheard(text, (t) => skill.match(t, about), skill.heeds).length);
>>>>>>> origin/claude/bob90-meaning
/** The same for what answers before all of them: one that says whether a sentence is his. */
const all = (text, match) => { const found = match(text); return found && !torn(text) && !unheard(text, match).length ? found : null; };

/**
 * The wish as things that are each understood here: in their order, without what was taken back. Only when nothing hangs on
 * a condition or a limit, and it is plain what they ended up with.
 * @param known (text) the words in which it is understood, or nothing  @returns the texts, or null
 */
function here(text, known) {
  const w = wish(text);
  if (w.hint || w.unsure || w.pending || w.keep.length || w.context.length || (w.parts.length < 2 && !w.turned)) return null;
  if (!w.parts.length || w.parts.some((p) => p.not.length || p.when.length || p.under)) return null;
  const texts = w.parts.map((p) => known(p.text));
  return texts.every(Boolean) ? texts : null;
}

/** Things to do, and not only a question: nobody who can only talk may have it. */
const does = (text) => { const { parts } = wish(text); return parts.length > 1 && parts.some((p) => !p.question && !p.hint && !p.loose && !/^(?:tell|explain|say|give|show|describe|compare)\b/i.test(p.text)); };

module.exports = { unheard, heard, all, here, torn, does, simple, without };
