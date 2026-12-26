'use strict';
// "What did you do yesterday?", "What did I ask you to do this morning?": told from his own history, which is on
// this PC. A model that has not seen it could only guess.
const { straight } = require('../language');

const DAY = 864e5;
const at = (day, hour = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).getTime();
const WHENS = {
  'this morning': ['This morning', (d) => [at(d), at(d, 12)]],
  'this afternoon': ['This afternoon', (d) => [at(d, 12), at(d, 18)]],
  'this evening': ['This evening', (d) => [at(d, 17), Infinity]],
  today: ['Today', (d) => [at(d), Infinity]],
  'last night': ['Last night', (d) => [at(new Date(at(d) - DAY / 2), 18), at(d, 5)]],
  yesterday: ['Yesterday', (d) => [at(new Date(at(d) - DAY / 2)), at(d)]],
  'this week': ['This week', (d) => [at(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))), Infinity]],
};
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The last day of that name, today not counted: his history knows none that is still to come. */
for (const [n, name] of DAYS.entries()) WHENS[name] = [`On ${name[0].toUpperCase()}${name.slice(1)}`, (d) => { const back = (d.getDay() - n + 7) % 7 || 7; const day = (k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - k); return [at(day(back)), at(day(back - 1))]; }];
WHENS['last week'] = ['Last week', (d) => { const monday = (k) => at(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7) - k)); return [monday(7), monday(0)]; }];
const WHEN = `(?: so far)?(?: on| last)? (${Object.keys(WHENS).join('|')})(?: so far)?`;
const ASKED = [
  `(?:(?:show|tell) me |remind me )?what (?:all )?(?:did you|have you|you(?:'ve)?)(?: all)? (?:do|did|done|get done|finish|finished|change|changed|work on|worked on)(?: for me)?${WHEN}`,
  `what (?:else |all )?did we (?:do|get done|work on|finish)(?: together)?${WHEN}`,
  `(?:(?:show|tell) me )?what (?:else )?(?:were you|have you been|did you)(?: all)?(?: (?:doing|working on|up to|busy with|do|work on))?(?: for me)?${WHEN}`,
  `(?:(?:show|tell) me )?what (?:all )?(?:have you|did you|you(?:'ve)?) (?:got|gotten|get|managed to get|been able to get) (?:done|finished)(?: for me)?${WHEN}`,
  `(?:tell me )?what (?:did i|have i|i)(?: all)? (?:ask|asked|tell|told|have|had|get|got) you(?: (?:to )?(?:do|for))?(?: for me)?${WHEN}`,
  `(?:did you|have you) (?:do|done|get|gotten|finish|finished) (?:any ?thing|something|much|a lot)(?: done)?(?: for me)?${WHEN}`,
  `(?:what|which) (?:jobs|tasks|things) (?:did you|have you) (?:do|done|finish|finished)(?: for me)?${WHEN}`,
].map((s) => new RegExp(`^(?:(?:hey|hi|ok|okay|so|and|bob|uh+|um+|wait|well|yo)[\\s,]+)*(?:${s})(?:[\\s,]+(?:bob|please))*$`, 'i'));

/** @returns { name: 'Yesterday', from, to } or null when it is about something else */
function lately(text, now = Date.now()) {
  const t = straight(text).replace(/[.!?…\s]+$/, '').trim();
  const word = t.length < 90 && ASKED.map((re) => re.exec(t)?.[1]).find(Boolean);
  if (!word) return null;
  const [name, span] = WHENS[word.toLowerCase()], [from, to] = span(new Date(now));
  return { name, from, to };
}

const MOST = 4;
const ENDS = { stopped: 'stopped', cut: 'stopped', failed: 'did not work' };
/** @param jobs of the journal, the newest first or last: { at, text, outcome, cut, undone } */
function tale({ name, from, to }, jobs) {
  const seen = new Set();
  const those = jobs.filter((j) => j.at >= from && j.at < to && j.text).sort((a, b) => a.at - b.at)
    .filter((j) => !seen.has(j.text.toLowerCase()) && seen.add(j.text.toLowerCase()));
  if (!those.length) return `${name}: no jobs${/^(?:Yesterday|Last|On)/.test(name) ? '' : ' so far'}. Small things such as opening a program or answering a question are not in my history.`;
  const one = (j) => {
    const text = j.text.replace(/\s+/g, ' ').replace(/[.!?\s]+$/, ''), end = j.undone ? 'taken back' : ENDS[j.cut ? 'cut' : j.outcome];
    return `“${text.length > 60 ? `${text.slice(0, 60).replace(/\s+\S*$/, '')}…` : text}”${end ? ` (${end})` : ''}`;
  };
  const shown = those.slice(0, those.length === MOST + 1 ? MOST + 1 : MOST).map(one), more = those.length - shown.length;
  if (more) shown.push(`${more} more`);
  return `${name} you had me do ${those.length === 1 ? 'one thing' : `${those.length} things`}: ${shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0]}.`;
}

module.exports = { lately, tale };
