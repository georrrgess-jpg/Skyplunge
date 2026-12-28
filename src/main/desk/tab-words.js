'use strict';
// What is said about certain tabs: "close the tab with the invoice", "close all YouTube tabs", "undo that" after it.
// "This tab", "the YouTube tab" and "the other tabs" are understood in ../phrases.js and phrases.js.
const { straight } = require('../language');

const CLOSE = '(?:close(?: down| up| out)?|shut(?: down)?|kill|get rid of|exit|x out(?: of)?)';
const OPENING = /^(?:(?:hey |ok |okay )?bob[, ]+)?(?:(?:please|now|and|then|just|can you|could you|would you|will you|go ahead and|i(?:'d| would) like you to|i want you to|i need you to)[, ]+)*/i;
const KIND = '(?:(?:browser|chrome|edge|firefox|brave|opera|vivaldi|open) )?';
const ABOUT = "(?:about|with|on|for|where i(?:'m| was| am| have)?|that (?:says|has|shows|is about|had|was about|talks about|is on|reads)|regarding|of|from|called|named|titled|containing|showing|i (?:had|have) (?:open )?(?:about|on|for|with))";
const ONE = new RegExp(`^${CLOSE} (?:the|my|that) ${KIND}tab ${ABOUT} (.+)$`, 'i');
const MANY = [
  new RegExp(`^${CLOSE} (?:all|every|each)(?: single)?(?: one)?(?: of)?(?: the| my| these| those)?(?: open)? (.+?) tabs?$`, 'i'),
  new RegExp(`^${CLOSE} (?:all(?: of)?|every|each|any)(?: single)?(?: the| my| those)? ${KIND}tabs? ${ABOUT} (.+)$`, 'i'),
  new RegExp(`^${CLOSE} (?:the|my|those) ${KIND}tabs ${ABOUT} (.+)$`, 'i'),
  new RegExp(`^${CLOSE} (?:the |my |those )(?:open )?(.+?) tabs$`, 'i'),
];
// Places and numbers in the strip, and words that stand for no page.
const NOT = /^(?:(?:the|my|of|other|others|rest|remaining|open|these|those|this|that|new|empty|blank|old|unused|duplicate\w*|double\w*|repeated|identical|extra|same|incognito|private|pinned|unpinned|browser|chrome|edge|firefox|brave|opera|vivaldi|background|inactive|two|three|four|five|six|\d+|last|first|next|previous|left|right|second|third)(?: |$))+(?:\w+ )?$/i;
const MORE = /\b(?:and|then|but|except|if|when|unless|after|before|instead|not)\b|[,;:]/i;
const SIDE = /^(?:the |my )?(?:far )?(?:left|right|side|top|end)$/i;

/** @returns { name, all } for a wish to close tabs of a certain name, or null. `name` has nothing but what they called it */
function closing(text) {
  const t = straight(text).replace(/[.!?…\s]+$/, '').replace(OPENING, '').replace(/ (?:please|now|for me|thanks|thank you)$/i, '').trim();
  let all = false, name = ONE.exec(t)?.[1];
  if (!name) for (const re of MANY) if ((name = re.exec(t)?.[1])) {
    all = true;
    break;
  }
  if (!name) return null;
  const bare = name.replace(/ (?:open|in it|on it|again|up)$/i, '').replace(/^(?:the|my|a|an|that|some) /i, '').replace(/^["“'‘]|["”'’]$/g, '').trim();
  if (!bare || bare.length > 60 || NOT.test(bare) || SIDE.test(bare) || (!/^["“'‘]/.test(name) && MORE.test(bare))) return null;
  return { name: bare, all };
}

/** "Undo that", right after a tab was closed. */
const BACK = /^(?:(?:no|oops|wait|sorry|oh no)[, ]+)*(?:please )?(?:undo (?:that|it|this|closing (?:that|it|them))|(?:bring|get|put) (?:it|that|them|those|all of (?:it|them)) back(?: up)?|(?:reopen|restore|recover) (?:it|that|them|those|all of them)|open (?:it|that|them) (?:back up|again)|(?:i )?(?:didn'?t mean|did not mean) (?:to close )?that(?: one)?|not that one|(?:that was )?the wrong (?:one|tab)|you closed the wrong (?:one|tab))(?: please| again)?$/i;
const takesBack = (text) => BACK.test(straight(text).replace(/[.!?…\s]+$/, '').replace(/^(?:hey )?bob[, ]+/i, '').trim());

module.exports = { closing, takesBack };
