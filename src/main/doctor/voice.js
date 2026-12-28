'use strict';
// What one says to have a spreadsheet looked through, explained or put right.
const SHEET = '(?:(?:excel |google )?(?:spread ?sheet|work ?sheet|work ?book|sheet|excel(?: (?:file|table|list))?)|(?:excel|xlsx) file)', THIS = '(?:this|that|the|my|the open|this open)';
const CHECK = new RegExp(`^(?:${[
  `(?:check|examine|inspect|audit|go (?:through|over)|look (?:through|over)|have a look (?:through|over)|test|proof ?read|double[- ]check) (?:${THIS}|a) ${SHEET}(?: (?:through|over))?(?: for (?:mistakes|errors|problems|slips|anything (?:wrong|odd)))?`,
  `(?:find|look for|search for|are there|do you see|can you find|can you see|show me) (?:any |the |all )?(?:mistakes|errors|problems|slips) (?:in|with) ${THIS} ${SHEET}`,
  `(?:what(?:'s| is)|is (?:there )?(?:anything|something)) (?:wrong|odd|off|not right) (?:with|in|about) ${THIS} ${SHEET}`,
  `(?:is|are) ${THIS} ${SHEET} (?:right|correct|ok|okay|all right|alright)`, `does ${THIS} ${SHEET} (?:add up|make sense)`, `can (?:i|we) (?:trust|rely on) ${THIS} ${SHEET}`,
  '(?:open |show me |show |start )?(?:the )?(?:spread ?sheet (?:doctor|check(?:er|up)?)|sheet doctor)', 'check a (?:spread ?sheet|excel file)',
].join('|')})$`);
const EXPLAIN = new RegExp(`^(?:(?:explain|describe) ${THIS} ${SHEET}(?: to me)?|what does ${THIS} ${SHEET} (?:do|calculate|work out|say)|how does ${THIS} ${SHEET} work|(?:walk|take|talk) me through ${THIS} ${SHEET}|what(?:'s| is) ${THIS} ${SHEET} (?:for|about))$`);
const FIX = new RegExp(`^(?:fix|repair|correct|put right|clean up the mistakes in) (?:${THIS} ${SHEET}|the (?:mistakes|errors) in ${THIS} ${SHEET})$`), IT = /^(?:fix|repair|correct) (?:it|that|this|them|those|the (?:mistakes|errors|findings))(?: (?:one by one|one after another|step by step|now))?$/;
const HIGH = '(?:so |that |this |too |very |rather )?(?:high|low|big|large|small|little|much|expensive)', CELL = '[a-z]{1,3}\\d{1,6}';
const WHY = new RegExp(`^why(?:'s| is| are| was) (.+?) ${HIGH}(?: (?:here|there|now|again))?$`), FROM = /^where (?:does|do|did) (.+?) come from$|^(?:what(?:'s| is) behind|how did (?:it|they|you|we) get to|trace|follow) (.+)$/;
const NUMBER = new RegExp(`^(?:(?:this|that|the) (?:number|value|figure|amount|sum|total|result|cell)|(?:the (?:number|value|figure|amount) in )?(?:cell )?${CELL})(?: (?:in|on|for|of) .+)?$`), NAMED = /\b(?:total|sum|number|value|figure|amount|result|balance|profit|average|subtotal|cell)\b/;

// "Why is the total so high?" can be about a phone bill. Without a workbook in sight it is left to others.
const LOOSE = /^the (?:sum|total|amount|result|figure|value)$/;

/** @param near { page: whether a workbook is on the page, front: whether Excel is in front }
 *  @returns { action, what } or null */
function command(text, near = {}) {
  const s = text.toLowerCase().trim().replace(/[’`]/g, "'").replace(/^(?:(?:hey |ok |okay )?bob[ ,]+)?(?:(?:please|now|and|so|can you|could you|would you)[ ,]+)*/, '').replace(/(?:,? (?:please|for me|bob))*[.?!]*$/, '');
  if (CHECK.test(s)) return { action: 'check' };
  if (EXPLAIN.test(s)) return { action: 'explain' };
  if (FIX.test(s)) return { action: 'fix' };
  const what = WHY.exec(s)?.[1] || FROM.exec(s)?.slice(1).find(Boolean);
  if (what && ((NUMBER.test(what) && !LOOSE.test(what)) || ((near.page || near.front) && NAMED.test(what)))) return { action: 'why', what };
  if (!near.page) return null;
  if (IT.test(s)) return { action: 'fix' };
  if (/^(?:the )?next (?:finding|mistake|error|one)$|^go to the next (?:finding|one)$/.test(s)) return { action: 'next' };
  if (/^skip (?:it|that|this|this one|that one|the finding)$/.test(s)) return { action: 'skip' };
  if (/^(?:save|keep) (?:the |my )?(?:copy|changes|changed copy)$/.test(s)) return { action: 'save' };
  return null;
}
module.exports = { command };
