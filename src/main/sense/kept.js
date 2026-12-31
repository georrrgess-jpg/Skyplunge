'use strict';
// "Make a flyer, no logo" is no flyer that they changed into a logo. ../talk/changed.js gives readings of a sentence with a
// change of mind in it, and a reading counts when somebody understands it. Since Bob can make things, somebody understands
// nearly every one of them: whoever makes a thing takes any subject. So for those the words stay as they were said, and
// nobody gets a reading in which a limit of theirs is missing.
const planner = require('../crew/plan');
const { wish, telling } = require('./wish');

/** Whether something of what they asked for is gone in this reading, or would be made from it in other words than theirs. */
function loses(text, reading) {
  if (/[?.!] no\b/i.test(text) && !/\bno\b/i.test(reading)) return true; // "Google? No, Bing." is not "Google Bing"
  if (planner.maker?.wanted(reading) || planner.maker?.part?.(reading)) return true;
  const { parts, keep } = wish(text), limits = [...parts.flatMap((p) => p.not), ...keep], left = ` ${reading.toLowerCase().replace(/’/g, "'")} `;
  return limits.some((l) => telling(l).length && !left.includes(l.toLowerCase().replace(/’/g, "'")));
}

module.exports = { loses };
