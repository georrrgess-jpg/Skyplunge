'use strict';
// Where the bar stands along the top edge: in the middle, or where it was moved to so that it covers nothing.
const SNAP = 26; // so near to the middle, the middle is meant
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** @param at 0 far left, 0.5 the middle, 1 far right, the same on every monitor @returns the window's bounds, never larger than the screen */
function barBounds(screen, size, at = 0.5) {
  const width = Math.min(size.width, screen.width), height = Math.min(size.height, screen.height);
  const share = Number.isFinite(at) ? clamp(at, 0, 1) : 0.5;
  return { x: Math.round(screen.x + (screen.width - width) * share), y: screen.y, width, height };
}

/** The other way round, from where the window was let go. */
function barShare(screen, { x, width }) {
  const room = screen.width - width;
  return room < 1 || Math.abs(x - screen.x - room / 2) <= SNAP ? 0.5 : clamp((x - screen.x) / room, 0, 1);
}

const BAR = '(?:yourself|your(?:self)? bar|(?:the|your) bar|bob)', SIDE = '(left|right|middle|cent(?:er|re))';
const TO = new RegExp(`^(?:please )?(?:move|go|slide|shift|put)(?: ${BAR})?(?: over| back)? (?:to|in|into) the ${SIDE}(?: (?:side|corner|edge))?(?: of (?:the|my) screen)?(?: please)?[.!]?$`, 'i');
const AWAY = /^(?:please )?(?:(?:get|move|go)(?: yourself| your bar)? out of (?:the|my) way|you(?:['’]re| are) in (?:the|my) way|your bar is in (?:the|my) way)(?: please)?[.!]?$/i;
/** @returns where the bar is wanted, or null when it is not about that. "Go to the left" alone may be about anything, so it names the bar. */
function barWish(text, at) {
  const said = String(text).trim().replace(/^(?:hey )?bob,? (?=\S+ \S+)/i, '');
  if (AWAY.test(said)) return at > 0.5 ? 0 : 1;
  const m = TO.exec(said);
  return m && new RegExp(`\\b${BAR}\\b`, 'i').test(said) ? { left: 0, right: 1 }[m[1].toLowerCase()] ?? 0.5 : null;
}

module.exports = { barBounds, barShare, barWish };
