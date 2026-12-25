'use strict';
// "Undo everything you just did": what is said about the last job, understood without the
// model. A plain "undo that" is ctrl+z in the program in front, except right after he has moved files: 'that'.

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|oh|no|wait|sorry|so|and|well|now|please|bob|actually|hmm+|can you|could you|would you|will you|i want you to|i'd like you to|let's|just|go ahead and)[,.! ]+)+/i;
const AFTER = /(?:[, ]+(?:please|bob|for me|again|thanks|thank you|now|right now))+$/i;

const YOU_DID = '(?:that |which )?you(?:\'ve| have)?(?: just| only just)? (?:did|done|changed|made)(?: just now| there| here| now| (?:to|with) (?:it|that|them|(?:the|my|this|that|these|those) (?:files?|folders?|documents?|photos?|pictures?|computer|pc|desktop|screen)))?'; // "to the table" may be only a part of it
const LAST_JOB = '(?:(?:the|that|your|my) )?(?:whole |entire |complete )?(?:(?:last|previous|latest) )?(?:whole |entire )?(?:job|request|command)(?: you(?:\'ve| have)? (?:just )?did)?';
const ALL = `(?:(?:everything|all(?: of)?(?: that| the things| the changes)?|(?:the |any |all )?changes|what|whatever|the things|all that) ${YOU_DID}|(?:all|everything|the whole thing|the whole lot|(?:it|that) all|all (?:of )?(?:it|that|this)|all your changes|your (?:last )?changes)|(?:the |that )?(?:last )?(?:thing|stuff) ${YOU_DID}|your (?:last|previous|latest) (?:action|step|task)|${LAST_JOB})`; // "your last action" is his own, so it is no ctrl+z

const UNDO = [
  new RegExp(`^(?:undo|reverse|revert|take back|roll back|cancel out) ${ALL}$`, 'i'),
  new RegExp(`^(?:take|roll|put|turn|bring) ${ALL} back(?: (?:how|the way|as|like|to (?:how|the way)) (?:it|they|things) (?:was|were)(?: before)?)?$`, 'i'),
  /^(?:put|set|change|make|get|bring) (?:it|that|them|things|everything|it all|all of it)(?: all)? (?:back )?(?:to )?(?:how|the way|as|like) (?:it|they|things|that|everything) (?:was|were)(?: before)?(?: you (?:touched|changed) (?:it|them|that))?$/i,
  /^(?:undo|reverse) (?:the )?(?:renam\w+|moving|move|copying|tidying(?: up)?|sorting|organi[sz]ing) (?:you (?:just )?did|of (?:the|those|my) (?:files|photos|pictures|folders?|documents))$/i,
];
// These could be about anything, so they only count straight after a job that moved, renamed or changed files.
const PUT_BACK = /^(?:put|bring|get|move|change) (?:it|that|them|those|these|(?:the|my|those|these) (?:files?|photos?|pictures?|documents?|folders?))(?: all)? back(?: (?:where|how) (?:it|they) (?:was|were|belongs?|came from))?$/i;
// Said of one kind of work: "undo the move", "restore the file you deleted". They count like "put it back".
const BACK_KIND = /^(?:(?:undo|reverse|revert|take back) (?:the|that) (?:move|moving|rename|renaming|tidying(?: up)?)|(?:restore|recover|bring back|get back|put back) (?:the|that|those|these) (?:files?|photos?|pictures?|documents?|folders?)(?: that)? (?:you|i)(?:\x27ve| have)?(?: just)? deleted)$/i;
const REDO = [
  new RegExp(`^(?:redo|re-do) (?:${LAST_JOB}|everything(?: you (?:just )?(?:undid|took back))?|(?:all|what|all that|all of (?:it|that)) you (?:just )?(?:undid|took back)|all of (?:it|that))$`, 'i'),
  /^(?:undo|reverse|take back) (?:the|that|your) undo(?:ing)?$/i,
  /^(?:no, )?(?:bring|put) (?:your|the) changes back$/i,
];
const WHAT = /^(?:what (?:did|have) you (?:just |actually |really )?(?:do|done|change|changed|move|moved|rename|renamed|delete|deleted)(?: just now| there| here| now| so far| (?:to|in|with|on) (?:it|that|them|my (?:files|folders?|documents?|downloads|desktop|pictures|photos|computer|pc)))?|what was that(?: you (?:just )?did)?|what (?:just )?happened(?: there| just now)?|tell me what you(?:'ve| have)?(?: just)? (?:did|done|changed))$/i;
const SHOW = /^(?:(?:show|open|bring up|let me see|see)(?: me)? )(?:(?:your|the|bob's) )?(?:history(?: (?:of (?:what you did|your jobs)|and undo))?|undo history|job history|list of (?:jobs|what you(?:'ve| have)? d(?:id|one))|what you(?:'ve| have)?(?: just)? (?:did|done)(?: today| lately| so far| just now)?)$/i;
const CLEAR = /^(?:clear|delete|erase|wipe|empty) (?:(?:all )?(?:of )?your (?:undo |job )?|(?:the |my )?(?:undo|job) )history$/i;

/** @returns 'undo' | 'back' | 'that' | 'redo' | 'what' | 'show' | 'clear' or null */
function understand(text) {
  let t = text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim();
  if (t.length > 120) return null;
  if (UNDO.some((re) => re.test(t))) return 'undo';
  if (PUT_BACK.test(t) || BACK_KIND.test(t)) return 'back';
  if (/^(?:(?:undo|reverse|revert) (?:that|it|this)|take (?:that|it|this) back)$/i.test(t)) return 'that';
  if (REDO.some((re) => re.test(t))) return 'redo';
  if (WHAT.test(t)) return 'what';
  if (CLEAR.test(t)) return 'clear';
  // Without a "Bob" or "your", "show my history" is that of a browser.
  return SHOW.test(t) && /\b(?:your|bob's|you|undo|job)\b/i.test(t) ? 'show' : null;
}

module.exports = { understand };
