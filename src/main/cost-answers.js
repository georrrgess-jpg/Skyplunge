'use strict';
// Questions about what he cost that need his books: for one kind of thing, for yesterday, against the time before, and
// which way he works now. Shopping, OpenAI's own bill and the everyday "what did that cost?" (parts/spending.js) are
// left alone.
const CATEGORY = {
  'model requests': 'think', 'screen requests': 'think', thinking: 'think', 'spoken replies': 'speak', voice: 'speak', speaking: 'speak', talking: 'speak',
  'natural conversation': 'call', transcription: 'listen', listening: 'listen', 'image generation': 'picture', pictures: 'picture',
  'web search': 'search', 'web searches': 'search', searches: 'search',
};
const LABEL = { think: 'thinking and looking at the screen', speak: 'speaking', listen: 'listening', call: 'natural conversation', search: 'searching the web', picture: 'pictures' };
const NAME = { best: 'Best', balanced: 'Balanced', cheapest: 'Cheapest' };
const SPAN = { today: 'today', yesterday: 'yesterday', 'this week': 'week', 'the last seven days': 'week', 'this month': 'month' };
const WHEN = { today: 'today', yesterday: 'yesterday', week: 'in the last seven days', month: 'this month' };
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A small sum the way one says it. */
function cents(usd) {
  const c = usd * 100;
  if (!(c > 0)) return 'nothing';
  if (c < 0.1) return 'less than a tenth of a cent';
  if (c < 99.5) {
    const n = Number(c < 9.95 ? c.toFixed(1) : c.toFixed(0));
    return `${n} cent${n === 1 ? '' : 's'}`;
  }
  return `$${usd.toFixed(2)}`;
}

const about = (usd) => (usd < 0.001 ? upper(cents(usd)) : `About ${cents(usd)}`);

function question(words) {
  const t = words.toLowerCase();
  if (/^(?:is (?:the )?session saver (?:still )?(?:active|enabled|(?:turned )?(?:on|off))|session saver status|are you (?:still )?(?:(?:working|going) )?(?:the )?cheap(?:est|ly)?(?: way)?(?: (?:today|now))?|(?:which|what) way do you work(?: (?:today|now))?)$/.test(t)) return { status: true };
  if (/^what(?:'s| is) (?:my|the) (?:remaining )?(?:bob )?session budget$/.test(t)) return { budget: true };
  if (/^how much (?:of (?:my |the )?(?:bob )?session budget (?:is|do i have) left|(?:is|do i have) left (?:in|of) (?:my |the )?(?:bob )?session budget|(?:may|can) you still spend)$/.test(t)) return { budget: true };
  if (/^(?:how much|what) did (?:bob (?:cost(?: me)?|spend)|you cost me|you spend on openai) yesterday$/.test(t)) return { span: 'yesterday' };
  const compare = /^compare (?:bob'?s|your) (?:api )?(?:costs?|spending) (today|this week|this month|the last seven days)$/.exec(t);
  if (compare) return { span: SPAN[compare[1]], compare: true };
  const by = /^(?:how much|what) (?:did (?:bob|you) spend|have you spent|has bob spent) on ([a-z ]+?)(?: (today|yesterday|this week|this month|the last seven days))?$/.exec(t);
  if (by && Object.hasOwn(CATEGORY, by[1])) return { kind: CATEGORY[by[1]], span: SPAN[by[2]] || 'today' };
}

function answer(q, { awake, level, usual, today, easy, periods, limit, left }) {
  if (q.budget) {
    if (!Number.isFinite(limit)) return 'I can’t find the limit just now. It stands on the Cost page.';
    if (!awake || !Number.isFinite(left)) return `I ask you before I spend more than ${cents(limit)} in one go.`;
    return left > 0 ? `About ${cents(left)} of ${cents(limit)} are left. Then I ask you.` : `The ${cents(limit)} are used up. I ask you before I spend more.`;
  }
  if (q.status) {
    const now = today ? `${NAME[level]} until midnight, then ${NAME[usual]} again.` : `${NAME[level]}.`;
    return easy && level !== 'cheapest' ? `The cheapest way until midnight, as today has passed your limit for a day. Usually ${NAME[usual]}.` : now;
  }
  const { kind, span } = q, when = WHEN[span];
  const total = span === 'week' ? periods.days.reduce((sum, d) => sum + d.usd, 0) : span === 'yesterday' ? periods.prior.today.usd : periods[span];
  if (kind) {
    const rows = span === 'yesterday' ? periods.prior.today.rows : periods.categories[span], part = rows.find((r) => r.kind === kind)?.usd || 0;
    if (rows.some((r) => r.kind === 'other')) return part ? `At least ${cents(part)} for ${LABEL[kind]} ${when}. For some of the money I didn’t note what it was for.` : `I don’t know for ${LABEL[kind]}: for some of the money ${when} I didn’t note what it was for.`;
    if (!part) return `Nothing for ${LABEL[kind]} ${when}.`;
    return `${about(part)} for ${LABEL[kind]} ${when}${total > part + 1e-9 ? `, of ${cents(total)} in all` : ''}.`;
  }
  const now = total ? `${about(total)} ${when}` : `Nothing ${when}`;
  if (!q.compare) return `${now}.`;
  const prior = periods.prior[span], before = { today: 'yesterday', week: 'in the seven days before', month: `last month up to the ${Number(prior.through.slice(-2))}.`.replace(/\.$/, '') }[span];
  const change = prior.driver;
  return `${now}, ${prior.usd ? cents(prior.usd) : 'nothing'} ${before}.${change ? ` ${upper(LABEL[change.kind])} cost ${cents(Math.abs(change.delta))} ${change.delta > 0 ? 'more' : 'less'}.` : ''}`;
}
module.exports = { question, answer, cents, LABEL, NAME };
