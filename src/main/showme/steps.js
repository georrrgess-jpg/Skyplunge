'use strict';
// The lines of a guide that is shown on the screen, and what people say while it waits for them.
//   explain click Insert | Einfügen: Open the Insert menu
//   explain right 640 300 80 24: Right-click the total      (a place of the screenshot, where there is no name)
//   explain type Name = Budget 2026: Give it a name
//   explain press ctrl+s: Save it
//   explain look Status bar: The word count is down here
const { tourPhrase } = require('../drawing/tour');

const LINE = /^(click|double|right|type|press|look)\s+(\S[^]*?)\s*:(?:\s+([^]*))?$/;
const PLACE = /^\(?(\d{1,5}(?:\.\d+)?(?:\s*,\s*|\s+)){1,3}\d{1,5}(?:\.\d+)?\)?$/;
const KEY = /^(?:[a-z0-9]|[`\-=[\]\\;',./]|f\d{1,2}|ctrl|alt|shift|win|enter|tab|esc|space|backspace|delete|insert|home|end|page ?up|page ?down|up|down|left|right|printscreen|plus)$/;
const SAME = { control: 'ctrl', cmd: 'ctrl', return: 'enter', escape: 'esc', del: 'delete', pgup: 'pageup', pgdn: 'pagedown', 'page up': 'pageup', 'page down': 'pagedown', windows: 'win', spacebar: 'space' };

const bare = (s) => s.trim().replace(/^["“]|["”]$/g, '').trim();
const namesOf = (s) => s.split(/\s+\|\s+/).map(bare).filter(Boolean);

/**
 * One step, or null when this is the title of an explanation, such as "Type 2 diabetes: what it is".
 * @param rest what follows "explain"
 * @returns { act, names, place, text, keys, words } with only what there is
 */
function stepOf(rest) {
  const m = LINE.exec(String(rest).trim().replace(/^Click\b/, 'click'));
  if (!m) return null;
  const [, act, about, words = ''] = m, step = { act, words: words.trim() };
  if (act === 'press') {
    const keys = about.toLowerCase().split(/\s*\+\s*/).map((k) => SAME[k] || k);
    return keys.length < 5 && keys.every((k) => KEY.test(k)) ? { ...step, keys } : null;
  }
  let target = about;
  if (act === 'type') {
    const at = /^(?:(\S[^]*?)\s+)?=\s*(\S[^]*)$/.exec(about);
    if (!at) return null;
    Object.assign(step, { text: bare(at[2]) });
    target = at[1] || '';
  }
  if (PLACE.test(target)) return { ...step, place: target.match(/\d+(?:\.\d+)?/g).map(Number) };
  return { ...step, names: namesOf(target) };
}

/** How many steps are to come after the running line, or -1 while that cannot be told: only `done` at the end says that this is all. */
function toCome(lines) {
  let n = 0;
  for (const l of lines) {
    if (/^\s*done\b/.test(l)) return n;
    const m = /^\s*explain\s+([^]*)$/.exec(l);
    if (m && stepOf(m[1])) n++;
  }
  return -1;
}

const LEAVES_IT = /^(?:(?:just )?(?:you )?do (?:it|that|this(?: (?:one|step|bit|part))?|that (?:one|step|bit|part))(?: for me| yourself| instead)?|you (?:click|press|type|open) (?:it|that|this)|(?:click|press|type) (?:it|that|this) for me)$/;
// The microphone often leaves the apostrophe out or writes the words whole, so both are taken.
const LOST = /^(?:where(?: is (?:it|that|this))?|where's (?:it|that)|which one|i (?:can't|cant|cannot|can not|don't|dont|do not) (?:find|see) (?:it|that)|show me(?: again)?|what was that|what do i (?:do|click|press)(?: now)?)$/;
const DID = /^(?:(?:all |i'm |im |i am |it's |it is |that's |that is )?(?:done|finished)|did it|i did(?: it| that)?|i(?:'ve| have) (?:done|clicked|pressed|typed) (?:it|that)|i (?:clicked|pressed|typed) (?:it|that)|got it|okay done|clicked(?: it)?|and now|what now|now what|what(?:'s|s| is)? next|then|and then|move on|(?:just )?skip (?:it|this|that)(?: one)?|(?:the )?next one)$/;

/** @returns 'next' 'back' 'again' 'yours' 'wait', or '' when it means something else */
function guidePhrase(text) {
  const t = String(text).toLowerCase().replace(/’/g, "'").replace(/[.!?,]+/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) (?=you )|please |now (?=do )|and (?=do )|ok(?:ay)? )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|bob))+$/, '');
  if (LEAVES_IT.test(t)) return 'yours';
  if (LOST.test(t)) return 'again';
  if (DID.test(t)) return 'next';
  return { play: 'next', next: 'next', back: 'back', again: 'again', pause: 'wait' }[tourPhrase(text)?.act] || '';
}

module.exports = { stepOf, toCome, guidePhrase };
