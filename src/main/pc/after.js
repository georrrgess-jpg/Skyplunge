'use strict';
// Shutting down, restarting, sleep and signing out while Bob is still at something for them. A film that is being made is gone
// when the computer goes off, and nobody thinks of it in the evening. So the question names it, with the time that it still takes
// where that is known, and "when it's finished" is an answer: then the computer goes off by itself after that, without asking an
// empty room. Whoever says "now" gets that at once.
const quoted = (j) => `“${String(j.title || j.text || 'that job').slice(0, 44)}”`;
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const some = (list) => (list.length > 3 ? `${quoted(list[0])}, ${quoted(list[1])} and ${list.length - 2} more` : and(list.map(quoted)));

const DOES = { off: 'shut down', restart: 'restart', sleep: 'put the computer to sleep', leave: 'sign you out' };
const ORDERS = { off: 'Shut down the computer', restart: 'Restart the computer', sleep: 'Put the computer to sleep', leave: 'Sign out of Windows' };

/** What is under way or in line for them by now. What they have paused, or what waits for them, holds nothing up. */
function underWay(jobs) {
  if (!jobs) return [];
  const mine = jobs.submitting?.(), seen = jobs.current?.source;
  return [...(jobs.asides || []), ...(jobs.queue || [])].filter((j) => !j.own && !j.goal && !j.ended && !j.paused && !j.parked && !j.powers && j !== mine && j !== seen && j !== jobs.current);
}

/** @param left how long they still take, in words, or '' */
function question(kind, list, left = '', usual = '') {
  const many = list.length > 1, rest = left ? ` and ${many ? 'need' : 'needs'} ${left} more` : '';
  const then = kind === 'sleep' ? `${many ? 'They stand' : 'It stands'} still meanwhile.` : `${many ? 'They are' : 'It is'} cut off by that.`;
  return `${ORDERS[kind]} now? ${some(list)} ${many ? 'are' : 'is'} still under way${rest}. ${then} Say yes for now, or “when ${many ? 'they’re' : 'it’s'} finished”.${kind === 'sleep' ? '' : usual}`;
}
const whenOver = (kind, list, usual = '') => `${ORDERS[kind]} as soon as ${some(list)} ${list.length > 1 ? 'are' : 'is'} finished?${kind === 'sleep' ? '' : usual}`;

const plain = (t) => String(t).trim().toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '');
const HI = "(?:(?:yes|yeah|yep|ok(?:ay)?|sure|no|nope|nah|not yet|not now|please|but|and|well|oh|bob|wait|only|just|then|do it|do that|later|(?:shut|turn|switch|power) (?:it |the (?:computer|pc) )?(?:down|off)(?: the (?:computer|pc))?|restart(?: it)?|(?:let'?s )?(?:do|make) it)[, .!]+)*";
const AFTER = new RegExp(`^${HI}(?:(?:when|once|after|as soon as|not (?:before|until)|wait (?:for|until|till)|until)\\b.*\\b(?:done|finished|ready|over|through|complete|there|that|it|them|end(?:s|ed)?|finish(?:es)?)|(?:after(?:wards|ward)|after that|when (?:it|that|they|everything)(?:'s| is|'re| are)?)|(?:let|allow) (?:it|them|that|the [\\w -]+) (?:to )?(?:finish|end|run)(?: first)?|(?:finish|end) (?:it|that|them|the [\\w -]+)(?: first)?|wait for (?:it|that|them|the [\\w -]+))$`, 'i');
const NOW = new RegExp(`^${HI}(?:(?:i (?:said|mean|want it) )?(?:right |straight )?(?:now|away|at once|immediately)|anyway|go ahead|never ?mind (?:it|that|them|the [\\w -]+)|(?:it|that|they|the [\\w -]+) (?:doesn't|don't|does not|do not) matter)(?: (?:anyway|please|now))?$`, 'i');
/** @returns 'after' | 'now' | null for anything else */
function reply(text) {
  if (/\?\s*$/.test(text)) return null; // "when is it finished?" asks
  const t = plain(text);
  return NOW.test(t) ? 'now' : AFTER.test(t) ? 'after' : null;
}

module.exports = { underWay, question, whenOver, reply, some, ORDERS, DOES };
