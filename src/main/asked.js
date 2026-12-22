'use strict';
// Before Bob calls a job done: the parts of the request, each held against what
// was really done. It costs nothing and only speaks up when the sign that a part
// always leaves behind is missing, so it is quiet when in doubt.
const { siteFor, clean } = require('./local');

const MAIL = /\be-?mails?\b|\bmail\b|gmail|outlook/i;

// Only deeds that always look alike. Renaming or deleting can be done in too many ways to tell.
// [how the part begins, what it leaves behind among the commands, the words with which Bob would own up to it]
const SIGNS = [
  [/^(?:send|submit|publish|forward|reply|post|share|e-?mail|message|text)\b/i, (did, all) => /\b(?:send|sent|submit|publish|forward|reply|post|share|tweet)\b|^press (?:add )?comment$|ctrl\+enter|alt\+s\b/im.test(did) || (!MAIL.test(all) && /\benter\b|\\n\s*$/im.test(did)), /\b(?:sen[dt]|submit|publish|forward|repl(?:y|ied)|post|shar|deliver)/i],
  [/^(?:save|export|download)\b/i, (did) => /ctrl\+(?:shift\+)?s\b|\bf12\b|\b(?:save|export|download)|\b(?:docs|sheets|slides)\.(?:new|google)|google (?:docs|sheets|slides)/i.test(did), /\b(?:sav|export|download)/i],
  [/^print\b/i, (did) => /ctrl\+p\b|\bprint/i.test(did), /\bprint/i],
  [/^(?:close|quit)\b/i, (did) => /ctrl\+(?:w|f4)\b|alt\+f4|\b(?:close|quit|exit)\b/i.test(did), /\b(?:clos|quit|exit|shut)/i],
  [/^(?:take|grab|make) (?:a |another )?screen ?shot/i, (did) => /screen ?shot|win\+shift\+s|print ?screen/i.test(did), /\bscreen ?shot/i],
];
const VERBS = 'send|submit|publish|forward|reply|post|share|e-?mail|message|text|save|export|download|print|close|quit|exit|take|grab|make|rename|delete|remove|erase|get|open|launch|go|visit|add|put|write|type|enter|find|search|copy|paste|move|create|play|read|tell|show|check|change|set|turn|click|press|select|fill|look|summari[sz]e|translate|draft|book|buy|sort|highlight|use|start|switch|scroll|let|give|ask|see|call|name';
const SPLIT = new RegExp(`(?:\\s*[,;.]\\s*(?:(?:and|then|also|after that)\\s+)*|\\s+(?:and then|and also|and|then)\\s+)(?=(?:(?:please|also|then)\\s+)*(?:${VERBS})\\b)`, 'gi');
const OPENING = /^(?:(?:hey|hi|ok|okay|so|bob|please|also|then|and|can you|could you|would you|will you|i want you to|i need you to|i'd like you to|go ahead and|just|now)[,.!]?\s+)+/i;
// With conditions and choices in it, a part that was skipped may well have been skipped on purpose.
const DEPENDS = /\b(?:if|unless|when|whenever|once|whether|until|before|in case|maybe|or|instead|except|don't|do not|not|never|without|later|tomorrow|how to|show me how)\b/i;

/** "Open the budget, add a row and save it" to its three parts. */
function wishes(request) {
  return clean(request)
    .split(SPLIT)
    .map((p) => p.replace(OPENING, '').replace(/(?:[\s,]+(?:please|for me|thanks|thank you|bob))*[.!?\s]*$/i, '').trim())
    .filter(Boolean);
}

/**
 * @param trail what was done, see routines.js
 * @param said the words with which Bob wants to finish; what they mention, the user will know about
 * @returns the parts, at most two, of which there is no sign at all
 */
function leftOut(request, trail, said = '') {
  if (!request || request.length > 600 || DEPENDS.test(request.replace(/[‘’]/g, "'"))) return [];
  const did = trail.text();
  if (!did) return [];
  const all = `${request}\n${did}`;
  const missing = wishes(request).filter((part) => {
    const sign = SIGNS.find(([re]) => re.test(part));
    if (sign) return !sign[1](did, all) && !sign[2].test(said);
    const site = /^(?:open|launch|go to|visit) (?:up )?([\w .]{3,24})$/i.exec(part);
    const address = site && siteFor(site[1]);
    // "Open gmail" may have been "open mail.google.com".
    if (address) return !did.toLowerCase().includes(new URL(address).hostname.replace(/^www\./, '')) && ![did, said].some((s) => s.toLowerCase().includes(site[1].toLowerCase().trim().split(' ').at(-1)));
    // "Add milk, eggs and bread to my list": all three have to be somewhere.
    const things = /^(?:add|put|write|type|enter) ((?:[\w'-]+(?: [\w'-]+){0,2}, )+(?:and )?[\w'-]+(?: and [\w'-]+)?) (?:to|in|into|on|onto|under)\b/i.exec(part);
    if (!things) return false;
    const names = things[1].split(/,\s*(?:and )?|\s+and\s+/).map((s) => s.trim().split(' ').at(-1).toLowerCase());
    return names.length > 2 && names.some((n) => !`${did} ${said}`.toLowerCase().includes(n.replace(/s$/, '')));
  });
  return missing.slice(0, 2);
}

module.exports = { wishes, leftOut, VERBS };
