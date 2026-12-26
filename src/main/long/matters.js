'use strict';
// What of a request weighs more than the rest: what is bound to a time, costs money, reaches somebody or cannot be
// taken back. Told from the words alone. What is due comes first, and what would be dear to get wrong is checked once
// more before it is asked for; for everything else that would only be a waste of time.

const DUE = /\b(?:(?:by|before|until|till|no later than) (?:\d{1,2}(?:[:.]\d\d)?(?: ?[ap]\.?m\b)?|noon|midnight|tonight|tomorrow|today|lunch|the (?:meeting|call|deadline|end of (?:the )?day)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)|due (?:today|tomorrow|tonight|at|by|on)|deadline|urgent(?:ly)?|asap|as soon as possible|right away|immediately|(?:is|are) waiting|(?:starts?|begins?|leaves?|closes?|expires?) (?:in|at|today|tonight|tomorrow)|first of all|most important(?:ly)?)\b/i;

/** Which of the parts are bound to a time and do not stand first already. @returns their numbers from 1 */
function pressing(parts) {
  const due = parts.map((p, i) => (DUE.test(p) ? i + 1 : 0)).filter(Boolean);
  return due.length === parts.length || due.every((n, i) => n === i + 1) ? [] : due;
}

const DEAR = /[$£€]\s?\d|\b\d[\d.,]* ?(?:dollars?|euros?|pounds?|usd|eur)\b|\b(?:pay|transfer|buy|order|book|send|submit|publish|post|delete|cancel|sign|invite)\b/i;
/** Whether an error in this would cost them something. */
const dear = (question) => DEAR.test(question);

module.exports = { pressing, dear, DUE };
