'use strict';
// "Turn off wifi and bluetooth", "close Spotify and Discord", "open Excel, Word and Chrome": one verb for several things.
// Each thing gets the verb, and only when somebody here knows every one of them are they done, one after the other.
const { straight } = require('../language');
const { unwrapped } = require('../plainer');

const MOST = 6;
const HEADS = [
  { re: /^(?:turn|switch|shut) (on|off) (?:both |all )?(.+)$/i, say: (m, x) => `turn ${m[1].toLowerCase()} ${x}`, what: 2 },
  { re: /^(?:turn|switch|shut) (?:both |all )?(.+) (on|off)$/i, say: (m, x) => `turn ${m[2].toLowerCase()} ${x}`, what: 1 },
  { re: /^(enable|disable|mute|unmute) (?:both |all )?(.+)$/i, say: (m, x) => `${/^(?:en|dis)able/i.test(m[1]) ? `turn ${/^en/i.test(m[1]) ? 'on' : 'off'}` : m[1].toLowerCase()} ${x}`, what: 2 },
  { re: /^(open|launch|start|close|quit|exit|shut|minimi[sz]e|maximi[sz]e|hide|restore)(?: up| down)? (?:both |all )?(.+)$/i, say: (m, x) => `${{ launch: 'open', start: 'open', quit: 'close', exit: 'close', shut: 'close', hide: 'minimize' }[m[1].toLowerCase()] || m[1].toLowerCase()} ${x}`, what: 2, names: true },
];
const APART = /\s*(?:,\s*(?:and|&|plus|then)?|\s(?:and(?: also)?|&|plus|as well as)\s)\s*/i;
// A verb, or a word that says more about the thing: then it is no list of names.
const MORE = /^(?:it|this|that|them|these|those|everything|all|one|both|then|the rest|the other)$|\b(?:open|close|play|find|search|write|send|type|make|put|set|turn|show|tell|go|then|for|with|from|about|called|named|if|when|until|because|but|not|except)\b/i;
const short = (s) => s.trim().replace(/^(?:my|the|also) /i, '');

/**
 * @param named(name) whether that is a program, a window or a page as it stands
 * @returns the requests of their own, or null. Whether each is understood is for who asked
 */
function shared(text, named = () => false) {
  const t = unwrapped(straight(text)).replace(/[.!?\s]+$/, '');
  if (t.length > 120) return null;
  for (const head of HEADS) {
    const m = head.re.exec(t);
    if (!m) continue;
    let things = m[head.what].split(APART).map(short).filter(Boolean);
    // Said quickly there is no comma: "open Excel Word and Chrome". Every word has to be a name then.
    if (head.names && things.length < MOST) things = things.flatMap((x) => (named(x) ? [x] : apart(x, named) || [x]));
    if (things.length < 2 || things.length > MOST || things.some((x) => x.split(' ').length > 4 || MORE.test(x)) || new Set(things.map((x) => x.toLowerCase())).size < things.length) continue;
    if (head.names && !things.every((x) => named(x))) continue;
    return things.map((x) => head.say(m, x));
  }
  return null;
}
/** "Excel Word": the names in it, the longest first, or null when a word is left over. */
function apart(s, named) {
  const words = s.split(' ');
  if (words.length < 2 || words.length > 6) return null;
  const out = [];
  for (let i = 0; i < words.length; ) {
    let n = Math.min(3, words.length - i);
    while (n && !named(words.slice(i, i + n).join(' '))) n--;
    if (!n) return null;
    out.push(words.slice(i, (i += n)).join(' '));
  }
  return out.length > 1 ? out : null;
}

// What cuts the way for the others comes last: without the internet nothing is looked up, and behind the lock nobody sees it.
const LAST = [/^(?:(?:turn|switch) off|disable) (?:my |the )?(?:wi-?fi|internet|network)\b|\bwi-?fi off$|^(?:turn|switch) on (?:airplane|aeroplane|flight) mode/i, /^turn off (?:my |the )?(?:screen|monitor|display)s?\b/i, /^lock\b/i];
/** @param text the whole sentence. "And then" is an order already, and "it" hangs on what stands before it */
function inOrder(parts, text) {
  if (/\bthen\b|\b(?:first|before|after)\b/i.test(text) || parts.some((p) => /\b(?:it|that|them|there)\b/i.test(p))) return parts;
  const place = (p) => LAST.findIndex((r) => r.test(p.trim()));
  return parts.map((p, i) => [p, place(p), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([p]) => p);
}

module.exports = { shared, inOrder };
