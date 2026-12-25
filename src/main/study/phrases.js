'use strict';
// What is said about studying, and what is said while a quiz is on.
const { readWhen } = require('../tasks/when');

const tidy = (text) => text.trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|uh|and|now|bob|please|can you|could you|would you|let's|i want (?:you )?to|i'd like (?:you )?to)\b[\s,]*)+/i, '').replace(/[\s,]+(?:please|bob|thanks|now)$/i, '').trim();

// --- while a quiz is on ---
const DURING = [
  ['hint', /^(?:(?:give me |i need |can i (?:have|get) |maybe )?(?:an?|another|the)? ?(?:hint|clue|tip)|help(?: me)?(?: out)?)$/i],
  ['repeat', /^(?:repeat(?: (?:that|it|the question))?|say (?:that|it) again|(?:what was )?the question(?: again)?|what was the question|(?:ask|read)(?: me)? (?:that|it|the question) again|come again|again|pardon|what|sorry)$/i],
  ['skip', /^(?:skip(?: (?:it|this|that|this one|that one|this question))?|next(?: (?:one|question|card))?|pass|move on)$/i],
  ['blank', /^(?:i (?:really )?(?:don't|do not) (?:know|remember|have a clue)(?: (?:it|that|this|this one|that one))?|(?:i have )?no (?:idea|clue)|dunno|idk|i (?:forgot|forget|give up)|i've forgotten|not sure|i'm not sure|(?:just )?(?:tell|show|give) me(?: the answer)?|show(?: the)? answer|what(?:'s| is) the answer)$/i],
  ['mine', /^(?:(?:but |no,? |hey,? )?(?:i was right|i had (?:it|that)(?: right)?|that (?:was|is) (?:right|correct)|that's (?:right|correct|what i said|what i meant)|mark (?:it|that|me)(?: as)? (?:right|correct)|count (?:it|that)(?: as (?:right|correct))?|my answer was (?:right|correct)))$/i],
  ['explain', /^(?:explain(?: (?:it|that|this|why|the answer))?|why(?: is that)?|how come|what does (?:that|it) mean|tell me more|where does (?:it|that) say (?:that|so))$/i],
  ['stop', /^(?:(?:stop|end|quit|finish|pause|cancel|close|leave) (?:the |this |my |our )?(?:quiz|quizzing(?: me)?|test|study(?:ing)?(?: session)?|round|session)|(?:stop|quit) (?:quizzing|testing|asking)(?: me)?|that's enough(?: for (?:now|today))?|enough(?: for (?:now|today))?|i'm done(?: (?:studying|for (?:now|today)))?|no more questions)$/i],
  ['how', /^(?:how am i doing|how(?:'s| is) it going|what(?:'s| is) my score|how many (?:(?:are|more|questions are|cards are) )?(?:left|to go)|how many (?:did i|have i) (?:get|got)(?: right)?)$/i],
];
function during(text) {
  const t = tidy(text);
  return DURING.find(([, re]) => re.test(t))?.[0] || '';
}

// --- at any other time ---
const NOTES = '(?:notes?|cards?|flash ?cards?|study cards?|deck|file|document|pdf|summary|chapter|lecture|slides|script|vocab(?:ulary)?(?: list)?|study guide)';
const THIS = /^(?:(?:the |this )?(?:text )?(?:i(?:'ve| have)? (?:just )?copied|on (?:the |my )?clipboard|clipboard)|what i(?:'ve| have)? (?:just )?copied|this|these|it|that|these notes|this text|those notes|my clipboard)$/i;
const QUIZ = /^(?:quiz|test|examine|drill) me(?: again)?(?: (?:on|about|in|over|with|from) (.+))?$|^(?:study|revise|practi[cs]e|review|go (?:over|through)|learn)(?: with me)?(?: (.+))?$|^(?:start|begin|do|have|continue|go on with|resume)(?: with)? (?:a |the |my |our )?(?:(.+?) )?(?:quiz|study session|revision|studying)(?: (?:on|about|with|from) (.+))?$|^(?:time to study|study time|ask me (?:my|the) (?:study )?cards)$/i;
const MAKE = new RegExp(`^(?:make|create|write|prepare|turn|build)(?: me)? (?:(?:some |a (?:set|deck) of |\\w+ )?(?:study |flash ?|quiz )?(?:cards?|deck|quiz|questions) (?:from|out of|of|for) (.+)|(.+) into (?:a |some )?(?:study |flash ?|quiz )?(?:cards?|deck|quiz|questions))$`, 'i');
const EXAM = /^(?:i(?:'ve| have)(?: got)?|i'm having|there(?:'s| is)|my|the|we have) (?:an? |my |the )?(?:(?:big |final |next |midterm |important )*)(.{2,50}?) (exam|test|quiz|finals?|midterm)(?: is| will be|'s)?(?: coming up)? ((?:on |in |next |this |tomorrow|today).*)$/i;
const WHEN = /^(?:when(?:'s| is) (?:my|the) (.+?) (?:exam|test|midterm|final)|how (?:long|many days)(?: is it| do i have)? (?:until|till|to) (?:my|the) (.+?) (?:exam|test|midterm|final))$/i;
const DUE = /^(?:what(?:'s| is| do i have| have i got| should i| do i need)?(?: to)? (?:study|due|review|revise|learn)(?: (?:today|to study|to review|due))?|(?:how many|any|are there any|do i have any) (?:study )?cards?(?: (?:are|do i have))?(?: (?:due|to (?:study|review|do)))?(?: (?:today|left))?|what do i have to (?:study|review|learn|revise) today|how(?:'s| is) my studying(?: going)?|what am i (?:weak|bad) (?:at|in|on)|(?:what are )?my weak (?:spots|topics|points))$/i;
const PAGE = /^(?:open|show(?: me)?|go to) (?:my |the )?(?:study (?:coach|cards|decks?|page)|decks?)$/i;
const GREETING = /\b(?:wedding|party|birthday|christmas|dinner|guests?|(?<!times )tables?|shop|business|clients?|customers?|team|mum|mom|dad|wife|husband|friends?|family)$/i; // cards to give or to put on a table; "my times tables" are learned
const NO_STUDY = /^(?:how to|the (?:screen|page|email|code|document i)|this (?:page|email|code|screen|document)|your|you|my (?:mistakes|emails?|calendar|code|day))\b/i;

/** "my biology notes" @returns { name, notes: they speak of notes or cards, not of a subject in general, here: what they have copied } */
function what(said) {
  const s = (said || '').trim().replace(/^(?:all )?(?:of )?/, '');
  if (!s) return { name: '', notes: true };
  if (THIS.test(s)) return { name: '', here: true, notes: true };
  // "Flashcards on Spanish verbs" are cards he should come up with; the notes for them are nowhere.
  const own = new RegExp(`^(?:my|our)\\b|\\b${NOTES}\\b|\\.\\w{2,4}$`, 'i').test(s) && !/^(?:some )?(?:flash ?|study )?cards? (?:on|about|for) /i.test(s);
  const name = s.replace(/^(?:my|our|the)\s+/i, '').replace(new RegExp(`^${NOTES} (?:on|about|for|from|called|named)\\s+(?:the\\s+)?`, 'i'), '').replace(/\s+(?:cards?|flash ?cards?|deck)$/i, '');
  return { name, file: s.replace(/^(?:my|our|the)\s+/i, ''), notes: own };
}

/** @returns { act, ... } or null. `act`: quiz, make, exam, when, due, weak, page */
function understand(text, { now = Date.now(), h24 = false, monthFirst = true } = {}) {
  const t = tidy(text);
  if (!t || t.length > 200) return null;
  if (PAGE.test(t)) return { act: 'page' };
  if (DUE.test(t)) return { act: /weak|bad/i.test(t) ? 'weak' : 'due' };
  const when = WHEN.exec(t);
  if (when) return { act: 'when', name: when[1] || when[2] };
  const exam = EXAM.exec(t);
  if (exam) {
    const got = readWhen(exam[3].replace(/^on /i, '').replace(/ (?:at|from) .*$/i, ''), { now, h24, monthFirst });
    const name = exam[1].replace(/^(?:an?|my|the) /i, '');
    return got.when?.type === 'once' ? { act: 'exam', name, day: Math.round(Date.parse(`${got.when.day}T00:00:00Z`) / 86400e3) } : null;
  }
  const make = MAKE.exec(t);
  if (make) {
    const about = what(make[1] || make[2]);
    return about.notes && !NO_STUDY.test(make[1] || make[2]) && !GREETING.test(make[1] || make[2]) ? { act: 'make', ...about } : null; // "flashcards about Spain" are for the widgets
  }
  const quiz = QUIZ.exec(t);
  if (quiz) {
    const said = quiz.slice(1).filter(Boolean).join(' ');
    if (NO_STUDY.test(said)) return null;
    const about = what(said), plain = /^(?:quiz|test|examine|drill|time|study time|ask|start|begin|do|have|continue|go|resume)/i.test(t) && /quiz|test|exam|drill|study|studying|cards/i.test(t);
    // "Review this", "learn French", "practise": only with cards of that name, or when they speak of notes.
    return { act: 'quiz', ...about, sure: plain || /^(?:study|revise)$/i.test(t) || (about.notes && !!said && !about.here && new RegExp(`\\b${NOTES}\\b`, 'i').test(said) && /^(?:study|revise|practi[cs]e|learn)/i.test(t)) };
  }
  return null;
}

module.exports = { understand, during, tidy };
