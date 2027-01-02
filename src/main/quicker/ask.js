'use strict';
// What people say about quicker ways: "is there a faster way to do this?", "what's the shortcut for bold in Word?", "don't show
// me that again", "how much time have shortcuts saved me?".
const { understood } = require('../later');
const { PROGRAMS } = require('../know/shortcuts');

const QUICK = '(?:faster|quicker|easier|shorter|better|speedier|less (?:clicky|fiddly))', THIS = '(?:this|that|it|the same(?: thing)?|what i (?:just )?did(?: just now)?|what i(?:[’\']m| am) doing|the last thing(?: i did)?|these things|this thing)';
const LEAD = '^(?:(?:hey |ok |okay |so )*(?:bob)?[, ]*)?(?:do you know (?:if |whether )?|tell me (?:if |whether )?|is it true that )?', KEYS = '(?:keyboard shortcut|key ?board short ?cut|short ?cut(?: keys?)?|hot ?key|key combo|key combination|keys)';
const NAMED = Object.entries(PROGRAMS).map(([key, p]) => [key, new RegExp(`\\b(?:in|on|for|with|within) (?:microsoft |google |adobe |visual studio )?(?:the )?(?:${p.name}|${{ vscode: 'code|vs ?code|visual studio code', explorer: 'explorer|windows explorer|my files', powerpoint: 'power point|ppt', chrome: 'the browser|google chrome' }[key] || p.name})(?: app| program)?\\b`, 'i')]);
const LAST = [
  new RegExp(`${LEAD}(?:is there|isn[’']t there|there must be|are there|have you got|you got|got)(?: an?| any| some)? ${QUICK} (?:ways?|method|trick|route(?= (?:to|for)))(?: (?:to|of|for|than) (?:do(?:ing)? )?${THIS})?$`, 'i'),
  new RegExp(`${LEAD}(?:is there|what(?:[’']s| is)|which is|are there)(?: an?| any| the| some)? ${KEYS}(?: (?:for|to do) ${THIS})?$`, 'i'),
  new RegExp(`${LEAD}(?:how (?:can|could|do|would) i|can i|could i|is there a way to) do ${THIS} (?:any |a bit |even |more )?(?:${QUICK}|quickly|fast)(?: next time)?$`, 'i'),
  new RegExp(`^(?:what(?:[’']s| is) the|the|any) ${QUICK} way(?: (?:to|of) do(?:ing)? ${THIS})?$`, 'i'),
];
const ABOUT = [
  new RegExp(`${LEAD}(?:what(?:[’']s| is| are)|which is|is there|are there|do i have|give me|tell me|show me)(?: an?| any| the)? ${KEYS} (?:for|to|of) (.{2,60})$`, 'i'),
  new RegExp(`${LEAD}(?:is there|what(?:[’']s| is))(?: an?| any| the)? ${QUICK} way (?:to|of) (?!(?:the|my|our|a|an|get (?:to|there|home)|go to|drive|travel|reach|cross|walk)\\b)(.{2,60})$`, 'i'),
  new RegExp(`${LEAD}(?:how (?:can|do|could) i) (.{2,60}?) (?:${QUICK}|with(?: the)? (?:keyboard|keys)|without (?:the|a|my) mouse)$`, 'i'),
];
const NEVER = /^(?:please )?(?:(?:don[’']t|do not|never) show (?:me )?(?:that|this|it)(?: (?:one|card|tip|hint|shortcut))?(?: ever)? again|(?:i don[’']t (?:want|need) (?:that|this) (?:shortcut|tip|card|hint)(?: again)?)|no more (?:of )?(?:that|this) (?:shortcut|tip|card|hint))$/i;
const SUM = /^(?:(?:what|which) (?:short ?cuts|keyboard shortcuts|quicker ways) (?:have i learn(?:ed|t)|do i (?:use|know)|am i using)|how much time (?:have|did) (?:the |my |your )?(?:keyboard )?(?:short ?cuts|quicker ways)(?: (?:save|saved)(?: me)?)?|how much time (?:have i|did i) sav(?:ed|e) (?:with|by using|using) (?:the |my )?(?:keyboard )?(?:short ?cuts|quicker ways))$/i;
const FORGET = /^(?:please )?(?:forget|delete|clear|erase|wipe) (?:what (?:buttons|menus|keys) i press(?:ed)?|which (?:buttons|menus)(?: and (?:buttons|menus))? i press(?:ed)?|(?:the |my |all )?(?:shortcut counts?|counts? of (?:my )?(?:buttons|clicks|presses)|(?:keyboard )?shortcuts i(?:[’']ve| have)? learn(?:ed|t)|quicker ways))$/i;

/** @returns { act: 'last' | 'about' | 'never' | 'sum' | 'forget', words, program } or null */
const understand = understood((raw) => {
  const text = String(raw).trim().replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|thanks)$/i, ''), program = NAMED.find(([, re]) => re.test(text))?.[0] || '';
  if (NEVER.test(text)) return { act: 'never' };
  if (SUM.test(text)) return { act: 'sum' };
  if (FORGET.test(text)) return { act: 'forget' };
  if (LAST.some((re) => re.test(text))) return { act: 'last' };
  const bare = program ? text.replace(NAMED.find(([k]) => k === program)[1], '').replace(/ {2,}/g, ' ').trim() : text;
  if (LAST.some((re) => re.test(bare))) return { act: 'last', program };
  for (const re of ABOUT) {
    const m = re.exec(bare);
    if (m) return { act: 'about', words: m[1].trim(), program };
  }
  return null;
});
module.exports = { understand };
