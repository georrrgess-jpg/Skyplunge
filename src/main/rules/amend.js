'use strict';
// "Make it only for PDFs", "take the last step out", "put them in my Bills folder instead": small changes to a rule in
// plain words, without the model. What it cannot take as said it leaves alone.
const { KINDS, OTHER, stepOf, line } = require('./rule');

const NTH = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, fifth: 4, last: -1, final: -1 };
const START = "^(?:(?:and|but|no|wait|actually|also|then|oh|hmm|yes|ok|okay|please|now|can you|could you|i want you to|i'd like you to|let's|maybe)[, ]+)*";
const KIND = '(pdfs?|pictures?|images?|photos?|screenshots?|documents?|word (?:files?|documents?)|spreadsheets?|excel (?:files?|sheets?)|presentations?|slides|videos?|sound files?|music|zip files?|zips|archives?|(?:any|all|every)(?: kinds? of)? files?|everything)';
const ONLY = new RegExp(`${START}(?:(?:make|have|let) (?:it|this|that|the rule) |(?:it|this|that) should |do (?:it|that|this) )?(?:be |work |run |count |apply )?(?:only|just)(?: be| work| run| count| apply)?(?: with| for| to| on| do it for| take)? (?:the )?${KIND}(?: files?)?(?: only)?$|${START}(?:make it )?(?:for )?${KIND} only$|${START}(?:make it |do it |do that )?for ${KIND}(?: too| as well| instead)?$`, 'i');
const OUT = new RegExp(`${START}(?:take|leave|cut) (?:out )?(?:the |that )?(?:(\\w+) step|(.{3,30}?))(?: (?:out|off|away))?$|${START}(?:remove|drop|delete|skip|lose|forget|scrap|get rid of) (?:the |that )?(?:(\\w+) (?:step|one|part)|(.{3,30}?))$|${START}(?:don't|do not|no need to|you (?:don't|needn't)(?: have to| need to)?) (rename|move|copy|open|tell|add|put|write)\\b.{0,30}$|${START}(?:without|no) (?:the )?(renam\\w*|mov\\w*|cop\\w+|row|sheet|spreadsheet|notice|message|opening)(?: (?:part|step|bit))?$|${START}(?:leave|keep) (?:the|its|their) names? (?:alone|as (?:it is|they are)|the same)$`, 'i');
// "Delete the folder" is about a folder and not about a step of the rule. "Leave out the folder" is.
const REAL = /\b(?:remove|drop|delete|lose|forget|scrap|get rid of) (?:the |that )?(?:.{0,24} )?(?:folders?|files?|tables?|lists?|rows?|sheets?|spreadsheets?|excel|csv|messages?|mails?|e-?mails?)$/i;
const NO_NAME = /^(?:an? (?:day|night|evening|draw|wash)|off|quits|even|out|up|back|again|now)$/i; // "call it a day"
const WHICH = [['rename', /renam|name/i], ['row', /\brow|sheet|excel|csv|table|list|\badd\b|\bwrite\b/i], ['copy', /cop[yi]/i], ['move', /mov|folder|filing|\bput\b/i], ['tell', /tell|notice|message|telling|notif/i], ['open', /open/i]];
const PLACE = new RegExp(`${START}(?:(?:move|put|file|save|send|drop) (?:it|them|those|that) |(?:it|they) should go )?(?:in(?:to)?|to|under) (?:my |the )?(.{2,80}?)(?: folder)?(?: instead| rather)?$`, 'i');
const LOOK = new RegExp(`${START}(?:(?:make it )?(?:watch|look (?:in|at)|take (?:them|it) from|use)|it(?:'s| is) (?:for|about)|for (?:files|things) in) (?:my |the )?(.{2,60}?)(?: folder)?(?:(?: instead)?(?: of .{2,40})?|,? not .{2,40})$`, 'i');
const CALL = new RegExp(`${START}(?:call|name) (?:it|this|that|the rule|this rule|that rule) (?:just |simply )?["“]?(.{2,50}?)["”]?$|${START}rename (?:the|this|that) rule (?:to|as|into) ["“]?(.{2,50}?)["”]?$`, 'i');
const NAMED = new RegExp(`${START}(?:(?:make it |do it |do that )?(?:only|just) )?(?:if|when|for (?:files|those|ones)|(?:files|those|ones)?) ?(?:with |that (?:have|has|contain|say) |it (?:has|says|contains) |its name (?:has|contains) |the name (?:has|contains) )["“]?(.{2,40}?)["”]? in (?:the|its|their) (?:file ?)?names?$`, 'i');

