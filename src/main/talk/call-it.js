'use strict';
// "Call it Team lunch" gives a name. "Call it off", "call it a day", "call that number" and "rename this file to draft" do not, and a
// reminder or an event that was made a moment ago was called Off, Day and File for it. One rule for all that can be given a name.
const { straight } = require('../language');

/** What "call it ..." means as a turn of speech. */
const IDIOM = /^(?:(?:a|an) (?:day|night|draw|wrap|deal|tie|evening|career|job|win|loss|success|quits)|quits|done|even|square|good|evens|again|back|later|in|out|up|on|down|over|now|then|today|tomorrow|tonight|first|instead|myself|what (?:you|i|it|they|we)\b.*|whatever\b.*|anything\b.*|something\b.*|how\b.*|when\b.*|if\b.*|please|for me)$/i;
/** What stands on a screen or can be rung: "rename this file", "name that song". */
const THINGS = /^(?:(?:current|open|selected|last|new|first|second|other|same|whole) )?(?:files?|folders?|director(?:y|ies)|columns?|rows?|cells?|sheets?|worksheets?|tabs?|tables?|ranges?|charts?|layers?|groups?|documents?|docs?|papers?|pages?|slides?|decks?|presentations?|spreadsheets?|workbooks?|images?|pictures?|photos?|albums?|videos?|clips?|tracks?|songs?|playlists?|tunes?|films?|movies?|channels?|windows?|screens?|buttons?|objects?|shapes?|materials?|scenes?|projects?|branch(?:es)?|repos?|functions?|variables?|class(?:es)?|methods?|numbers?|person|people|guy|man|woman|one|place|restaurant|shop|company|contacts?|versions?|draft|email|message|link|bookmarks?|section|chapter|heading|title|field|property|key|device|printer|network|computer|pc|drive|disk|usb|stick|note|list|card|timer|alarm|reminder|event|meeting|appointment)\b/i;
const CALL = /^(?:(?:no|oh|wait|actually|please|ok(?:ay)?|and|then|just|so|well|sorry|can you|could you|let'?s|maybe)[\s,]+)*(call|name|rename|re-?title|title|label) (it|that|this|the (?:timer|reminder|alarm|event|meeting|appointment|note|list|task|goal)|(?:that|this) (?:timer|reminder|alarm|event|meeting|appointment|note|list|task|goal|one)) (?:(to|as|into) )?(.+?)(?:[\s,]+(?:instead|please|then|rather))*$/i;

/**
 * @returns null when the sentence gives no name to what is on hand, { off: true } for "call it off", or { title, loose }: loose when only
 *   "this" or "that" says what is meant, which may as well be what is in front of them
 */
function named(text) {
  const t = straight(String(text || '')).replace(/[.!?\s]+$/, '').trim(), m = CALL.exec(t);
  if (!m) return null;
  const [, verb, what, to, name] = m, bare = /^(?:that|this)$/i.test(what);
  if (/^call$/i.test(verb) && !to && /^off(?: (?:then|please|for (?:today|now|good)|after all|completely|entirely))?$/i.test(name)) return { off: true, loose: /^this$/i.test(what) };
  if (!to && IDIOM.test(name)) return null;
  if (bare && !to && THINGS.test(name)) return null; // "call that number", "rename this file to draft"
  if (/^rename$/i.test(verb) && !to && / (?:to|as|into) /i.test(name)) return null;
  return { title: name.replace(/^["“'](.*)["”']$/, '$1').trim(), loose: bare };
}

module.exports = { named };
