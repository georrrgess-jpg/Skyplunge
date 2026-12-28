'use strict';
// What one says to have a spreadsheet looked through, explained or put right.
const SHEET = '(?:(?:excel |google )?(?:spread ?sheet|work ?sheet|work ?book|sheet|excel(?: (?:file|table|list))?)|(?:excel|xlsx) file)', THIS = '(?:this|that|the|my|the open|this open)(?: (?:[\\w-]+ ){1,2}(?=spread|work ?(?:sheet|book)|excel))?';
// "My budget spreadsheet" is one as well. A sheet alone may be of music, so nothing goes before that.
const GAP = '(?: |(?<= ))', WRONG = '(?:mistakes|errors|problems|slips)';
const CHECK = new RegExp(`^(?:${[
  `(?:check|examine|inspect|audit|go (?:through|over)|look (?:through|over)|have a look (?:through|over)|test|proof ?read|double[- ]check) (?:${THIS}|a)${GAP}${SHEET}(?: (?:through|over))?(?: for (?:mistakes|errors|problems|slips|anything (?:wrong|odd)))?`,
  `(?:find|look for|search for|are there|do you see|can you find|can you see|show me) (?:any |the |all )?(?:mistakes|errors|problems|slips) (?:in|with) ${THIS}${GAP}${SHEET}`,
  `(?:what(?:'s| is)|is (?:there )?(?:anything|something)) (?:wrong|odd|off|not right) (?:with|in|about) ${THIS}${GAP}${SHEET}`,
  `(?:is|are) ${THIS}${GAP}${SHEET} (?:right|correct|ok|okay|all right|alright)`, `does ${THIS}${GAP}${SHEET} (?:add up|make sense)`, `can (?:i|we) (?:trust|rely on) ${THIS}${GAP}${SHEET}`,
  `(?:does|has) ${THIS}${GAP}${SHEET} (?:have|contain|got) (?:any |some )?${WRONG}(?: in it)?`, `are there (?:any )?${WRONG} (?:here )?(?:in|on) ${THIS}${GAP}${SHEET}`,
  `(?:have|take) a (?:quick )?look (?:at|through|over) ${THIS}${GAP}${SHEET}(?: and)? (?:see|tell me|check|say) (?:if|whether) (?:anything(?:'s| is)|something(?:'s| is)|there(?:'s| is) anything|there are any|it has any) (?:wrong|odd|off|not right|${WRONG})(?: (?:with|in) it)?`,
  '(?:open |show me |show |start )?(?:the )?(?:spread ?sheet (?:doctor|check(?:er|up)?)|sheet doctor)', 'check a (?:spread ?sheet|excel file)',
].join('|')})$`);
const EXPLAIN = new RegExp(`^(?:(?:explain|describe) ${THIS}${GAP}${SHEET}(?: to me)?|what does ${THIS}${GAP}${SHEET} (?:do|calculate|work out|say)|how does ${THIS}${GAP}${SHEET} work|(?:walk|take|talk) me through ${THIS}${GAP}${SHEET}|what(?:'s| is) ${THIS}${GAP}${SHEET} (?:for|about)|what(?:'s| is) (?:going on|happening) (?:in|on|with) ${THIS}${GAP}${SHEET})(?: (?:in (?:a|one|under a) minute|briefly|in short|quickly|in (?:a few|plain|simple) words))?$`);
const FIX = new RegExp(`^(?:fix|repair|correct|put right|clean up the mistakes in) (?:${THIS}${GAP}${SHEET}|the (?:mistakes|errors) in ${THIS}${GAP}${SHEET})$`), IT = /^(?:fix|repair|correct) (?:it|that|this|them|those|the (?:mistakes|errors|findings))(?: (?:one by one|one after another|step by step|now))?$/;
const HIGH = '(?:so |that |this |too |very |rather )?(?:high|low|big|large|small|little|much|expensive|negative|zero|empty|wrong|off)', CELL = '[a-z]{1,3}\\d{1,6}';
const WHY = new RegExp(`^why(?:'s| is| are| was) (.+?) ${HIGH}(?: (?:here|there|now|again|(in|on|for) (.{2,40})))?$`), FROM = /^where (?:does|do|did) (.+?) come from$|^(?:what(?:'s| is) behind|how did (?:it|they|you|we) get to|trace|follow|what (?:makes up|goes into|adds up to)) (.+)$/;
const NUMBER = new RegExp(`^(?:(?:this|that|the) (?:number|value|figure|amount|sum|total|result|cell)|(?:the (?:number|value|figure|amount) in )?(?:cell )?${CELL})(?: (?:in|on|for|of) .+)?$`), NAMED = /\b(?:total|sum|number|value|figure|amount|result|balance|profit|average|subtotal|cell)\b/;

// "Why is this number so high?" can be about the bill in the browser. Without a workbook in sight only a named cell, or a
// sheet that is named as well, is surely one of a table; everything else is left to others.
const CERTAIN = new RegExp(`\\bcell\\b|^(?:the (?:number|value|figure|amount) in )?${CELL}$|\\b(?:in|on|of) ${THIS}${GAP}${SHEET}$`), POINTED = /^(?:it|this|that)$/;

/** @param near { page: whether a workbook is on the page, front: whether Excel is in front }
 *  @returns { action, what } or null */
function command(text, near = {}) {
  const s = text.toLowerCase().trim().replace(/[’`]/g, "'").replace(/^(?:(?:hey |ok |okay )?bob[ ,]+)?(?:(?:please|now|and|so|can you|could you|would you)[ ,]+)*/, '').replace(/(?:,? (?:please|for me|bob))*[.?!]*$/, '');
  if (CHECK.test(s)) return { action: 'check' };
  if (EXPLAIN.test(s)) return { action: 'explain' };
  if (FIX.test(s)) return { action: 'fix' };
  const why = WHY.exec(s), sight = near.page || near.front, what = why ? why[1] + (why[3] ? ` ${why[2]} ${why[3]}` : '') : FROM.exec(s)?.slice(1).find(Boolean);
  if (what && sight && POINTED.test(what)) return { action: 'why', what: 'this number' };
  if (what && ((NUMBER.test(what) && (sight || CERTAIN.test(what))) || (sight && NAMED.test(what)))) return { action: 'why', what };
  if (sight && new RegExp(`^(?:show me|find|where are) (?:the |all the |any )?${WRONG}$`).test(s)) return { action: 'check' };
  if (!near.page) return null;
  if (IT.test(s)) return { action: 'fix' };
  if (/^(?:the )?next (?:finding|mistake|error|one)$|^go to the next (?:finding|one)$/.test(s)) return { action: 'next' };
  if (/^skip (?:it|that|this|this one|that one|the finding)$/.test(s)) return { action: 'skip' };
  if (/^(?:save|keep) (?:the |my )?(?:copy|changes|changed copy)$/.test(s)) return { action: 'save' };
  return null;
}
module.exports = { command };