function kindOf(word) {
  const w = word.toLowerCase().replace(/^(?:any|all|every)(?: kinds? of)? files?$|^everything$/, 'any').replace(/^(word|excel) .*$/, '$1').replace(/ files?$/, '').replace(/s$/, '');
  const kind = w === 'slide' ? 'slides' : OTHER[w] || w;
  return Object.hasOwn(KINDS, kind) ? kind : '';
}

/**
 * @param rule as it is kept  @param named they said which rule they mean, so it can be about nothing else  @returns { patch, said: what it says about it } or { wrong: why not }, null when it is no change to a rule
 */
function amend(text, rule, named = false) {
  const t = line(text, 200).replace(/[’‘]/g, "'").replace(/[.!?]+$/, '').replace(/[ ,]+(?:please|bob|thanks)$/i, ''), { trigger, steps } = rule;
  let m;
  if ((m = CALL.exec(t)) && (named || !NO_NAME.test(m[1] || ''))) return { patch: { name: (m[1] || m[2]).replace(/ rule$/i, '').replace(/^\p{Ll}/u, (x) => x.toUpperCase()).slice(0, 60) } };
  if ((m = NAMED.exec(t)) && trigger.type === 'file') return { patch: { trigger: { ...trigger, named: m[1] } } };
  if ((m = ONLY.exec(t))) {
    const said = m.slice(1).find(Boolean), kind = kindOf(said);
    if (!kind) return null;
    if (trigger.type !== 'file') return { wrong: 'This rule does not begin with a file.' };
    return { patch: { trigger: { ...trigger, kind, ...(/screenshot/i.test(said) && { named: 'screenshot' }), ...(kind === 'any' && trigger.named && { named: '' }) } } };
  }
  if ((named || !REAL.test(t)) && (m = OUT.exec(t))) {
    const [, n1, w1, n2, w2, verb, noun] = m, nth = NTH[(n1 || n2 || '').toLowerCase()], word = w1 || w2 || verb || noun || (nth === undefined ? n1 || n2 || 'name' : '');
    const at = nth !== undefined ? (nth < 0 ? steps.length - 1 : nth) : steps.findIndex((s) => s.act === WHICH.find(([, re]) => re.test(word))?.[0]);
    if (nth === undefined && at < 0) return WHICH.some(([, re]) => re.test(word)) && (verb || noun) ? { wrong: 'There is no such step in it.' } : null;
    if (at >= steps.length) return { wrong: `It has only ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}.` };
    if (steps.length === 1) return { wrong: 'That is all that it does. Delete the rule if you don’t want it.' };
    return { patch: { steps: steps.filter((_, i) => i !== at) } };
  }
  const moved = /\b(?:folder|instead|rather)\b|, ?not /i.test(t), known = /^(?:documents|desktop|downloads|pictures|videos|music)\b|\\/i;
  if ((m = LOOK.exec(t)) && trigger.type === 'file' && moved && !/^(?:the )?(?:other|same|screen)\b/i.test(m[1])) return { patch: { trigger: { ...trigger, dir: m[1].replace(/^\p{Ll}/u, (x) => x.toUpperCase()) } } };
  const person = /\bsend (?:it|them|those|that) /i.test(t) && !/\bfolder\b/i.test(t); // "send it to Ana instead"
  if ((m = PLACE.exec(t)) && trigger.type === 'file' && (known.test(m[1]) || (moved && !person)) && steps.some((s) => s.act === 'move')) {
    const was = steps.find((s) => s.act === 'move').to, to = m[1].replace(/^(?:a |an )?folder (?:called |named )?/i, '').replace(/\s*(?:\/|›| in(?:side)? )\s*/g, '\\');
    return { patch: { steps: steps.map((s) => (s.act === 'move' ? stepOf(`move ${/[\\]/.test(to) || /^(?:documents|desktop|downloads|pictures|videos|music)$/i.test(to) ? to : `${was.split(/[\\/]/).slice(0, 1)[0].replace(/\{.*$/, 'Documents')}\\${to}`}`) : s)) } };
  }
  return null;
}

module.exports = { amend };
