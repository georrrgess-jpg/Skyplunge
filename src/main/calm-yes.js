'use strict';
// Where money goes out, a yes has to be a calm one. "Yes yes yes, do it!" is what an excited child calls across the room, and it is no
// answer to what something costs. Then he asks once more and names the sum. A plain yes counts as ever, and so does a click.
const { sums, MONEY } = require('./stakes');
const { bareOf } = require('./steps/goes-out');

const PAYS = /\b(?:buy|purchase|pay|order|book|reserve|rent|hire|subscribe|donate|transfer|bid|check ?out|upgrade|renew|top up|kaufen|bestellen|bezahlen|überweisen|buchen|acheter|payer|commander|réserver|comprar|pagar|reservar|acquista|paga|ordina|prenota|kopen|betalen|boeken)\b/iu;
// "Cancel the order?" and "Delete “Book club”?" cost nothing, whatever words are in their names.
const SPENDS_NOT = /^(?:click|press|tap)? ?[“"]?(?:cancel|delete|remove|erase|close|uninstall|decline|archive|move|rename|replace|permanently delete|discard|print|open)\b/i;
// In a question of his own such a word may be a thing: "Reply to Dana about the book?"
const ASKED = new RegExp(`(?:^|[,;] |\\b(?:and|then|to|i|me|we|now) )(?:${PAYS.source.replace(/^\\b|\\b$/g, '')})\\b`, 'iu'), BUTTON = /^(?:click|press|tap) [“"]/i;
const named = (question) => { const q = String(question || ''), m = /^(?:Click|Press|Tap) [“"]([^”"]*)[”"]/i.exec(q); return m ? m[1] : q.replace(/[“"][^”"]*[”"]/g, ' ').split(/(?<=\?)\s/)[0]; };
/** Whether money goes out with a yes to this. */
const paying = (asked) => {
  const q = bareOf(asked).trim();
  return !SPENDS_NOT.test(q) && ((BUTTON.test(q) ? PAYS : ASKED).test(named(q)) || MONEY.test(q));
};

/** A yes that is said again and again, or shouted. */
function excited(text) {
  const t = String(text || ''), words = t.toLowerCase().match(/[\p{L}']+/gu) || [];
  const again = words.some((w, i) => words.indexOf(w) !== i && !/^(?:it|that|the|for|to|a|you|i)$/.test(w));
  const calls = (t.match(/!/g) || []).length; // "Yes! Buy it!" still says what it is for
  return again || calls > 2 || /!!/.test(t) || (calls > 1 && !/\b(?:buy|order|book|pay|send|purchase)\b/i.test(t)) || (/\p{Lu}{3}/u.test(t) && !/\p{Ll}/u.test(t));
}

const VERBS = [[/\bbuy|purchase|kauf|achet|compra|acquist|kopen/i, 'buy it'], [/\border|check ?out|bestell|command|ordin/i, 'order it'], [/\bbook|reserv|buch|prenot|boek/i, 'book it'], [/\bpay|zahl|pagar|paga|payer|betal/i, 'pay it']];
/** The question once more, short and with the sum in it. @returns { text, voice }: aloud without a yes of his own, which the microphone would hear */
function onceMore(question) {
  const q = bareOf(question), said = VERBS.find(([re]) => re.test(named(q)))?.[1] || 'do it';
  const all = q.match(new RegExp(MONEY, 'gu')) || [], total = /\bIt is ([^?]*?)(?:, and not\b|\.(?: |$))/.exec(q)?.[1], sum = (total && MONEY.exec(total)?.[0]) || (sums(q).length === 1 || all.length === 1 ? all[0] : '');
  const voice = sum ? `That is ${sum.trim().replace(/[.,]$/, '')}. Shall I ${said}?` : `That costs money. Shall I really ${said}?`;
  return { text: `${voice} Say yes, ${said}.`, voice };
}

module.exports = { paying, excited, onceMore };
