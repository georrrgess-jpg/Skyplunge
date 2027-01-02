'use strict';
// What a request says by itself. Before the first step: whether it starts somewhere
// else than on the screen as it is. Before Bob calls a job done: its parts, each held
// against what was really done. That costs nothing and only speaks up when the sign
// that a part always leaves behind is missing, so it is quiet when in doubt.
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

// “Text is ‘site visit’” says what goes into the box of that name, and sends no message to anybody.
const TELLS_HOW = /^(?:the )?[\w-]+ (?:is|are|was|were|says|reads|should (?:be|say|read))\b/i;

/** "Open the budget, add a row and save it" to its three parts. */
function wishes(request) {
  return clean(request)
    .split(SPLIT)
    .map((p) => p.replace(OPENING, '').replace(/(?:[\s,]+(?:please|for me|thanks|thank you|bob))*[.!?\s]*$/i, '').trim())
    .filter((p) => p && !TELLS_HOW.test(p));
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

// --- what was to be put in ------------------------------------------------------------------
const ENTERS = /\b(?:fill|enter|type|put|add|set|write|insert|register)\b/i;
const TIMES = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|bob|i|ok|okay|please|then|and|google|microsoft|excel|word|chrome|edge|outlook|gmail)$/i;
/** Names, numbers and what stands in quotes: "Sam Reed", "Ottawa", "14", "1,200". Not the first word, which has a capital anyway. */
function values(request) {
  const quotes = [...request.matchAll(/["“]([^"“”]{2,40})["”]/g)].map((m) => m[1]);
  const rest = request.replace(/["“][^"“”]*["”]/g, ' '), names = [];
  for (const m of rest.matchAll(/(?<=[\p{L}\d,:;]\s+)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)*|\d[\d.,:/]*\d|\d{2,})(?![\p{L}\d])/gu)) {
    const name = m[1].replace(/^(?:I(?:['’](?:ll|m|ve|d))?\s+)+|(?:^|\s+)I(?:['’](?:ll|m|ve|d))?$/, ''); // "I'll hand it in" is nobody's name
    if (name && !TIMES.test(name)) names.push(name);
  }
  return [...new Set([...quotes, ...names])].slice(0, 12);
}

const SWAPS = /\b(?:change (?:the )?[$€£]?\d|replace|instead|rather than|convert|from [$€£]?\d|between \d)/i;
// A format always leaves its name behind: in a list, in a menu, or at the end of the file's name.
const UNIT = '(?:degrees|percent|minutes|euros?|dollars?)', FORMAT = /\bas (?:an? )?(?:new )?(pdf|png|jpe?g|svg|gif|webp|csv|docx|xlsx|pptx|mp3|mp4|wav)\b/i;
const OWNS = /\b(?:not|couldn.t|can.?t|didn.t|missing|instead|without|left out|already|only)\b/i;
/** "In my Pennywise budget rename Fun to …", "tell Slack to …": where it is to be done, which nobody types. */
function isPlace(v, request, titles) {
  const name = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (/\d/.test(v)) return false;
  return new RegExp(`(?:^|\\W)${name}(?:\\W|$)`, 'i').test(titles) || new RegExp(`\\b(?:in|on|at|from|open|tell|using|with) (?:the |my |our )?${name}\\b`).test(request.slice(0, 40)) || new RegExp(`\\b(?:in|on|from) (?:the |my |our )?${name}(?: (?:app|site|page|website|program))?\\W*$`).test(request);
}

const LOOKS_BACK = /^(?:check|verify|make sure|confirm|review|look (?:at|over|it over)|report|tell|test|done|finish)\b/i;
/**
 * The stages of a plan that have left no trace in what was done. He often forgets to tick one off, and that is no work left undone.
 * @param looked he has seen what came of the last step
 */
function untold(stages, trail, { looked = false } = {}) {
  const did = trail.text().toLowerCase(), words = (s) => (s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !/^(?:the|and|for|with|into|from|its|all|then|them|each)$/.test(w));
  return stages.filter((s) => {
    if (LOOKS_BACK.test(s)) return !looked;
    const own = words(s);
    return !own.length || !own.every((w) => did.includes(w.replace(/(?:ing|ed|es|s)$/, '')));
  });
}

/** A stage that says "write it down" when not one thing was typed, filled in or made. */
const unwritten = (stage, trail) => /\b(?:write|note|jot|type|fill|enter)\b/i.test(stage) && !trail.entries.some((e) => /^(?:type|write|live|paste|set|fill|cell|cells|table|doc|sheet|file|note)$/.test(e.op));

/**
 * Values from the request that are nowhere in what Bob typed, pressed or says. Only where most of them are,
 * as then it is plain that they were to be put in, and that one was forgotten.
 */
function unsaid(request, trail, said = '', titles = '') {
  if (!request || request.length > 600 || DEPENDS.test(request.replace(/[‘’]/g, "'"))) return [];
  const format = FORMAT.exec(request)?.[1];
  if (format && !new RegExp(`\\b${format}\\b`, 'i').test(`${trail.text()}\n${titles}`) && !OWNS.test(said)) return [format];
  if (!ENTERS.test(request)) return [];
  const bare = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const all = bare(`${trail.text()} ${said}`), wanted = values(request);
  // "Both are in: 42.90 and 18", and only the first of them was ever typed: what he says is no proof of an amount.
  // "Change 120 to 150" leaves only one of them behind, and rightly so.
  const did = (trail.text().match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(',', '.'))), sums = (SWAPS.test(request) ? [] : wanted).filter((v) => /^\d+(?:[.,]\d{1,2})?$/.test(v) && new RegExp(`(?:\\b(?:and|add|put|enter|type)|,) [$€£]?${v.replace('.', '\\.')}[€$]?(?: ${UNIT})? (?:for|on|to|in|at|under|as)\\b|\\b${v.replace('.', '\\.')} ${UNIT}\\b`, 'i').test(request)).map((v) => [v, Number(v.replace(',', '.'))]);
  const absent = sums.filter(([, n]) => !did.includes(n)).map(([v]) => v);
  if (absent.length === 1 && sums.length > 1 && !OWNS.test(said)) return absent;
  const missing = wanted.filter((v) => !isPlace(v, request, titles)).filter((v) => !v.split(/\s+/).every((w) => all.includes(bare(w))));
  return missing.length && wanted.length - missing.length >= 2 && missing.length <= 2 ? missing : [];
}

// --- where it starts --------------------------------------------------------------------------
// Whatever is on the screen may be meant by these.
const HERE = /\b(?:this|these|those|here|current(?:ly)?|selected|selection|highlighted|shown|visible|above|below|next|on (?:my|the) screen|(?:open|front|active) (?:page|tab|window|document|file|sheet)|in front|the (?:page|site|tab|window|screen|document|doc|sheet|file|table|form|e-?mail|text|picture|image|photo|button|link|chart|video|error|message|list|order|article)|again|same|draw|teach|how (?:do|to|can|would)|what(?:'s| is| does)|where(?:'s| is| are| do)|point|circle|continue|finish)\b/i;
const THAT = /\bthat\b(?! (?:i|i'm|i'll|we|we're|we'll|he|she|they|it|you|the|my|our|there)\b)/i;
const ON_SCREEN = /\b(?:open|opened|screen|windows?|tabs?|pages?|website|(?:spread)?sheet|table|document|doc|slides?|presentation|form|app|program|browser|word|excel|gmail|outlook)\b/i; // may be in front already
const IT = /\b(?:it|them|him|her)\b/i, OWN = /\b(?:write|find|search|look up|create|make|start|draft)\b.{8,}\b(?:it|them)\b/i; // "write a report and save it"
const A_NEW_ONE = /\b(?:new|blank|empty|fresh) (?:(?:google|word|excel|powerpoint) )?(?:doc|document|sheet|spreadsheet|workbook|slide deck|presentation|slides|e-?mail|browser window)\b/i;
const TO = /^(?:open|launch|start|go to|go on|visit|pay a visit to|head to|head over to|bring up) (?:up )?(?:the |my )?([\w.' -]{2,30}?)(?= (?:and|then|to)\b|[,.]|$)/i;
const SEEKS = /^(?:find|search|look|play|get|buy|order|compare|book|check|write|send|create|make|start|open|draft|watch|put on)\b/i;

/**
 * Whether a job begins by going somewhere, so that the model need not be shown the screen first.
 * @param front the title of the window in front: whoever names what is there already may mean what is in it
 * @param known(name) whether a program or site goes by this name
 * @param byWords(text) whether it begins with mails, dates or files, which are dealt with without the screen
 */
function startsElsewhere(request, { front = '', known = (name) => !!siteFor(name), byWords = () => false } = {}) {
  const text = request.trim().replace(/[‘’]/g, "'").replace(OPENING, '').replace(OPENING, '');
  if (!text || HERE.test(text) || THAT.test(text) || (IT.test(text) && !OWN.test(text))) return false;
  if (!ON_SCREEN.test(text) && byWords(text)) return true;
  if (A_NEW_ONE.test(text) || /\bhttps?:\/\/|\b[\w-]+\.(?:com|org|net|io|gov|edu)\b/i.test(text)) return true;
  const there = (name) => front.toLowerCase().includes(name.toLowerCase().split(' ').at(-1));
  const goes = TO.exec(text)?.[1].trim();
  if (goes) return known(goes) && !there(goes);
  if (!SEEKS.test(text)) return false;
  for (const m of text.matchAll(/\b(?:on|in|from|with|using) (?:my |the )?((?:[\w.-]+ ?){1,3})/gi)) {
    const words = m[1].trim().split(' ');
    for (let n = words.length; n; n--) if (words.slice(0, n).join(' ').length > 2 && known(words.slice(0, n).join(' '))) return !there(words.slice(0, n).join(' '));
  }
  return false;
}

module.exports = { untold, unwritten, SIGNS, wishes, leftOut, unsaid, values, startsElsewhere, VERBS };
