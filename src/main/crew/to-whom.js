'use strict';
// "Nah, cancel it, I'm not going on Saturday anyway" is said to a friend as well, while a film is being made behind the
// windows. An "it" alone names no job. What tells them apart is the reason behind it: whoever drops a job says something
// about that job, or that he no longer needs it. When the reason has nothing to do with any of the jobs, and nothing else
// says that he was meant, he asks first. Whoever names the job, or him, means it: that is not looked at here.
const { straight } = require('../language');
const { content } = require('./whose');

const SOFT = /^(?:(?:no+|nah|nope|oh|ah|well|so|ok(?:ay)?|yeah|yes|hm+|u[hm]+|actually|just|then|please|sorry|anyway|you know what|(?:you can|let's|we can))[\s,.!–—-]+)*/i;
const DROPS = /^(?:cancel|drop|skip|forget(?: about)?|scrap|abort|ditch|scratch|never ?mind(?: about)?|(?:(?:i|we) )?(?:don't|do not) bother(?: with)?|call off) (?:it|that|this|them|those|all (?:of )?(?:it|that))(?: (?:then|now|please|altogether|off|again|for (?:now|me|today)))*$/i;
const MIND = /^never ?mind$/i;
/** What is said of a job that is no longer wanted: needed, had already, changed one's mind, dear, slow, wrong, late, or that the PC is wanted. */
const OF_WORK = /\b(?:need(?:s|ed)?|use|already (?:have|has|had|got|done|did|made|know|knew|found|bought|wrote|solved|handled|there|over|late|exists?|written)|(?:have|has|had|got|done|did|made|know|knew|found|bought|wrote|solved|handled|there|over|late|exists?|written)\b.{0,24} already|myself|ourselves|changed (?:my|our) mind|decided|instead|better idea|too (?:long|late|slow|much|expensive|dear|complicated|many)|takes?|taking|took|enough|no time|(?:not|isn't|ain't) (?:important|necessary|worth|urgent|needed)|worth|matters?|pointless|useless|wrong|mistake|mix-?up|nonsense|(?:didn't|did not) mean|meant|cost(?:s|ing)?|money|cents?|budget|comput(?:er|ers)|pc|laptop|mouse|screen|battery|fan|slow(?:s|ing)?|you|your|you're|you've|(?:found|bought|got|have|did|done|made|wrote) (?:it|one|that|them|another|something)|(?:don't|do not|no longer|doesn't) (?:want|care|like)|want (?:it|that|them|something)|know (?:it|that|the answer|enough)|(?:it|that)(?:'s| is| was) (?:just |only |all )?(?:fine|ok|okay|done|over|a (?:test|joke)|off|cancell?ed|no longer|not)|(?:it|that|this) was (?:for|only|just|about)|better one|(?:will|'ll) (?:do|ask|get|use|take|write|make|look)|deadline|teacher|class|lesson|homework|assignment|project|boss|client|customer|meeting|presentation|jobs?|tasks?)\b/i;
/** Somebody or something is, does or has something: no order, and no wish. */
const STATES = /^(?:(?:because|since|as|'?cause|and|but|well|you know|anyway)[\s,]+)*(?:(?:i|we|he|she|they|it|this|that|there|nobody|no one|somebody|someone|everybody|everyone)(?:'(?:m|re|s|ve|ll|d))?|(?:my|our|his|her|their|the|a|an|these|those|some|all) [\p{L}'’-]+(?: [\p{L}'’-]+)?) +[\p{L}']+/iu, NAMED = /^\p{Lu}[\p{L}'’-]+(?:'s| is| has| was| will| can't| won't| doesn't| isn't)\b/u;
const WISHES = /^(?:(?:because|and|but|well)[\s,]+)*(?:(?:i|we)(?:'d| would)? (?:just |really |only )?(?:want|like|prefer|love)\b|i'd rather|let's)|[,.;!]\s*(?:and |then |so |just |please |rather )*(?:make|write|find|open|play|set|put|add|draw|create|do|start|show|tell|look|search|send|remind|use|build|translate)\b|\b(?:and|so|then) (?:please )?(?:make|write|find|open|play|set|put|add|draw|create|start|show|tell|look|search|send|remind|use|build|translate)\b/i;

/**
 * @param jobs [{ text, title, also }] what is under way
 * @returns the reason, when something is dropped by "it" alone for a reason that is about none of the jobs; or ''
 */
function strangeReason(text, jobs) {
  const t = straight(String(text || '')).replace(SOFT, '').replace(/[.!…\s]+$/, '');
  if (!t || t.length > 240 || /\?$/.test(t)) return '';
  const at = [...t.matchAll(/\s*[,.;:!–—-]+\s+|\s+(?=(?:because|since|as|cause) )/g)].map((m) => [t.slice(0, m.index), t.slice(m.index + m[0].length)]);
  const drops = (s) => DROPS.test(s.replace(SOFT, '').trim()) || MIND.test(s.replace(SOFT, '').trim());
  const [, why = ''] = at.find(([a]) => drops(a)) || (([a, b] = []) => (drops(b || '') ? [b, a] : []))(at.at(-1));
  if (!(STATES.test(why) || NAMED.test(why)) || WISHES.test(why)) return '';
  if (OF_WORK.test(why)) return '';
  const said = content(why);
  return jobs.some((j) => { const own = new Set([...content(`${j.title || ''} ${j.text || ''}`), ...(j.also || []).flatMap(content)]); return said.some((w) => own.has(w)); }) ? '' : why;
}

module.exports = { strangeReason };
