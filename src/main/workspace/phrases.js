'use strict';
// Cleanup is a direct instruction about Bob's own windows. Leave dictation, saved
// workspaces, file cleanup and questions about the command to their usual handlers.
const OWN = '(?:(?:clean|tidy) ?up after yourself|(?:clean(?: ?up)?|clear(?: out)?|tidy(?: up)?) your work ?space|close (?:all )?(?:the )?(?:(?:tabs|windows)(?: and (?:tabs|windows))?|things|everything|what) (?:that )?you(?:[’\']ve| have)? (?:just )?opened)';
const AFTER = '(?:(?:after|when|once|as soon as) you(?:[’\']re| are|[’\']ve| have)? (?:all )?(?:done|finish(?:ed)?|through)(?: (?:with )?(?:this|that|it|everything))?|after (?:this|that)|afterwards?|at the end)';
const FRONT = '(?:(?:hey|ok(?:ay)?|and|then|now|bob|please|just|(?:can|could|would|will) you)[ ,]+)*';
const CLEAN = new RegExp(`^${FRONT}(?:${AFTER}[ ,]+${FRONT})?${OWN}(?:[ ,]+${AFTER})?(?:[ ,]+(?:please|bob|now|for me))*[.!?]*$`, 'i');
const LITERAL = /\b(?:say|repeat|type|dictate|paste|insert|quote|translate|spell|called|named|message|text|remind|means?|phrase|words?)\b/i;

/** The task before a final cleanup clause, or an empty string for cleanup on its own. */
function parseCleanup(text) {
  const line = String(text || '').trim();
  if (!/\b(?:clean|cleanup|clear|tidy|close)\b/i.test(line)) return null;
  const clean = (s) => CLEAN.test(s.replace(/\s+/g, ' '));
  if (clean(line)) return { text: '' };
  if (LITERAL.test(line) || /["“”`]|\b(?:don[’']?t|not|never|without|unless|except)\b/i.test(line)) return null;
  // Require a clause boundary. In particular, "how do you clean up after yourself?"
  // isn't a task with a dangling cleanup request.
  for (const split of line.matchAll(/[,;.!?]\s+|\s+(?:(?:and|then)\s+|(?=(?:after|when|once|as soon as)\b))/gi)) {
    const task = line.slice(0, split.index).trim();
    if (task && clean(line.slice(split.index + split[0].length))) return { text: task };
  }
  return null;
}

module.exports = { parseCleanup };
