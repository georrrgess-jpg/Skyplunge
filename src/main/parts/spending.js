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

/** Small sums of money the way one says them. */
function money(usd) {
  const cents = usd * 100;
  if (!(usd > 0)) return 'nothing';
  if (cents < 0.1) return 'less than a tenth of a cent';
  if (cents < 0.95) return `about ${cents.toFixed(1)} cents`;
  if (cents < 1.5) return 'about a cent';
  return cents < 99.5 ? `about ${Math.round(cents)} cents` : `about $${usd.toFixed(2)}`;
}

function spending({ talk, agent }) {
  let last, all, free, mine, answers, about;
  const reset = () => {
    last = null;
    about = '';
    all = free = 0;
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
    const cost = c.spent || asked; // `spent` comes with what was done alongside
    if (cost) book({ kind: 'answer', ...cost });
    else gratis();
  });

  const total = () => `Since you woke me it’s ${money(talk.cost)}, speech included.`;
  const aboutLast = () => {
    if (last.kind === 'free') return `Nothing. I did that on this PC without asking OpenAI. ${total()}`;
    if (last.kind === 'answer') return `That answer cost ${money(last.usd)}${last.searches ? ', mostly for searching the web' : ''}. ${total()}`;
    return `That took ${last.turns === 1 ? 'one step' : `${last.turns} steps`} and cost ${money(last.usd)}. ${total()}`;
  };
  const tell = (what) => ({ care: 'soon', run: async () => ({ answer: (mine = what()) }) });
  /** The model decides what they mean, and knows this in case it is Bob himself. */
  const passOn = () => {
    const known = `If they ask what Bob himself cost: ${aboutLast()}`;
    agent.remember('note', known);
    if (agent.previousId) agent.note(known);
    return null;
  };
  const aboutAll = () => !last && talk.cost < 0.0005 ? 'Nothing so far.' : `${total()}${free ? ` I did ${free} of ${all} requests on this PC for free.` : ''}`;

  talk.use({
    order: 30,
    match(text, { running, wasAsked }) {
      if (wasAsked) return null;
      const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|and|so)[ ,]+)*(?:bob[ ,]+)?/, '').replace(/,? (?:bob|please)$/, '').trim();
      const fresh = last && Date.now() - last.at < FRESH_MS;
      // During a job "that" is not over yet, but the total can be told without disturbing it.
      const asked = aboutCost(text);
      if (asked === 'all' || TOTAL.some((re) => re.test(t))) return tell(aboutAll);
      if (running || !fresh) return null;
      const that = asked === 'that' || LAST.test(t);
      if (that && !PRICES.test(about)) return tell(aboutLast);
      return that || MAYBE.test(t) ? { care: 'soon', run: async () => passOn() } : null;
    },
  });
  return { last: () => last };
}

module.exports = spending;
module.exports.money = money;
