'use strict';
// Narrow follow-ups to Cost coach. Do not claim a shopping question, a
// provider invoice, or the ordinary "what did that cost?" handled by spending.
const CATEGORY = {
  'model requests':'think', 'screen requests':'think', 'spoken replies':'speak', voice:'speak',
  'natural conversation':'call', transcription:'listen', 'image generation':'picture',
  'web search':'search', 'web searches':'search', searches:'search',
};
const LABEL = {
  think:'Model and screen requests', speak:'Spoken replies', listen:'Transcription',
  call:'Natural conversation', search:'Web search', picture:'Image generation',
};
const SPAN = { today:'today', yesterday:'yesterday', 'this week':'week', 'the last seven days':'week', 'this month':'month' };
const WHEN = { today:'Today', yesterday:'Yesterday', week:'Last seven days', month:'This month' };
const usd = (n) => n > 0 && n < 0.0005 ? 'less than $0.001' : '$' + n.toFixed(n > 0 && n < 0.1 ? 3 : 2);

function question(words) {
  const t = words.toLowerCase();
  if (/^(?:is (?:the )?session saver (?:still )?(?:active|enabled|(?:turned )?(?:on|off))|session saver status)$/.test(t)) return { status:true };
  if (/^what(?:'s| is) (?:my|the) (?:remaining )?(?:bob )?session budget$/.test(t)) return { budget:true };
  if (/^how much (?:of (?:my |the )?(?:bob )?session budget (?:is|do i have) left|(?:is|do i have) left (?:in|of) (?:my |the )?(?:bob )?session budget)$/.test(t)) return { budget:true };
  if (/^(?:how much|what) did (?:bob (?:cost(?: me)?|spend)|you cost me|you spend on openai) yesterday$/.test(t)) return { span:'yesterday' };
  const compare = /^compare (?:bob'?s|your) (?:api )?(?:costs?|spending) (today|this week|this month|the last seven days)$/.exec(t);
  if (compare) return { span:SPAN[compare[1]], compare:true };
  const by = /^(?:how much|what) (?:did (?:bob|you) spend|have you spent|has bob spent) on ([a-z ]+?)(?: (today|yesterday|this week|this month|the last seven days))?$/.exec(t);
  if (by && Object.hasOwn(CATEGORY, by[1])) return { kind:CATEGORY[by[1]], span:SPAN[by[2]] || 'today' };
}

function answer(q, { awake, sessionSaver, easy, periods, limit, left }) {
  if (q.budget) {
    if (!Number.isFinite(limit)) return 'The session limit is unavailable.';
    if (!awake) return 'Next session · ' + usd(limit) + ' spending limit.';
    if (!Number.isFinite(left)) return 'This session · ' + usd(limit) + ' spending limit.';
    return left > 0 ? 'This session · about ' + usd(left) + ' left of ' + usd(limit) + '.' : 'The session has reached its ' + usd(limit) + ' spending limit.';
  }
  if (q.status) {
    const state = !sessionSaver ? 'off' : awake ? 'on until Bob rests' : 'on for the next session';
    return 'Session Saver is ' + state + '.' + (easy ? ' Daily Saver is active.' : '');
  }
  const { kind, span } = q, when = WHEN[span];
  const total = span === 'week' ? periods.days.reduce((sum, d) => sum + d.usd, 0) :
    span === 'yesterday' ? periods.prior.today.usd : periods[span];
  if (kind) {
    const rows = span === 'yesterday' ? periods.prior.today.rows : periods.categories[span];
    const part = rows.find((r) => r.kind === kind)?.usd || 0;
    if (rows.some((r) => r.kind === 'other')) return when + ' · ' + LABEL[kind] + ' · ' + (part ? 'at least ' + usd(part) : 'amount unknown') + '. Some charges lack details.';
    if (!part) return when + ' · No ' + LABEL[kind].toLowerCase() + ' charges recorded on this PC.';
    return when + ' · ' + LABEL[kind] + ' · estimated ' + usd(part) + (total > part ? ' of ' + usd(total) : '') + '.';
  }
  const current = when + ' · ' + (total ? 'estimated ' + usd(total) : 'no charges recorded on this PC') + '.';
  if (!q.compare) return current;
  const prior = periods.prior[span];
  const before = { today:'Yesterday', week:'Previous seven days', month:'Last month through day ' + Number(prior.through.slice(-2)) }[span];
  const previous = before + ' · ' + (prior.usd ? usd(prior.usd) : 'no charges recorded') + '.';
  const change = prior.driver;
  return current + ' ' + previous + (change ? ' ' + LABEL[change.kind] + (change.delta > 0 ? ' rose by ' : ' fell by ') + usd(Math.abs(change.delta)) + '.' : '');
}
module.exports = { question, answer };
