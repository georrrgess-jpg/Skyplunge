'use strict';
// What is said to the question of a card, in the words that people really use: "yes, put them in", "everything is right, dear",
// "one moment", "no, into the travel sheet". A yes has to be the whole sentence. Whatever else is in it makes it no yes.
//   answer(text, card) -> 'yes' | 'no' | 'wait' | ''
//   elsewhere(text, card) -> { kind, name, sheet } | { which: true } | { same: true } | null      another place than the one on the card
const { target } = require('./phrases');
const { find } = require('./follow');

const clean = (text) => String(text ?? '').trim().replace(/[‘’`]/g, "'").replace(/["“”]/g, '"').replace(/\s+/g, ' ').replace(/[.!,;\s]+$/, '');
const re = (s) => new RegExp(s, 'i');
const AFFIRM = "(?:yes|yeah|yea|yep|yup|aye|ja|jawohl|oui|s[iíì]|sure|okay|ok|al(?:l )?right|of course|certainly|absolutely|definitely|please do|go ahead|go on|go for it|do it|do that|do so|that's it)";
const FILL = "(?:please|dear|darling|love|thanks|thank you|thank you very much|bob|mate|then|now|well|so|oh|great|good|perfect|lovely|wonderful|fine|excellent|very good|very much|go ahead|just)";
const LEAD = `(?:(?:${AFFIRM}|${FILL})[ ,.!;:-]+(?:and )?)*`, END = `(?:[ ,.!;-]+(?:${FILL}|${AFFIRM}))*`;
const THEM = '(?:it|them|that|this|those|these|everything|all of (?:it|them|that|those)|them all|it all|the lot|the (?:values?|rows?|others?|rest|entry|entries|dates?|boxes|numbers|names|invoice|receipt|bill|letter|people|lot)|all)';
const WRITE = `(?:(?:you can|you may|i want you to|let's|and|then|please|just) )*(?:put|enter|write|add|fill|pop|stick|type|key|drop|carry|go ahead and (?:put|enter|write|add|fill)) (?:${THEM}(?: (?:in|down|over|there|in there|in the (?:sheet|list|table|form|calendar)|like that|as (?:it is|they are)|for me|to it))*|in ${THEM})`;
const SEEN = "(?:(?:that|it|this|everything|all|they|those|these|the (?:card|values?|lot|rest|others?))(?:'s| is|'re| are| all| looks?| sounds?| seems?)*|looks|sounds) (?:all |quite |perfectly |just |very |absolutely |really |about |in )*(?:right|correct|fine|good|order|ok|okay|perfect|great|lovely|true|as it should be)(?: (?:to|by|with|for) me| like that| as it is| so| there)*";
const YES = [re(`^${LEAD}(?:${WRITE}|${SEEN})${END}$`), re(`^${LEAD}${AFFIRM}${END}$`)];
const WAIT = /^(?:(?:oh|ok|okay|yes|no|just|please|bob|um+|uh+|er|hang on|hold on|wait)[ ,.!]+)*(?:(?:(?:just|wait|give me|hang on|hold on|only) )*(?:one|a|just a|half a|two|another) (?:moment|second|sec|minute|mo|tick|minutes|seconds)|wait|hang on|hold on|not yet|bear with me|let me (?:just )?(?:look|check|think|see|read|have a look|find|get)(?: .{1,40})?|i(?:'m| am) (?:still |just )?(?:looking|checking|reading|thinking|getting)(?: .{1,40})?|i(?:'ll| will| have to| need to| want to) (?:just )?(?:check|look|think|have a look)(?: .{1,40})?)(?:[ ,.!]+(?:please|bob|dear|ok|okay))*$/i;
const OUT = /^(?:(?:no+|nope|okay|ok|then|just|please|well)[ ,.!]+)*(?:leave (?:it|them|that|this one|those)(?: out| be| alone)?|don't (?:add|put|enter|write) (?:it|them|that|this)(?: in| again| twice)*|skip (?:it|them|that)|(?:it's|that's) (?:in )?there already)$/i;

/** "Yes, the total is right": the boxes they name have to be on the card and have a value. */
function confirms(s, card) {
  const m = re(`^${AFFIRM}[ ,.!]+(?:and )?(.+)$`).exec(s);
  if (!m) return false;
  return m[1].split(/,? and (?=the )|, (?=the )/i).every((x) => { const b = /^(.+?) (?:is|are|looks?) (?:all |quite )?(?:right|correct|fine|good|ok|okay)$/i.exec(x.trim()), f = b && find(b[1], card); return !!f?.cell?.show && !f.cell.options.length; });
}
function answer(text, card) {
  const s = clean(text);
  if (!s || s.length > 120 || /\?$/.test(String(text).trim())) return '';
  const twin = !!card && card.rows.length > 0 && card.rows.every((r) => !r.on && r.twin);
  if (WAIT.test(s)) return 'wait';
  if (twin && OUT.test(s)) return 'no';
  if (twin && /^(?:(?:no+|nope|well|oh|but)[ ,.!]+)*(?:add|put|enter|write|take) (?:it|them|this(?: one)?|that(?: one)?)(?: in| there)*(?: (?:anyway|again|all the same|once more|a second time|as well|too|regardless|as a new (?:row|one|entry)|twice|in a new row))*$|^(?:no+[ ,.!]+)?(?:it's |it is )(?:a )?(?:different|another|new)(?: one| invoice| receipt| entry)?$|^(?:anyway|all the same)$/i.test(s)) return 'yes';
  return YES.some((y) => y.test(s)) || (card && confirms(s, card)) || (card && !/^no\b/i.test(s) && elsewhere(text, card)?.same) ? 'yes' : '';
}

const KIND = { excel: 'sheet', 'sheet-file': 'sheet', paste: 'sheet', list: 'list', calendar: 'calendar', form: 'form', document: 'document' };
const WRONG = "(?:(?:that's |it's |this is |that is )?(?:the )?wrong (?:sheet|one|list|table|form|place|calendar|file|document|spreadsheet)|(?:it |that |this )?(?:doesn't|does not) (?:go|belong) (?:in )?there|not (?:in |into )?(?:that|this|there)(?: (?:sheet|one|list|table|form|place))?)";
const words = (s) => String(s || '').toLowerCase().replace(/\.[a-z]{3,4}$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w && !/^(?:my|the|our|your|sheet|list|table|spreadsheet|calendar|form)$/.test(w));
function elsewhere(text, card) {
  const s = clean(text).replace(/^(?:(?:yes|yeah|yep|sure|go ahead(?: and)?|oh|um+|uh+|sorry|please|bob|actually|wait|okay|ok|well)[ ,.!]+)+/i, '').replace(/(?:[ ,]+(?:please|bob|dear|instead|rather|then|thanks))+$/i, ''), said = clean(text);
  if (!s || s.length > 120 || /\?$/.test(String(text).trim())) return null;
  if (re(`^(?:no+[ ,.!]+)?${WRONG}$`).test(s)) return { which: true };
  const m = re(`^((?:no+[ ,.!]+)?(?:${WRONG}[ ,.!:;-]+)?)((?:(?:put|move|enter|write|add|take|send|carry) (?:it|them|this|that|those|these|everything|all of (?:it|them)|the values?|the invoice|the receipt)(?: over)?|it (?:goes|belongs|should go)|they (?:go|belong|should go)|i (?:mean|meant|want|wanted)(?: it)?|use|take|make it|it's|that's for|for) )?(?:(in|into|to|on|onto|under) )?(.+)$`).exec(s);
  if (!m) return null;
  const [, no, verb, prep, place] = m;
  // There has to be a sign that another place is meant: "no", "instead", or a verb that carries.
  if (!no && !(verb && prep) && !/\b(?:instead|rather)\b/i.test(said) && !(verb && /^(?:i mean|i meant|it goes|it belongs|it should)/i.test(verb))) return null;
  const kind = KIND[card?.kind] || 'sheet', one = /^(?:the |my )?(.+?) one$/i.exec(place), to = target(one ? `my ${one[1]} ${kind}` : place, {}) || (prep && /^(?:my|the) [\p{L}\d ]{3,30}$/iu.test(place) && !/^(?:my|the) (?:box|field|cell|column|row)/i.test(place) ? target(`${place} ${kind}`, {}) : null);
  if (!to) return null;
  if (!to.name && ['excel', 'sheet-file', ''].includes(to.kind) && kind === 'sheet') return { same: true }; // "put it in the sheet" is a yes
  // "Put it into the expenses sheet", and that is where it goes.
  const mine = words(card?.to), named = words(to.name);
  if (named.length && named.every((w) => mine.includes(w)) && (!card.kind || !to.kind || KIND[to.kind] === kind || kind === 'sheet')) return { same: true };
  if (!to.name && KIND[to.kind] === kind) return { same: true };
  return to;
}
module.exports = { answer, elsewhere };
