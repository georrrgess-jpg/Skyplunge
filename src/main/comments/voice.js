'use strict';
// What one says to go through the comments in a document. "The comments" alone can also be those under a video, so without
// a document in sight one has to be named.
const DOC = '(?:(?:word |google |pdf )?(?:doc(?:ument)?|file|text|pdf|draft|manuscript|paper|report|contract|thesis|essay|letter)s?|word|google docs?)', IN = `(?: (?:in|on|to|of|from) (?:this|that|the|my|our|a|the open|this open)? ?${DOC})`;
const NOTES = '(?:the |all (?:the |of the )?|my |these |those )?(?:review(?:er)?(?:s|\'s|s\')? |open )?(?:comments|remarks|review notes|margin notes|feedback)';
const VERB = '(?:(?:let[\' ]?s |help me |i want to )?(?:work|go|walk|run|get|look) (?:me )?(?:through|over)|(?:let[\' ]?s |help me |i want to )?(?:handle|settle|process|answer|reply to|respond to|sort(?: out)?|deal with|take care of|address|resolve|tidy up|work off|incorporate))';
const WORK = new RegExp(`^${VERB} ${NOTES}(${IN})?(?: (?:with me|one by one|one after another|together))?$`), WHAT = new RegExp(`^(?:what do ${NOTES}(${IN})? (?:say|want)|what (?:are|were) ${NOTES}(${IN})|what comments (?:are there|do i have|are left|did (?:they|people) leave)(${IN})|(?:any |are there )?comments(${IN}) to (?:work|go) through|show me ${NOTES}(${IN})|(?:are there|do i have) (?:any |open )*comments(${IN}))$`);
const OPEN = /^(?:(?:open|show me|show|go to|start) )?(?:the |my )?(?:work through comments|document comments|comments? page|comments in (?:a|my) document)$/;
const PAGE = [
  [/^(?:do|accept|take|say yes to|settle|handle|make|apply) (?:all )?(?:of )?(?:the )?(?:small|little|easy|minor|simple|clear) (?:ones|comments|things|changes|fixes|stuff)$|^all (?:of )?the small ones$/, 'small'],
  [/^(?:skip|leave|pass on) (?:it|this|that|this one|that one|this comment)$/, 'skip'], [/^(?:the )?next (?:comment|one)$|^go (?:on )?to the next (?:comment|one)$/, 'next'], [/^(?:the )?(?:previous|last) (?:comment|one)$|^go back one(?: comment)?$/, 'back'],
  [/^(?:accept|take|do) (?:it|this|that|this one|that one|this version)$|^yes,? (?:do it|take (?:it|that)|do that|change it)$/, 'yes'], [/^(?:(?:give me |show me |try |write )?(?:an?other|a different|one more) version|say it (?:differently|another way)|(?:try|phrase|put) (?:it|that) (?:differently|another way))$/, 'other'],
  [/^(?:what(?:'s| is)|which (?:ones|comments) are|how many (?:comments )?are) (?:still |left )?(?:open|left|to do)(?: now)?$/, 'still'], [/^(?:save|keep) (?:the |my )?(?:copy|changes|changed copy|document)$/, 'save'], [/^sort (?:them|the comments|these)(?: for me)?$/, 'sort'],
];
/** @param near { page: a document is on the page, front: Word or a PDF reader is in front } @returns { action } or null */
function command(text, near = {}) {
  const s = text.toLowerCase().trim().replace(/[’`]/g, "'").replace(/^(?:(?:hey |ok |okay )?bob[ ,]+)?(?:(?:please|now|and|so|can you|could you|would you|can we)[ ,]+)*/, '').replace(/(?:,? (?:please|for me|bob))*[.?!]*$/, '');
  if (OPEN.test(s)) return { action: 'open' };
  const m = WORK.exec(s) || WHAT.exec(s);
  if (m && (m.slice(1).some(Boolean) || near.page || near.front)) return { action: 'work' };
  if (near.page) for (const [rule, action] of PAGE) if (rule.test(s)) return { action };
  return null;
}
module.exports = { command };
