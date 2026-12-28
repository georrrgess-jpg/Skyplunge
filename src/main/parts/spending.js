'use strict';
// "How much did that cost?" is answered on this PC, from the books the agent
// keeps for each request. Asking the model would cost more than many a request.
const { aboutCost } = require('../facts');

const FRESH_MS = 10 * 60e3; // after this, "that" means something else

const THAT = '(?:that|it|this|the last|that last)(?: (?:one|job|request|question|answer))?';
const LAST = new RegExp(`^(?:(?:how much|what) did ${THAT}(?: just)? cost(?: me| you| us)?|how much (?:money )?did (?:you|we) (?:just )?(?:spend|use) on ${THAT})$`);
// These may as well be about something in a shop, and so may the ones above when there was talk of prices.
const MAYBE = new RegExp(`^(?:(?:how much|how expensive) was ${THAT}|what was the cost of ${THAT})$`);
const PRICES = /[$£€¥]|\b(?:dollars?|euros?|pounds?|bucks|prices?|cheap\w*|buy\w*|tickets?|flights?|shop\w*)\b/i;
const TOTAL = [
  /^how much (?:money )?(?:have|did) (?:i|we|you) (?:spent|spend|used|use|cost me|cost)(?: (?:so far|today|on you|on openai|this session|already|in total))*$/,
  /^(?:how much|what) (?:are|do) you (?:costing|cost)(?: me)?(?: so far| today)?$/,
  /^(?:what's|what is) (?:the|my) (?:bill|session cost|cost so far)(?: so far| today)?$/,
];

// "How much did you cost today?", over all the times he was awake, and what the money went on.
const OVER = /^(?:how much|what) (?:money )?(?:have|has|did|do|are|is) (?:i|we|you|bob|all this)(?: all)? (?:spent|spend|cost|costing)(?: me| us)?(?: on (?:you|bob|openai))?,?(?: so far)? (today|this week|this month)(?: so far)?$/;
const WHERE = /^(?:what (?:did|do|am|have) (?:i|we) (?:spend|spent|spending) (?:my |the |all that )?money on(?: (?:you|bob|openai))?|what do you (?:spend|use) (?:my|the) money (?:on|for)|where (?:does|did|is) (?:my|the|all (?:my|the|that)) money (?:go|going|gone))(?: (today|this week|this month))?$/;
const WENT = { think: 'thinking and looking at the screen', listen: 'hearing you', speak: 'talking to you', search: 'searching the web', picture: 'pictures', call: 'natural conversation' };

/** Small sums of money the way one says them. */
function money(usd) {
  const cents = usd * 100;
  if (!(usd > 0)) return 'nothing';
  if (cents < 0.1) return 'less than a tenth of a cent';
  if (cents < 0.95) return `about ${cents.toFixed(1)} cents`;
  if (cents < 1.5) return 'about a cent';
  return cents < 99.5 ? `about ${Math.round(cents)} cents` : `about $${usd.toFixed(2)}`;
}

function spending({ talk, agent, parts = {} }) {
  const aboutSpan = (span, always) => {
    const { purse } = parts.start, { today, month } = purse.view(), list = purse.where({ today: 1, 'this week': 7, 'this month': 'month' }[span]);
    const usd = span === 'today' ? today : span === 'this month' ? month : list.reduce((n, x) => n + x.usd, 0);
    const when = { today: 'Today', 'this week': 'In the last seven days', 'this month': 'This month' }[span];
    if (!(usd > 0)) return `${when} it’s nothing so far.`;
    const most = always || usd >= 0.05 ? list.filter((x) => WENT[x.kind]).slice(0, 2).map((x) => `${money(x.usd)} for ${WENT[x.kind]}`).join(' and ') : '';
    return `${when} it’s ${money(usd)}${most ? `: ${most}${list.length > 2 ? ', and the rest for smaller things' : ''}` : ''}.`;
  };
  let last, all, free, later, mine, answers, about, question;
  const reset = () => {
    last = null;
    question = null;
    about = '';
    all = free = 0;
    later = []; // the bills of pictures and research, which are settled only when those are done
    answers = talk.chat?.last;
  };
  reset();
  const book = (entry) => {
    last = { ...entry, at: Date.now() };
    all++;
  };
  const gratis = () => {
    book({ kind: 'free' });
    free++;
  };
  // A way that he had learned takes hands but no model.
  agent.on('spent', (s) => (s.turns ? book({ kind: 'job', ...s }) : agent.ended?.op === 'done' && gratis()));
  talk.on('cost', (usd) => usd === 0 && reset()); // he was woken up
  talk.on('caption', (c) => {
    if (c.text && c.text !== mine) about = `${agent.running ? agent.wish : ''} ${c.text}`;
    if (c.kind !== 'done' || !c.text || c.text === mine) return;
    const answer = talk.chat?.last, asked = answer !== answers && answer;
    answers = answer;
    // A job has its own report, and what he says about money is no request.
    if (agent.running || c.text === 'Stopped.') return;
    // `spent` comes with pictures and with what is done alongside: the same bill when they begin and when they are done.
    if (c.spent) {
      if (!later.includes(c.spent)) later.push(c.spent), all++;
      last = { kind: 'bill', bill: c.spent, at: Date.now() };
    } else if (asked) book({ kind: 'answer', ...asked });
    else gratis();
  });

  const total = () => `Since you woke me it’s ${money(talk.cost)}, speech included.`;
  const fresh = () => last && Date.now() - last.at < FRESH_MS;
  const price = () => {
    if (last.bill?.going) return 'I’m still at that, so I can’t say yet. ';
    if (last.bill) return last.bill.usd > 0 ? `that ${last.bill.picture ? 'picture' : 'answer'} cost ${money(last.bill.usd)}${last.bill.searches ? ', mostly for searching the web' : ''}. ` : 'nothing. I did that on this PC without asking OpenAI. ';
    if (last.kind === 'free') return 'nothing. I did that on this PC without asking OpenAI. ';
    if (last.kind === 'answer') return `that answer cost ${money(last.usd)}${last.searches ? ', mostly for searching the web' : ''}. `;
    return `that took ${last.turns === 1 ? 'one step' : `${last.turns} steps`} and cost ${money(last.usd)}. `;
  };
  /** During a job "that" is not over yet, or it is the request before. */
  const aboutLast = () => {
    const known = !fresh() ? '' : agent.running ? `The one before: ${price()}` : price().replace(/^./, (c) => c.toUpperCase());
    return `${agent.running ? 'I’m not done with this one yet. ' : ''}${known}${total()}`;
  };
  const tell = (what) => ({ care: 'soon', run: async () => ({ answer: (mine = what()) }) });
  /** The model decides what they mean, and knows this in case it is Bob himself. */
  // A running job can start another step while the question is still being routed.
  // Keep the figures with that question. Fresh conversations have them in history.
  agent.lore?.push(({ texts, fresh }) => !fresh && question && question.request === talk.request && texts.includes(question.text) ? question.known : '');
  // During a job such a question is answered beside it, see talk/answers.js, and takes the figures along.
  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => [before?.(text), question?.text === text && Date.now() - question.at < FRESH_MS ? question.known : ''].filter(Boolean).join(' ');
  }
  const passOn = (text) => {
    const known = `If they ask what Bob himself cost: ${aboutLast()}`;
    agent.remember('note', known);
    question = { text, known, request: talk.request, at: Date.now() };
    return null;
  };
  const forFree = () => free + later.filter((b) => !b.going && !b.usd).length;
  const aboutAll = () => !last && talk.cost < 0.0005 ? 'Nothing so far.' : `${total()}${forFree() ? ` I did ${forFree()} of ${all} requests on this PC for free.` : ''}`;

  talk.use({
    order: 30,
    match(text, { running, wasAsked }) {
      const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|and|so)[ ,]+)*(?:bob[ ,]+)?/, '').replace(/,? (?:bob|please)$/, '').trim();
      const over = !wasAsked && parts.start?.purse && OVER.exec(t), where = !over && !wasAsked && parts.start?.purse && WHERE.exec(t);
      if (over || where) return tell(() => aboutSpan((over || where)[1] || 'this week', !!where));
      const asked = aboutCost(text);
      const all = asked === 'all' || TOTAL.some((re) => re.test(t)), that = asked === 'that' || LAST.test(t);
      if (!all && !that && !MAYBE.test(t)) return null;
      // When Bob had just asked something himself, the model has to go on from there.
      if (all && !wasAsked) return tell(aboutAll);
      if (that && !wasAsked && (running || fresh()) && !PRICES.test(`${running ? agent.wish : ''} ${about}`)) return tell(aboutLast);
      return { care: 'soon', run: async () => passOn(text) };
    },
  });
  return { last: () => last };
}

module.exports = spending;
module.exports.money = money;
